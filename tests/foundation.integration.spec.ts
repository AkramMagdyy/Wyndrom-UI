import { describe, expect, it } from "vitest";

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
import { createFoundationFixtureBundle } from "@wyndrom/shared-types";
import { RuleBasedFixtureClassificationService } from "@wyndrom/ui-classifier";
import { FixtureValidationService } from "@wyndrom/validation-engine";

describe("foundation integration flow", () => {
  it("threads fixture artifacts through the full foundation pipeline", async () => {
    const fixtures = createFoundationFixtureBundle();
    const projectRepository = new InMemoryProjectRepository<typeof fixtures.project>();
    const productRepository = new InMemoryProductContextRepository();
    const captureRepository = new InMemoryCaptureRepository();
    const catalogRepository = new InMemoryFigmaCatalogRepository();
    const matchRepository = new InMemoryComponentMatchRepository();
    const decisionRepository = new InMemoryGovernanceDecisionRepository();
    const reconstructionRepository = new InMemoryReconstructionPlanRepository();
    const validationRepository = new InMemoryValidationReportRepository();

    await projectRepository.save(fixtures.project);
    await productRepository.save(fixtures.productContext);

    const captureResult = await new FixtureBrowserCaptureService().capture(
      fixtures.captureRequest
    );
    expect(captureResult.ok).toBe(true);
    if (!captureResult.ok) {
      return;
    }

    await captureRepository.save(captureResult.value);

    const normalizedResult = await new FixtureUINormalizationService().normalize(
      captureResult.value,
      fixtures.productContext
    );
    expect(normalizedResult.ok).toBe(true);
    if (!normalizedResult.ok) {
      return;
    }

    const classifiedResult = await new RuleBasedFixtureClassificationService().classify(
      normalizedResult.value
    );
    expect(classifiedResult.ok).toBe(true);
    if (!classifiedResult.ok) {
      return;
    }

    const catalogResult = await new FixtureFigmaCatalogService().loadCatalog(
      fixtures.productContext
    );
    expect(catalogResult.ok).toBe(true);
    if (!catalogResult.ok) {
      return;
    }

    await catalogRepository.save(catalogResult.value);

    const matchResult = await new FixtureComponentMatchingService().match(
      fixtures.matchRequest,
      classifiedResult.value,
      catalogResult.value
    );
    expect(matchResult.ok).toBe(true);
    if (!matchResult.ok) {
      return;
    }

    await matchRepository.save(matchResult.value);

    const governanceResult = await new FixtureGovernanceReviewService().review(
      matchResult.value
    );
    expect(governanceResult.ok).toBe(true);
    if (!governanceResult.ok) {
      return;
    }

    await decisionRepository.save(governanceResult.value.decision);

    const reconstructionResult = await new FixtureReconstructionPlanningService().plan(
      normalizedResult.value,
      matchResult.value,
      governanceResult.value.decision
    );
    expect(reconstructionResult.ok).toBe(true);
    if (!reconstructionResult.ok) {
      return;
    }

    await reconstructionRepository.save(reconstructionResult.value);

    const validationResult = await new FixtureValidationService().validate(
      normalizedResult.value,
      reconstructionResult.value
    );
    expect(validationResult.ok).toBe(true);
    if (!validationResult.ok) {
      return;
    }

    await validationRepository.save(validationResult.value);

    await expect(catalogRepository.getById(fixtures.catalog.id)).resolves.toEqual(
      fixtures.catalog
    );
    await expect(matchRepository.getById(fixtures.match.id)).resolves.toEqual(
      expect.objectContaining({
        id: fixtures.match.id,
        classificationId: fixtures.match.classificationId
      })
    );
    await expect(validationRepository.getById(fixtures.validationReport.id)).resolves.toEqual(
      fixtures.validationReport
    );
  });
});
