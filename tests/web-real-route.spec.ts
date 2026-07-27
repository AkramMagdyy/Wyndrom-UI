import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DashboardSnapshot,
  RealAnalysisInput,
  RealModeExecutionPreparation
} from "../apps/web/src/lib/analysis-dashboard";

vi.mock("../apps/web/src/lib/analysis-dashboard", () => ({
  getRealDashboardSnapshot: vi.fn(),
  prepareRealModeExecution: vi.fn()
}));

const createSnapshot = (input: RealAnalysisInput): DashboardSnapshot => ({
  runId: "analysis_real_route",
  status: "COMPLETED",
  projectId: input.projectId,
  productId: input.productId,
  productionUrl: input.productionUrl,
  stageStatuses: [],
  exports: [],
  summary: {
    capturedElements: 24,
    classifiedElements: 24,
    reviewItems: 0,
    blockingIssues: 0,
    exactMatchRate: 0.8,
    structuralMatchRate: 0.9,
    designSystemGapCount: 1,
    durationMs: 1200
  }
});

describe("real analysis route", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prevents run creation when blocking preflight checks fail", async () => {
    const { GET } = await import("../apps/web/src/app/api/analysis/real/route");
    const { getRealDashboardSnapshot, prepareRealModeExecution } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );
    const input: RealAnalysisInput = {
      projectId: "project_prod_dashboard",
      productId: "product_prod_dashboard",
      productionUrl: "https://example.com/dashboard",
      figmaFileKey: "FileKey123",
      viewportWidth: 1440,
      viewportHeight: 900,
      captureWaitStrategy: "domcontentloaded",
      captureTimeoutMs: 45000,
      captureFixedDelayMs: 2000
    };
    const preparation: RealModeExecutionPreparation = {
      input,
      preflight: {
        ready: false,
        checks: [
          {
            name: "Production URL reachability",
            status: "fail",
            detail: "The configured production URL could not be reached."
          }
        ],
        resolvedInput: {
          projectId: input.projectId,
          productId: input.productId,
          productionUrl: input.productionUrl,
          figmaFileKey: input.figmaFileKey,
          viewportWidth: input.viewportWidth,
          viewportHeight: input.viewportHeight,
          authenticationReferenceConfigured: false
        }
      }
    };

    vi.mocked(prepareRealModeExecution).mockResolvedValue(preparation);

    const response = await GET(new Request("http://localhost:3000/api/analysis/real"));
    const body = await response.json();

    expect(response.status).toBe(412);
    expect(body).toEqual({
      error: "Real-mode preflight failed.",
      checks: preparation.preflight.checks
    });
    expect(getRealDashboardSnapshot).not.toHaveBeenCalled();
  });

  it("starts a real analysis run with the exact validated configuration", async () => {
    const { GET } = await import("../apps/web/src/app/api/analysis/real/route");
    const { getRealDashboardSnapshot, prepareRealModeExecution } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );
    const input: RealAnalysisInput = {
      projectId: "project_prod_dashboard",
      productId: "product_prod_dashboard",
      productionUrl: "https://example.com/dashboard",
      figmaFileKey: "FileKey123",
      viewportWidth: 1600,
      viewportHeight: 900,
      captureWaitStrategy: "domcontentloaded",
      captureTimeoutMs: 45000,
      captureFixedDelayMs: 2000
    };
    const preparation: RealModeExecutionPreparation = {
      input,
      preflight: {
        ready: true,
        checks: [],
        resolvedInput: {
          projectId: input.projectId,
          productId: input.productId,
          productionUrl: input.productionUrl,
          figmaFileKey: input.figmaFileKey,
          viewportWidth: input.viewportWidth,
          viewportHeight: input.viewportHeight,
          authenticationReferenceConfigured: false
        }
      }
    };
    const snapshot = createSnapshot(input);

    vi.mocked(prepareRealModeExecution).mockResolvedValue(preparation);
    vi.mocked(getRealDashboardSnapshot).mockResolvedValue(snapshot);

    const response = await GET(new Request("http://localhost:3000/api/analysis/real"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(prepareRealModeExecution).toHaveBeenCalledWith({});
    expect(getRealDashboardSnapshot).toHaveBeenCalledWith({
      projectId: "project_prod_dashboard",
      productId: "product_prod_dashboard",
      productionUrl: "https://example.com/dashboard",
      figmaFileKey: "FileKey123",
      viewportWidth: 1600,
      viewportHeight: 900,
      captureWaitStrategy: "domcontentloaded",
      captureTimeoutMs: 45000,
      captureFixedDelayMs: 2000
    });
    expect(body.projectId).toBe("project_prod_dashboard");
    expect(body.productId).toBe("product_prod_dashboard");
    expect(body.productionUrl).toBe("https://example.com/dashboard");
    expect(body.productionUrl).not.toBe("http://127.0.0.1:4017");
    expect(body.projectId).not.toBe("project_localhostweb");
    expect(body.productId).not.toBe("product_localhostweb");
  });

  it("does not expose authentication references when execution fails", async () => {
    const { GET } = await import("../apps/web/src/app/api/analysis/real/route");
    const { getRealDashboardSnapshot, prepareRealModeExecution } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );
    const input: RealAnalysisInput = {
      projectId: "project_prod_dashboard",
      productId: "product_prod_dashboard",
      productionUrl: "https://example.com/dashboard",
      figmaFileKey: "FileKey123",
      viewportWidth: 1440,
      viewportHeight: 900,
      captureWaitStrategy: "domcontentloaded",
      captureTimeoutMs: 45000,
      captureFixedDelayMs: 2000,
      authenticationReferenceId: "vault://auth/reference"
    };
    const preparation: RealModeExecutionPreparation = {
      input,
      preflight: {
        ready: true,
        checks: [],
        resolvedInput: {
          projectId: input.projectId,
          productId: input.productId,
          productionUrl: input.productionUrl,
          figmaFileKey: input.figmaFileKey,
          viewportWidth: input.viewportWidth,
          viewportHeight: input.viewportHeight,
          authenticationReferenceConfigured: true
        }
      }
    };

    vi.mocked(prepareRealModeExecution).mockResolvedValue(preparation);
    vi.mocked(getRealDashboardSnapshot).mockRejectedValue(
      new Error("Real analysis failed.")
    );

    const response = await GET(new Request("http://localhost:3000/api/analysis/real"));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({
      error: "Real analysis failed."
    });
    expect(JSON.stringify(body)).not.toContain("vault://auth/reference");
    expect(JSON.stringify(body)).not.toContain("FileKey123");
  });
});
