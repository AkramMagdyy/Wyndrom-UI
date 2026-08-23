import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FixtureFigmaApiClient,
  HttpFigmaApiClient,
  createFixtureFigmaSourceBundle
} from "@wyndrom/figma-catalog";
import { resetFigmaClientCachesForTests } from "../packages/figma-catalog/src/internal/client.js";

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

const createComponentsResponse = (options?: {
  extraStandaloneComponentIds?: string[];
}) => ({
  meta: {
    components: createScopedFileResponse(options).components
  }
});

const createComponentSetsResponse = () => ({
  meta: {
    component_sets: createScopedFileResponse().componentSets
  }
});

const createLargeComponentsResponse = (count: number) => ({
  meta: {
    components: Object.fromEntries(
      Array.from({ length: count }, (_, index) => {
        const id = `9:${index + 1}`;
        const isRelevant = index < 12;
        return [
          `comp_${index + 1}`,
          {
            key: `comp_${index + 1}`,
            node_id: id,
            name: isRelevant
              ? index % 2 === 0
                ? `Search Input ${index + 1}`
                : `Data Table ${index + 1}`
              : `Avatar Decorative ${index + 1}`,
            containing_frame: {
              pageId: "1:1",
              pageName: "Core"
            }
          }
        ];
      })
    )
  }
});

const createStylesResponse = () => ({
  meta: {
    styles: createScopedFileResponse().styles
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

const createNodesResponseWithoutPublishedKeys = (ids: string[]) => ({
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
                children: [
                  {
                    id: "2:10",
                    type: "COMPONENT",
                    name: "Type=Primary",
                    variantProperties: {
                      Type: "Primary"
                    },
                    children: []
                  }
                ]
              }
            : {
                id,
                type: "COMPONENT",
                name: "Standalone Input",
                children: []
              }
      }
    ])
  )
});

const findNodeById = (
  nodes: Array<{ id: string; children?: Array<{ id: string; children?: unknown[] }> }> | undefined,
  id: string
): { id: string; key?: string; publicationEvidence?: { componentKey?: string; publicationStatus?: string; usableComponentKey?: boolean }; children?: unknown[] } | undefined => {
  if (!nodes) {
    return undefined;
  }

  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }

    const childMatch = findNodeById(node.children as never[] | undefined, id);
    if (childMatch) {
      return childMatch;
    }
  }

  return undefined;
};

describe("HttpFigmaApiClient", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetFigmaClientCachesForTests();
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

  it("uses a bounded main file depth and deduplicated targeted node requests by default", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createComponentsResponse());
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, createComponentSetsResponse());
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, createStylesResponse());
      }

      if (url.includes("/nodes?ids=2%3A1")) {
        return createJsonResponse(200, createNodesResponse(["2:1"]));
      }

      if (url.includes("/nodes?ids=2%3A20")) {
        return createJsonResponse(200, createNodesResponse(["2:20"]));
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
      "https://api.figma.com/v1/files/AbC123xyz/components",
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "https://api.figma.com/v1/files/AbC123xyz/component_sets",
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      "https://api.figma.com/v1/files/AbC123xyz/styles",
      expect.any(Object)
    );
    const nodeCalls = fetchMock.mock.calls
      .map((call) => String(call[0]))
      .filter((url) => url.includes("/nodes?ids="));
    expect(nodeCalls).toEqual([
      "https://api.figma.com/v1/files/AbC123xyz/nodes?ids=2%3A1",
      "https://api.figma.com/v1/files/AbC123xyz/nodes?ids=2%3A20"
    ]);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "https://api.figma.com/v1/files/AbC123xyz/variables/local",
      expect.any(Object)
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      "https://api.figma.com/v1/files/AbC123xyz",
      expect.any(Object)
    );
    expect(result.value.document.children?.[0]?.children).toHaveLength(2);
    expect(result.value.styles).toHaveLength(1);
    expect(result.value.loadingMetrics).toMatchObject({
      detailRequestsPlanned: 2,
      detailRequestsDeduplicated: 1,
      detailRequestsStarted: 2,
      detailRequestsCompleted: 2
    });
  });

  it("hydrates unique node targets one request at a time in deterministic order", async () => {
    const scopedResponse = createScopedFileResponse({
      extraStandaloneComponentIds: ["2:21", "2:22", "2:23"]
    });
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createComponentsResponse({
          extraStandaloneComponentIds: ["2:21", "2:22", "2:23"]
        }));
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, createComponentSetsResponse());
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, createStylesResponse());
      }

      if (url.includes("/nodes?ids=2%3A1")) {
        return createJsonResponse(200, createNodesResponse(["2:1"]));
      }

      if (url.includes("/nodes?ids=2%3A20")) {
        return createJsonResponse(200, createNodesResponse(["2:20"]));
      }

      if (url.includes("/nodes?ids=2%3A21")) {
        return createJsonResponse(200, createNodesResponse(["2:21"]));
      }

      if (url.includes("/nodes?ids=2%3A22")) {
        return createJsonResponse(200, createNodesResponse(["2:22"]));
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
    const nodeCalls = fetchMock.mock.calls
      .map((call) => String(call[0]))
      .filter((url) => url.includes("/nodes?ids="));
    expect(nodeCalls).toEqual([
      "https://api.figma.com/v1/files/AbC123xyz/nodes?ids=2%3A1",
      "https://api.figma.com/v1/files/AbC123xyz/nodes?ids=2%3A20",
      "https://api.figma.com/v1/files/AbC123xyz/nodes?ids=2%3A21",
      "https://api.figma.com/v1/files/AbC123xyz/nodes?ids=2%3A22",
      "https://api.figma.com/v1/files/AbC123xyz/nodes?ids=2%3A23"
    ]);
    expect(String(fetchMock.mock.calls.at(-1)?.[0])).toContain("/variables/local");
    if (!result.ok) {
      return;
    }
    expect(result.value.loadingMetrics).toMatchObject({
      detailRequestsPlanned: 5,
      detailRequestsStarted: 5,
      detailRequestsCompleted: 5,
      largestHydrationBatch: 1
    });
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

    expect(result.error.code).toBe("FIGMA_REQUEST_TIMEOUT");
    expect(result.error.message).toBe("Figma request timed out.");
    expect(result.error.details).toMatchObject({
      category: "figma_timeout",
      discoveryPhase: "SOURCE_LOADING"
    });
  });

  it("preserves structured errors when all candidate detail hydration requests fail", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createComponentsResponse());
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, createComponentSetsResponse());
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, createStylesResponse());
      }

      if (url.includes("/nodes?")) {
        return createJsonResponse(500, { temporary: true });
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
      maxRetries: 0,
      nodeBatchSize: 1
    });

    const result = await client.getSourceBundle("AbC123xyz");

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("FIGMA_CANDIDATE_HYDRATION_FAILED");
    expect(result.error.details).toMatchObject({
      discoveryPhase: "DETAIL_HYDRATION",
      underlyingCode: "FIGMA_REMOTE_SERVICE_FAILED",
      detailRequestsPlanned: 2,
      detailRequestsStarted: 2,
      detailRequestsCompleted: 0
    });
    expect(JSON.stringify(result.error.toJSON())).not.toContain("top-secret-token");
  });

  it("classifies unexpected HTTP failures without collapsing to a generic catalog error", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(418, { hidden: true });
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

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("FIGMA_UNEXPECTED_HTTP_STATUS");
    expect(result.error.details).toMatchObject({
      httpStatus: 418,
      pathCategory: "FILE_COMPONENTS",
      discoveryPhase: "SOURCE_LOADING"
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

  it("indexes a large component library but hydrates only the demanded subset", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createLargeComponentsResponse(4000));
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, {
          meta: {
            component_sets: {}
          }
        });
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, {
          meta: {
            styles: {}
          }
        });
      }

      if (url.includes("/nodes?")) {
        const ids = new URL(url).searchParams.get("ids")?.split(",") ?? [];
        return createJsonResponse(
          200,
          createNodesResponse(ids)
        );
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

    const result = await client.getSourceBundle("AbC123xyz", {
      demandProfile: {
        roles: [
          {
            role: "SEARCH_FIELD",
            count: 2,
            labels: ["Search users"],
            interactionHints: ["interactive"]
          },
          {
            role: "DATA_TABLE",
            count: 1,
            labels: ["User directory"],
            interactionHints: []
          }
        ],
        requiredFamilies: ["SEARCH_FIELD", "DATA_TABLE"],
        optionalFamilies: [],
        repeatedPatterns: []
      }
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const nodeCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("/nodes?")
    );
    expect(nodeCalls.length).toBeGreaterThan(0);
    expect(nodeCalls.length).toBeLessThanOrEqual(12);
    expect(decodeURIComponent(String(nodeCalls[0]?.[0]))).not.toContain("9:200");
    expect(result.value.loadingMetrics).toMatchObject({
      publishedComponents: 4000,
      indexedComponents: 4001,
      demandedSemanticRoles: 2,
      finalConcurrency: expect.any(Number)
    });
    expect(result.value.loadingMetrics?.hydratedCandidates).toBeLessThan(30);
    expect(result.value.loadingMetrics?.skippedUnrelatedComponents).toBeGreaterThan(3900);
  });

  it("keeps successful candidate details when one hydration batch fails", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createComponentsResponse({
          extraStandaloneComponentIds: ["2:21"]
        }));
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, createComponentSetsResponse());
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, createStylesResponse());
      }

      if (url.includes("/nodes?ids=2%3A1")) {
        return createJsonResponse(500, { temporary: true });
      }

      if (url.includes("/nodes?ids=2%3A20")) {
        return createJsonResponse(200, createNodesResponse(["2:20"]));
      }

      if (url.includes("/nodes?ids=2%3A21")) {
        return createJsonResponse(200, createNodesResponse(["2:21"]));
      }

      if (url.endsWith("/variables/local")) {
        return createJsonResponse(200, {
          meta: {
            variableCollections: [],
            variables: []
          }
        });
      }

      return createJsonResponse(200, createScopedFileResponse({
        extraStandaloneComponentIds: ["2:21"]
      }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 0,
      nodeBatchSize: 1
    });

    const result = await client.getSourceBundle("AbC123xyz");

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.partialFailures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          stage: "details",
          endpoint: "DETAILS",
          optional: true
        })
      ])
    );
    expect(result.value.document.children?.[0]?.children?.length).toBeGreaterThan(0);
  });

  it("preserves published component evidence when hydrated detail nodes omit keys", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createComponentsResponse());
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, createComponentSetsResponse());
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, createStylesResponse());
      }

      if (url.includes("/nodes?")) {
        return createJsonResponse(
          200,
          createNodesResponseWithoutPublishedKeys(["2:1", "2:20"])
        );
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

    const componentSet = findNodeById(result.value.document.children, "2:1");
    const standaloneComponent = findNodeById(result.value.document.children, "2:20");

    expect(componentSet?.publicationEvidence?.publicationStatus).toBe("PUBLISHED");
    expect(
      standaloneComponent?.key ?? standaloneComponent?.publicationEvidence?.componentKey
    ).toBe("comp_standalone");
    expect(standaloneComponent?.publicationEvidence?.componentKey).toBe(
      "comp_standalone"
    );
    expect(standaloneComponent?.publicationEvidence?.usableComponentKey).toBe(true);
    expect(result.value.loadingMetrics).toMatchObject({
      publicationEvidenceRetained: 2
    });
    expect(result.value.loadingMetrics?.hydrationMergeFallbacks).toBeGreaterThan(0);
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
      .mockResolvedValueOnce(createJsonResponse(200, createComponentsResponse()))
      .mockResolvedValueOnce(createJsonResponse(200, createComponentSetsResponse()))
      .mockResolvedValueOnce(createJsonResponse(200, createStylesResponse()))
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
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(8);
  });

  it("honors Retry-After and records scheduler rate-limit metrics", async () => {
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    let shouldRateLimit = true;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createComponentsResponse());
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, createComponentSetsResponse());
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, createStylesResponse());
      }

      if (url.includes("/nodes?ids=2%3A1") && shouldRateLimit) {
        shouldRateLimit = false;
        return new Response(JSON.stringify({ retry: true }), {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "1"
          }
        });
      }

      if (url.includes("/nodes?ids=2%3A1")) {
        return createJsonResponse(200, createNodesResponse(["2:1"]));
      }

      if (url.includes("/nodes?ids=2%3A20")) {
        return createJsonResponse(200, createNodesResponse(["2:20"]));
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

    expect(result.value.loadingMetrics).toMatchObject({
      rateLimitResponses: 1,
      retryCount: 1,
      cooldownMs: expect.any(Number),
      finalConcurrency: 1
    });
    expect(result.value.loadingMetrics.cooldownMs).toBeGreaterThanOrEqual(1000);
    expect(
      setTimeoutSpy.mock.calls.some((call) => Number(call[1]) >= 1000)
    ).toBe(true);
  });

  it("uses bounded backoff when Retry-After is absent", async () => {
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    let shouldRateLimit = true;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createComponentsResponse());
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, createComponentSetsResponse());
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, createStylesResponse());
      }

      if (url.includes("/nodes?ids=2%3A1") && shouldRateLimit) {
        shouldRateLimit = false;
        return createJsonResponse(429, { retry: true });
      }

      if (url.includes("/nodes?ids=2%3A1")) {
        return createJsonResponse(200, createNodesResponse(["2:1"]));
      }

      if (url.includes("/nodes?ids=2%3A20")) {
        return createJsonResponse(200, createNodesResponse(["2:20"]));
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

    expect(result.value.loadingMetrics.rateLimitResponses).toBe(1);
    expect(result.value.loadingMetrics.retryCount).toBe(1);
    expect(result.value.loadingMetrics.cooldownMs).toBeGreaterThanOrEqual(400);
    expect(
      setTimeoutSpy.mock.calls.some((call) => Number(call[1]) >= 400 && Number(call[1]) < 1000)
    ).toBe(true);
  });

  it("reuses component-set hydration and records deduplicated requests", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createComponentsResponse());
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, createComponentSetsResponse());
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, createStylesResponse());
      }

      if (url.includes("/nodes?ids=2%3A1")) {
        return createJsonResponse(200, createNodesResponse(["2:1"]));
      }

      if (url.includes("/nodes?ids=2%3A20")) {
        return createJsonResponse(200, createNodesResponse(["2:20"]));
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

    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes("/nodes?ids=2%3A1"))
    ).toHaveLength(1);
    expect(result.value.loadingMetrics).toMatchObject({
      detailRequestsPlanned: 2,
      detailRequestsDeduplicated: 1,
      componentSetsHydrated: 1
    });
  });

  it("keeps strong metadata-only candidates without hydrating details unnecessarily", async () => {
    const scopedResponse = {
      ...createScopedFileResponse(),
      components: {
        hero_button: {
          key: "hero_button",
          node_id: "9:1",
          name: "Button CTA Action",
          componentSetId: "9:10",
          containing_frame: {
            pageId: "1:1",
            pageName: "Core"
          }
        },
        decorative_icon: {
          key: "decorative_icon",
          node_id: "9:2",
          name: "Decorative Illustration",
          containing_frame: {
            pageId: "1:1",
            pageName: "Core"
          }
        }
      },
      componentSets: {
        set_button: {
          key: "set_button",
          node_id: "9:10",
          name: "Button",
          containing_frame: {
            pageId: "1:1",
            pageName: "Core"
          }
        }
      }
    };
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, {
          meta: {
            components: scopedResponse.components
          }
        });
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, {
          meta: {
            component_sets: scopedResponse.componentSets
          }
        });
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, {
          meta: {
            styles: {}
          }
        });
      }

      if (url.endsWith("/variables/local")) {
        return createJsonResponse(200, {
          meta: {
            variableCollections: [],
            variables: []
          }
        });
      }

      if (url.includes("/nodes?")) {
        throw new Error("Strong metadata-only match should not hydrate details.");
      }

      return createJsonResponse(200, scopedResponse);
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 0
    });

    const result = await client.getSourceBundle("AbC123xyz", {
      demandProfile: {
        roles: [
          {
            role: "BUTTON",
            count: 1,
            labels: ["CTA action"],
            interactionHints: ["button"]
          }
        ],
        requiredFamilies: ["BUTTON"],
        optionalFamilies: [],
        repeatedPatterns: ["cta"]
      }
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("/nodes?"))
    ).toBe(false);
    expect(result.value.loadingMetrics).toMatchObject({
      metadataOnlyMatches: 1,
      semanticRolesResolvedWithoutHydration: 1,
      detailRequestsPlanned: 0,
      detailRequestsStarted: 0
    });
    expect(JSON.stringify(result.value.document)).toContain("METADATA_ONLY_CANDIDATE");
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
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createComponentsResponse());
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, createComponentSetsResponse());
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(200, createStylesResponse());
      }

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
      expect.objectContaining({
        stage: "variables",
        retryable: true,
        message: "Figma rate limit exceeded.",
        endpoint: "VARIABLES",
        code: "FIGMA_RATE_LIMITED",
        category: "RATE_LIMIT",
        httpStatus: 429,
        optional: true,
        pathCategory: "FILE_VARIABLES",
        required: false
      })
    ]);
  });

  it("falls back to shallow file metadata when published component indexes are empty", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, {
          error: false,
          status: 200,
          meta: {
            components: {}
          }
        });
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, {
          error: false,
          status: 200,
          meta: {
            component_sets: {}
          }
        });
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(400, { error: true });
      }

      if (url.endsWith("/variables/local")) {
        return createJsonResponse(403, { error: true });
      }

      if (url.includes("/nodes?")) {
        return createJsonResponse(200, createNodesResponse(["2:1"]));
      }

      return createJsonResponse(200, {
        ...createScopedFileResponse(),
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
          }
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
        }
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.com",
      accessToken: "top-secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 0
    });

    const result = await client.getSourceBundle("AbC123xyz", {
      demandProfile: {
        roles: [
          {
            role: "BUTTON",
            count: 1,
            labels: ["Save"],
            interactionHints: ["interactive"]
          }
        ],
        requiredFamilies: ["BUTTON"],
        optionalFamilies: [],
        repeatedPatterns: []
      }
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.loadingMetrics).toMatchObject({
      publishedComponents: 1,
      indexedComponents: 1,
      hydratedCandidates: 1,
      componentSetsHydrated: 1
    });
    expect(result.value.document.children?.[0]?.children?.[0]?.type).toBe("COMPONENT_SET");
  });

  it("keeps required component data usable when styles fail with HTTP 400", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/components")) {
        return createJsonResponse(200, createComponentsResponse());
      }

      if (url.endsWith("/component_sets")) {
        return createJsonResponse(200, createComponentSetsResponse());
      }

      if (url.endsWith("/styles")) {
        return createJsonResponse(400, { error: true });
      }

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

    expect(result.value.styles).toEqual([]);
    expect(result.value.partialFailures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          stage: "styles",
          endpoint: "STYLES",
          code: "FIGMA_BAD_REQUEST",
          category: "BAD_REQUEST",
          httpStatus: 400,
          optional: true,
          message: "Figma request was rejected as a bad request."
        })
      ])
    );
    expect(result.value.endpointResults).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          endpoint: "COMPONENTS",
          status: "SUCCESS",
          httpStatus: 200
        }),
        expect.objectContaining({
          endpoint: "COMPONENT_SETS",
          status: "SUCCESS",
          httpStatus: 200
        }),
        expect.objectContaining({
          endpoint: "STYLES",
          status: "WARNING",
          httpStatus: 400,
          error: expect.objectContaining({
            code: "FIGMA_BAD_REQUEST",
            category: "BAD_REQUEST",
            retryable: false
          })
        })
      ])
    );
    expect(JSON.stringify(result.value)).not.toContain("top-secret-token");
  });

  it.each([
    [403, "FIGMA_AUTHORIZATION_FAILED", "AUTHORIZATION", false],
    [429, "FIGMA_RATE_LIMITED", "RATE_LIMIT", true]
  ])(
    "keeps component matching data usable when styles fail with HTTP %i",
    async (status, code, category, retryable) => {
      const fetchMock = vi.fn(async (url: string) => {
        if (url.endsWith("/components")) {
          return createJsonResponse(200, createComponentsResponse());
        }

        if (url.endsWith("/component_sets")) {
          return createJsonResponse(200, createComponentSetsResponse());
        }

        if (url.endsWith("/styles")) {
          return createJsonResponse(status, { hidden: true });
        }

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

      expect(result.value.partialFailures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            stage: "styles",
            endpoint: "STYLES",
            code,
            category,
            httpStatus: status,
            optional: true,
            retryable
          })
        ])
      );
      expect(result.value.endpointResults).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            endpoint: "STYLES",
            status: "WARNING",
            httpStatus: status,
            error: expect.objectContaining({
              code,
              category,
              retryable
            })
          })
        ])
      );
    }
  );

  it.each([
    [401, "FIGMA_AUTHENTICATION_FAILED", "AUTHENTICATION", false],
    [403, "FIGMA_AUTHORIZATION_FAILED", "AUTHORIZATION", false],
    [404, "FIGMA_RESOURCE_NOT_FOUND", "NOT_FOUND", false],
    [429, "FIGMA_RATE_LIMITED", "RATE_LIMIT", true]
  ])(
    "classifies component endpoint failures safely for HTTP %i",
    async (status, code, category, retryable) => {
      const fetchMock = vi.fn(async (url: string) => {
        if (url.endsWith("/components")) {
          return createJsonResponse(status, { hidden: true });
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

      expect(result.ok).toBe(false);
      if (result.ok) {
        return;
      }

      expect(result.error.code).toBe(code);
      expect(result.error.retryable).toBe(retryable);
      expect(result.error.details).toMatchObject({
        httpStatus: status
      });
      expect(JSON.stringify(result.error.toJSON())).not.toContain("top-secret-token");
      expect(JSON.stringify(result.error.toJSON())).not.toContain("X-Figma-Token");
      if (status === 401 || status === 403) {
        expect(result.error.message).toContain("Figma");
      }
      expect(category).toBeTruthy();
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
