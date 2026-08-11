import { describe, expect, it } from "vitest";

import { DeterministicReconstructionManifestBuilder } from "../packages/reconstruction-manifest/src/index.js";
import {
  createFixtureAnalysisRunRequest,
  createFixtureAnalysisWorkspace
} from "../packages/analysis-workspace/src/index.js";
import { parseConfig } from "@wyndrom/shared-types";

const createConfig = () =>
  parseConfig({
    NODE_ENV: "test",
    ANALYSIS_OUTPUT_DIRECTORY: ".artifacts/test-analysis",
    ANALYSIS_ENABLE_JSON_EXPORT: "true",
    ANALYSIS_ENABLE_MARKDOWN_EXPORT: "true",
    ANALYSIS_ALLOW_REAL_MODE: "false"
  });

const loadFixturePrerequisites = async () => {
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

  if (
    !result.value.pageStructure ||
    !result.value.semanticInterface ||
    !result.value.componentResolution ||
    !result.value.destinationReadiness
  ) {
    throw new Error("Fixture analysis did not produce the Phase 2, 4, and 5 artifacts.");
  }

  return {
    runId: result.value.run.id,
    pageStructure: result.value.pageStructure,
    semanticInterface: result.value.semanticInterface,
    componentResolution: result.value.componentResolution,
    destinationReadiness: result.value.destinationReadiness,
    manifest: result.value.reconstructionManifest
  };
};

describe("reconstruction manifest builder", () => {
  it("builds a deterministic, safe manifest from fixture prerequisites", async () => {
    const builder = new DeterministicReconstructionManifestBuilder();
    const prerequisites = await loadFixturePrerequisites();

    const first = await builder.build({
      runId: prerequisites.runId,
      pageStructure: prerequisites.pageStructure,
      semanticInterface: prerequisites.semanticInterface,
      componentResolution: prerequisites.componentResolution,
      destinationReadiness: prerequisites.destinationReadiness
    });
    const second = await builder.build({
      runId: prerequisites.runId,
      pageStructure: prerequisites.pageStructure,
      semanticInterface: prerequisites.semanticInterface,
      componentResolution: prerequisites.componentResolution,
      destinationReadiness: prerequisites.destinationReadiness
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) {
      return;
    }

    expect({
      ...first.value,
      generatedAt: "normalized"
    }).toEqual({
      ...second.value,
      generatedAt: "normalized"
    });
    expect(first.value.summary.totalManifestNodes).toBe(first.value.flatNodes.length);
    expect(first.value.summary.totalOperations).toBe(first.value.operations.length);
    expect(first.value.root.kind).toBe("ROOT_FRAME");
    expect(
      first.value.operations.some((operation) => operation.kind === "PREPARE_DESTINATION")
    ).toBe(true);

    const serialized = JSON.stringify(first.value);
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("password");
  });

  it("persists a manifest during the fixture workspace pipeline", async () => {
    const prerequisites = await loadFixturePrerequisites();

    expect(prerequisites.manifest).toBeDefined();
    expect(prerequisites.manifest?.summary.totalManifestNodes).toBeGreaterThan(0);
    expect(prerequisites.manifest?.summary.totalOperations).toBeGreaterThan(0);
    expect(prerequisites.manifest?.summary.status).not.toBe("NOT_CONFIGURED");
  });
});
