import { FixtureBrowserCaptureService } from "@wyndrom/browser-capture";
import { FixtureComponentMatchingService } from "@wyndrom/component-matcher";
import { FixtureGovernanceReviewService } from "@wyndrom/design-system-governance";
import {
  FixtureFigmaApiClient,
  FigmaCatalogScannerService,
  createFixtureScanRequest
} from "@wyndrom/figma-catalog";
import {
  InMemoryCaptureRepository,
  InMemoryFigmaCatalogAuditRepository,
  InMemoryComponentMatchRepository,
  InMemoryFigmaCatalogRepository,
  InMemoryFigmaCatalogScanRepository,
  InMemoryGovernanceDecisionRepository,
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

  const captureService = new FixtureBrowserCaptureService();
  const normalizationService = new FixtureUINormalizationService();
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

  const matchRequest = ComponentMatchRequestSchema.parse(fixtures.matchRequest);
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
    classifiedResult.value,
    matchResult.value,
    governanceResult.value.decision
  );

  if (!reconstructionResult.ok) {
    throw reconstructionResult.error;
  }

  await reconstructionRepository.save(reconstructionResult.value);

  const validationResult = await validationService.validate(
    classifiedResult.value,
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
