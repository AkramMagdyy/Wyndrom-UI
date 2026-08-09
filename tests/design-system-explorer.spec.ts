import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  filterDesignSystemComponents,
  filterDesignSystemComponentSets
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

const renderWorkspace = async (props: AnalysisWorkspaceProps) =>
  renderToStaticMarkup(React.createElement(AnalysisWorkspace, props));

describe("design system explorer", () => {
  it("returns a Design System discovery artifact in fixture mode", async () => {
    const snapshot = await getFixtureSnapshot();

    expect(snapshot.designSystem).toBeDefined();
    expect(snapshot.designSystem?.summary.totalComponents).toBeGreaterThan(0);
    expect(snapshot.designSystem?.summary.totalComponentSets).toBeGreaterThan(0);
    expect(snapshot.designSystem?.source.fileName).toContain("Design System");
  });

  it("keeps match readiness usable when optional styles metadata is unavailable", async () => {
    const snapshot = await getFixtureSnapshot();

    expect(snapshot.designSystemMatchReadiness).toBeDefined();
    expect(snapshot.designSystemMatchReadiness?.eligibleComponents).toBeGreaterThan(0);
    expect(snapshot.designSystemMatchReadiness?.message).toContain(
      "Some optional Design System style metadata could not be loaded."
    );
    expect(
      snapshot.designSystemMatchReadiness?.warnings.some(
        (item) => item.code === "FIGMA_CATALOG_OPTIONAL_DATA_UNAVAILABLE"
      )
    ).toBe(true);
  });

  it("filters discovered components by published variant-backed text properties", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterDesignSystemComponents(
      snapshot.designSystem?.components ?? [],
      {
        searchQuery: "button",
        itemType: "all",
        publication: "published",
        hasVariantsOnly: true,
        hasTextPropertiesOnly: false,
        hasNestedInstancesOnly: false
      }
    );

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((component) => component.publicationStatus === "PUBLISHED")).toBe(
      true
    );
  });

  it("filters component sets by variants and excludes components", async () => {
    const snapshot = await getFixtureSnapshot();
    const filtered = filterDesignSystemComponentSets(
      snapshot.designSystem?.componentSets ?? [],
      {
        searchQuery: "",
        itemType: "component_set",
        publication: "all",
        hasVariantsOnly: true,
        hasTextPropertiesOnly: false,
        hasNestedInstancesOnly: false
      }
    );

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((componentSet) => componentSet.variantAxes.length > 0)).toBe(true);
  });

  it("renders the Design System tab with summary and inspector content", async () => {
    const snapshot = await getFixtureSnapshot();
    const markup = await renderWorkspace({
      initialSnapshot: snapshot,
      initialSelectedTab: "design-system"
    });

    expect(markup).toContain("Design System");
    expect(markup).toContain("Discovery summary");
    expect(markup).toContain("Component inspector");
    expect(markup).toContain("Cross-file instance readiness");
  });
});
