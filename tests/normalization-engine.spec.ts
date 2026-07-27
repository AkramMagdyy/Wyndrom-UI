import { describe, expect, it } from "vitest";

import { FixtureBrowserCaptureService } from "@wyndrom/browser-capture";
import {
  InMemoryNormalizationRequestRepository,
  InMemoryNormalizationStatusRepository,
  InMemoryNormalizedPageRepository
} from "@wyndrom/persistence";
import {
  ProductionUINormalizationService,
  createNormalizationRequest
} from "@wyndrom/production-model";
import {
  CURRENT_SCHEMA_VERSION,
  ProductionPageCaptureSchema,
  createFoundationFixtureBundle,
  createStableId
} from "@wyndrom/shared-types";

const createRawCapture = () => {
  const fixtures = createFoundationFixtureBundle();

  return {
    fixtures,
    capture: fixtures.capture
  };
};

const createWrapperCapture = () => {
  const { fixtures } = createRawCapture();
  const rootId = createStableId("element", "wrapperroot");
  const childId = createStableId("element", "wrapperchild");

  return ProductionPageCaptureSchema.parse({
    ...fixtures.capture,
    id: createStableId("capture", "wrapper"),
    requestId: createStableId("capture_request", "wrapper"),
    pageUrl: "https://fleet.example.com/fixtures/wrapper",
    finalUrl: "https://fleet.example.com/fixtures/wrapper",
    rootElementIds: [rootId],
    elements: [
      {
        id: rootId,
        selector: "div.wrapper",
        tagName: "div",
        nodeType: "element",
        visible: true,
        visibilityState: "VISIBLE",
        bounds: {
          x: 100,
          y: 100,
          width: 140,
          height: 48,
          top: 100,
          right: 240,
          bottom: 148,
          left: 100,
          viewportRelativeBounds: { x: 100, y: 100, width: 140, height: 48 },
          documentRelativeBounds: { x: 100, y: 100, width: 140, height: 48 },
          scrollOffset: { x: 0, y: 0 },
          transformMatrix: [],
          zIndex: "0",
          positionType: "static"
        },
        attributes: {},
        computedStyles: {
          display: "block",
          position: "static"
        },
        childElementIds: [childId],
        orderedChildIds: [childId],
        classList: [],
        ariaAttributes: {},
        dataAttributes: {},
        cssVariables: [],
        pseudoElements: [],
        assetReferenceIds: [],
        framePath: [],
        sourcePath: ["html", "body", "main", "div.wrapper"],
        warnings: []
      },
      {
        id: childId,
        selector: "button.primary",
        tagName: "button",
        role: "button",
        nodeType: "element",
        textContent: "Save",
        visible: true,
        visibilityState: "VISIBLE",
        bounds: {
          x: 100,
          y: 100,
          width: 140,
          height: 48,
          top: 100,
          right: 240,
          bottom: 148,
          left: 100,
          viewportRelativeBounds: { x: 100, y: 100, width: 140, height: 48 },
          documentRelativeBounds: { x: 100, y: 100, width: 140, height: 48 },
          scrollOffset: { x: 0, y: 0 },
          transformMatrix: [],
          zIndex: "1",
          positionType: "static"
        },
        attributes: {},
        computedStyles: {
          display: "flex",
          position: "static",
          color: "#FFFFFF",
          "background-color": "#1D4ED8",
          "border-radius": "8px",
          gap: "8px"
        },
        childElementIds: [],
        orderedChildIds: [],
        classList: [],
        ariaAttributes: {},
        dataAttributes: {},
        cssVariables: [],
        pseudoElements: [],
        interaction: {
          clickable: true,
          focusable: true,
          keyboardReachable: true,
          formControl: false,
          link: false,
          expandable: false,
          selectable: false,
          draggable: false,
          scrollable: false,
          disabled: false,
          readOnly: false,
          hoverStyleDetected: false,
          eventListenerHints: []
        },
        accessibility: {
          disabled: false,
          selected: false,
          expanded: false,
          checked: false,
          required: false,
          readOnly: false,
          nativeRole: "button",
          accessibleName: "Save"
        },
        assetReferenceIds: [],
        framePath: [],
        sourcePath: ["html", "body", "main", "div.wrapper", "button.primary"],
        warnings: []
      }
    ],
    warnings: [],
    failures: [],
    truncated: false,
    captureEngineVersion: "fixture"
  });
};

const createRepeatedCapture = () => {
  const { fixtures } = createRawCapture();
  const rootId = createStableId("element", "repeatedroot");
  const childIds = [1, 2, 3].map((index) => createStableId("element", `repeateditem${index}`));

  return ProductionPageCaptureSchema.parse({
    ...fixtures.capture,
    id: createStableId("capture", "repeated"),
    requestId: createStableId("capture_request", "repeated"),
    pageUrl: "https://fleet.example.com/fixtures/repeated",
    finalUrl: "https://fleet.example.com/fixtures/repeated",
    rootElementIds: [rootId],
    elements: [
      {
        id: rootId,
        selector: "div.actions",
        tagName: "div",
        nodeType: "element",
        visible: true,
        visibilityState: "VISIBLE",
        bounds: {
          x: 120,
          y: 80,
          width: 420,
          height: 56,
          top: 80,
          right: 540,
          bottom: 136,
          left: 120,
          viewportRelativeBounds: { x: 120, y: 80, width: 420, height: 56 },
          documentRelativeBounds: { x: 120, y: 80, width: 420, height: 56 },
          scrollOffset: { x: 0, y: 0 },
          transformMatrix: [],
          zIndex: "0",
          positionType: "static"
        },
        attributes: {},
        computedStyles: {
          display: "flex",
          position: "static",
          gap: "12px"
        },
        childElementIds: childIds,
        orderedChildIds: childIds,
        classList: [],
        ariaAttributes: {},
        dataAttributes: {},
        cssVariables: [],
        pseudoElements: [],
        assetReferenceIds: [],
        framePath: [],
        sourcePath: ["html", "body", "main", "div.actions"],
        warnings: []
      },
      ...childIds.map((id, index) => ({
        id,
        selector: `button.action:nth-of-type(${index + 1})`,
        tagName: "button",
        role: "button" as const,
        nodeType: "element" as const,
        textContent: `Action ${index + 1}`,
        visible: true,
        visibilityState: "VISIBLE" as const,
        bounds: {
          x: 120 + index * 144,
          y: 80,
          width: 132,
          height: 40,
          top: 80,
          right: 252 + index * 144,
          bottom: 120,
          left: 120 + index * 144,
          viewportRelativeBounds: {
            x: 120 + index * 144,
            y: 80,
            width: 132,
            height: 40
          },
          documentRelativeBounds: {
            x: 120 + index * 144,
            y: 80,
            width: 132,
            height: 40
          },
          scrollOffset: { x: 0, y: 0 },
          transformMatrix: [],
          zIndex: "1",
          positionType: "static"
        },
        attributes: {},
        computedStyles: {
          display: "flex",
          position: "static",
          color: "#111827",
          "background-color": "#FFFFFF",
          "border-radius": "8px",
          gap: "8px"
        },
        childElementIds: [],
        orderedChildIds: [],
        classList: [],
        ariaAttributes: {},
        dataAttributes: {},
        cssVariables: [],
        pseudoElements: [],
        interaction: {
          clickable: true,
          focusable: true,
          keyboardReachable: true,
          formControl: false,
          link: false,
          expandable: false,
          selectable: false,
          draggable: false,
          scrollable: false,
          disabled: false,
          readOnly: false,
          hoverStyleDetected: false,
          eventListenerHints: []
        },
        accessibility: {
          disabled: false,
          selected: false,
          expanded: false,
          checked: false,
          required: false,
          readOnly: false,
          nativeRole: "button",
          accessibleName: `Action ${index + 1}`
        },
        assetReferenceIds: [],
        framePath: [],
        sourcePath: ["html", "body", "main", "div.actions", `button:nth-of-type(${index + 1})`],
        warnings: []
      }))
    ],
    warnings: [],
    failures: [],
    truncated: false
  });
};

describe("production UI normalization engine", () => {
  it("validates request and capture compatibility", async () => {
    const { fixtures } = createRawCapture();
    const service = new ProductionUINormalizationService();
    const request = createNormalizationRequest(fixtures.capture, fixtures.productContext, {
      maximumTreeDepth: 8
    });

    const result = await service.normalizeCapture(
      {
        ...request,
        captureId: createStableId("capture", "mismatch")
      },
      fixtures.capture,
      fixtures.productContext
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("infers form layout and field-label relationships from fixture capture", async () => {
    const fixtures = createFoundationFixtureBundle();
    const captureService = new FixtureBrowserCaptureService();
    const captureResult = await captureService.capture({
      ...fixtures.captureRequest,
      targetUrl: "https://fleet.example.com/fixtures/form"
    });

    expect(captureResult.ok).toBe(true);
    if (!captureResult.ok) {
      return;
    }

    const service = new ProductionUINormalizationService();
    const normalizedResult = await service.normalize(captureResult.value, fixtures.productContext);

    expect(normalizedResult.ok).toBe(true);
    if (!normalizedResult.ok) {
      return;
    }

    expect(
      normalizedResult.value.elements.some((element) => element.layout.mode === "FLEX_COLUMN")
    ).toBe(true);
    expect(
      normalizedResult.value.relationships.some(
        (relationship) => relationship.relationshipType === "LABELS"
      )
    ).toBe(true);
  });

  it("simplifies meaningless wrappers while preserving source traceability", async () => {
    const { fixtures } = createRawCapture();
    const capture = createWrapperCapture();
    const service = new ProductionUINormalizationService();
    const result = await service.normalize(capture, fixtures.productContext);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.elements).toHaveLength(1);
    expect(result.value.rootElementIds).toHaveLength(1);
    expect(result.value.elements[0]?.sourceTraceability.simplifiedSourceElementIds).toContain(
      createStableId("element", "wrapperroot")
    );
  });

  it("detects repeated structures deterministically", async () => {
    const { fixtures } = createRawCapture();
    const capture = createRepeatedCapture();
    const service = new ProductionUINormalizationService();

    const first = await service.normalize(capture, fixtures.productContext);
    const second = await service.normalize(capture, fixtures.productContext);

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) {
      return;
    }

    expect(first.value.repeatedPatterns).toHaveLength(1);
    expect(first.value.repeatedPatterns[0]?.memberElementIds).toHaveLength(3);
    expect(first.value.repeatedPatterns).toEqual(second.value.repeatedPatterns);
  });

  it("marks incomplete complex captures as partial and preserves structural warnings", async () => {
    const fixtures = createFoundationFixtureBundle();
    const captureService = new FixtureBrowserCaptureService();
    const captureResult = await captureService.capture({
      ...fixtures.captureRequest,
      targetUrl: "https://fleet.example.com/fixtures/complex",
      captureMode: "FULL_PAGE",
      maxElementCount: 20
    });

    expect(captureResult.ok).toBe(true);
    if (!captureResult.ok) {
      return;
    }

    const service = new ProductionUINormalizationService();
    const normalizedResult = await service.normalize(captureResult.value, fixtures.productContext);

    expect(normalizedResult.ok).toBe(true);
    if (!normalizedResult.ok) {
      return;
    }

    expect(normalizedResult.value.status).toBe("PARTIALLY_COMPLETED");
    expect(normalizedResult.value.warnings.some((warning) => warning.code === "INACCESSIBLE_IFRAME")).toBe(true);
  });

  it("persists request, status, page, and report through repository abstractions", async () => {
    const fixtures = createFoundationFixtureBundle();
    const captureService = new FixtureBrowserCaptureService();
    const captureResult = await captureService.capture({
      ...fixtures.captureRequest,
      targetUrl: "https://fleet.example.com/fixtures/table"
    });

    expect(captureResult.ok).toBe(true);
    if (!captureResult.ok) {
      return;
    }

    const repositories = {
      requests: new InMemoryNormalizationRequestRepository(),
      statuses: new InMemoryNormalizationStatusRepository(),
      pages: new InMemoryNormalizedPageRepository()
    };
    const service = new ProductionUINormalizationService(repositories);
    const result = await service.normalize(captureResult.value, fixtures.productContext, {
      maximumTreeDepth: 10
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const requestId = createStableId(
      "normalization_request",
      captureResult.value.id.replace("capture_", "")
    );
    const savedRequest = await repositories.requests.getById(requestId);
    const savedStatus = await service.getStatus(result.value.id);
    const savedPage = await service.getNormalizedPage(result.value.id);
    const savedReport = await service.getAnalysisReport(result.value.id);

    expect(savedRequest?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(savedStatus?.status).toBe(result.value.status);
    expect(savedPage?.id).toBe(result.value.id);
    expect(savedReport?.normalizationId).toBe(result.value.id);
  });
});
