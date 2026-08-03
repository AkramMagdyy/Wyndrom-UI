import { beforeEach, describe, expect, it, vi } from "vitest";

const redirectMock = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: redirectMock
}));

describe("/analysis compatibility redirect", () => {
  beforeEach(() => {
    redirectMock.mockReset();
  });

  it("redirects /analysis to /workspace", async () => {
    const { default: AnalysisPage } = await import("../apps/web/src/app/analysis/page");

    await AnalysisPage({});

    expect(redirectMock).toHaveBeenCalledWith("/workspace");
  });

  it("preserves supported query parameters when redirecting", async () => {
    const { default: AnalysisPage } = await import("../apps/web/src/app/analysis/page");

    await AnalysisPage({
      searchParams: Promise.resolve({
        action: "ANALYZE",
        source: "setup",
        jobId: "job_123"
      })
    });

    expect(redirectMock).toHaveBeenCalledWith(
      "/workspace?action=ANALYZE&source=setup&jobId=job_123"
    );
  });

  it("keeps the technical workspace available under /dev/analysis", async () => {
    const { default: DeveloperAnalysisPage } = await import(
      "../apps/web/src/app/dev/analysis/page"
    );
    const { renderToStaticMarkup } = await import("react-dom/server");

    const markup = renderToStaticMarkup(DeveloperAnalysisPage());

    expect(markup).toContain("Analysis Workspace");
    expect(markup).toContain("Wyndrom UI");
  });
});
