import { describe, expect, it, vi } from "vitest";

import {
  MAX_REQUEST_BYTES,
  handleRemoveBackground,
  mapUpstreamFailure,
  sanitizeRetryAfter,
  validateUploadEnvelope,
  type RemoveBackgroundEnv,
} from "@/lib/remove-background";

function validRequest() {
  return new Request("http://localhost/api/remove-background", {
    method: "POST",
    headers: {
      "CF-Connecting-IP": "203.0.113.10",
      "Content-Length": "512",
      "Content-Type": "multipart/form-data; boundary=test-boundary",
      "X-Turnstile-Token": "test-token",
    },
    body: "--test-boundary--\r\n",
  });
}

function validEnv(rateLimitSuccess = true): RemoveBackgroundEnv {
  return {
    REMOVE_BG_API_KEY: "remove-bg-secret",
    TURNSTILE_SECRET_KEY: "turnstile-secret",
    RATE_LIMITER: {
      limit: vi.fn().mockResolvedValue({ success: rateLimitSuccess }),
    },
  };
}

function mockFetch(upstreamResponse: Response, turnstileValid = true) {
  const implementation = vi.fn(async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.includes("turnstile/v0/siteverify")) {
      return Response.json({ success: turnstileValid, action: "remove-background" });
    }
    return upstreamResponse;
  });

  return implementation as typeof implementation & typeof fetch;
}

describe("validateUploadEnvelope", () => {
  it("accepts a bounded multipart request", () => {
    expect(validateUploadEnvelope(validRequest().headers)).toBeNull();
  });

  it("rejects a request without a multipart boundary", () => {
    const headers = new Headers({
      "Content-Length": "20",
      "Content-Type": "multipart/form-data",
    });
    expect(validateUploadEnvelope(headers)).toMatchObject({ status: 415, code: "UNSUPPORTED_TYPE" });
  });

  it("rejects a request without a usable content length", () => {
    const headers = new Headers({
      "Content-Type": "multipart/form-data; boundary=test",
    });
    expect(validateUploadEnvelope(headers)).toMatchObject({ status: 400, code: "INVALID_REQUEST" });
  });

  it("rejects a request larger than the server envelope", () => {
    const headers = new Headers({
      "Content-Length": String(MAX_REQUEST_BYTES + 1),
      "Content-Type": "multipart/form-data; boundary=test",
    });
    expect(validateUploadEnvelope(headers)).toMatchObject({ status: 413, code: "FILE_TOO_LARGE" });
  });
});

describe("handleRemoveBackground", () => {
  it("streams a PNG response without reading it first", async () => {
    let streamController: ReadableStreamDefaultController<Uint8Array> | undefined;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        streamController = controller;
      },
    });
    const fetchMock = mockFetch(
      new Response(stream, { status: 200, headers: { "Content-Type": "image/png" } }),
    );

    const response = await handleRemoveBackground(validRequest(), validEnv(), fetchMock);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("content-type")).toBe("image/png");

    streamController?.enqueue(new Uint8Array([137, 80, 78, 71]));
    streamController?.close();
    const body = new Uint8Array(await response.arrayBuffer());
    expect(body).toEqual(new Uint8Array([137, 80, 78, 71]));

    const upstreamRequest = fetchMock.mock.calls[1]?.[0];
    expect(upstreamRequest).toBeInstanceOf(Request);
    expect((upstreamRequest as Request).headers.get("x-api-key")).toBe("remove-bg-secret");
    expect(response.headers.get("x-api-key")).toBeNull();
  });

  it("does not call either external service when rate limited", async () => {
    const fetchMock = mockFetch(new Response(null, { status: 200, headers: { "Content-Type": "image/png" } }));
    const response = await handleRemoveBackground(validRequest(), validEnv(false), fetchMock);

    expect(response.status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({ code: "RATE_LIMITED", retryAfter: 60 });
  });

  it("does not call remove.bg after failed Turnstile validation", async () => {
    const fetchMock = mockFetch(new Response(null, { status: 200, headers: { "Content-Type": "image/png" } }), false);
    const response = await handleRemoveBackground(validRequest(), validEnv(), fetchMock);

    expect(response.status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(response.json()).resolves.toMatchObject({ code: "VERIFICATION_FAILED" });
  });

  it("fails closed when runtime secrets or bindings are missing", async () => {
    const fetchMock = vi.fn() as unknown as typeof fetch;
    const response = await handleRemoveBackground(validRequest(), {}, fetchMock);

    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({ code: "SERVICE_AUTH_ERROR" });
  });

  it("maps upstream quota and retry responses without exposing the raw body", async () => {
    const quotaFetch = mockFetch(new Response("private upstream detail", { status: 402 }));
    const quotaResponse = await handleRemoveBackground(validRequest(), validEnv(), quotaFetch);
    expect(quotaResponse.status).toBe(402);
    await expect(quotaResponse.text()).resolves.not.toContain("private upstream detail");

    const limitedFetch = mockFetch(
      new Response("private upstream detail", { status: 429, headers: { "Retry-After": "45" } }),
    );
    const limitedResponse = await handleRemoveBackground(validRequest(), validEnv(), limitedFetch);
    expect(limitedResponse.status).toBe(429);
    expect(limitedResponse.headers.get("retry-after")).toBe("45");
    await expect(limitedResponse.json()).resolves.toMatchObject({ code: "RATE_LIMITED", retryAfter: 45 });
  });

  it("rejects an unexpected successful content type", async () => {
    const fetchMock = mockFetch(new Response("not an image", { status: 200, headers: { "Content-Type": "text/plain" } }));
    const response = await handleRemoveBackground(validRequest(), validEnv(), fetchMock);

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({ code: "UPSTREAM_ERROR" });
  });
});

describe("upstream mapping", () => {
  it.each([
    [400, 422, "BACKGROUND_REMOVAL_FAILED"],
    [401, 401, "SERVICE_AUTH_ERROR"],
    [402, 402, "SERVICE_CREDIT_EXHAUSTED"],
    [403, 403, "SERVICE_AUTH_ERROR"],
    [413, 413, "FILE_TOO_LARGE"],
    [415, 415, "UNSUPPORTED_TYPE"],
    [429, 429, "RATE_LIMITED"],
    [500, 502, "UPSTREAM_ERROR"],
    [504, 504, "UPSTREAM_TIMEOUT"],
  ])("maps status %i", (upstream, expectedStatus, code) => {
    expect(mapUpstreamFailure(upstream)).toMatchObject({ status: expectedStatus, code });
  });

  it("only retains safe Retry-After values", () => {
    expect(sanitizeRetryAfter("120")).toBe("120");
    expect(sanitizeRetryAfter("Wed, 21 Oct 2026 07:28:00 GMT")).toBe("Wed, 21 Oct 2026 07:28:00 GMT");
    expect(sanitizeRetryAfter("not-a-date")).toBeUndefined();
    expect(sanitizeRetryAfter("9".repeat(100))).toBeUndefined();
  });
});
