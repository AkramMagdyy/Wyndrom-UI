import { describe, expect, it } from "vitest";

import {
  createFixtureAnalysisRunRequest,
  createFixtureAnalysisWorkspace,
  loadExportContent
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

describe("analysis MVP workspace", () => {
  it("runs the full fixture pipeline, persists the run, and exports workspace results", async () => {
    const config = createConfig();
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

    expect(["REVIEW_REQUIRED", "COMPLETED", "PARTIALLY_COMPLETED"]).toContain(
      result.value.run.status
    );
    expect(result.value.run.stages.every((stage) => stage.status !== "PENDING")).toBe(true);
    expect(result.value.exports.map((item) => item.format)).toEqual(
      expect.arrayContaining(["json", "markdown"])
    );

    const workspaceData = await workspace.getWorkspaceData(result.value.run.id);
    expect(workspaceData.ok).toBe(true);
    if (!workspaceData.ok) {
      return;
    }

    expect(workspaceData.value.sections.designSystem).not.toBeNull();
    expect(workspaceData.value.sections.componentMatching).not.toBeNull();
    expect(workspaceData.value.sections.destinationReadiness).not.toBeNull();
    expect(workspaceData.value.sections.reconstructionManifest).not.toBeNull();
    expect(workspaceData.value.sections.reviewQueue).toBeDefined();
  });

  it("supports stage retry after a fixture catalog-loading failure", async () => {
    const config = createConfig();
    const workspace = createFixtureAnalysisWorkspace(config);
    const request = createFixtureAnalysisRunRequest(config);
    request.configuration.figmaSource.fileKey = "missing-fixture-file";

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

    const catalogStage = result.value.run.stages.find(
      (stage) => stage.stageType === "DESIGN_SYSTEM_DISCOVERY"
    );
    expect(catalogStage?.status).toBe("FAILED");

    const retried = await workspace.retryStage(
      result.value.run.id,
      "DESIGN_SYSTEM_DISCOVERY"
    );
    expect(retried.ok).toBe(true);
    if (!retried.ok) {
      return;
    }

    const resetCatalogStage = retried.value.stages.find(
      (stage) => stage.stageType === "DESIGN_SYSTEM_DISCOVERY"
    );
    const resetMatchingStage = retried.value.stages.find(
      (stage) => stage.stageType === "COMPONENT_MATCHING"
    );

    expect(resetCatalogStage?.status).toBe("PENDING");
    expect(resetCatalogStage?.attemptCount).toBe(2);
    expect(resetMatchingStage?.status).toBe("PENDING");
  });

  it("stores review decisions separately from the automated matching result", async () => {
    const config = createConfig();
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

    const reviewItem = result.value.report.summary.reviewItemCount;
    expect(reviewItem).toBeGreaterThan(0);

    const workspaceData = await workspace.getWorkspaceData(result.value.run.id);
    expect(workspaceData.ok).toBe(true);
    if (!workspaceData.ok) {
      return;
    }

    const automated = workspaceData.value.sections.reviewQueue as {
      automatedReviewItems: Array<{ reviewId: string }>;
    };
    const decision = await workspace.saveReviewDecision({
      id: "review_decision_fixtureapproval",
      analysisRunId: result.value.run.id,
      reviewItemId: automated.automatedReviewItems[0]!.reviewId,
      action: "APPROVE_RECOMMENDATION",
      rationale: "Approved during fixture verification.",
      createdByReference: "qa-reviewer",
      createdAt: "2026-07-27T12:00:00.000Z"
    });

    expect(decision.ok).toBe(true);
    if (!decision.ok) {
      return;
    }

    const updatedWorkspace = await workspace.getWorkspaceData(result.value.run.id);
    expect(updatedWorkspace.ok).toBe(true);
    if (!updatedWorkspace.ok) {
      return;
    }

    const reviewQueue = updatedWorkspace.value.sections.reviewQueue as {
      reviewDecisions: Array<{ action: string }>;
    };
    expect(reviewQueue.reviewDecisions).toHaveLength(1);
    expect(reviewQueue.reviewDecisions[0]?.action).toBe("APPROVE_RECOMMENDATION");
  });

  it("writes safe exports without authentication secrets", async () => {
    const config = createConfig();
    const workspace = createFixtureAnalysisWorkspace(config);
    const request = createFixtureAnalysisRunRequest(config);
    request.configuration.authenticationReference = {
      type: "STORAGE_STATE_REFERENCE",
      referenceId: "vault://sensitive/session"
    };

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

    const jsonExport = result.value.exports.find((item) => item.format === "json");
    expect(jsonExport).toBeDefined();
    if (!jsonExport) {
      return;
    }

    const content = await loadExportContent(jsonExport);

    expect(content).toContain(result.value.run.id);
    expect(content).not.toContain("vault://sensitive/session");
    expect(content).not.toContain("password");
    expect(content).not.toContain("authorization");
  });

  it("supports cancellation before execution begins", async () => {
    const config = createConfig();
    const workspace = createFixtureAnalysisWorkspace(config);
    const request = createFixtureAnalysisRunRequest(config);
    const created = await workspace.createRun(request);
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }

    const cancelled = await workspace.cancelRun(created.value.id, "Operator cancelled before start.");
    expect(cancelled.ok).toBe(true);
    if (!cancelled.ok) {
      return;
    }

    expect(cancelled.value.status).toBe("CANCELLED");
    expect(cancelled.value.stages.every((stage) => stage.status === "CANCELLED" || stage.status === "PENDING")).toBe(true);
  });
});
