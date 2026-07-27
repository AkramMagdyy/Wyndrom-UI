import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

describe("/analysis page", () => {
  it("renders successfully with the workspace shell", async () => {
    const { default: AnalysisPage } = await import("../apps/web/src/app/analysis/page");

    const markup = renderToStaticMarkup(AnalysisPage());

    expect(markup).toContain("Analysis Workspace");
    expect(markup).toContain("Wyndrom UI");
  });

  it("selects fixture mode by default and marks real mode as Beta", async () => {
    const { default: AnalysisPage } = await import("../apps/web/src/app/analysis/page");

    const markup = renderToStaticMarkup(AnalysisPage());

    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain(">Fixture<");
    expect(markup).toContain(">Beta<");
  });

  it("keeps raw JSON hidden by default and avoids raw-route navigation links", async () => {
    const { default: AnalysisPage } = await import("../apps/web/src/app/analysis/page");

    const markup = renderToStaticMarkup(AnalysisPage());

    expect(markup).not.toContain("<pre>");
    expect(markup).not.toContain("/api/analysis/fixture");
    expect(markup).toContain("No analysis has been run yet.");
  });
});
