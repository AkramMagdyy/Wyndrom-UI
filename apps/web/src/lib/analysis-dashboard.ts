import "server-only";

const createConfig = () =>
  ({
    ...process.env,
    ANALYSIS_OUTPUT_DIRECTORY:
      process.env.ANALYSIS_OUTPUT_DIRECTORY ?? ".artifacts/web-analysis",
    ANALYSIS_ENABLE_JSON_EXPORT:
      process.env.ANALYSIS_ENABLE_JSON_EXPORT ?? "true",
    ANALYSIS_ENABLE_MARKDOWN_EXPORT:
      process.env.ANALYSIS_ENABLE_MARKDOWN_EXPORT ?? "true"
  });

export interface DashboardSnapshot {
  runId: string;
  status: string;
  projectId: string;
  productId: string;
  productionUrl: string;
  stageStatuses: Array<{
    stage: string;
    status: string;
    attempts: number;
  }>;
  exports: Array<{
    format: string;
    path: string;
  }>;
  summary: {
    capturedElements: number;
    classifiedElements: number;
    reviewItems: number;
    blockingIssues: number;
    exactMatchRate: number;
    structuralMatchRate: number;
    designSystemGapCount: number;
    durationMs: number;
  };
}

export const getFixtureDashboardSnapshot = async (): Promise<DashboardSnapshot> => {
  const [{ createFixtureAnalysisRunRequest, createFixtureAnalysisWorkspace }, { parseConfig }] =
    await Promise.all([
      import("../../../../dist/packages/analysis-workspace/src/index.js"),
      import("../../../../dist/packages/shared-types/src/index.js")
    ]);
  const config = parseConfig(createConfig());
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

  const { run, report, exports } = result.value;

  return {
    runId: run.id,
    status: run.status,
    projectId: run.projectId,
    productId: run.productId,
    productionUrl: run.productionUrl,
    stageStatuses: run.stages.map((stage) => ({
      stage: stage.stageType,
      status: stage.status,
      attempts: stage.attemptCount
    })),
    exports: exports.map((item) => ({
      format: item.format,
      path: item.path
    })),
    summary: {
      capturedElements: report.summary.captureCoverage.capturedElementCount,
      classifiedElements:
        report.summary.classificationCoverage.classifiedElementCount,
      reviewItems: report.summary.reviewItemCount,
      blockingIssues: report.summary.blockingIssueCount,
      exactMatchRate: report.summary.matchingCoverage.exactMatchRate,
      structuralMatchRate: report.summary.matchingCoverage.structuralMatchRate,
      designSystemGapCount:
        report.summary.designSystemMetrics.designSystemGapCount,
      durationMs: report.summary.durationMs
    }
  };
};
