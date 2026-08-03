import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../apps/web/src/lib/analysis-dashboard", () => ({
  getFixtureGenerationDashboardSnapshot: vi.fn(),
  getRealGenerationDashboardSnapshot: vi.fn(),
  prepareRealModeExecution: vi.fn()
}));

describe("generation routes", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns fixture generation snapshots over POST", async () => {
    const { POST } = await import("../apps/web/src/app/api/generation/fixture/route");
    const { getFixtureGenerationDashboardSnapshot } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );

    vi.mocked(getFixtureGenerationDashboardSnapshot).mockResolvedValue({
      runId: "analysis_fixture",
      status: "REVIEW_REQUIRED",
      projectId: "project_fixture",
      productId: "product_fixture",
      productionUrl: "https://fixture.example.com",
      stageStatuses: [],
      exports: [],
      generatedDesignSummary: {
        status: "COMPLETED_WITH_WARNINGS",
        generatorVersion: "1.0.0",
        generatedAt: "2026-08-03T10:00:00.000Z",
        dryRun: true,
        totalOperations: 10,
        completedOperations: 10,
        failedOperations: 0,
        skippedOperations: 0,
        createdNodeCount: 8,
        linkedInstanceCount: 3,
        placeholderCount: 1,
        diagnostics: []
      },
      generatedDesignOperationResults: [],
      summary: {
        capturedElements: 6,
        classifiedElements: 6,
        reviewItems: 2,
        blockingIssues: 0,
        exactMatchRate: 0,
        structuralMatchRate: 0.16,
        designSystemGapCount: 5,
        durationMs: 345
      }
    });

    const response = await POST(
      new Request("http://localhost/api/generation/fixture", {
        method: "POST",
        body: JSON.stringify({ dryRun: true })
      })
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.generatedDesignSummary.status).toBe("COMPLETED_WITH_WARNINGS");
  });

  it("blocks real generation when preflight is not ready", async () => {
    const { POST } = await import("../apps/web/src/app/api/generation/real/route");
    const { prepareRealModeExecution } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );

    vi.mocked(prepareRealModeExecution).mockResolvedValue({
      input: {
        projectId: "project_real",
        productId: "product_real",
        productionUrl: "https://example.com",
        figmaFileKey: "fixturefigma",
        viewportWidth: 1440,
        viewportHeight: 900,
        captureWaitStrategy: "domcontentloaded",
        captureTimeoutMs: 45000,
        captureFixedDelayMs: 2000
      },
      preflight: {
        ready: false,
        checks: [
          {
            name: "Destination file access",
            status: "fail",
            detail: "Destination is blocked."
          }
        ],
        resolvedInput: {
          projectId: "project_real",
          productId: "product_real",
          productionUrl: "https://example.com",
          figmaFileKey: "fixturefigma",
          viewportWidth: 1440,
          viewportHeight: 900,
          captureWaitStrategy: "domcontentloaded",
          captureTimeoutMs: 45000,
          captureFixedDelayMs: 2000,
          authenticationReferenceConfigured: false
        }
      }
    });

    const response = await POST(
      new Request("http://localhost/api/generation/real", {
        method: "POST",
        body: JSON.stringify({})
      })
    );
    const body = await response.json();

    expect(response.status).toBe(412);
    expect(body.error).toBe("Real-mode preflight failed.");
  });
});
