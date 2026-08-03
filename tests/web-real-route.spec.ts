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
  stageStatuses: [
    {
      stage: "PRODUCTION_CAPTURE",
      status: "FAILED",
      attempts: 1,
      failure: {
        code: "BROWSER_LAUNCH_FAILED",
        category: "browser-launch",
        safeMessage: "Production Capture could not start the browser.",
        safeCauseSummary:
          "No compatible Chromium executable was available for the current runtime.",
        retryable: true,
        environment: "vercel-serverless",
        adapter: "playwright-core"
      }
    }
  ],
  exports: [],
  blockingIssueItems: [
    {
      id: "production_capture-1",
      stage: "PRODUCTION_CAPTURE",
      code: "BROWSER_LAUNCH_FAILED",
      title: "Production Capture requires attention",
      safeMessage: "Production Capture could not start the browser.",
      recommendedAction:
        "Verify the serverless Chromium executable path and launch configuration for the deployed runtime.",
      retryable: true,
      severity: "high"
    }
  ],
  summary: {
    capturedElements: 0,
    classifiedElements: 0,
    reviewItems: 0,
    blockingIssues: 1,
    exactMatchRate: 0,
    structuralMatchRate: 0,
    designSystemGapCount: 0,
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

  it("forwards optional destination file inputs into real execution", async () => {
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
      captureFixedDelayMs: 2000,
      destinationLink: "https://www.figma.com/design/ZyX987654321/FleetOps-Generated",
      destinationFileKey: "ZyX987654321"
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
          captureWaitStrategy: input.captureWaitStrategy,
          captureTimeoutMs: input.captureTimeoutMs,
          captureFixedDelayMs: input.captureFixedDelayMs,
          authenticationReferenceConfigured: false
        }
      }
    };
    const snapshot = createSnapshot(input);

    vi.mocked(prepareRealModeExecution).mockResolvedValue(preparation);
    vi.mocked(getRealDashboardSnapshot).mockResolvedValue(snapshot);

    const response = await GET(
      new Request(
        "http://localhost:3000/api/analysis/real?destinationLink=https%3A%2F%2Fwww.figma.com%2Fdesign%2FZyX987654321%2FFleetOps-Generated&destinationFileKey=ZyX987654321"
      )
    );

    expect(response.status).toBe(200);
    expect(prepareRealModeExecution).toHaveBeenCalledWith({
      destinationLink: "https://www.figma.com/design/ZyX987654321/FleetOps-Generated",
      destinationFileKey: "ZyX987654321"
    });
    expect(getRealDashboardSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        destinationLink: "https://www.figma.com/design/ZyX987654321/FleetOps-Generated",
        destinationFileKey: "ZyX987654321"
      })
    );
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
      error: "Real analysis failed before a safe dashboard snapshot could be returned."
    });
    expect(JSON.stringify(body)).not.toContain("vault://auth/reference");
    expect(JSON.stringify(body)).not.toContain("FileKey123");
  });

  it("returns safe stage failure details and blocking issue items in the dashboard snapshot", async () => {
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
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(body.stageStatuses[0]?.failure).toMatchObject({
      code: "BROWSER_LAUNCH_FAILED",
      category: "browser-launch",
      environment: "vercel-serverless"
    });
    expect(body.blockingIssueItems).toHaveLength(1);
    expect(body.summary.blockingIssues).toBe(body.blockingIssueItems.length);
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
  });
});
