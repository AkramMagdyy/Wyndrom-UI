import { FixtureBrowserCaptureService } from "@wyndrom/browser-capture";
import { FixtureComponentMatchingService } from "@wyndrom/component-matcher";
import { FixtureGovernanceReviewService } from "@wyndrom/design-system-governance";
import { FixtureFigmaCatalogService } from "@wyndrom/figma-catalog";
import {
  InMemoryCaptureRepository,
  InMemoryComponentMatchRepository,
  InMemoryFigmaCatalogRepository,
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
  const matchRepository = new InMemoryComponentMatchRepository();
  const decisionRepository = new InMemoryGovernanceDecisionRepository();
  const reconstructionRepository = new InMemoryReconstructionPlanRepository();
  const validationRepository = new InMemoryValidationReportRepository();

  const captureService = new FixtureBrowserCaptureService();
  const normalizationService = new FixtureUINormalizationService();
  const classificationService = new RuleBasedFixtureClassificationService();
  const catalogService = new FixtureFigmaCatalogService();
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

  const catalogResult = await catalogService.loadCatalog(fixtures.productContext);

  if (!catalogResult.ok) {
    throw catalogResult.error;
  }

  await catalogRepository.save(catalogResult.value);

  const matchRequest = ComponentMatchRequestSchema.parse(fixtures.matchRequest);
  const matchResult = await matchingService.match(
    matchRequest,
    classifiedResult.value,
    catalogResult.value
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
        matchId: matchResult.value.id,
        reconstructionPlanId: reconstructionResult.value.id,
        validationReportId: validationResult.value.id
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
