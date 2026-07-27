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

const createScopedFileResponse = (options?: {
  extraStandaloneComponentIds?: string[];
}) => ({
  name: "Design system",
  version: "1",
  lastModified: "2026-07-27T10:00:00.000Z",
  editorType: "figma" as const,
  document: {
    id: "0:0",
    type: "DOCUMENT",
    name: "Root",
    children: [
      {
        id: "1:1",
        type: "CANVAS",
        name: "Core",
        children: []
      }
    ]
  },
  components: {
    comp_primary: {
      key: "comp_primary",
      node_id: "2:10",
      name: "Primary Button",
      componentSetId: "2:1",
      containing_frame: {
        pageId: "1:1",
        pageName: "Core"
      }
    },
    comp_secondary: {
      key: "comp_secondary",
      node_id: "2:11",
      name: "Secondary Button",
      componentSetId: "2:1",
      containing_frame: {
        pageId: "1:1",
        pageName: "Core"
      }
    },
    comp_standalone: {
      key: "comp_standalone",
      node_id: "2:20",
      name: "Standalone Input",
      containing_frame: {
        pageId: "1:1",
        pageName: "Core"
      }
    },
    ...Object.fromEntries(
      (options?.extraStandaloneComponentIds ?? []).map((id) => [
        `comp_${id.replace(/[^a-zA-Z0-9]/g, "_")}`,
        {
          key: `comp_${id.replace(/[^a-zA-Z0-9]/g, "_")}`,
          node_id: id,
          name: `Standalone ${id}`,
          containing_frame: {
            pageId: "1:1",
            pageName: "Core"
          }
        }
      ])
    )
  },
  componentSets: {
    set_button: {
      key: "set_button",
      node_id: "2:1",
      name: "Button",
      containing_frame: {
        pageId: "1:1",
        pageName: "Core"
      }
    }
  },
  styles: {
    "S:body": {
      key: "style_body",
      name: "Typography/Body",
      styleType: "TEXT" as const
    }
  }
});

const createNodesResponse = (ids: string[]) => ({
  nodes: Object.fromEntries(
    ids.map((id) => [
      id,
      {
        document:
          id === "2:1"
            ? {
                id,
                type: "COMPONENT_SET",
                name: "Button",
                key: "set_button",
                children: [
                  {
                    id: "2:10",
                    type: "COMPONENT",
                    name: "Type=Primary",
                    key: "comp_primary",
                    variantProperties: {
                      Type: "Primary"
                    },
                    children: [
                      {
                        id: "2:10:1",
                        type: "TEXT",
                        name: "Label",
                        characters: "Save"
                      }
                    ]
                  },
                  {
                    id: "2:11",
                    type: "COMPONENT",
                    name: "Type=Secondary",
                    key: "comp_secondary",
                    variantProperties: {
                      Type: "Secondary"
                    },
                    children: [
                      {
                        id: "2:11:1",
                        type: "TEXT",
                        name: "Label",
                        characters: "Cancel"
                      }
                    ]
                  }
                ]
              }
            : {
                id,
                type: "COMPONENT",
                name: "Standalone Input",
                key: "comp_standalone",
                children: [
                  {
                    id: "2:20:1",
                    type: "TEXT",
                    name: "Label",
                    characters: "Email"
                  }
                ]
              }
      }
    ])
  )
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
  });

  it("uses a bounded main file depth and targeted node requests by default", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/nodes?")) {
        return createJsonResponse(200, createNodesResponse(["2:1", "2:20"]));
      }

      if (url.endsWith("/variables/local")) {
        return createJsonResponse(200, {
          meta: {
            variableCollections: [],
            variables: []
          }
        });
      }

      return createJsonResponse(200, createScopedFileResponse());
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
    if (!result.ok) {
      return;
    }

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "https://api.figma.com/v1/files/AbC123xyz?depth=2",
      expect.objectContaining({
        headers: {
          "X-Figma-Token": "top-secret-token"
        }
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://api.figma.com/v1/files/AbC123xyz/nodes?ids=2%3A1%2C2%3A20",
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "https://api.figma.com/v1/files/AbC123xyz/variables/local",
      expect.any(Object)
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      "https://api.figma.com/v1/files/AbC123xyz",
      expect.any(Object)
    );
    expect(result.value.document.children?.[0]?.children).toHaveLength(2);
    expect(result.value.styles).toHaveLength(1);
  });

  it("splits targeted node requests into bounded batches", async () => {
    const scopedResponse = createScopedFileResponse({
      extraStandaloneComponentIds: ["2:21", "2:22", "2:23"]
    });
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/nodes?ids=2%3A1%2C2%3A20")) {
        return createJsonResponse(200, createNodesResponse(["2:1", "2:20"]));
      }

      if (url.includes("/nodes?ids=2%3A21%2C2%3A22")) {
        return createJsonResponse(200, createNodesResponse(["2:21", "2:22"]));
      }

      if (url.includes("/nodes?ids=2%3A23")) {
        return createJsonResponse(200, createNodesResponse(["2:23"]));
      }

      if (url.endsWith("/variables/local")) {
        return createJsonResponse(200, {
          meta: {
            variableCollections: [],
            variables: []
          }
        });
      }

      return createJsonResponse(200, scopedResponse);
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 0,
      nodeBatchSize: 2
    });

    const result = await client.getSourceBundle("AbC123xyz");

    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[1]?.[0]).toContain("/nodes?ids=2%3A1%2C2%3A20");
    expect(fetchMock.mock.calls[2]?.[0]).toContain("/nodes?ids=2%3A21%2C2%3A22");
    expect(fetchMock.mock.calls[3]?.[0]).toContain("/nodes?ids=2%3A23");
    expect(fetchMock.mock.calls[4]?.[0]).toContain("/variables/local");
  });

  it("keeps the timeout active during body consumption", async () => {
    const hangingResponse = new Response(
      new ReadableStream({
        start() {
          // Intentionally never enqueues or closes.
        }
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/variables/local")) {
        return createJsonResponse(200, {
          meta: {
            variableCollections: [],
            variables: []
          }
        });
      }

      if (url.includes("?depth=2")) {
        return hangingResponse;
      }

      return createJsonResponse(200, createNodesResponse(["2:1", "2:20"]));
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 10,
      maxRetries: 0
    });

    const result = await client.getSourceBundle("AbC123xyz");

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.message).toBe("Figma request timed out.");
    expect(result.error.details).toMatchObject({
      category: "figma_timeout"
    });
  });

  it("returns a safe failure for oversized responses", async () => {
    const oversizedBody = JSON.stringify(createScopedFileResponse());
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(oversizedBody, {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "content-length": String(oversizedBody.length)
          }
        })
      )
    );

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 0,
      maxResponseBytes: 16
    });

    const result = await client.getSourceBundle("AbC123xyz");

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.message).toBe("Figma response exceeded the safe size limit.");
    expect(result.error.retryable).toBe(false);
    expect(result.error.details).toMatchObject({
      category: "figma_response_size"
    });
  });

  it("returns a safe failure for invalid JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response("{not-json", {
          status: 200,
          headers: {
            "Content-Type": "application/json"
          }
        })
      )
    );

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 0
    });

    const result = await client.getSourceBundle("AbC123xyz");

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.message).toBe("Figma response contained invalid JSON.");
    expect(result.error.retryable).toBe(false);
    expect(result.error.details).toMatchObject({
      category: "figma_invalid_json"
    });
  });

  it("preserves bounded retries for retryable failures", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(429, { retry: true }))
      .mockResolvedValueOnce(createJsonResponse(200, createScopedFileResponse()))
      .mockResolvedValueOnce(createJsonResponse(200, createNodesResponse(["2:1", "2:20"])))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          meta: {
            variableCollections: [],
            variables: []
          }
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 1
    });

    const result = await client.getSourceBundle("AbC123xyz");

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("does not retry non-retryable failures", async () => {
    const fetchMock = vi.fn(async () => createJsonResponse(404, { hidden: true }));
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 2
    });

    const result = await client.getSourceBundle("AbC123xyz");

    expect(result.ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the variables request bounded and safe as a partial failure", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/variables/local")) {
        return createJsonResponse(429, { hidden: true });
      }

      if (url.includes("/nodes?")) {
        return createJsonResponse(200, createNodesResponse(["2:1", "2:20"]));
      }

      return createJsonResponse(200, createScopedFileResponse());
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
    if (!result.ok) {
      return;
    }

    expect(result.value.partialFailures).toEqual([
      {
        stage: "variables",
        retryable: true,
        message: "Figma rate limit exceeded."
      }
    ]);
  });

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
