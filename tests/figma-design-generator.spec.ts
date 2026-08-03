import { describe, expect, it } from "vitest";

import {
  createFixtureAnalysisRunRequest,
  createFixtureAnalysisWorkspace,
} from "../packages/analysis-workspace/src/index.js";
import {
  DeterministicFigmaDesignGenerator,
  UnavailableRealFigmaExecutionAdapter
} from "../packages/figma-design-generator/src/index.js";
import { parseConfig } from "@wyndrom/shared-types";

const createFixtureConfig = () =>
  parseConfig({
    NODE_ENV: "test",
    ANALYSIS_OUTPUT_DIRECTORY: ".artifacts/test-analysis",
    ANALYSIS_ENABLE_JSON_EXPORT: "true",
    ANALYSIS_ENABLE_MARKDOWN_EXPORT: "true",
    ANALYSIS_ALLOW_REAL_MODE: "false"
  });

describe("figma design generation workspace integration", () => {
  it("persists a fixture Phase 7 generation artifact and marks the stage complete", async () => {
    const config = createFixtureConfig();
    const workspace = createFixtureAnalysisWorkspace(config);
    const request = createFixtureAnalysisRunRequest(config);
    const created = await workspace.createRun(request);

    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }

    const analysis = await workspace.run(created.value.id);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) {
      return;
    }

    const generation = await workspace.generateDesign(created.value.id, {
      dryRun: true
    });

    expect(generation.ok).toBe(true);
    if (!generation.ok) {
      return;
    }

    expect(generation.value.status).toBe("COMPLETED_WITH_WARNINGS");
    expect(generation.value.summary.totalOperations).toBeGreaterThan(0);
    expect(generation.value.summary.createdNodeCount).toBeGreaterThan(0);
    expect(generation.value.diagnostics.some((item) => item.code === "DRY_RUN_ONLY")).toBe(
      true
    );

    const run = await workspace.getRun(created.value.id);
    expect(run?.figmaDesignGenerationId).toBe(generation.value.id);
    expect(
      run?.stages.find((stage) => stage.stageType === "FIGMA_DESIGN_GENERATION")?.status
    ).toBe("PARTIALLY_COMPLETED");
  });

  it("returns a safe blocking artifact when the real adapter is unavailable", async () => {
    const config = createFixtureConfig();
    const workspace = createFixtureAnalysisWorkspace(config);
    const request = createFixtureAnalysisRunRequest(config);
    const created = await workspace.createRun(request);

    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }

    const analysis = await workspace.run(created.value.id);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok || !analysis.value.destinationReadiness || !analysis.value.reconstructionManifest) {
      return;
    }

    const generator = new DeterministicFigmaDesignGenerator(
      new UnavailableRealFigmaExecutionAdapter()
    );
    const generation = await generator.generate({
      runId: analysis.value.run.id,
      destinationReadiness: analysis.value.destinationReadiness,
      reconstructionManifest: analysis.value.reconstructionManifest
    });

    expect(generation.ok).toBe(true);
    if (!generation.ok) {
      return;
    }

    expect(generation.value.status).toBe("FAILED");
    expect(
      generation.value.diagnostics.some(
        (item) => item.code === "FIGMA_GENERATION_ADAPTER_UNAVAILABLE"
      )
    ).toBe(true);
  });
});
