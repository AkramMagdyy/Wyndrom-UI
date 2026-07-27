import { describe, expect, it } from "vitest";

import { HttpFigmaApiClient } from "@wyndrom/figma-catalog";

describe("HttpFigmaApiClient", () => {
  it("fails fast when credentials are missing", async () => {
    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      requestTimeoutMs: 1000,
      maxRetries: 0
    });

    const result = await client.getSourceBundle("file-key");

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("AUTHENTICATION_REFERENCE_ERROR");
    expect(JSON.stringify(result.error.toJSON())).not.toContain("Bearer");
  });
});
