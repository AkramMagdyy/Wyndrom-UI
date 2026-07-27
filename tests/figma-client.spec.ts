import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FixtureFigmaApiClient,
  HttpFigmaApiClient,
  createFixtureFigmaSourceBundle
} from "@wyndrom/figma-catalog";

const createJsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json"
    }
  });

describe("HttpFigmaApiClient", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fails fast when credentials are missing without exposing the token format", async () => {
    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      requestTimeoutMs: 1000,
      maxRetries: 0
    });

    const result = await client.getSourceBundle("filekey123");

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("AUTHENTICATION_REFERENCE_ERROR");
    expect(JSON.stringify(result.error.toJSON())).not.toContain("Bearer");
    expect(JSON.stringify(result.error.toJSON())).not.toContain("X-Figma-Token");
  });

  it("uses X-Figma-Token for read-only file access validation", async () => {
    const fetchMock = vi.fn(async () =>
      createJsonResponse(200, { name: "Design system" })
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 0
    });

    const result = await client.validateFileAccess("AbC123xyz");

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.figma.com/v1/files/AbC123xyz?depth=1",
      expect.objectContaining({
        headers: {
          "X-Figma-Token": "top-secret-token"
        }
      })
    );

    const [, request] = fetchMock.mock.calls[0] ?? [];
    expect(request?.method ?? "GET").toBe("GET");
  });

  it("loads the catalog with the same authenticated client contract", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/variables/local")) {
        return createJsonResponse(200, {
          meta: {
            variableCollections: [],
            variables: []
          }
        });
      }

      return createJsonResponse(200, {
        name: "Design system",
        version: "1",
        lastModified: "2026-07-27T10:00:00.000Z",
        document: {
          id: "0:0",
          type: "DOCUMENT",
          name: "Root",
          children: []
        },
        styles: []
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 0
    });

    const result = await client.getSourceBundle("AbC123xyz");

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "https://api.figma.com/v1/files/AbC123xyz",
      expect.objectContaining({
        headers: {
          "X-Figma-Token": "top-secret-token"
        }
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://api.figma.com/v1/files/AbC123xyz/variables/local",
      expect.objectContaining({
        headers: {
          "X-Figma-Token": "top-secret-token"
        }
      })
    );
  });

  it.each([
    [401, "AUTHENTICATION_REFERENCE_ERROR", "figma_authentication", false],
    [403, "AUTHENTICATION_REFERENCE_ERROR", "figma_authentication", false],
    [404, "FIGMA_CATALOG_ERROR", "figma_source_access", false],
    [429, "FIGMA_CATALOG_ERROR", "figma_rate_limit", true]
  ] as const)(
    "returns safe structured failures for HTTP %i",
    async (status, expectedCode, expectedCategory, expectedRetryable) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => createJsonResponse(status, { err: "hidden" }))
      );

      const client = new HttpFigmaApiClient({
        apiBaseUrl: "https://api.figma.com",
        accessToken: "top-secret-token",
        requestTimeoutMs: 1000,
        maxRetries: 0
      });

      const result = await client.validateFileAccess("AbC123xyz");

      expect(result.ok).toBe(false);
      if (result.ok) {
        return;
      }

      expect(result.error.code).toBe(expectedCode);
      expect(result.error.retryable).toBe(expectedRetryable);
      expect(result.error.details).toMatchObject({
        httpStatus: status,
        category: expectedCategory
      });
      const serialized = JSON.stringify(result.error.toJSON());
      expect(serialized).toContain(`"httpStatus":${status}`);
      expect(serialized).not.toContain("top-secret-token");
      expect(serialized).not.toContain("X-Figma-Token");
    }
  );

  it("rejects malformed file keys before making a request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 0
    });

    const result = await client.validateFileAccess(
      "https://www.figma.com/design/sC7OTBgMAVCTMvGdXs06lg/AI-Tepra-Design-System-Master?node-id=3-5590"
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("VALIDATION_ERROR");
    expect(result.error.details).toMatchObject({
      category: "figma_file_key",
      reason: "invalid_format"
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("FixtureFigmaApiClient", () => {
  it("keeps fixture mode operational and read-only", async () => {
    const fixtureClient = new FixtureFigmaApiClient();
    const fixture = createFixtureFigmaSourceBundle();

    const access = await fixtureClient.validateFileAccess(fixture.fileKey);
    const bundle = await fixtureClient.getSourceBundle(fixture.fileKey);

    expect(access.ok).toBe(true);
    expect(bundle.ok).toBe(true);
    if (!access.ok || !bundle.ok) {
      return;
    }

    expect(access.value.httpStatus).toBe(200);
    expect(bundle.value.fileKey).toBe(fixture.fileKey);
  });
});
