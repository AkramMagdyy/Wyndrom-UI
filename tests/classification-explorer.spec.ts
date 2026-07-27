import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  filterClassifiedUiElements,
  getCapturedUiElementById,
  getClassificationForCapturedElement,
  getClassificationPrimaryTypeOptions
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

const renderWorkspace = async (props: AnalysisWorkspaceProps) =>
  renderToStaticMarkup(React.createElement(AnalysisWorkspace, props));

describe("classification explorer", () => {
  it("returns six classification records for fixture analysis and matches the summary count", async () => {
    const snapshot = await getFixtureSnapshot();

    expect(snapshot.classifiedUiElements).toHaveLength(6);
    expect(snapshot.classifiedUiElements?.length).toBe(
      snapshot.summary.classifiedElements
    );
  });

  it("ensures every classification references a valid captured element", async () => {
    const snapshot = await getFixtureSnapshot();
    const capturedIds = new Set(
      (snapshot.capturedUiElements ?? []).map((element) => element.id)
    );

    expect(
      snapshot.classifiedUiElements?.every((classification) =>
        capturedIds.has(classification.capturedElementId)
      )
    ).toBe(true);
  });

  it("keeps classification fields safe, bounded, and free of secrets", async () => {
    const snapshot = await getFixtureSnapshot();
    const serialized = JSON.stringify(snapshot.classifiedUiElements);

    expect(
      snapshot.classifiedUiElements?.every((classification) => {
        const reasoningLength = classification.reasoningSummary?.length ?? 0;

        return (
          reasoningLength <= 140 &&
          classification.evidence.length <= 3 &&
          classification.alternativeTypes.length <= 3
        );
      })
    ).toBe(true);
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("password");
  });

  it("filters classification results by search query", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterClassifiedUiElements(
      snapshot.classifiedUiElements ?? [],
      snapshot.capturedUiElements ?? [],
      {
        searchQuery: "save user",
        primaryType: "",
        confidence: "all",
        reviewRequiredOnly: false
      }
    );

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.primaryType).toBe("Button");
  });

  it("filters classification results by primary type", async () => {
    const snapshot = await getFixtureSnapshot();
    const primaryTypeOptions = getClassificationPrimaryTypeOptions(
      snapshot.classifiedUiElements ?? []
    );
    const targetType = primaryTypeOptions[0] ?? "";
    const filtered = filterClassifiedUiElements(
      snapshot.classifiedUiElements ?? [],
      snapshot.capturedUiElements ?? [],
      {
        searchQuery: "",
        primaryType: targetType,
        confidence: "all",
        reviewRequiredOnly: false
      }
    );

    expect(targetType).not.toBe("");
    expect(filtered.every((classification) => classification.primaryType === targetType)).toBe(
      true
    );
  });

  it("filters classification results by confidence", async () => {
    const snapshot = await getFixtureSnapshot();
    const modified = (snapshot.classifiedUiElements ?? []).map(
      (classification, index) =>
        index === 0
          ? {
              ...classification,
              confidenceLabel: "Low" as const,
              confidence: 0.41
            }
          : {
              ...classification,
              confidenceLabel: "High" as const,
              confidence: 0.91
            }
    );

    const filtered = filterClassifiedUiElements(
      modified,
      snapshot.capturedUiElements ?? [],
      {
        searchQuery: "",
        primaryType: "",
        confidence: "low",
        reviewRequiredOnly: false
      }
    );

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.confidenceLabel).toBe("Low");
  });

  it("filters classification results by review-required state", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterClassifiedUiElements(
      snapshot.classifiedUiElements ?? [],
      snapshot.capturedUiElements ?? [],
      {
        searchQuery: "",
        primaryType: "",
        confidence: "all",
        reviewRequiredOnly: true
      }
    );

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((classification) => classification.reviewRequired)).toBe(
      true
    );
  });

  it("renders classification results in the workspace", async () => {
    const snapshot = await getFixtureSnapshot();
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "classification"
    });

    expect(markup).toContain("Classification");
    expect(markup).toContain("Total classifications: 6");
    expect(markup).toContain("Search classification results");
    expect(markup).toContain("Classification details");
  });

  it("shows selected classification details and alternative candidate types", async () => {
    const snapshot = await getFixtureSnapshot();
    const selectedClassification = snapshot.classifiedUiElements?.find(
      (classification) => classification.alternativeTypes.length > 0
    );
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "classification",
      initialSelectedClassificationId: selectedClassification?.id
    });

    expect(selectedClassification).toBeTruthy();
    expect(markup).toContain("Alternative candidate types");
    expect(markup).toContain(selectedClassification?.id ?? "");
    expect(markup).toContain("View captured element");
  });

  it("supports safe cross-link lookup from classification to captured UI", async () => {
    const snapshot = await getFixtureSnapshot();
    const firstClassification = snapshot.classifiedUiElements?.[0];
    const capturedElement = getCapturedUiElementById(
      snapshot.capturedUiElements ?? [],
      firstClassification?.capturedElementId ?? null
    );

    expect(firstClassification).toBeTruthy();
    expect(capturedElement?.id).toBe(firstClassification?.capturedElementId);
  });

  it("supports safe cross-link lookup from captured UI to classification", async () => {
    const snapshot = await getFixtureSnapshot();
    const firstCapturedElement = snapshot.capturedUiElements?.[0];
    const classification = getClassificationForCapturedElement(
      snapshot.classifiedUiElements ?? [],
      firstCapturedElement?.id ?? null
    );
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "captured-ui",
      initialSelectedCapturedUiElementId: firstCapturedElement?.id
    });

    expect(classification?.capturedElementId).toBe(firstCapturedElement?.id);
    expect(markup).toContain("View classification");
  });

  it("keeps the backward-compatible empty state for older responses without classification details", async () => {
    const snapshot = await getFixtureSnapshot();
    const legacySnapshot: DashboardSnapshot = {
      ...snapshot
    };
    delete legacySnapshot.classifiedUiElements;

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: legacySnapshot,
      initialSelectedTab: "classification"
    });

    expect(markup).toContain(
      "Detailed classification records are not available yet."
    );
  });
});
