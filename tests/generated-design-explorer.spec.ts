import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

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

const getGeneratedFixtureSnapshot = async (): Promise<DashboardSnapshot> => {
  const config = createConfig();
  const workspace = createFixtureAnalysisWorkspace(config);
  const request = createFixtureAnalysisRunRequest(config);
  const created = await workspace.createRun(request);

  if (!created.ok) {
    throw created.error;
  }

  const analysis = await workspace.run(created.value.id);

  if (!analysis.ok) {
    throw analysis.error;
  }

  const generation = await workspace.generateDesign(created.value.id, {
    dryRun: true
  });

  if (!generation.ok) {
    throw generation.error;
  }

  return projectDashboardSnapshot({
    ...analysis.value,
    figmaDesignGeneration: generation.value
  });
};

describe("generated design explorer", () => {
  it("renders the new Generated Design tab and action label", async () => {
    const snapshot = await getGeneratedFixtureSnapshot();
    const markup = renderToStaticMarkup(
      React.createElement(AnalysisWorkspace, {
        nodeEnv: "production",
        initialSnapshot: snapshot,
        initialSelectedTab: "generated-design"
      })
    );

    expect(markup).toContain("Generate design in Figma");
    expect(markup).toContain("Generated Design");
    expect(markup).toContain("Generator version");
    expect(markup).toContain("Result link");
  });

  it("keeps backward-compatible empty state when generation details are missing", async () => {
    const snapshot = await getGeneratedFixtureSnapshot();
    const legacySnapshot = { ...snapshot };
    delete legacySnapshot.generatedDesignSummary;
    delete legacySnapshot.generatedDesignOperationResults;

    const markup = renderToStaticMarkup(
      React.createElement(AnalysisWorkspace, {
        nodeEnv: "production",
        initialSnapshot: legacySnapshot,
        initialSelectedTab: "generated-design"
      })
    );

    expect(markup).toContain("Generated Design details are not available yet.");
  });
});
