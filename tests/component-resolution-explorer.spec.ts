import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  filterComponentResolutionResults,
  getComponentResolutionResults,
  getSelectedComponentResolutionResult
} from "../apps/web/src/lib/analysis-interface.ts";
import AnalysisWorkspace from "../apps/web/src/app/analysis/analysis-workspace.tsx";
import type { DashboardSnapshot } from "../apps/web/src/lib/analysis-dashboard.ts";
import { projectDashboardSnapshot } from "../apps/web/src/lib/analysis-dashboard.ts";
import {
  createFixtureAnalysisRunRequest,
  createFixtureAnalysisWorkspace
} from "../packages/analysis-workspace/src/index.js";
import { parseConfig } from "@wyndrom/shared-types";

vi.mock("server-only", () => ({}));

const getFixtureSnapshot = async (): Promise<DashboardSnapshot> => {
  const workspace = createFixtureAnalysisWorkspace(
    parseConfig({
      NODE_ENV: "test",
      ANALYSIS_OUTPUT_DIRECTORY: ".artifacts/test-analysis",
      ANALYSIS_ENABLE_JSON_EXPORT: "true",
      ANALYSIS_ENABLE_MARKDOWN_EXPORT: "true",
      ANALYSIS_ALLOW_REAL_MODE: "false"
    })
  );
  const request = createFixtureAnalysisRunRequest(
    parseConfig({
      NODE_ENV: "test",
      ANALYSIS_OUTPUT_DIRECTORY: ".artifacts/test-analysis",
      ANALYSIS_ENABLE_JSON_EXPORT: "true",
      ANALYSIS_ENABLE_MARKDOWN_EXPORT: "true",
      ANALYSIS_ALLOW_REAL_MODE: "false"
    })
  );
  const created = await workspace.createRun(request);
  if (!created.ok) {
    throw new Error(created.error.message);
  }
  const result = await workspace.run(created.value.id);
  if (!result.ok) {
    throw new Error(result.error.message);
  }

  return projectDashboardSnapshot(result.value);
};

const renderWorkspace = async (
  props: React.ComponentProps<typeof AnalysisWorkspace>
) => renderToStaticMarkup(React.createElement(AnalysisWorkspace, props));

describe("component resolution explorer", () => {
  it("returns fixture component resolution results with summary metrics", async () => {
    const snapshot = await getFixtureSnapshot();
    const resolutions = getComponentResolutionResults(snapshot);

    expect(resolutions.length).toBeGreaterThan(0);
    expect(snapshot.componentResolutionSummary?.eligibleStructureNodes).toBeGreaterThan(0);
    expect(
      (snapshot.componentResolutionSummary?.resolved ?? 0) +
        (snapshot.componentResolutionSummary?.reviewRequired ?? 0) +
        (snapshot.componentResolutionSummary?.unresolved ?? 0)
    ).toBe(snapshot.componentResolutionSummary?.eligibleStructureNodes);
  });

  it("filters component resolution results by search, status, and eligibility", async () => {
    const snapshot = await getFixtureSnapshot();
    const resolutions = getComponentResolutionResults(snapshot);
    const target = resolutions.find(
      (item) =>
        typeof item.selectedComponentName === "string" &&
        item.selectedComponentName.length > 3
    );

    const filtered = filterComponentResolutionResults(resolutions, {
      searchQuery: target?.selectedComponentName?.slice(0, 4) ?? "",
      status: target?.status.toLowerCase() as
        | "resolved"
        | "review_required"
        | "unresolved"
        | "not_applicable",
      publication: (target?.publicationStatus?.toLowerCase() ?? "unknown") as
        | "published"
        | "local_only"
        | "unknown",
      structureKind: target?.structureKind ?? "all",
      componentFamily: target?.selectedComponentName ?? "all",
      crossFileEligibleOnly: target?.crossFileEligible ?? false
    });

    expect(target).toBeTruthy();
    expect(filtered.some((item) => item.id === target?.id)).toBe(true);
  });

  it("renders the component resolution tab and selected details", async () => {
    const snapshot = await getFixtureSnapshot();
    const selected = getSelectedComponentResolutionResult(
      snapshot.componentResolutionResults ?? [],
      snapshot.componentResolutionResults?.[0]?.id ?? null
    );
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "component-resolution",
      initialSelectedComponentResolutionId: selected?.id ?? null
    });

    expect(markup).toContain("Component Resolution");
    expect(markup).toContain("Cross-file eligible");
    expect(markup).toContain("Component resolution details");
  });

  it("keeps component resolution fields bounded and backward-compatible", async () => {
    const snapshot = await getFixtureSnapshot();
    const serialized = JSON.stringify(snapshot.componentResolutionResults);
    const legacySnapshot = {
      ...snapshot
    };
    delete legacySnapshot.componentResolutionResults;
    delete legacySnapshot.componentResolutionSummary;

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: legacySnapshot,
      initialSelectedTab: "component-resolution"
    });

    expect(
      snapshot.componentResolutionResults?.every((item) => {
        return (
          item.structureName.length <= 100 &&
          item.evidenceSummary.length <= 5 &&
          item.alternativeComponents.length <= 5
        );
      })
    ).toBe(true);
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
    expect(serialized).not.toContain("token");
    expect(markup).toContain("Component Resolution details are not available yet.");
  });
});
