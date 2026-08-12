import { describe, expect, it, vi } from "vitest";

import { proxyRemoveBackground, type PagesProxyEnv } from "@/functions/api/remove-background";

function uploadRequest(method = "POST") {
  return new Request("https://example.com/api/remove-background", {
    method,
    headers: {
      "Content-Length": "32",
      "Content-Type": "multipart/form-data; boundary=test",
    },
    body: method === "POST" ? "--test--" : undefined,
  });
}

describe("Pages remove-background proxy", () => {
  it("forwards the untouched request and streams the service response", async () => {
    const request = uploadRequest();
    const serviceFetch = vi.fn(async (forwardedRequest: Request) => {
      expect(forwardedRequest).toBe(request);
      expect(forwardedRequest.bodyUsed).toBe(false);

      return new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "X-Upstream-Test": "preserved",
        },
      });
    });

    const response = await proxyRemoveBackground(request, {
      BACKGROUND_REMOVAL_API: { fetch: serviceFetch },
    });

    expect(serviceFetch).toHaveBeenCalledTimes(1);
    expect(request.bodyUsed).toBe(false);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("x-upstream-test")).toBe("preserved");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("cdn-cache-control")).toBe("no-store");
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
    expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual([137, 80, 78, 71]);
  });

  it("rejects methods other than POST before calling the service", async () => {
    const serviceFetch = vi.fn();
    const response = await proxyRemoveBackground(uploadRequest("GET"), {
      BACKGROUND_REMOVAL_API: { fetch: serviceFetch },
    });

    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("POST");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(serviceFetch).not.toHaveBeenCalled();
  });

  it("fails closed when the service binding is missing", async () => {
    const response = await proxyRemoveBackground(uploadRequest(), {} satisfies PagesProxyEnv);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ code: "SERVICE_AUTH_ERROR" });
  });

  it("maps service binding failures without exposing details", async () => {
    const response = await proxyRemoveBackground(uploadRequest(), {
      BACKGROUND_REMOVAL_API: {
        fetch: vi.fn().mockRejectedValue(new Error("internal binding details")),
      },
    });

    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("internal binding details");
  });
});
