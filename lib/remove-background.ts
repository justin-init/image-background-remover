const REMOVE_BG_API_URL = "https://api.remove.bg/v1.0/removebg";
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_ACTION = "remove-background";
const MAX_FILE_BYTES = 22 * 1024 * 1024;
const MULTIPART_OVERHEAD_ALLOWANCE = 64 * 1024;
export const MAX_REQUEST_BYTES = MAX_FILE_BYTES + MULTIPART_OVERHEAD_ALLOWANCE;

export type ProductErrorCode =
  | "INVALID_REQUEST"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_TYPE"
  | "VERIFICATION_FAILED"
  | "VERIFICATION_UNAVAILABLE"
  | "BACKGROUND_REMOVAL_FAILED"
  | "SERVICE_AUTH_ERROR"
  | "SERVICE_CREDIT_EXHAUSTED"
  | "RATE_LIMITED"
  | "UPSTREAM_ERROR"
  | "UPSTREAM_TIMEOUT";

export interface RemoveBackgroundEnv {
  REMOVE_BG_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  RATE_LIMITER?: {
    limit: (options: { key: string }) => Promise<{ success: boolean }>;
  };
}

type ErrorDefinition = {
  status: number;
  code: ProductErrorCode;
  message: string;
};

type TurnstileResult = "valid" | "invalid" | "unavailable";

type TurnstilePayload = {
  success?: boolean;
  action?: string;
};

export async function handleRemoveBackground(
  request: Request,
  env: RemoveBackgroundEnv,
  fetchImpl: typeof fetch = fetch,
) {
  const envelopeError = validateUploadEnvelope(request.headers);
  if (envelopeError) {
    return createErrorResponse(envelopeError);
  }

  const turnstileToken = request.headers.get("x-turnstile-token")?.trim() ?? "";
  if (!turnstileToken || turnstileToken.length > 2048) {
    return createErrorResponse({
      status: 403,
      code: "VERIFICATION_FAILED",
      message: "Security verification is missing or invalid. Please try again.",
    });
  }

  if (!env.REMOVE_BG_API_KEY || !env.TURNSTILE_SECRET_KEY || !env.RATE_LIMITER) {
    return createErrorResponse({
      status: 503,
      code: "SERVICE_AUTH_ERROR",
      message: "The image service is temporarily unavailable.",
    });
  }

  const clientIp = request.headers.get("cf-connecting-ip")?.trim() || "local-development";

  try {
    const rateLimit = await env.RATE_LIMITER.limit({ key: `remove-background:${clientIp}` });
    if (!rateLimit.success) {
      return createErrorResponse(
        {
          status: 429,
          code: "RATE_LIMITED",
          message: "Too many images were submitted from this network.",
        },
        "60",
      );
    }
  } catch {
    return createErrorResponse({
      status: 503,
      code: "UPSTREAM_ERROR",
      message: "Request protection is temporarily unavailable.",
    });
  }

  const turnstileResult = await verifyTurnstile(
    turnstileToken,
    clientIp === "local-development" ? undefined : clientIp,
    env.TURNSTILE_SECRET_KEY,
    fetchImpl,
  );

  if (turnstileResult === "invalid") {
    return createErrorResponse({
      status: 403,
      code: "VERIFICATION_FAILED",
      message: "Security verification failed or expired. Please try again.",
    });
  }

  if (turnstileResult === "unavailable") {
    return createErrorResponse({
      status: 502,
      code: "VERIFICATION_UNAVAILABLE",
      message: "Security verification is temporarily unavailable.",
    });
  }

  const upstreamHeaders = new Headers({
    Accept: "image/png",
    "Cache-Control": "no-store",
    "Content-Type": request.headers.get("content-type") ?? "",
    "X-Api-Key": env.REMOVE_BG_API_KEY,
  });

  const timeoutSignal = AbortSignal.timeout(55_000);
  const upstreamSignal = AbortSignal.any([request.signal, timeoutSignal]);

  try {
    const upstreamInit: RequestInit & { duplex: "half" } = {
      method: "POST",
      headers: upstreamHeaders,
      body: request.body,
      cache: "no-store",
      redirect: "manual",
      signal: upstreamSignal,
      duplex: "half",
    };
    const upstreamRequest = new Request(REMOVE_BG_API_URL, upstreamInit);
    const upstreamResponse = await fetchImpl(upstreamRequest);

    if (!upstreamResponse.ok) {
      const retryAfter = sanitizeRetryAfter(upstreamResponse.headers.get("retry-after"));
      const mappedError = mapUpstreamFailure(upstreamResponse.status);
      await cancelBody(upstreamResponse);
      return createErrorResponse(mappedError, retryAfter);
    }

    const contentType = upstreamResponse.headers.get("content-type")?.toLowerCase() ?? "";
    if (!contentType.startsWith("image/png") || !upstreamResponse.body) {
      await cancelBody(upstreamResponse);
      return createErrorResponse({
        status: 502,
        code: "UPSTREAM_ERROR",
        message: "The image service returned an unexpected response.",
      });
    }

    const headers = createNoStoreHeaders("image/png");
    return new Response(upstreamResponse.body, {
      status: 200,
      headers,
    });
  } catch {
    if (timeoutSignal.aborted) {
      return createErrorResponse({
        status: 504,
        code: "UPSTREAM_TIMEOUT",
        message: "Image processing timed out. Please try again later.",
      });
    }

    return createErrorResponse({
      status: 502,
      code: "UPSTREAM_ERROR",
      message: "The image service is temporarily unavailable.",
    });
  }
}

export function validateUploadEnvelope(headers: Headers): ErrorDefinition | null {
  const contentType = headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(contentType) || !/\bboundary=(?:"[^"]+"|[^;\s]+)/i.test(contentType)) {
    return {
      status: 415,
      code: "UNSUPPORTED_TYPE",
      message: "Only JPG and PNG image uploads are supported.",
    };
  }

  const contentLengthValue = headers.get("content-length") ?? "";
  if (!/^\d+$/.test(contentLengthValue)) {
    return {
      status: 400,
      code: "INVALID_REQUEST",
      message: "The upload request is invalid. Please choose the image again.",
    };
  }

  const contentLength = Number(contentLengthValue);
  if (!Number.isSafeInteger(contentLength) || contentLength <= 0) {
    return {
      status: 400,
      code: "INVALID_REQUEST",
      message: "The upload request is invalid. Please choose the image again.",
    };
  }

  if (contentLength > MAX_REQUEST_BYTES) {
    return {
      status: 413,
      code: "FILE_TOO_LARGE",
      message: "The image exceeds the 22 MB upload limit.",
    };
  }

  return null;
}

export function mapUpstreamFailure(status: number): ErrorDefinition {
  if (status === 400 || status === 422) {
    return {
      status: 422,
      code: "BACKGROUND_REMOVAL_FAILED",
      message: "No clear foreground was found. Please try another image.",
    };
  }

  if (status === 401 || status === 403) {
    return {
      status,
      code: "SERVICE_AUTH_ERROR",
      message: "The image service is temporarily unavailable.",
    };
  }

  if (status === 402) {
    return {
      status: 402,
      code: "SERVICE_CREDIT_EXHAUSTED",
      message: "Image processing capacity is not available right now.",
    };
  }

  if (status === 413) {
    return {
      status: 413,
      code: "FILE_TOO_LARGE",
      message: "The image exceeds the processing limit.",
    };
  }

  if (status === 415) {
    return {
      status: 415,
      code: "UNSUPPORTED_TYPE",
      message: "Only JPG and PNG images are supported.",
    };
  }

  if (status === 408 || status === 504) {
    return {
      status: 504,
      code: "UPSTREAM_TIMEOUT",
      message: "Image processing timed out. Please try again later.",
    };
  }

  if (status === 429) {
    return {
      status: 429,
      code: "RATE_LIMITED",
      message: "The image service is receiving too many requests.",
    };
  }

  if (status >= 500) {
    return {
      status: 502,
      code: "UPSTREAM_ERROR",
      message: "The image service is temporarily unavailable.",
    };
  }

  return {
    status: 400,
    code: "INVALID_REQUEST",
    message: "The image could not be processed. Please choose another image.",
  };
}

export function methodNotAllowedResponse() {
  const response = createErrorResponse({
    status: 405,
    code: "INVALID_REQUEST",
    message: "This endpoint only accepts image upload requests.",
  });
  response.headers.set("Allow", "POST");
  return response;
}

export function sanitizeRetryAfter(value: string | null) {
  if (!value || value.length > 64) {
    return undefined;
  }

  if (/^\d{1,6}$/.test(value)) {
    return value;
  }

  return Number.isNaN(Date.parse(value)) ? undefined : value;
}

async function verifyTurnstile(
  token: string,
  remoteIp: string | undefined,
  secret: string,
  fetchImpl: typeof fetch,
): Promise<TurnstileResult> {
  const payload = new URLSearchParams({
    secret,
    response: token,
  });
  if (remoteIp) {
    payload.set("remoteip", remoteIp);
  }

  try {
    const response = await fetchImpl(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: payload,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    if (!response.ok) {
      await cancelBody(response);
      return "unavailable";
    }

    const result = (await response.json()) as TurnstilePayload;
    return result.success === true && result.action === TURNSTILE_ACTION ? "valid" : "invalid";
  } catch {
    return "unavailable";
  }
}

function createErrorResponse(error: ErrorDefinition, retryAfter?: string) {
  const numericRetryAfter = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined;
  const headers = createNoStoreHeaders("application/json; charset=utf-8");
  if (retryAfter) {
    headers.set("Retry-After", retryAfter);
  }

  return new Response(
    JSON.stringify({
      code: error.code,
      message: error.message,
      ...(Number.isFinite(numericRetryAfter) ? { retryAfter: numericRetryAfter } : {}),
    }),
    {
      status: error.status,
      headers,
    },
  );
}

function createNoStoreHeaders(contentType: string) {
  return new Headers({
    "Cache-Control": "no-store, max-age=0",
    "CDN-Cache-Control": "no-store",
    "Cloudflare-CDN-Cache-Control": "no-store",
    "Content-Type": contentType,
    Expires: "0",
    Pragma: "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
}

async function cancelBody(response: Response) {
  if (!response.body) {
    return;
  }

  try {
    await response.body.cancel();
  } catch {
    // The body may already be closed by the runtime.
  }
}

