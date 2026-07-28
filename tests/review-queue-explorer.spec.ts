import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  filterReviewQueueItems,
  getCapturedUiElementById,
  getSelectedComponentMatchResult,
  getSelectedClassifiedUiElement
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

describe("review queue explorer", () => {
  it("returns exactly five linked fixture review items and matches the summary count", async () => {
    const snapshot = await getFixtureSnapshot();

    expect(snapshot.reviewQueueItems).toHaveLength(5);
    expect(snapshot.reviewQueueItems?.length).toBe(snapshot.summary.reviewItems);
    expect(
      snapshot.reviewQueueItems?.every(
        (item) => item.capturedElementId.length > 0 && item.classificationId.length > 0
      )
    ).toBe(true);
  });

  it("keeps review queue fields bounded and free of secrets", async () => {
    const snapshot = await getFixtureSnapshot();
    const serialized = JSON.stringify(snapshot.reviewQueueItems);

    expect(
      snapshot.reviewQueueItems?.every((item) => {
        return (
          item.reasonSummary.length <= 140 &&
          item.impactSummary.length <= 140 &&
          item.evidenceSummary.length <= 3 &&
          item.candidateComponents.length <= 3
        );
      })
    ).toBe(true);
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("password");
  });

  it("filters review queue items by search query", async () => {
    const snapshot = await getFixtureSnapshot();
    const target = snapshot.reviewQueueItems?.find(
      (item) => item.reasonSummary.includes("human confirmation")
    );
    const filtered = filterReviewQueueItems(
      snapshot.reviewQueueItems ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      {
        searchQuery: "human confirmation",
        priority: "all",
        status: "all",
        linkedGapOnly: false
      }
    );

    expect(target).toBeTruthy();
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.some((item) => item.id === target?.id)).toBe(true);
  });

  it("filters review queue items by priority", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterReviewQueueItems(
      snapshot.reviewQueueItems ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      {
        searchQuery: "",
        priority: "high",
        status: "all",
        linkedGapOnly: false
      }
    );

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((item) => item.priority === "High")).toBe(true);
  });

  it("filters review queue items by status", async () => {
    const snapshot = await getFixtureSnapshot();
    const modified = (snapshot.reviewQueueItems ?? []).map((item, index) =>
      index === 0 ? { ...item, status: "APPROVED" as const, statusLabel: "Approved" } : item
    );
    const filtered = filterReviewQueueItems(
      modified,
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      {
        searchQuery: "",
        priority: "all",
        status: "approved",
        linkedGapOnly: false
      }
    );

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.status).toBe("APPROVED");
  });

  it("filters review queue items by linked gap state", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterReviewQueueItems(
      snapshot.reviewQueueItems ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      snapshot.componentMatchResults ?? [],
      {
        searchQuery: "",
        priority: "all",
        status: "all",
        linkedGapOnly: true
      }
    );

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((item) => typeof item.designSystemGapId === "string")).toBe(
      true
    );
  });

  it("renders review queue results in the workspace", async () => {
    const snapshot = await getFixtureSnapshot();
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "review-queue"
    });

    expect(markup).toContain("Review Queue");
    expect(markup).toContain("Total review items: 5");
    expect(markup).toContain("Search review queue items");
    expect(markup).toContain("Review item details");
  });

  it("shows selected review details and requested navigation links", async () => {
    const snapshot = await getFixtureSnapshot();
    const selectedItem = snapshot.reviewQueueItems?.find(
      (item) => item.componentMatchId && item.designSystemGapId
    );
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "review-queue",
      initialSelectedReviewQueueItemId: selectedItem?.id
    });

    expect(selectedItem).toBeTruthy();
    expect(markup).toContain("Safe reason summary");
    expect(markup).toContain("Safe impact summary");
    expect(markup).toContain("Evidence summary");
    expect(markup).toContain("Candidate components");
    expect(markup).toContain("View captured element");
    expect(markup).toContain("View classification");
    expect(markup).toContain("View component match");
    expect(markup).toContain("View Design System gap");
  });

  it("keeps linked captured, classification, and component match records resolvable", async () => {
    const snapshot = await getFixtureSnapshot();
    const firstItem = snapshot.reviewQueueItems?.[0];
    const capturedElement = getCapturedUiElementById(
      snapshot.capturedUiElements ?? [],
      firstItem?.capturedElementId ?? null
    );
    const classification = getSelectedClassifiedUiElement(
      snapshot.classifiedUiElements ?? [],
      firstItem?.classificationId ?? null
    );
    const componentMatch = getSelectedComponentMatchResult(
      snapshot.componentMatchResults ?? [],
      firstItem?.componentMatchId ?? null
    );

    expect(firstItem).toBeTruthy();
    expect(capturedElement?.id).toBe(firstItem?.capturedElementId);
    expect(classification?.id).toBe(firstItem?.classificationId);
    if (firstItem?.componentMatchId) {
      expect(componentMatch?.id).toBe(firstItem.componentMatchId);
    }
  });

  it("shows a clear empty state when filters hide all review items", async () => {
    const snapshot = await getFixtureSnapshot();
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "review-queue",
      initialReviewQueueSearchQuery: "no matching review queue item"
    });

    expect(markup).toContain("No review items match the current filters.");
  });

  it("keeps the backward-compatible empty state for older responses without review queue details", async () => {
    const snapshot = await getFixtureSnapshot();
    const legacySnapshot: DashboardSnapshot = {
      ...snapshot
    };
    delete legacySnapshot.reviewQueueItems;

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: legacySnapshot,
      initialSelectedTab: "review-queue"
    });

    expect(markup).toContain(
      "Detailed review queue items are not available yet."
    );
  });
});
