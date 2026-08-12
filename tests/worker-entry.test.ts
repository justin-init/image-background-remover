import { describe, expect, it } from "vitest";

import worker from "@/worker/index";

function workerRequest(url: string, init?: RequestInit) {
  return new Request(url, init) as Parameters<typeof worker.fetch>[0];
}

describe("private API Worker entry", () => {
  it("does not serve unrelated paths", async () => {
    const response = await worker.fetch(
      workerRequest("https://internal.example/not-found"),
      {},
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("routes the expected path through the protected handler", async () => {
    const response = await worker.fetch(
      workerRequest("https://internal.example/api/remove-background", { method: "GET" }),
      {},
    );

    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("POST");
  });
});
