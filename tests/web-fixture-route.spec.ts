import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../apps/web/src/lib/analysis-dashboard", () => ({
  getFixtureDashboardSnapshot: vi.fn()
}));

describe("fixture analysis route", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns valid JSON for fixture analysis snapshots", async () => {
    const { GET, runtime } = await import("../apps/web/src/app/api/analysis/fixture/route");
    const { getFixtureDashboardSnapshot } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );

    vi.mocked(getFixtureDashboardSnapshot).mockResolvedValue({
      runId: "analysis_fixture",
      status: "REVIEW_REQUIRED",
      projectId: "project_fixture",
      productId: "product_fixture",
      productionUrl: "https://fixture.example.com",
      stageStatuses: [
        {
          stage: "INPUT_VALIDATION",
          status: "COMPLETED",
          attempts: 1
        }
      ],
      exports: [],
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

    const response = await GET();
    const body = await response.json();

    expect(runtime).toBe("nodejs");
    expect(response.status).toBe(200);
    expect(body.runId).toBe("analysis_fixture");
    expect(body.summary.capturedElements).toBe(6);
  });

  it("returns a safe 500 payload when fixture analysis fails", async () => {
    const { GET } = await import("../apps/web/src/app/api/analysis/fixture/route");
    const { getFixtureDashboardSnapshot } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );

    vi.mocked(getFixtureDashboardSnapshot).mockRejectedValue(
      new Error("Fixture analysis failed.")
    );

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({
      error: "Fixture analysis failed."
    });
  });
});
