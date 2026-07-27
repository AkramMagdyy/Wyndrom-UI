import { describe, expect, it } from "vitest";

import { FixtureBrowserCaptureService } from "@wyndrom/browser-capture";
import {
  FixtureComponentMatchingService,
  ProductionComponentMatchingService
} from "@wyndrom/component-matcher";
import { FixtureFigmaCatalogService } from "@wyndrom/figma-catalog";
import { InMemoryComponentMatchRepository } from "@wyndrom/persistence";
import { FixtureUINormalizationService } from "@wyndrom/production-model";
import {
  ComponentMatchRequestSchema,
  createFoundationFixtureBundle,
  type UIClassificationResult
} from "@wyndrom/shared-types";
import { RuleBasedFixtureClassificationService } from "@wyndrom/ui-classifier";

const createClassificationFixture = async (): Promise<{
  fixtures: ReturnType<typeof createFoundationFixtureBundle>;
  classification: UIClassificationResult;
}> => {
  const fixtures = createFoundationFixtureBundle();
  const captureResult = await new FixtureBrowserCaptureService().capture(fixtures.captureRequest);
  expect(captureResult.ok).toBe(true);
  if (!captureResult.ok) {
    throw captureResult.error;
  }

  const normalizedResult = await new FixtureUINormalizationService().normalize(
    captureResult.value,
    fixtures.productContext
  );
  expect(normalizedResult.ok).toBe(true);
  if (!normalizedResult.ok) {
    throw normalizedResult.error;
  }

  const classificationResult = await new RuleBasedFixtureClassificationService().classify(
    normalizedResult.value
  );
  expect(classificationResult.ok).toBe(true);
  if (!classificationResult.ok) {
    throw classificationResult.error;
  }

  return {
    fixtures,
    classification: classificationResult.value
  };
};

describe("production-to-Figma component matching engine", () => {
  it("matches the primary fixture button and persists queryable results", async () => {
    const repository = new InMemoryComponentMatchRepository();
    const service = new FixtureComponentMatchingService({
      requests: repository,
      results: repository
    });
    const { fixtures, classification } = await createClassificationFixture();
    const catalogResult = await new FixtureFigmaCatalogService().loadCatalog(
      fixtures.productContext
    );

    expect(catalogResult.ok).toBe(true);
    if (!catalogResult.ok) {
      return;
    }

    const result = await service.match(
      ComponentMatchRequestSchema.parse(fixtures.matchRequest),
      classification,
      catalogResult.value
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const buttonMatch = result.value.elementMatches.find(
      (item) => item.bestCandidate?.candidate.figmaComponentId === "button-primary"
    );

    expect(buttonMatch).toBeDefined();
    expect(buttonMatch?.status).toBe("STRUCTURAL_MATCH");

    const structural = await service.queryStructuralMatches(result.value.id);
    const report = await service.getReport(result.value.id);

    expect(structural.some((item) => item.bestCandidate?.candidate.figmaComponentId === "button-primary")).toBe(true);
    expect(report?.overallCoverage.totalClassifiedProductionElements).toBe(
      result.value.elementMatches.length
    );
    expect(report?.designSystemReuse.existingComponentAdaptationRate).toBeGreaterThanOrEqual(0);
  });

  it("fails fast when the requested catalog version does not match the provided catalog", async () => {
    const service = new ProductionComponentMatchingService();
    const { fixtures, classification } = await createClassificationFixture();
    const catalogResult = await new FixtureFigmaCatalogService().loadCatalog(
      fixtures.productContext
    );

    expect(catalogResult.ok).toBe(true);
    if (!catalogResult.ok) {
      return;
    }

    const mismatchRequest = ComponentMatchRequestSchema.parse({
      ...fixtures.matchRequest,
      figmaCatalogVersion: "outdated-version"
    });

    const result = await service.match(
      mismatchRequest,
      classification,
      catalogResult.value
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("VALIDATION_ERROR");
    expect(result.error.message).toContain("figmaCatalogVersion");
  });

  it("produces a no-match gap and review item for product-specific unsupported patterns", async () => {
    const service = new ProductionComponentMatchingService();
    const { fixtures, classification } = await createClassificationFixture();
    const catalogResult = await new FixtureFigmaCatalogService().loadCatalog(
      fixtures.productContext
    );

    expect(catalogResult.ok).toBe(true);
    if (!catalogResult.ok) {
      return;
    }

    const productSpecificClassification: UIClassificationResult = {
      ...classification,
      elementClassifications: classification.elementClassifications.map((item) => ({
        ...item,
        category: "PRODUCT_SPECIFIC_COMPONENT",
        categoryGroup: "PRODUCT_SPECIFIC",
        domainTags: ["vehicle", "monitoring"],
        reviewRequired: true
      }))
    };

    const result = await service.match(
      ComponentMatchRequestSchema.parse(fixtures.matchRequest),
      productSpecificClassification,
      {
        ...catalogResult.value,
        components: []
      }
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(
      result.value.elementMatches.every((item) => item.status === "REQUIRES_HUMAN_REVIEW")
    ).toBe(true);
    expect(
      result.value.designSystemGaps.every((gap) => gap.type === "MISSING_PRODUCT_EXTENSION")
    ).toBe(true);
    expect(result.value.reviewItems.length).toBe(result.value.elementMatches.length);
  });
});
