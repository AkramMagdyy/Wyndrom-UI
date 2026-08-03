import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  filterReconstructionManifestNodes,
  getReconstructionManifestNodes,
  getReconstructionManifestSummary,
  getSelectedReconstructionManifestNode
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

const createConfig = () =>
  parseConfig({
    NODE_ENV: "test",
    ANALYSIS_OUTPUT_DIRECTORY: ".artifacts/test-analysis",
    ANALYSIS_ENABLE_JSON_EXPORT: "true",
    ANALYSIS_ENABLE_MARKDOWN_EXPORT: "true",
    ANALYSIS_ALLOW_REAL_MODE: "false"
  });

const getFixtureSnapshot = async (): Promise<DashboardSnapshot> => {
  const config = createConfig();
  const workspace = createFixtureAnalysisWorkspace(config);
  const request = createFixtureAnalysisRunRequest(config);
  const created = await workspace.createRun(request);

  if (!created.ok) {
    throw created.error;
  }

  const result = await workspace.run(created.value.id);

  if (!result.ok) {
    throw result.error;
  }

  return projectDashboardSnapshot(result.value);
};

const renderWorkspace = async (
  props: React.ComponentProps<typeof AnalysisWorkspace>
) => renderToStaticMarkup(React.createElement(AnalysisWorkspace, props));

describe("reconstruction manifest explorer", () => {
  it("returns fixture manifest nodes with aligned summary totals", async () => {
    const snapshot = await getFixtureSnapshot();
    const summary = getReconstructionManifestSummary(snapshot);
    const nodes = getReconstructionManifestNodes(snapshot);

    expect(summary).not.toBeNull();
    expect(nodes.length).toBeGreaterThan(0);
    expect(summary?.totalManifestNodes).toBe(nodes.length);
  });

  it("keeps manifest rows safe, bounded, and secret-free", async () => {
    const snapshot = await getFixtureSnapshot();
    const nodes = getReconstructionManifestNodes(snapshot);
    const serialized = JSON.stringify({
      summary: snapshot.reconstructionManifestSummary,
      nodes
    });

    expect(
      nodes.every((item) => {
        return (
          item.name.length <= 100 &&
          item.searchableText.length <= 320 &&
          item.sourceStructureNodeIds.length <= 12 &&
          item.sourceResolutionIds.length <= 12
        );
      })
    ).toBe(true);
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("password");
  });

  it("filters manifest nodes by search query and creation strategy", async () => {
    const snapshot = await getFixtureSnapshot();
    const nodes = getReconstructionManifestNodes(snapshot);
    const summary = getReconstructionManifestSummary(snapshot);
    const target =
      nodes.find((item) => item.creationStrategy === "CREATE_LINKED_COMPONENT_INSTANCE") ??
      nodes[0];
    const filtered = filterReconstructionManifestNodes(nodes, summary, {
      searchQuery: target?.name.slice(0, 4) ?? "",
      status: "all",
      creationStrategy:
        (target?.creationStrategy.toLowerCase() as
          | "create_linked_component_instance"
          | "create_primitive"
          | "create_text_node"
          | "create_image_node"
          | "create_placeholder"
          | "skip_covered_by_parent"
          | "blocked") ?? "all",
      blockingOnly: false
    });

    expect(target).toBeTruthy();
    expect(filtered.some((item) => item.id === target?.id)).toBe(true);
  });

  it("selects a manifest node safely", async () => {
    const snapshot = await getFixtureSnapshot();
    const nodes = getReconstructionManifestNodes(snapshot);
    const selected = getSelectedReconstructionManifestNode(nodes, nodes[0]?.id ?? null);

    expect(selected).not.toBeNull();
    expect(selected?.id).toBe(nodes[0]?.id);
  });

  it("renders the manifest tab with summary, filters, and details", async () => {
    const snapshot = await getFixtureSnapshot();
    const selectedId = snapshot.reconstructionManifestNodes?.[0]?.id ?? null;
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "reconstruction-manifest",
      initialSelectedReconstructionManifestNodeId: selectedId
    });

    expect(markup).toContain("Reconstruction Manifest");
    expect(markup).toContain("Planner version");
    expect(markup).toContain("Search reconstruction manifest nodes");
    expect(markup).toContain("Filter reconstruction manifest by status");
    expect(markup).toContain("Filter reconstruction manifest by creation strategy");
    expect(markup).toContain("Reconstruction manifest node details");
  });

  it("keeps older runs backward compatible when manifest details are missing", async () => {
    const snapshot = await getFixtureSnapshot();
    const legacySnapshot = { ...snapshot };
    delete legacySnapshot.reconstructionManifestSummary;
    delete legacySnapshot.reconstructionManifestNodes;

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: legacySnapshot,
      initialSelectedTab: "reconstruction-manifest"
    });

    expect(markup).toContain("Reconstruction Manifest details are not available yet.");
  });

  it("renders the NOT_CONFIGURED compatibility state safely", async () => {
    const snapshot = await getFixtureSnapshot();
    const notConfiguredSnapshot: DashboardSnapshot = {
      ...snapshot,
      reconstructionManifestSummary: {
        status: "NOT_CONFIGURED",
        plannerVersion: "1.0.0",
        destinationReadiness: "UNVERIFIED",
        generationAllowed: false,
        proposedPageName: "Wyndrom Generated",
        proposedSectionName: "Destination unavailable",
        proposedRootFrameName: "Destination unavailable / Desktop",
        totalManifestNodes: 0,
        totalOperations: 0,
        linkedComponentInstances: 0,
        primitiveNodes: 0,
        standaloneTextNodes: 0,
        imageNodes: 0,
        unresolvedPlaceholders: 0,
        reviewRequiredNodes: 0,
        blockingNodes: 0,
        uniqueComponentKeys: 0,
        truncated: false,
        warnings: []
      },
      reconstructionManifestNodes: []
    };

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: notConfiguredSnapshot,
      initialSelectedTab: "reconstruction-manifest"
    });

    expect(markup).toContain("Reconstruction Manifest not configured.");
    expect(markup).toContain("destination-backed manifest plan");
  });
});
