import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  filterCapturedUiElements,
  getCapturedUiElementTypeOptions
} from "../apps/web/src/lib/analysis-interface";
import AnalysisWorkspace from "../apps/web/src/app/analysis/analysis-workspace";
import type { DashboardSnapshot } from "../apps/web/src/lib/analysis-dashboard";

vi.mock("server-only", () => ({}));

const getFixtureSnapshot = async (): Promise<DashboardSnapshot> => {
  const { getFixtureDashboardSnapshot } = await import(
    "../apps/web/src/lib/analysis-dashboard"
  );

  return getFixtureDashboardSnapshot();
};

type AnalysisWorkspaceProps = React.ComponentProps<typeof AnalysisWorkspace>;

const renderWorkspace = async (
  props: AnalysisWorkspaceProps
) => renderToStaticMarkup(React.createElement(AnalysisWorkspace, props));

describe("captured UI explorer", () => {
  it("returns six detailed captured UI elements for fixture analysis and matches the summary count", async () => {
    const snapshot = await getFixtureSnapshot();

    expect(snapshot.capturedUiElements).toHaveLength(6);
    expect(snapshot.capturedUiElements?.length).toBe(
      snapshot.summary.capturedElements
    );
  });

  it("keeps captured UI fields bounded and redacted", async () => {
    const snapshot = await getFixtureSnapshot();
    const serialized = JSON.stringify(snapshot);

    expect(snapshot.capturedUiElements?.every((element) => {
      const previewLength = element.textPreview?.length ?? 0;
      const selectorLength = element.selector?.length ?? 0;

      return previewLength <= 80 && selectorLength <= 120;
    })).toBe(true);
    expect(serialized).not.toContain("user@example.com");
    expect(serialized).not.toContain("name@example.com");
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("password");
  });

  it("filters captured UI results by search query", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterCapturedUiElements(snapshot.capturedUiElements ?? [], {
      searchQuery: "save user",
      elementType: "",
      visibility: "all",
      interactiveOnly: false
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.tagName).toBe("button");
  });

  it("filters captured UI results by element type", async () => {
    const snapshot = await getFixtureSnapshot();
    const elementTypeOptions = getCapturedUiElementTypeOptions(
      snapshot.capturedUiElements ?? []
    );
    const inputType = elementTypeOptions.find((option) =>
      option.startsWith("input-")
    );

    expect(inputType).toBeTruthy();

    const filtered = filterCapturedUiElements(snapshot.capturedUiElements ?? [], {
      searchQuery: "",
      elementType: inputType ?? "",
      visibility: "all",
      interactiveOnly: false
    });

    expect(filtered.every((element) => element.elementType === inputType)).toBe(
      true
    );
  });

  it("filters captured UI results by visibility", async () => {
    const snapshot = await getFixtureSnapshot();
    const modifiedElements = (snapshot.capturedUiElements ?? []).map(
      (element, index) =>
        index === 0 ? { ...element, visible: false } : element
    );

    const filtered = filterCapturedUiElements(modifiedElements, {
      searchQuery: "",
      elementType: "",
      visibility: "hidden",
      interactiveOnly: false
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.visible).toBe(false);
  });

  it("filters captured UI results by interactive state", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterCapturedUiElements(snapshot.capturedUiElements ?? [], {
      searchQuery: "",
      elementType: "",
      visibility: "all",
      interactiveOnly: true
    });

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((element) => element.interactive)).toBe(true);
  });

  it("renders captured UI results in the workspace", async () => {
    const snapshot = await getFixtureSnapshot();
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "captured-ui"
    });

    expect(markup).toContain("Captured UI");
    expect(markup).toContain("Total results: 6");
    expect(markup).toContain("Search captured UI elements");
    expect(markup).toContain("Save user");
    expect(markup).toContain("Selected captured element details");
  });

  it("shows a clear empty state when filters produce no results", async () => {
    const snapshot = await getFixtureSnapshot();
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "captured-ui",
      initialCapturedUiSearchQuery: "no matching element"
    });

    expect(markup).toContain(
      "No captured elements match the current filters."
    );
  });

  it("shows selected element details", async () => {
    const snapshot = await getFixtureSnapshot();
    const selectedElement = snapshot.capturedUiElements?.find(
      (element) => element.tagName === "button"
    );
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "captured-ui",
      initialSelectedCapturedUiElementId: selectedElement?.id
    });

    expect(markup).toContain("Element details");
    expect(markup).toContain("Safe attribute summary");
    expect(markup).toContain(selectedElement?.id ?? "");
  });

  it("keeps the backward-compatible empty state for older responses without details", async () => {
    const snapshot = await getFixtureSnapshot();
    const legacySnapshot: DashboardSnapshot = {
      ...snapshot
    };
    delete legacySnapshot.capturedUiElements;

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: legacySnapshot,
      initialSelectedTab: "captured-ui"
    });

    expect(markup).toContain(
      "Detailed captured elements are not available yet."
    );
  });

  it("keeps other result tabs operational", async () => {
    const snapshot = await getFixtureSnapshot();
    const overviewMarkup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "overview"
    });
    const diagnosticsMarkup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "diagnostics"
    });

    expect(overviewMarkup).toContain("Run summary");
    expect(overviewMarkup).toContain("analysis_fixture");
    expect(diagnosticsMarkup).toContain("Run details");
    expect(diagnosticsMarkup).toContain(snapshot.productionUrl);
  });

  it("renders safe failed-stage diagnostics and blocking issues when available", async () => {
    const snapshot = await getFixtureSnapshot();
    const diagnosticSnapshot: DashboardSnapshot = {
      ...snapshot,
      status: "PARTIALLY_COMPLETED",
      stageStatuses: snapshot.stageStatuses.map((stage) =>
        stage.stage === "PRODUCTION_CAPTURE"
          ? {
              ...stage,
              status: "FAILED",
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
          : stage
      ),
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
        ...snapshot.summary,
        blockingIssues: 1
      }
    };

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: diagnosticSnapshot,
      initialSelectedTab: "diagnostics"
    });

    expect(markup).toContain("Blocking issues");
    expect(markup).toContain("Failed pipeline stages");
    expect(markup).toContain("BROWSER_LAUNCH_FAILED");
    expect(markup).toContain("Production Capture could not start the browser.");
    expect(markup).not.toContain("authorization");
    expect(markup).not.toContain("cookie");
  });
});
