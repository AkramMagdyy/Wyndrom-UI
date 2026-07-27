import { describe, expect, it } from "vitest";

import { FixtureBrowserCaptureService } from "@wyndrom/browser-capture";
import {
  InMemoryClassificationRequestRepository,
  InMemoryClassificationResultRepository,
  InMemoryClassificationStatusRepository
} from "@wyndrom/persistence";
import { FixtureUINormalizationService } from "@wyndrom/production-model";
import { createFoundationFixtureBundle, type NormalizedUIPage } from "@wyndrom/shared-types";
import { ProductionUIClassificationService } from "@wyndrom/ui-classifier";

const createService = () =>
  new ProductionUIClassificationService({
    requests: new InMemoryClassificationRequestRepository(),
    statuses: new InMemoryClassificationStatusRepository(),
    results: new InMemoryClassificationResultRepository()
  });

const normalizeFixture = async (targetUrl: string) => {
  const fixtures = createFoundationFixtureBundle();
  const captureService = new FixtureBrowserCaptureService();
  const normalizationService = new FixtureUINormalizationService();
  const captureResult = await captureService.capture({
    ...fixtures.captureRequest,
    targetUrl
  });

  expect(captureResult.ok).toBe(true);
  if (!captureResult.ok) {
    throw captureResult.error;
  }

  const normalizedResult = await normalizationService.normalize(
    captureResult.value,
    fixtures.productContext
  );

  expect(normalizedResult.ok).toBe(true);
  if (!normalizedResult.ok) {
    throw normalizedResult.error;
  }

  return {
    fixtures,
    normalizedPage: normalizedResult.value
  };
};

const createTablePage = (): NormalizedUIPage => {
  const fixtures = createFoundationFixtureBundle();
  const rootId = "normalized_element_tablecontainer";
  const rowId = "normalized_element_tablerow";
  const statusId = "normalized_element_statusbadge";

  return {
    ...fixtures.normalizedPage,
    id: "normalization_tablefixture",
    normalizationId: "normalization_tablefixture",
    rootElementIds: [rootId],
    elements: [
      {
        ...fixtures.normalizedPage.elements[0]!,
        id: rootId,
        type: "table",
        normalizedType: "TABLE_STRUCTURE",
        name: "User table",
        sourceElementIds: ["element_tablefixture"],
        childIds: [rowId, statusId],
        layoutRelationship: {
          childIds: [rowId, statusId],
          order: 0
        },
        interaction: {
          interactive: false,
          disabled: false
        },
        accessibility: {
          role: "table"
        },
        style: {},
        semanticEvidence: {
          verifiedRole: "table",
          evidence: ["Fixture table semantics."]
        },
        structuralMetadata: {
          ...fixtures.normalizedPage.elements[0]!.structuralMetadata,
          tableLike: true
        }
      },
      {
        ...fixtures.normalizedPage.elements[0]!,
        id: rowId,
        type: "container",
        normalizedType: "ROW",
        name: "User row",
        sourceElementIds: ["element_tablerow"],
        childIds: [],
        parentId: rootId,
        layoutRelationship: {
          parentId: rootId,
          childIds: [],
          order: 0
        },
        interaction: {
          interactive: false,
          disabled: false
        },
        accessibility: {},
        style: {},
        semanticEvidence: {
          evidence: ["Fixture row semantics."]
        }
      },
      {
        ...fixtures.normalizedPage.elements[0]!,
        id: statusId,
        type: "text",
        normalizedType: "TEXT",
        name: "Active status",
        sourceElementIds: ["element_statusbadge"],
        childIds: [],
        parentId: rowId,
        content: {
          text: "Active",
          textRuns: [
            {
              text: "Active",
              start: 0,
              end: 6
            }
          ],
          truncated: false,
          ellipsisDetected: false
        },
        interaction: {
          interactive: false,
          disabled: false
        },
        accessibility: {},
        style: {},
        geometry: {
          ...fixtures.normalizedPage.elements[0]!.geometry,
          width: 72,
          height: 24
        },
        layoutRelationship: {
          parentId: rowId,
          childIds: [],
          order: 1
        },
        semanticEvidence: {
          evidence: ["Fixture status text."]
        }
      }
    ],
    repeatedPatterns: [
      {
        id: "pattern_tablefixture",
        patternId: "pattern_tablefixture",
        memberElementIds: [rowId],
        commonParentId: rootId,
        structuralFingerprint: "table-row",
        variationSummary: [],
        confidence: {
          confidenceScore: 0.8,
          confidenceLevel: "HIGH",
          evidenceItems: [],
          ruleIdentifiers: [],
          reviewRequired: false
        },
        minimumOccurrenceCount: 1
      }
    ]
  };
};

describe("production UI classification engine", () => {
  it("persists request, status, and result for a classified page", async () => {
    const fixtures = createFoundationFixtureBundle();
    const service = createService();
    const result = await service.classify(fixtures.normalizedPage);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const status = await service.getStatus(result.value.id);
    const stored = await service.getResult(result.value.id);

    expect(status?.status).toBe(result.value.status);
    expect(stored?.id).toBe(result.value.id);
    expect(stored?.ruleSetVersion).toBe("1.0.0");
  });

  it("classifies form controls and detects form field compounds", async () => {
    const { normalizedPage } = await normalizeFixture("https://fleet.example.com/fixtures/form");
    const service = createService();
    const result = await service.classify(normalizedPage);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const categories = result.value.elementClassifications.map((item) => item.category);
    expect(categories).toContain("TEXT_INPUT");
    expect(categories).toContain("SELECT");
    expect(categories).toContain("CHECKBOX");
    expect(result.value.compoundClassifications.some((item) => item.category === "FORM_FIELD")).toBe(
      true
    );
  });

  it("classifies table structures and status badges from a normalized table page", async () => {
    const normalizedPage = createTablePage();
    const service = createService();
    const result = await service.classify(normalizedPage);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.elementClassifications.some((item) => item.category === "TABLE")).toBe(true);
    expect(
      result.value.elementClassifications.some((item) => item.category === "STATUS_BADGE")
    ).toBe(true);
    expect(result.value.patternClassifications.length).toBeGreaterThan(0);
  });

  it("supports category and review queries over the persisted result", async () => {
    const { normalizedPage } = await normalizeFixture("https://fleet.example.com/fixtures/form");
    const service = createService();
    const result = await service.classify(normalizedPage);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const inputs = await service.queryByCategory(result.value.id, "TEXT_INPUT");
    const reviewRequired = await service.queryReviewRequired(result.value.id);
    const compounds = await service.queryCompounds(result.value.id);

    expect(inputs.length).toBeGreaterThan(0);
    expect(compounds.some((item) => item.category === "FORM_FIELD")).toBe(true);
    expect(Array.isArray(reviewRequired)).toBe(true);
  });

  it("marks structurally weak elements as unknown and review-required", async () => {
    const fixtures = createFoundationFixtureBundle();
    const page: NormalizedUIPage = {
      ...fixtures.normalizedPage,
      elements: fixtures.normalizedPage.elements.map((element) => ({
        ...element,
        id: element.id.replace("normalized_element_", "normalized_element_generic"),
        type: "group",
        normalizedType: "GROUP",
        accessibility: {},
        semanticEvidence: {
          evidence: []
        },
        interaction: {
          interactive: false,
          disabled: false
        },
        style: {},
        content: {
          textRuns: [],
          truncated: false,
          ellipsisDetected: false
        }
      })),
      rootElementIds: fixtures.normalizedPage.rootElementIds.map((id) =>
        id.replace("normalized_element_", "normalized_element_generic")
      )
    };
    const service = createService();
    const result = await service.classify(page, {
      reviewThreshold: 0.7
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.elementClassifications[0]?.category).toBe("UNKNOWN");
    expect(result.value.reviewItems.length).toBeGreaterThan(0);
  });
});
