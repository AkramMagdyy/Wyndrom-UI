import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  filterDesignSystemGapItems,
  getCapturedUiElementById,
  getSelectedClassifiedUiElement,
  getSelectedComponentMatchResult,
  getSelectedReviewQueueItem
} from "../apps/web/src/lib/analysis-interface.ts";
import AnalysisWorkspace from "../apps/web/src/app/analysis/analysis-workspace.tsx";
import type { DashboardSnapshot } from "../apps/web/src/lib/analysis-dashboard.ts";

vi.mock("server-only", () => ({}));

const getFixtureSnapshot = async (): Promise<DashboardSnapshot> => {
  const { getFixtureDashboardSnapshot } = await import(
    "../apps/web/src/lib/analysis-dashboard.ts"
  );

  return getFixtureDashboardSnapshot();
};

type AnalysisWorkspaceProps = React.ComponentProps<typeof AnalysisWorkspace>;

const renderWorkspace = async (
  props: AnalysisWorkspaceProps
) => renderToStaticMarkup(React.createElement(AnalysisWorkspace, props));

describe("design system gaps explorer", () => {
  it("returns exactly five fixture gap records and matches the summary count", async () => {
    const snapshot = await getFixtureSnapshot();

    expect(snapshot.designSystemGapItems).toHaveLength(5);
    expect(snapshot.designSystemGapItems?.length).toBe(
      snapshot.summary.designSystemGapCount
    );
  });

  it("keeps each gap linked to valid captured, classification, component match, and review records", async () => {
    const snapshot = await getFixtureSnapshot();
    const capturedIds = new Set(
      (snapshot.capturedUiElements ?? []).map((element) => element.id)
    );
    const classificationIds = new Set(
      (snapshot.classifiedUiElements ?? []).map((item) => item.id)
    );
    const componentMatchIds = new Set(
      (snapshot.componentMatchResults ?? []).map((item) => item.id)
    );
    const reviewIds = new Set((snapshot.reviewQueueItems ?? []).map((item) => item.id));

    expect(
      snapshot.designSystemGapItems?.every(
        (item) =>
          capturedIds.has(item.capturedElementId) &&
          classificationIds.has(item.classificationId) &&
          componentMatchIds.has(item.componentMatchId) &&
          (!item.reviewItemId || reviewIds.has(item.reviewItemId))
      )
    ).toBe(true);
  });

  it("keeps detailed gap fields safe, bounded, and free of secrets", async () => {
    const snapshot = await getFixtureSnapshot();
    const serialized = JSON.stringify(snapshot.designSystemGapItems);

    expect(
      snapshot.designSystemGapItems?.every((item) => {
        return (
          item.title.length <= 140 &&
          item.description.length <= 140 &&
          item.impactSummary.length <= 140 &&
          item.recommendedAction.length <= 140 &&
          item.evidenceSummary.length <= 3 &&
          item.affectedProperties.length <= 4
        );
      })
    ).toBe(true);
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("password");
    expect(serialized).not.toContain("https://api.figma.com");
  });

  it("filters gap results by search query", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterDesignSystemGapItems(
      snapshot.designSystemGapItems ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      snapshot.reviewQueueItems ?? [],
      {
        searchQuery: "compose existing",
        gapType: "all",
        severity: "all",
        priority: "all",
        status: "all",
        legacyOnly: false,
        hasCandidateOnly: false
      }
    );

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.compositionSuggestion).toBe("Compose existing components");
  });

  it("filters gap results by gap type", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterDesignSystemGapItems(
      snapshot.designSystemGapItems ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      snapshot.reviewQueueItems ?? [],
      {
        searchQuery: "",
        gapType: "missing_component",
        severity: "all",
        priority: "all",
        status: "all",
        legacyOnly: false,
        hasCandidateOnly: false
      }
    );

    expect(filtered).toHaveLength(2);
    expect(filtered.every((item) => item.gapType === "Missing component")).toBe(true);
  });

  it("filters gap results by severity", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterDesignSystemGapItems(
      snapshot.designSystemGapItems ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      snapshot.reviewQueueItems ?? [],
      {
        searchQuery: "",
        gapType: "all",
        severity: "medium",
        priority: "all",
        status: "all",
        legacyOnly: false,
        hasCandidateOnly: false
      }
    );

    expect(filtered).toHaveLength(5);
    expect(filtered.every((item) => item.severity === "Medium")).toBe(true);
  });

  it("filters gap results by priority", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterDesignSystemGapItems(
      snapshot.designSystemGapItems ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      snapshot.reviewQueueItems ?? [],
      {
        searchQuery: "",
        gapType: "all",
        severity: "all",
        priority: "high",
        status: "all",
        legacyOnly: false,
        hasCandidateOnly: false
      }
    );

    expect(filtered).toHaveLength(2);
    expect(filtered.every((item) => item.priority === "High")).toBe(true);
  });

  it("filters gap results by status", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterDesignSystemGapItems(
      snapshot.designSystemGapItems ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      snapshot.reviewQueueItems ?? [],
      {
        searchQuery: "",
        gapType: "all",
        severity: "all",
        priority: "all",
        status: "open",
        legacyOnly: false,
        hasCandidateOnly: false
      }
    );

    expect(filtered).toHaveLength(5);
    expect(filtered.every((item) => item.gapStatus === "Open")).toBe(true);
  });

  it("filters gap results by legacy-only state", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterDesignSystemGapItems(
      snapshot.designSystemGapItems ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      snapshot.reviewQueueItems ?? [],
      {
        searchQuery: "",
        gapType: "all",
        severity: "all",
        priority: "all",
        status: "all",
        legacyOnly: true,
        hasCandidateOnly: false
      }
    );

    expect(filtered).toHaveLength(0);
  });

  it("filters gap results by candidate availability", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterDesignSystemGapItems(
      snapshot.designSystemGapItems ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      snapshot.reviewQueueItems ?? [],
      {
        searchQuery: "",
        gapType: "all",
        severity: "all",
        priority: "all",
        status: "all",
        legacyOnly: false,
        hasCandidateOnly: true
      }
    );

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((item) => typeof item.candidateComponentName === "string")).toBe(
      true
    );
  });

  it("renders design system gap results in the workspace", async () => {
    const snapshot = await getFixtureSnapshot();
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "design-system-gaps"
    });

    expect(markup).toContain("Design System Gaps");
    expect(markup).toContain("Total gaps: 5");
    expect(markup).toContain("Search design system gaps");
    expect(markup).toContain("Design System gap details");
  });

  it("shows selected gap details, safe candidate fields, composition suggestions, and affected properties", async () => {
    const snapshot = await getFixtureSnapshot();
    const selectedGap = snapshot.designSystemGapItems?.find(
      (item) =>
        item.candidateComponentName &&
        (item.candidateVariantName || item.compositionSuggestion) &&
        item.affectedProperties.length > 0
    );
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "design-system-gaps",
      initialSelectedDesignSystemGapId: selectedGap?.id
    });

    expect(selectedGap).toBeTruthy();
    expect(markup).toContain("Candidate component name");
    expect(markup).toContain("Candidate variant name");
    expect(markup).toContain("Composition suggestion");
    expect(markup).toContain("Affected properties");
    expect(markup).toContain(selectedGap?.id ?? "");
  });

  it("renders readable gap labels instead of raw enums", async () => {
    const snapshot = await getFixtureSnapshot();
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "design-system-gaps"
    });

    expect(markup).toContain("Missing component");
    expect(markup).toContain("Missing property");
    expect(markup).not.toContain("MISSING_COMPONENT");
    expect(markup).not.toContain("MISSING_PROPERTY");
  });

  it("shows cross-tab navigation actions from the selected gap", async () => {
    const snapshot = await getFixtureSnapshot();
    const selectedGap = snapshot.designSystemGapItems?.find(
      (item) => item.reviewItemId && item.componentMatchId
    );
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "design-system-gaps",
      initialSelectedDesignSystemGapId: selectedGap?.id
    });

    expect(markup).toContain("View captured element");
    expect(markup).toContain("View classification");
    expect(markup).toContain("View component match");
    expect(markup).toContain("View review item");
  });

  it("keeps gap-linked captured, classification, component match, and review records resolvable", async () => {
    const snapshot = await getFixtureSnapshot();
    const firstGap = snapshot.designSystemGapItems?.[0];
    const capturedElement = getCapturedUiElementById(
      snapshot.capturedUiElements ?? [],
      firstGap?.capturedElementId ?? null
    );
    const classification = getSelectedClassifiedUiElement(
      snapshot.classifiedUiElements ?? [],
      firstGap?.classificationId ?? null
    );
    const componentMatch = getSelectedComponentMatchResult(
      snapshot.componentMatchResults ?? [],
      firstGap?.componentMatchId ?? null
    );
    const reviewItem = getSelectedReviewQueueItem(
      snapshot.reviewQueueItems ?? [],
      firstGap?.reviewItemId ?? null
    );

    expect(capturedElement?.id).toBe(firstGap?.capturedElementId);
    expect(classification?.id).toBe(firstGap?.classificationId);
    expect(componentMatch?.id).toBe(firstGap?.componentMatchId);
    expect(reviewItem?.id).toBe(firstGap?.reviewItemId);
  });

  it("shows the new gap links from captured UI, classification, component matches, and review queue", async () => {
    const snapshot = await getFixtureSnapshot();
    const capturedMarkup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "captured-ui",
      initialSelectedCapturedUiElementId: snapshot.designSystemGapItems?.[0]?.capturedElementId
    });
    const classificationMarkup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "classification",
      initialSelectedClassificationId: snapshot.designSystemGapItems?.[0]?.classificationId
    });
    const componentMatchMarkup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "component-matches",
      initialSelectedComponentMatchId: snapshot.designSystemGapItems?.[0]?.componentMatchId
    });
    const reviewMarkup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "review-queue",
      initialSelectedReviewQueueItemId: snapshot.designSystemGapItems?.[0]?.reviewItemId
    });

    expect(capturedMarkup).toContain("View Design System gap");
    expect(classificationMarkup).toContain("View Design System gap");
    expect(componentMatchMarkup).toContain("View Design System gap");
    expect(reviewMarkup).toContain("View Design System gap");
  });

  it("shows a clear empty state when filters hide every gap", async () => {
    const snapshot = await getFixtureSnapshot();
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "design-system-gaps",
      initialDesignSystemGapSearchQuery: "no matching design gap"
    });

    expect(markup).toContain(
      "No Design System gaps match the current filters."
    );
  });

  it("keeps the backward-compatible empty state for older responses without gap details", async () => {
    const snapshot = await getFixtureSnapshot();
    const legacySnapshot: DashboardSnapshot = {
      ...snapshot
    };
    delete legacySnapshot.designSystemGapItems;

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: legacySnapshot,
      initialSelectedTab: "design-system-gaps"
    });

    expect(markup).toContain("Detailed gap records are not available yet.");
  });
});
