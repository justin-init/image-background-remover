type BackgroundRemovalService = {
  fetch(request: Request): Promise<Response>;
};

export interface PagesProxyEnv {
  BACKGROUND_REMOVAL_API?: BackgroundRemovalService;
}

export const onRequest: PagesFunction<PagesProxyEnv> = ({ request, env }) =>
  proxyRemoveBackground(request, env);

export async function proxyRemoveBackground(request: Request, env: PagesProxyEnv) {
  if (request.method !== "POST") {
    const response = createProxyError(
      405,
      "INVALID_REQUEST",
      "This endpoint only accepts image upload requests.",
    );
    response.headers.set("Allow", "POST");
    return response;
  }

  if (!env.BACKGROUND_REMOVAL_API) {
    return createProxyError(503, "SERVICE_AUTH_ERROR", "The image service is temporarily unavailable.");
  }

  try {
    const response = await env.BACKGROUND_REMOVAL_API.fetch(request);
    return copyStreamingResponseWithNoStore(response);
  } catch {
    return createProxyError(502, "UPSTREAM_ERROR", "The image service is temporarily unavailable.");
  }
}

function copyStreamingResponseWithNoStore(response: Response) {
  const headers = new Headers(response.headers);
  applyNoStoreHeaders(headers);

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function createProxyError(status: number, code: string, message: string) {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8" });
  applyNoStoreHeaders(headers);

  return new Response(JSON.stringify({ code, message }), {
    status,
    headers,
  });
}

function applyNoStoreHeaders(headers: Headers) {
  headers.set("Cache-Control", "no-store, max-age=0");
  headers.set("CDN-Cache-Control", "no-store");
  headers.set("Cloudflare-CDN-Cache-Control", "no-store");
  headers.set("Expires", "0");
  headers.set("Pragma", "no-cache");
  headers.set("X-Content-Type-Options", "nosniff");
}
