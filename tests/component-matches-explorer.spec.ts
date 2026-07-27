import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  filterComponentMatchResults,
  getCapturedUiElementById,
  getComponentMatchForCapturedElement,
  getComponentMatchForClassification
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

describe("component matches explorer", () => {
  it("returns six fixture component match records and keeps summary metrics consistent", async () => {
    const snapshot = await getFixtureSnapshot();
    const structuralMatches = (snapshot.componentMatchResults ?? []).filter(
      (match) => match.matchType === "STRUCTURAL"
    );
    const exactMatches = (snapshot.componentMatchResults ?? []).filter(
      (match) => match.matchType === "EXACT"
    );
    const gapLinks = (snapshot.componentMatchResults ?? []).filter(
      (match) => typeof match.designSystemGapId === "string"
    );
    const reviewRequired = (snapshot.componentMatchResults ?? []).filter(
      (match) => match.reviewRequired
    );

    expect(snapshot.componentMatchResults).toHaveLength(6);
    expect(snapshot.componentMatchResults?.length).toBe(
      snapshot.summary.classifiedElements
    );
    expect(structuralMatches).toHaveLength(1);
    expect(exactMatches).toHaveLength(0);
    expect(gapLinks).toHaveLength(snapshot.summary.designSystemGapCount);
    expect(reviewRequired).toHaveLength(snapshot.summary.reviewItems);
  });

  it("ensures each match links to a valid captured element and classification", async () => {
    const snapshot = await getFixtureSnapshot();
    const capturedIds = new Set(
      (snapshot.capturedUiElements ?? []).map((element) => element.id)
    );
    const classificationIds = new Set(
      (snapshot.classifiedUiElements ?? []).map((classification) => classification.id)
    );

    expect(
      snapshot.componentMatchResults?.every(
        (match) =>
          capturedIds.has(match.capturedElementId) &&
          classificationIds.has(match.classificationId)
      )
    ).toBe(true);
  });

  it("keeps component match fields bounded, sanitized, and free of secrets", async () => {
    const snapshot = await getFixtureSnapshot();
    const serialized = JSON.stringify(snapshot.componentMatchResults);

    expect(
      snapshot.componentMatchResults?.every((match) => {
        const reasoningLength = match.reasoningSummary?.length ?? 0;
        const componentNameLength = match.suggestedComponentName?.length ?? 0;
        const setNameLength = match.suggestedComponentSetName?.length ?? 0;

        return (
          reasoningLength <= 140 &&
          componentNameLength <= 80 &&
          setNameLength <= 80 &&
          match.matchedProperties.length <= 4 &&
          match.mismatchedProperties.length <= 4 &&
          match.alternativeComponents.length <= 3
        );
      })
    ).toBe(true);
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("password");
    expect(serialized).not.toContain("https://api.figma.com");
  });

  it("filters component match results by search query", async () => {
    const snapshot = await getFixtureSnapshot();
    const targetMatch = snapshot.componentMatchResults?.find(
      (match) =>
        typeof match.suggestedComponentName === "string" &&
        match.suggestedComponentName.length > 4
    );
    const searchQuery = targetMatch?.suggestedComponentName?.slice(0, 5) ?? "";
    const filtered = filterComponentMatchResults(
      snapshot.componentMatchResults ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      {
        searchQuery,
        matchType: "all",
        confidence: "all",
        reviewRequiredOnly: false,
        hasSuggestionOnly: false
      }
    );

    expect(searchQuery).not.toBe("");
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.some((match) => match.id === targetMatch?.id)).toBe(true);
  });

  it("filters component match results by match type", async () => {
    const snapshot = await getFixtureSnapshot();
    const targetType = snapshot.componentMatchResults?.find(
      (match) => match.matchType !== "NO_MATCH"
    )?.matchType;
    const filtered = filterComponentMatchResults(
      snapshot.componentMatchResults ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      {
        searchQuery: "",
        matchType: targetType?.toLowerCase() as
          | "exact"
          | "structural"
          | "partial"
          | "near"
          | "no_match",
        confidence: "all",
        reviewRequiredOnly: false,
        hasSuggestionOnly: false
      }
    );

    expect(targetType).toBeTruthy();
    expect(filtered.every((match) => match.matchType === targetType)).toBe(true);
  });

  it("filters component match results by confidence label", async () => {
    const snapshot = await getFixtureSnapshot();
    const modified = (snapshot.componentMatchResults ?? []).map((match, index) =>
      index === 0
        ? {
            ...match,
            confidenceLabel: "Low" as const,
            confidence: 0.34
          }
        : {
            ...match,
            confidenceLabel: "High" as const,
            confidence: 0.93
          }
    );
    const filtered = filterComponentMatchResults(
      modified,
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      {
        searchQuery: "",
        matchType: "all",
        confidence: "low",
        reviewRequiredOnly: false,
        hasSuggestionOnly: false
      }
    );

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.confidenceLabel).toBe("Low");
  });

  it("filters component match results by review-required state", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterComponentMatchResults(
      snapshot.componentMatchResults ?? [],
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      {
        searchQuery: "",
        matchType: "all",
        confidence: "all",
        reviewRequiredOnly: true,
        hasSuggestionOnly: false
      }
    );

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((match) => match.reviewRequired)).toBe(true);
  });

  it("filters component match results by suggestion availability", async () => {
    const snapshot = await getFixtureSnapshot();
    const modified = (snapshot.componentMatchResults ?? []).map((match, index) =>
      index === 0
        ? {
            ...match,
            suggestedComponentId: undefined,
            suggestedComponentName: undefined,
            suggestedComponentSetName: undefined
          }
        : match
    );
    const filtered = filterComponentMatchResults(
      modified,
      snapshot.capturedUiElements ?? [],
      snapshot.classifiedUiElements ?? [],
      {
        searchQuery: "",
        matchType: "all",
        confidence: "all",
        reviewRequiredOnly: false,
        hasSuggestionOnly: true
      }
    );
    const expectedSuggestedCount = modified.filter(
      (match) => typeof match.suggestedComponentName === "string"
    ).length;

    expect(filtered).toHaveLength(expectedSuggestedCount);
    expect(
      filtered.every((match) => typeof match.suggestedComponentName === "string")
    ).toBe(true);
  });

  it("renders component match results in the workspace", async () => {
    const snapshot = await getFixtureSnapshot();
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "component-matches"
    });

    expect(markup).toContain("Component Matches");
    expect(markup).toContain("Total matches: 6");
    expect(markup).toContain("Search component matches");
    expect(markup).toContain("Component match details");
  });

  it("shows selected match details, safe properties, and read-only actions", async () => {
    const snapshot = await getFixtureSnapshot();
    const selectedMatch = snapshot.componentMatchResults?.find(
      (match) =>
        match.mismatchedProperties.length > 0 &&
        match.alternativeComponents.length > 0 &&
        typeof match.designSystemGapId === "string"
    );
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "component-matches",
      initialSelectedComponentMatchId: selectedMatch?.id
    });

    expect(selectedMatch).toBeTruthy();
    expect(markup).toContain("Matched properties");
    expect(markup).toContain("Mismatched properties");
    expect(markup).toContain("Alternative components");
    expect(markup).toContain("Recommended action");
    expect(markup).toContain("View captured element");
    expect(markup).toContain("View classification");
    expect(markup).toContain("View Design System gap");
    expect(markup).toContain(selectedMatch?.id ?? "");
  });

  it("supports safe cross-link lookup from captured UI to component matches", async () => {
    const snapshot = await getFixtureSnapshot();
    const firstCapturedElement = snapshot.capturedUiElements?.[0];
    const componentMatch = getComponentMatchForCapturedElement(
      snapshot.componentMatchResults ?? [],
      firstCapturedElement?.id ?? null
    );
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "captured-ui",
      initialSelectedCapturedUiElementId: firstCapturedElement?.id
    });

    expect(componentMatch?.capturedElementId).toBe(firstCapturedElement?.id);
    expect(markup).toContain("View component match");
  });

  it("supports safe cross-link lookup from classification to component matches", async () => {
    const snapshot = await getFixtureSnapshot();
    const firstClassification = snapshot.classifiedUiElements?.[0];
    const componentMatch = getComponentMatchForClassification(
      snapshot.componentMatchResults ?? [],
      firstClassification?.id ?? null
    );
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "classification",
      initialSelectedClassificationId: firstClassification?.id
    });

    expect(componentMatch?.classificationId).toBe(firstClassification?.id);
    expect(markup).toContain("View component match");
  });

  it("keeps linked captured evidence resolvable from a selected component match", async () => {
    const snapshot = await getFixtureSnapshot();
    const firstMatch = snapshot.componentMatchResults?.[0];
    const capturedElement = getCapturedUiElementById(
      snapshot.capturedUiElements ?? [],
      firstMatch?.capturedElementId ?? null
    );

    expect(firstMatch).toBeTruthy();
    expect(capturedElement?.id).toBe(firstMatch?.capturedElementId);
  });

  it("shows a clear empty state for older responses without match details", async () => {
    const snapshot = await getFixtureSnapshot();
    const legacySnapshot: DashboardSnapshot = {
      ...snapshot
    };
    delete legacySnapshot.componentMatchResults;

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: legacySnapshot,
      initialSelectedTab: "component-matches"
    });

    expect(markup).toContain(
      "Detailed component matches are not available yet."
    );
  });
});
