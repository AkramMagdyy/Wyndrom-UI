import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RealModePreflightReport } from "../apps/web/src/lib/analysis-dashboard";

vi.mock("../apps/web/src/lib/analysis-dashboard", () => ({
  getRealModePreflightReport: vi.fn()
}));

const createPreflight = (): RealModePreflightReport => ({
  ready: true,
  checks: [],
  resolvedInput: {
    projectId: "project_real",
    productId: "product_real",
    productionUrl: "https://app.example.com/dashboard?tab=settings",
    figmaFileKey: "AbC123xyz987654",
    viewportWidth: 1440,
    viewportHeight: 900,
    captureWaitStrategy: "domcontentloaded",
    captureTimeoutMs: 45000,
    captureFixedDelayMs: 2000,
    authenticationReferenceConfigured: false
  }
});

describe("real preflight route", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("passes validated runtime Production URL and Figma file key overrides", async () => {
    const { GET } = await import("../apps/web/src/app/api/analysis/preflight/route");
    const { getRealModePreflightReport } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );

    vi.mocked(getRealModePreflightReport).mockResolvedValue(createPreflight());

    const response = await GET(
      new Request(
        "http://localhost:3000/api/analysis/preflight?productionUrl=https%3A%2F%2Fapp.example.com%2Fdashboard%3Ftab%3Dsettings&figmaFileKey=AbC123xyz987654"
      )
    );

    expect(response.status).toBe(200);
    expect(getRealModePreflightReport).toHaveBeenCalledWith({
      productionUrl: "https://app.example.com/dashboard?tab=settings",
      figmaFileKey: "AbC123xyz987654"
    });
  });

  it("forwards optional destination file overrides for readiness preflight", async () => {
    const { GET } = await import("../apps/web/src/app/api/analysis/preflight/route");
    const { getRealModePreflightReport } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );

    vi.mocked(getRealModePreflightReport).mockResolvedValue(createPreflight());

    const response = await GET(
      new Request(
        "http://localhost:3000/api/analysis/preflight?productionUrl=https%3A%2F%2Fapp.example.com%2Fdashboard&figmaFileKey=AbC123xyz987654&destinationLink=https%3A%2F%2Fwww.figma.com%2Fdesign%2FZyX987654321%2FFleetOps-Generated&destinationFileKey=ZyX987654321"
      )
    );

    expect(response.status).toBe(200);
    expect(getRealModePreflightReport).toHaveBeenCalledWith({
      productionUrl: "https://app.example.com/dashboard",
      figmaFileKey: "AbC123xyz987654",
      destinationLink: "https://www.figma.com/design/ZyX987654321/FleetOps-Generated",
      destinationFileKey: "ZyX987654321"
    });
  });
});
