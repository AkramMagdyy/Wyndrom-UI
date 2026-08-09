import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ANALYSIS_STAGE_ORDER,
  AnalysisRequestManager,
  buildRealModeRequestPath,
  canRunAnalysis,
  filterDesignSystemComponents,
  formatPercentage,
  getResultHeadline,
  getStageViewModels,
  getSummaryMetricValue
} from "../apps/web/src/lib/analysis-interface";
import type { DashboardSnapshot, RealModePreflightReport } from "../apps/web/src/lib/analysis-dashboard";

const createSnapshot = (
  overrides: Partial<DashboardSnapshot> = {}
): DashboardSnapshot => ({
  runId: "analysis_fixture",
  status: "COMPLETED",
  projectId: "project_fixture",
  productId: "product_fixture",
  productionUrl: "https://example.com",
  stageStatuses: [
    { stage: "INPUT_VALIDATION", status: "COMPLETED", attempts: 1 },
    { stage: "PRODUCTION_CAPTURE", status: "COMPLETED", attempts: 1 },
    { stage: "PAGE_STRUCTURE_UNDERSTANDING", status: "COMPLETED", attempts: 1 },
    { stage: "DESIGN_SYSTEM_DISCOVERY", status: "COMPLETED", attempts: 1 },
    { stage: "COMPONENT_INSTANCE_RESOLUTION", status: "PARTIALLY_COMPLETED", attempts: 1 },
    { stage: "DESTINATION_FIGMA_READINESS", status: "COMPLETED", attempts: 1 },
    { stage: "RECONSTRUCTION_MANIFEST", status: "PARTIALLY_COMPLETED", attempts: 1 },
    { stage: "UI_NORMALIZATION", status: "PARTIALLY_COMPLETED", attempts: 2 },
    { stage: "UI_CLASSIFICATION", status: "FAILED", attempts: 1 }
  ],
  exports: [],
  summary: {
    capturedElements: 24,
    classifiedElements: 18,
    reviewItems: 2,
    blockingIssues: 1,
    exactMatchRate: 0.8,
    structuralMatchRate: 0.9,
    designSystemGapCount: 3,
    durationMs: 4200
  },
  ...overrides
});

const createPreflight = (
  overrides: Partial<RealModePreflightReport> = {}
): RealModePreflightReport => ({
  ready: true,
  checks: [
    {
      name: "Figma source access",
      status: "pass",
      detail: "HTTP 200"
    }
  ],
  resolvedInput: {
    projectId: "project_real",
    productId: "product_real",
    productionUrl: "https://example.com",
    figmaFileKey: "FileKey123",
    viewportWidth: 1440,
    viewportHeight: 900,
    captureWaitStrategy: "domcontentloaded",
    captureTimeoutMs: 45000,
    captureFixedDelayMs: 2000,
    authenticationReferenceConfigured: false
  },
  ...overrides
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("analysis interface helpers", () => {
  it("renders pending stages when no run has started", () => {
    const stages = getStageViewModels({
      mode: "fixture",
      elapsedMs: 0,
      snapshot: null,
      running: false
    });

    expect(stages).toHaveLength(ANALYSIS_STAGE_ORDER.length);
    expect(stages.every((stage) => stage.status === "PENDING")).toBe(true);
  });

  it("renders confirmed stage statuses correctly", () => {
    const stages = getStageViewModels({
      mode: "fixture",
      elapsedMs: 0,
      snapshot: createSnapshot(),
      running: false
    });

    expect(stages.find((stage) => stage.stage === "INPUT_VALIDATION")?.status).toBe(
      "COMPLETED"
    );
    expect(
      stages.find((stage) => stage.stage === "COMPONENT_INSTANCE_RESOLUTION")?.status
    ).toBe("PARTIALLY_COMPLETED");
    expect(stages.find((stage) => stage.stage === "RECONSTRUCTION_MANIFEST")?.status).toBe(
      "PARTIALLY_COMPLETED"
    );
    expect(stages.find((stage) => stage.stage === "UI_CLASSIFICATION")?.status).toBe(
      "FAILED"
    );
  });

  it("marks partial completion clearly in the result headline", () => {
    const headline = getResultHeadline(
      createSnapshot({
        status: "PARTIALLY_COMPLETED"
      }),
      null
    );

    expect(headline.tone).toBe("warning");
    expect(headline.title).toContain("follow-up required");
  });

  it("formats summary metrics safely", () => {
    expect(formatPercentage(0)).toBe("—");
    expect(getSummaryMetricValue(undefined)).toBe("—");
    expect(getSummaryMetricValue(12)).toBe("12");
  });

  it("filters discovered Design System components safely", () => {
    const filtered = filterDesignSystemComponents(
      [
        {
          id: "design_system_component_button",
          nodeId: "2:1",
          componentKeyAvailable: true,
          componentKey: "button-key",
          name: "Button/Primary",
          publicationStatus: "PUBLISHED",
          variantProperties: {
            State: "Default"
          },
          propertyDefinitions: [
            {
              name: "Label",
              type: "TEXT",
              options: []
            }
          ],
          textSlots: [],
          nestedInstances: [],
          variableReferences: [],
          styleReferences: [],
          warnings: [],
          searchableText: "button primary state default"
        },
        {
          id: "design_system_component_card",
          nodeId: "2:2",
          componentKeyAvailable: false,
          name: "Card",
          publicationStatus: "LOCAL_ONLY",
          variantProperties: {},
          propertyDefinitions: [],
          textSlots: [],
          nestedInstances: [
            {
              nodeId: "2:2:1",
              name: "Button instance"
            }
          ],
          variableReferences: [],
          styleReferences: [],
          warnings: [],
          searchableText: "card button instance"
        }
      ],
      {
        searchQuery: "button",
        itemType: "all",
        publication: "published",
        hasVariantsOnly: true,
        hasTextPropertiesOnly: true,
        hasNestedInstancesOnly: false
      }
    );

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.name).toBe("Button/Primary");
  });

  it("allows fixture mode by default and disables the run button during active requests", () => {
    expect(
      canRunAnalysis({
        mode: "fixture",
        isRunning: false,
        preflight: null
      })
    ).toBe(true);

    expect(
      canRunAnalysis({
        mode: "fixture",
        isRunning: true,
        preflight: null
      })
    ).toBe(false);
  });

  it("requires successful preflight before enabling real execution", () => {
    expect(
      canRunAnalysis({
        mode: "real",
        isRunning: false,
        preflight: null
      })
    ).toBe(false);

    expect(
      canRunAnalysis({
        mode: "real",
        isRunning: false,
        preflight: createPreflight({ ready: false })
      })
    ).toBe(false);

    expect(
      canRunAnalysis({
        mode: "real",
        isRunning: false,
        preflight: createPreflight({
          ready: true,
          checks: [
            {
              name: "Authentication reference",
              status: "warning",
              detail: "Optional for this test."
            }
          ]
        })
      })
    ).toBe(true);
  });

  it("builds real-mode request paths with runtime overrides when provided", () => {
    const path = buildRealModeRequestPath("/api/analysis/preflight", {
      productionUrl: "https://app.example.com/dashboard?tab=settings",
      figmaFileKey: "AbC123xyz987654"
    });

    expect(path).toContain("/api/analysis/preflight?productionUrl=");
    expect(path).toContain("figmaFileKey=AbC123xyz987654");
  });
});

describe("AnalysisRequestManager", () => {
  it("calls the fixture endpoint and returns parsed results", async () => {
    const fetchMock = vi.fn(async (_input: string | URL | Request) =>
      new Response(JSON.stringify(createSnapshot()), {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      })
    );
    const manager = new AnalysisRequestManager(fetchMock as typeof fetch);

    const result = await manager.run({
      mode: "fixture",
      timeoutMs: 1000
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/analysis/fixture",
      expect.objectContaining({
        method: "GET"
      })
    );
    expect(result.ok).toBe(true);
    expect(manager.isRunning()).toBe(false);
    if (!result.ok) {
      return;
    }

    expect(result.snapshot.summary.capturedElements).toBe(24);
    expect(result.snapshot.stageStatuses[0]?.status).toBe("COMPLETED");
  });

  it("passes runtime overrides to the real analysis endpoint", async () => {
    const fetchMock = vi.fn(async (_input: string | URL | Request) =>
      new Response(JSON.stringify(createSnapshot()), {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      })
    );
    const manager = new AnalysisRequestManager(fetchMock as typeof fetch);

    const result = await manager.run({
      mode: "real",
      timeoutMs: 1000,
      runtimeOverrides: {
        productionUrl: "https://app.example.com/dashboard?tab=settings",
        figmaFileKey: "AbC123xyz987654"
      }
    });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/analysis/real?productionUrl=");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "figmaFileKey=AbC123xyz987654"
    );
    expect(fetchMock.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        method: "GET"
      })
    );
  });

  it("includes the analysis run id when starting a real generation session", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          snapshot: createSnapshot({
            runId: "analysis_real"
          }),
          job: {
            jobId: "job_fixture123",
            runId: "analysis_real",
            status: "PENDING_PAIRING",
            createdAt: "2026-08-03T10:00:00.000Z",
            expiresAt: "2026-08-03T10:10:00.000Z",
            bridgeOrigin: "http://localhost",
            pairingCode: "ABCD1234",
            pairingExpiresAt: "2026-08-03T10:10:00.000Z",
            connectedToPlugin: false,
            diagnostics: []
          }
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json"
          }
        }
      )
    );
    const manager = new AnalysisRequestManager(fetchMock as typeof fetch);

    const result = await manager.startRealGenerationJob({
      timeoutMs: 1000,
      runtimeOverrides: {
        productionUrl: "https://app.example.com/dashboard?tab=settings",
        figmaFileKey: "AbC123xyz987654"
      },
      analysisRunId: "analysis_real"
    });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/generation/jobs?productionUrl=");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "figmaFileKey=AbC123xyz987654"
    );
    expect(fetchMock.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          dryRun: false,
          analysisRunId: "analysis_real"
        })
      })
    );
  });

  it("works with browser-compatible timer invocation and does not get stuck after success", async () => {
    const browserTimers = {
      currentId: 0,
      ids: new Set<number>(),
      setTimeout(this: { currentId: number; ids: Set<number> }, callback: () => void) {
        this.currentId += 1;
        const id = this.currentId;
        this.ids.add(id);
        void callback;
        return id;
      },
      clearTimeout(this: { ids: Set<number> }, id: number) {
        if (this !== browserTimers) {
          throw new TypeError("Illegal invocation");
        }
        this.ids.delete(id);
      }
    };
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(createSnapshot()), {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      })
    );
    const manager = new AnalysisRequestManager(
      fetchMock as typeof fetch,
      (callback, _delay) => browserTimers.setTimeout(callback),
      (timeoutId) => browserTimers.clearTimeout(timeoutId as number)
    );

    const result = await manager.run({
      mode: "fixture",
      timeoutMs: 1000
    });

    expect(result.ok).toBe(true);
    expect(manager.isRunning()).toBe(false);
    expect(browserTimers.ids.size).toBe(0);
  });

  it("prevents duplicate requests while one is already active", async () => {
    const fetchMock = vi.fn(
      (_input: string | URL | Request, init?: globalThis.RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );
    const manager = new AnalysisRequestManager(fetchMock as typeof fetch);

    const firstRun = manager.run({
      mode: "fixture",
      timeoutMs: 1000
    });
    const secondRun = await manager.run({
      mode: "fixture",
      timeoutMs: 1000
    });

    expect(manager.isRunning()).toBe(true);
    expect(secondRun.ok).toBe(false);
    if (secondRun.ok) {
      return;
    }

    expect(secondRun.error.title).toBe("Analysis already running.");
    manager.cancel();
    await firstRun;
    expect(manager.isRunning()).toBe(false);
  });

  it("cancels the active browser request", async () => {
    const fetchMock = vi.fn(
      (_input: string | URL | Request, init?: globalThis.RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );
    const manager = new AnalysisRequestManager(fetchMock as typeof fetch);
    const runPromise = manager.run({
      mode: "real",
      timeoutMs: 5000
    });

    expect(manager.cancel()).toBe(true);

    const result = await runPromise;
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.title).toBe("Analysis request cancelled.");
    expect(manager.isRunning()).toBe(false);
  });

  it("shows a safe empty-response error state", async () => {
    const fetchMock = vi.fn(async () =>
      new Response("", {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      })
    );
    const manager = new AnalysisRequestManager(fetchMock as typeof fetch);

    const result = await manager.run({
      mode: "real",
      timeoutMs: 1000
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.message).toContain("connection ended before a complete response was received");
    expect(manager.isRunning()).toBe(false);
  });

  it("handles invalid JSON safely and clears the running state", async () => {
    const fetchMock = vi.fn(async () =>
      new Response("{not-json", {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      })
    );
    const manager = new AnalysisRequestManager(fetchMock as typeof fetch);

    const result = await manager.run({
      mode: "fixture",
      timeoutMs: 1000
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.title).toBe("Analysis response was invalid.");
    expect(manager.isRunning()).toBe(false);
  });

  it("clears the running state and returns a safe error when fetch throws unexpectedly", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Illegal invocation");
    });
    const manager = new AnalysisRequestManager(fetchMock as typeof fetch);

    const result = await manager.run({
      mode: "fixture",
      timeoutMs: 1000
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.title).toBe("Analysis request failed.");
    expect(manager.isRunning()).toBe(false);
  });
});
