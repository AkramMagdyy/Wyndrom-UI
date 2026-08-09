import {
  createFixtureAnalysisRunRequest,
  createFixtureAnalysisWorkspace,
  createRealAnalysisRunRequest,
  createRealAnalysisWorkspace,
  loadExportContent,
  type AnalysisWorkspaceData
} from "../../../packages/analysis-workspace/src/index.js";
import {
  FixtureBrowserCaptureService,
  LocalArtifactStorage
} from "@wyndrom/browser-capture";
import { FixtureComponentMatchingService } from "@wyndrom/component-matcher";
import { FixtureGovernanceReviewService } from "@wyndrom/design-system-governance";
import {
  FixtureFigmaApiClient,
  FigmaCatalogScannerService,
  createFixtureScanRequest
} from "@wyndrom/figma-catalog";
import {
  InMemoryCaptureRepository,
  InMemoryClassificationRequestRepository,
  InMemoryClassificationResultRepository,
  InMemoryClassificationStatusRepository,
  InMemoryFigmaCatalogAuditRepository,
  InMemoryComponentMatchRepository,
  InMemoryFigmaCatalogRepository,
  InMemoryFigmaCatalogScanRepository,
  InMemoryGovernanceDecisionRepository,
  InMemoryNormalizationRequestRepository,
  InMemoryNormalizationStatusRepository,
  InMemoryNormalizedPageRepository,
  InMemoryProductContextRepository,
  InMemoryProjectRepository,
  InMemoryReconstructionPlanRepository,
  InMemoryValidationReportRepository
} from "@wyndrom/persistence";
import { FixtureUINormalizationService } from "@wyndrom/production-model";
import { FixtureReconstructionPlanningService } from "@wyndrom/reconstruction-engine";
import {
  ComponentMatchRequestSchema,
  ConsoleLogger,
  createFoundationFixtureBundle,
  parseConfig
} from "@wyndrom/shared-types";
import { RuleBasedFixtureClassificationService } from "@wyndrom/ui-classifier";
import { FixtureValidationService } from "@wyndrom/validation-engine";

const runFixtureDemo = async (): Promise<void> => {
  const config = parseConfig(process.env);
  const logger = new ConsoleLogger({
    redactProductionText: config.logging.redactProductionText,
    sensitiveQueryParams: config.security.sensitiveQueryParams
  });
  const fixtures = createFoundationFixtureBundle();
  const artifactStorage = new LocalArtifactStorage(config.artifactStorage.directory);

  const projectRepository = new InMemoryProjectRepository<typeof fixtures.project>();
  const productContextRepository = new InMemoryProductContextRepository();
  const captureRepository = new InMemoryCaptureRepository();
  const catalogRepository = new InMemoryFigmaCatalogRepository();
  const catalogScanRepository = new InMemoryFigmaCatalogScanRepository();
  const catalogAuditRepository = new InMemoryFigmaCatalogAuditRepository();
  const matchRepository = new InMemoryComponentMatchRepository();
  const decisionRepository = new InMemoryGovernanceDecisionRepository();
  const reconstructionRepository = new InMemoryReconstructionPlanRepository();
  const validationRepository = new InMemoryValidationReportRepository();
  const normalizationRequestRepository = new InMemoryNormalizationRequestRepository();
  const normalizationStatusRepository = new InMemoryNormalizationStatusRepository();
  const normalizedPageRepository = new InMemoryNormalizedPageRepository();

  const captureService = new FixtureBrowserCaptureService({
    artifactStorage
  });
  const normalizationService = new FixtureUINormalizationService({
    requests: normalizationRequestRepository,
    statuses: normalizationStatusRepository,
    pages: normalizedPageRepository
  });
  const classificationService = new RuleBasedFixtureClassificationService();
  const scannerService = new FigmaCatalogScannerService(new FixtureFigmaApiClient(), {
    catalogs: catalogRepository,
    scans: catalogScanRepository,
    audits: catalogAuditRepository
  });
  const matchingService = new FixtureComponentMatchingService();
  const governanceService = new FixtureGovernanceReviewService();
  const reconstructionService = new FixtureReconstructionPlanningService();
  const validationService = new FixtureValidationService();

  await projectRepository.save(fixtures.project);
  await productContextRepository.save(fixtures.productContext);

  const captureResult = await captureService.capture(fixtures.captureRequest);

  if (!captureResult.ok) {
    throw captureResult.error;
  }

  await captureRepository.save(captureResult.value);

  const normalizedResult = await normalizationService.normalize(
    captureResult.value,
    fixtures.productContext
  );

  if (!normalizedResult.ok) {
    throw normalizedResult.error;
  }

  const classifiedResult = await classificationService.classify(
    normalizedResult.value
  );

  if (!classifiedResult.ok) {
    throw classifiedResult.error;
  }

  const scanResult = await scannerService.scan(createFixtureScanRequest());

  if (!scanResult.ok) {
    throw scanResult.error;
  }

  const matchRequest = ComponentMatchRequestSchema.parse({
    ...fixtures.matchRequest,
    classificationId: classifiedResult.value.id,
    figmaCatalogId: scanResult.value.catalog.id,
    figmaCatalogVersion:
      scanResult.value.catalog.catalogVersion.fileVersion ?? fixtures.matchRequest.figmaCatalogVersion
  });
  const matchResult = await matchingService.match(
    matchRequest,
    classifiedResult.value,
    scanResult.value.catalog
  );

  if (!matchResult.ok) {
    throw matchResult.error;
  }

  await matchRepository.save(matchResult.value);

  const governanceResult = await governanceService.review(matchResult.value);

  if (!governanceResult.ok) {
    throw governanceResult.error;
  }

  await decisionRepository.save(governanceResult.value.decision);

  const reconstructionResult = await reconstructionService.plan(
    normalizedResult.value,
    matchResult.value,
    governanceResult.value.decision
  );

  if (!reconstructionResult.ok) {
    throw reconstructionResult.error;
  }

  await reconstructionRepository.save(reconstructionResult.value);

  const validationResult = await validationService.validate(
    normalizedResult.value,
    reconstructionResult.value
  );

  if (!validationResult.ok) {
    throw validationResult.error;
  }

  await validationRepository.save(validationResult.value);

  logger.info(
    "Foundation fixture flow completed.",
    {
      ...(fixtures.captureRequest.correlationId
        ? { correlationId: fixtures.captureRequest.correlationId }
        : {}),
      projectId: fixtures.project.id,
      productId: fixtures.productContext.id,
      captureId: captureResult.value.id,
      workflowStage: "COMPLETED",
      operation: "fixture-foundation-flow",
      resultStatus: "success"
    },
    {
      classificationStatus: classifiedResult.value.status,
      matchStatus: matchResult.value.status,
      scanStatus: scanResult.value.scanResult.status,
      reconstructionStatus: reconstructionResult.value.status,
      validationFindings: validationResult.value.findings.length
    }
  );

  console.log(
    JSON.stringify(
      {
        projectId: fixtures.project.id,
        productContextId: fixtures.productContext.id,
        captureId: captureResult.value.id,
        classificationId: classifiedResult.value.id,
        catalogId: scanResult.value.catalog.id,
        auditId: scanResult.value.audit.id,
        matchId: matchResult.value.id,
        reconstructionPlanId: reconstructionResult.value.id,
        validationReportId: validationResult.value.id
      },
      null,
      2
    )
  );
};

const runMatchingDemo = async (): Promise<void> => {
  const config = parseConfig(process.env);
  const logger = new ConsoleLogger({
    redactProductionText: config.logging.redactProductionText,
    sensitiveQueryParams: config.security.sensitiveQueryParams
  });
  const artifactStorage = new LocalArtifactStorage(config.artifactStorage.directory);
  const fixtures = createFoundationFixtureBundle();
  const captureService = new FixtureBrowserCaptureService({
    artifactStorage
  });
  const normalizationService = new FixtureUINormalizationService();
  const classificationService = new RuleBasedFixtureClassificationService({
    requests: new InMemoryClassificationRequestRepository(),
    statuses: new InMemoryClassificationStatusRepository(),
    results: new InMemoryClassificationResultRepository()
  });
  const scannerService = new FigmaCatalogScannerService(new FixtureFigmaApiClient(), {
    catalogs: new InMemoryFigmaCatalogRepository(),
    scans: new InMemoryFigmaCatalogScanRepository(),
    audits: new InMemoryFigmaCatalogAuditRepository()
  });
  const matchingRepositories = {
    requests: new InMemoryComponentMatchRepository(),
    results: new InMemoryComponentMatchRepository()
  };
  const matchingService = new FixtureComponentMatchingService({
    requests: matchingRepositories.requests,
    results: matchingRepositories.results
  });

  const captureResult = await captureService.capture(fixtures.captureRequest);
  if (!captureResult.ok) {
    throw captureResult.error;
  }

  const normalizedResult = await normalizationService.normalize(
    captureResult.value,
    fixtures.productContext
  );
  if (!normalizedResult.ok) {
    throw normalizedResult.error;
  }

  const classifiedResult = await classificationService.classify(
    normalizedResult.value
  );
  if (!classifiedResult.ok) {
    throw classifiedResult.error;
  }

  const scanResult = await scannerService.scan(createFixtureScanRequest());
  if (!scanResult.ok) {
    throw scanResult.error;
  }

  const matchRequest = ComponentMatchRequestSchema.parse({
    ...fixtures.matchRequest,
    classificationId: classifiedResult.value.id,
    figmaCatalogId: scanResult.value.catalog.id,
    figmaCatalogVersion:
      scanResult.value.catalog.catalogVersion.fileVersion ?? fixtures.matchRequest.figmaCatalogVersion
  });
  const matchResult = await matchingService.match(
    matchRequest,
    classifiedResult.value,
    scanResult.value.catalog
  );
  if (!matchResult.ok) {
    throw matchResult.error;
  }

  const reviewRequired = await matchingService.queryReviewRequired(matchResult.value.id);
  const report = await matchingService.getReport(matchResult.value.id);

  logger.info(
    "Production-to-Figma matching fixture flow completed.",
    {
      ...(fixtures.captureRequest.correlationId
        ? { correlationId: fixtures.captureRequest.correlationId }
        : {}),
      captureId: captureResult.value.id,
      workflowStage: matchResult.value.status,
      operation: "fixture-matching",
      resultStatus: "success"
    },
    {
      matchedElementCount: matchResult.value.elementMatches.length,
      gapCount: matchResult.value.designSystemGaps.length,
      reviewItemCount: matchResult.value.reviewItems.length
    }
  );

  console.log(
    JSON.stringify(
      {
        matchingId: matchResult.value.id,
        status: matchResult.value.status,
        elementMatches: matchResult.value.elementMatches.map((item) => ({
          productionElementId: item.productionElementId,
          status: item.status,
          componentId: item.bestCandidate?.candidate.figmaComponentId ?? null,
          confidence: item.bestCandidate?.score.confidenceLevel ?? "UNKNOWN"
        })),
        reviewRequired: reviewRequired.map((item) => item.productionElementId),
        report: report
          ? {
              reuseRate: report.designSystemReuse.existingComponentReuseRate,
              adaptationRate: report.designSystemReuse.existingComponentAdaptationRate,
              gaps: report.designSystemGaps
            }
          : null
      },
      null,
      2
    )
  );
};

const summarizeWorkspaceData = (workspace: AnalysisWorkspaceData) => ({
  run: {
    id: workspace.run.id,
    status: workspace.run.status,
    currentStage: workspace.run.currentStage ?? null
  },
  overview: workspace.sections.overview,
  productionCapture: workspace.sections.productionCapture,
  uiStructure: workspace.sections.uiStructure,
  classification: workspace.sections.classification,
  componentMatching: workspace.sections.componentMatching,
  designSystemGaps: workspace.sections.designSystemGaps,
  reviewQueue: workspace.sections.reviewQueue,
  technicalDetails: workspace.sections.technicalDetails
});

const runAnalysisFixtureWorkspace = async (): Promise<void> => {
  const config = parseConfig(process.env);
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

  const workspaceData = await workspace.getWorkspaceData(result.value.run.id);
  if (!workspaceData.ok) {
    throw workspaceData.error;
  }

  const markdownExport = result.value.exports.find((item) => item.format === "markdown");

  console.log(
    JSON.stringify(
      {
        runId: result.value.run.id,
        status: result.value.run.status,
        exports: result.value.exports.map((item: { format: string; path: string }) => ({
          format: item.format,
          path: item.path
        })),
        reportSummary: result.value.report.summary,
        workspace: summarizeWorkspaceData(workspaceData.value),
        markdownPreview: markdownExport
          ? (await loadExportContent(markdownExport)).split("\n").slice(0, 12)
          : []
      },
      null,
      2
    )
  );
};

const runAnalysisSmokeTest = async (): Promise<void> => {
  const config = parseConfig(process.env);
  const workspace = createFixtureAnalysisWorkspace(config);
  const result = await workspace.smokeTest();

  if (!result.ok) {
    throw result.error;
  }

  console.log(
    JSON.stringify(
      {
        analysisRunId: result.value.run.id,
        status: result.value.run.status,
        stageStatuses: result.value.run.stages.map((stage: { stageType: string; status: string; attemptCount: number }) => ({
          stage: stage.stageType,
          status: stage.status,
          attempts: stage.attemptCount
        })),
        exports: result.value.exports.map((item: { format: string }) => item.format),
        summary: result.value.report.summary
      },
      null,
      2
    )
  );
};

const runAnalysisRealWorkspace = async (): Promise<void> => {
  const config = parseConfig(process.env);
  const productId = process.env.ANALYSIS_PRODUCT_ID;
  const projectId = process.env.ANALYSIS_PROJECT_ID;
  const productionUrl = process.env.ANALYSIS_PRODUCTION_URL;
  const figmaFileKey = process.env.ANALYSIS_FIGMA_FILE_KEY;
  const viewportWidth = Number(process.env.ANALYSIS_VIEWPORT_WIDTH ?? "1440");
  const viewportHeight = Number(process.env.ANALYSIS_VIEWPORT_HEIGHT ?? "1024");
  const captureWaitStrategy =
    process.env.ANALYSIS_CAPTURE_WAIT_STRATEGY === "load" ||
    process.env.ANALYSIS_CAPTURE_WAIT_STRATEGY === "networkidle"
      ? process.env.ANALYSIS_CAPTURE_WAIT_STRATEGY
      : "domcontentloaded";
  const captureTimeoutMs = Number(
    process.env.ANALYSIS_CAPTURE_TIMEOUT_MS ?? "45000"
  );
  const captureFixedDelayMs = Number(
    process.env.ANALYSIS_CAPTURE_FIXED_DELAY_MS ?? "2000"
  );

  if (!productId || !projectId || !productionUrl || !figmaFileKey) {
    throw new Error(
      "Real mode requires ANALYSIS_PROJECT_ID, ANALYSIS_PRODUCT_ID, ANALYSIS_PRODUCTION_URL, and ANALYSIS_FIGMA_FILE_KEY."
    );
  }

  const workspace = createRealAnalysisWorkspace(config);
  const request = createRealAnalysisRunRequest(config, {
    projectId,
    productId,
    productionUrl,
    figmaLink: `https://www.figma.com/design/${figmaFileKey}`,
    figmaFileKey,
    sourceBinding: {
      version: "1",
      runId: `analysis_${Date.now().toString(36)}`,
      productionUrl,
      designSystem: {
        originalUrl: `https://www.figma.com/design/${figmaFileKey}`,
        fileKey: figmaFileKey
      },
      source: "DEVELOPMENT_DEFAULT"
    },
    viewportWidth,
    viewportHeight,
    captureWaitStrategy,
    captureTimeoutMs:
      Number.isFinite(captureTimeoutMs) && captureTimeoutMs > 0
        ? captureTimeoutMs
        : 45000,
    captureFixedDelayMs:
      Number.isFinite(captureFixedDelayMs) && captureFixedDelayMs >= 0
        ? captureFixedDelayMs
        : 2000,
    ...(process.env.ANALYSIS_CAPTURE_READY_SELECTOR
      ? { captureReadySelector: process.env.ANALYSIS_CAPTURE_READY_SELECTOR }
      : {}),
    ...(process.env.ANALYSIS_AUTH_REFERENCE_ID
      ? { authenticationReferenceId: process.env.ANALYSIS_AUTH_REFERENCE_ID }
      : {})
  });
  const created = await workspace.createRun(request);

  if (!created.ok) {
    throw created.error;
  }

  const result = await workspace.run(created.value.id);
  if (!result.ok) {
    throw result.error;
  }

  console.log(
    JSON.stringify(
      {
        runId: result.value.run.id,
        status: result.value.run.status,
        exports: result.value.exports.map((item: { format: string; path: string }) => ({
          format: item.format,
          path: item.path
        })),
        summary: result.value.report.summary
      },
      null,
      2
    )
  );
};

const runFigmaScanDemo = async (): Promise<void> => {
  const config = parseConfig(process.env);
  const logger = new ConsoleLogger({
    redactProductionText: config.logging.redactProductionText,
    sensitiveQueryParams: config.security.sensitiveQueryParams
  });
  const repositories = {
    catalogs: new InMemoryFigmaCatalogRepository(),
    scans: new InMemoryFigmaCatalogScanRepository(),
    audits: new InMemoryFigmaCatalogAuditRepository()
  };
  const scannerService = new FigmaCatalogScannerService(new FixtureFigmaApiClient(), repositories);
  const scanRequest = createFixtureScanRequest();
  const result = await scannerService.scan(scanRequest);

  if (!result.ok) {
    throw result.error;
  }

  const searchResult = await scannerService.search({
    schemaVersion: scanRequest.schemaVersion,
    id: createFixtureScanRequest().id,
    catalogId: result.value.catalog.id,
    componentCategory: "BUTTON",
    textQuery: "button"
  });

  if (!searchResult.ok) {
    throw searchResult.error;
  }

  logger.info(
    "Figma scanner fixture flow completed.",
    {
      ...(scanRequest.correlationId ? { correlationId: scanRequest.correlationId } : {}),
      workflowStage: result.value.scanResult.status,
      operation: "fixture-figma-scan",
      resultStatus: "success"
    },
    {
      componentCount: result.value.catalog.components.length,
      searchHits: searchResult.value.length,
      findings: result.value.audit.findings.length
    }
  );

  console.log(
    JSON.stringify(
      {
        scanId: result.value.scanResult.id,
        catalogId: result.value.catalog.id,
        auditId: result.value.audit.id,
        searchHits: searchResult.value.map((item) => item.itemId)
      },
      null,
      2
    )
  );
};

const runCaptureDemo = async (): Promise<void> => {
  const config = parseConfig(process.env);
  const logger = new ConsoleLogger({
    redactProductionText: config.logging.redactProductionText,
    sensitiveQueryParams: config.security.sensitiveQueryParams
  });
  const artifactStorage = new LocalArtifactStorage(config.artifactStorage.directory);
  const captureService = new FixtureBrowserCaptureService({
    artifactStorage
  });
  const fixtures = createFoundationFixtureBundle();
  const captureRequest = {
    ...fixtures.captureRequest,
    targetUrl: "https://fleet.example.com/fixtures/complex",
    captureMode: "FULL_PAGE" as const,
    maxElementCount: config.browserCapture.maxElementCount
  };
  const result = await captureService.capture(captureRequest);

  if (!result.ok) {
    throw result.error;
  }

  logger.info(
    "Production capture fixture flow completed.",
    {
      ...(captureRequest.correlationId ? { correlationId: captureRequest.correlationId } : {}),
      captureId: result.value.id,
      workflowStage: result.value.status,
      operation: "fixture-capture",
      resultStatus: "success"
    },
    {
      elementCount: result.value.elements.length,
      artifactCount: result.value.artifacts.length,
      warningCount: result.value.warnings.length
    }
  );

  console.log(
    JSON.stringify(
      {
        captureId: result.value.id,
        status: result.value.status,
        artifacts: result.value.artifacts.map((artifact) => artifact.type),
        warnings: result.value.warnings
      },
      null,
      2
    )
  );
};

const runNormalizationDemo = async (): Promise<void> => {
  const config = parseConfig(process.env);
  const logger = new ConsoleLogger({
    redactProductionText: config.logging.redactProductionText,
    sensitiveQueryParams: config.security.sensitiveQueryParams
  });
  const artifactStorage = new LocalArtifactStorage(config.artifactStorage.directory);
  const captureService = new FixtureBrowserCaptureService({
    artifactStorage
  });
  const normalizationRepositories = {
    requests: new InMemoryNormalizationRequestRepository(),
    statuses: new InMemoryNormalizationStatusRepository(),
    pages: new InMemoryNormalizedPageRepository()
  };
  const normalizationService = new FixtureUINormalizationService(normalizationRepositories);
  const fixtures = createFoundationFixtureBundle();
  const captureRequest = {
    ...fixtures.captureRequest,
    targetUrl: "https://fleet.example.com/fixtures/table",
    maxElementCount: config.normalization.maximumElementCount,
    includeHiddenStructuralElements: false
  };
  const captureResult = await captureService.capture(captureRequest);

  if (!captureResult.ok) {
    throw captureResult.error;
  }

  const normalizedResult = await normalizationService.normalize(
    captureResult.value,
    fixtures.productContext,
    {
      simplifyWrappers: config.normalization.simplifyWrappers,
      detectRepeatedPatterns: config.normalization.detectRepeatedPatterns,
      detectPageRegions: config.normalization.detectPageRegions,
      preserveRawEvidence: config.normalization.preserveRawEvidence,
      maximumTreeDepth: config.normalization.maximumTreeDepth,
      maximumElementCount: config.normalization.maximumElementCount,
      minimumVisibleArea: config.normalization.minimumVisibleArea
    }
  );

  if (!normalizedResult.ok) {
    throw normalizedResult.error;
  }

  const status = await normalizationService.getStatus(normalizedResult.value.id);
  const report = await normalizationService.getAnalysisReport(normalizedResult.value.id);

  logger.info(
    "Production normalization fixture flow completed.",
    {
      ...(captureRequest.correlationId ? { correlationId: captureRequest.correlationId } : {}),
      captureId: captureResult.value.id,
      workflowStage: normalizedResult.value.status,
      operation: "fixture-normalization",
      resultStatus: "success"
    },
    {
      normalizedElementCount: normalizedResult.value.elements.length,
      warningCount:
        normalizedResult.value.warnings.length +
        normalizedResult.value.elements.reduce((sum, element) => sum + element.warnings.length, 0),
      repeatedPatternCount: normalizedResult.value.repeatedPatterns.length
    }
  );

  console.log(
    JSON.stringify(
      {
        normalizationId: normalizedResult.value.id,
        status: status?.status ?? normalizedResult.value.status,
        rootElementIds: normalizedResult.value.rootElementIds,
        regionTypes: normalizedResult.value.regions.map((region) => region.type),
        repeatedPatterns: normalizedResult.value.repeatedPatterns.map((pattern) => pattern.patternId),
        warningCodes: normalizedResult.value.warnings.map((warning) => warning.code),
        report: report
          ? {
              sourceElements: report.sourceCoverage.sourceElementCount,
              normalizedElements: report.sourceCoverage.normalizedElementCount,
              flexColumns: report.layoutSummary.flexColumnContainers,
              reviewRequiredElements: report.qualitySummary.reviewRequiredElements
            }
          : null
      },
      null,
      2
    )
  );
};

const runClassificationDemo = async (): Promise<void> => {
  const config = parseConfig(process.env);
  const logger = new ConsoleLogger({
    redactProductionText: config.logging.redactProductionText,
    sensitiveQueryParams: config.security.sensitiveQueryParams
  });
  const artifactStorage = new LocalArtifactStorage(config.artifactStorage.directory);
  const captureService = new FixtureBrowserCaptureService({
    artifactStorage
  });
  const normalizationService = new FixtureUINormalizationService();
  const classificationRepositories = {
    requests: new InMemoryClassificationRequestRepository(),
    statuses: new InMemoryClassificationStatusRepository(),
    results: new InMemoryClassificationResultRepository()
  };
  const classificationService = new RuleBasedFixtureClassificationService(
    classificationRepositories
  );
  const fixtures = createFoundationFixtureBundle();
  const captureResult = await captureService.capture({
    ...fixtures.captureRequest,
    targetUrl: "https://fleet.example.com/fixtures/form"
  });

  if (!captureResult.ok) {
    throw captureResult.error;
  }

  const normalizedResult = await normalizationService.normalize(
    captureResult.value,
    fixtures.productContext
  );

  if (!normalizedResult.ok) {
    throw normalizedResult.error;
  }

  const classificationResult = await classificationService.classify(
    normalizedResult.value,
    {
      minimumConfidence: config.classification.minimumConfidence,
      maximumCandidatesPerElement: config.classification.maximumCandidatesPerElement,
      reviewThreshold: config.classification.reviewThreshold,
      includeAlternativeCandidates: config.classification.includeAlternativeCandidates,
      enableCompoundDetection: config.classification.enableCompoundDetection,
      enableRepeatedPatternContext: config.classification.enableRepeatedPatternContext,
      enableHeuristicRules: config.classification.enableHeuristicRules,
      enableAIReview: config.classification.enableAIReview,
      unknownCategoryPolicy: config.classification.unknownCategoryPolicy
    }
  );

  if (!classificationResult.ok) {
    throw classificationResult.error;
  }

  const status = await classificationService.getStatus(classificationResult.value.id);
  const buttons = await classificationService.queryByCategory(
    classificationResult.value.id,
    "BUTTON"
  );
  const reviewRequired = await classificationService.queryReviewRequired(
    classificationResult.value.id
  );

  logger.info(
    "Production classification fixture flow completed.",
    {
      ...(fixtures.captureRequest.correlationId
        ? { correlationId: fixtures.captureRequest.correlationId }
        : {}),
      captureId: captureResult.value.id,
      workflowStage: classificationResult.value.status,
      operation: "fixture-classification",
      resultStatus: "success"
    },
    {
      classifiedElementCount: classificationResult.value.elementClassifications.length,
      compoundCount: classificationResult.value.compoundClassifications.length,
      reviewItemCount: classificationResult.value.reviewItems.length
    }
  );

  console.log(
    JSON.stringify(
      {
        classificationId: classificationResult.value.id,
        status: status?.status ?? classificationResult.value.status,
        categories: classificationResult.value.elementClassifications.map((item) => ({
          elementId: item.elementId,
          category: item.category,
          confidence: item.confidenceLevel
        })),
        buttonMatches: buttons.map((item) => item.elementId),
        reviewRequired: reviewRequired.map((item) => item.elementId),
        report: classificationResult.value.report
          ? {
              classified: classificationResult.value.report.coverage.classifiedElements,
              compounds: classificationResult.value.report.coverage.compoundComponents,
              highConfidence: classificationResult.value.report.confidence.highConfidenceCount
            }
          : null
      },
      null,
      2
    )
  );
};

if (process.argv.includes("--fixture")) {
  runFixtureDemo().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

if (process.argv.includes("--figma-scan")) {
  runFigmaScanDemo().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

if (process.argv.includes("--capture")) {
  runCaptureDemo().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

if (process.argv.includes("--normalize")) {
  runNormalizationDemo().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

if (process.argv.includes("--classify")) {
  runClassificationDemo().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

if (process.argv.includes("--match")) {
  runMatchingDemo().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

if (process.argv.includes("--analysis-fixture")) {
  runAnalysisFixtureWorkspace().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

if (process.argv.includes("--analysis-smoke")) {
  runAnalysisSmokeTest().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

if (process.argv.includes("--analysis-real")) {
  runAnalysisRealWorkspace().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
