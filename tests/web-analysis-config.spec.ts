import { describe, expect, it } from "vitest";

import { vi } from "vitest";
import { createFixtureAnalysisRunRequest, createFixtureAnalysisWorkspace } from "../packages/analysis-workspace/src/index.js";
import { parseConfig } from "@wyndrom/shared-types";

vi.mock("server-only", () => ({}));

describe("web analysis environment resolution", () => {
  it("keeps local development defaults under .artifacts", async () => {
    const { resolveWebAnalysisEnvironment } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );
    const env = resolveWebAnalysisEnvironment({
      NODE_ENV: "development"
    });

    expect(env.ANALYSIS_OUTPUT_DIRECTORY).toBe(".artifacts/web-analysis");
    expect(env.CAPTURE_ARTIFACT_DIRECTORY).toBe(".artifacts");
  });

  it("uses /tmp directories automatically in Vercel-like serverless runtimes", async () => {
    const { resolveWebAnalysisEnvironment } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );
    const env = resolveWebAnalysisEnvironment({
      NODE_ENV: "production",
      VERCEL: "1",
      VERCEL_ENV: "preview"
    });

    expect(env.ANALYSIS_OUTPUT_DIRECTORY).toBe("/tmp/wyndrom-ui/analysis-runs");
    expect(env.CAPTURE_ARTIFACT_DIRECTORY).toBe("/tmp/wyndrom-ui/capture-artifacts");
  });

  it("preserves explicit output directories when they are configured", async () => {
    const { resolveWebAnalysisEnvironment } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );
    const env = resolveWebAnalysisEnvironment({
      NODE_ENV: "production",
      VERCEL: "1",
      ANALYSIS_OUTPUT_DIRECTORY: "/tmp/custom-analysis",
      CAPTURE_ARTIFACT_DIRECTORY: "/tmp/custom-capture"
    });

    expect(env.ANALYSIS_OUTPUT_DIRECTORY).toBe("/tmp/custom-analysis");
    expect(env.CAPTURE_ARTIFACT_DIRECTORY).toBe("/tmp/custom-capture");
  });

  it("runs fixture analysis successfully in a deployment-like environment without private env vars", async () => {
    const { resolveWebAnalysisEnvironment } = await import(
      "../apps/web/src/lib/analysis-dashboard"
    );
    const config = parseConfig(
      resolveWebAnalysisEnvironment({
        NODE_ENV: "production",
        VERCEL: "1",
        VERCEL_ENV: "preview"
      })
    );

    const workspace = createFixtureAnalysisWorkspace(config);
    const request = createFixtureAnalysisRunRequest(config);
    const created = await workspace.createRun(request);

    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }

    const result = await workspace.run(created.value.id);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.run.status).toBeTruthy();
    expect(result.value.report.summary.captureCoverage.capturedElementCount).toBeGreaterThan(0);
    expect(result.value.exports.length).toBeGreaterThan(0);
    expect(config.analysis.outputDirectory.startsWith("/tmp/")).toBe(true);
    expect(config.artifactStorage.directory.startsWith("/tmp/")).toBe(true);
  });
});
