import { createStableId } from "./ids.js";
import {
  CURRENT_SCHEMA_VERSION,
  type SchemaVersion
} from "./versioning.js";
import type {
  ComponentMatch,
  ComponentMatchRequest,
  FigmaDesignSystemCatalog,
  FigmaReconstructionPlan,
  GovernanceDecision,
  NormalizedUIPage,
  ProductContext,
  ProductionPageCapture,
  ProductionPageCaptureRequest,
  ValidationReport,
  WyndromProject
} from "./contracts.js";
import {
  ProductContextSchema,
  ProductionPageCaptureRequestSchema,
  ProductionPageCaptureSchema,
  createWyndromProject
} from "./contracts.js";

const version: SchemaVersion = CURRENT_SCHEMA_VERSION;

export interface FoundationFixtureBundle {
  project: WyndromProject;
  productContext: ProductContext;
  captureRequest: ProductionPageCaptureRequest;
  capture: ProductionPageCapture;
  normalizedPage: NormalizedUIPage;
  catalog: FigmaDesignSystemCatalog;
  matchRequest: ComponentMatchRequest;
  match: ComponentMatch;
  governanceDecision: GovernanceDecision;
  reconstructionPlan: FigmaReconstructionPlan;
  validationReport: ValidationReport;
}

export const createFoundationFixtureBundle = (): FoundationFixtureBundle => {
  const project = createWyndromProject();
  const productContextId = createStableId("product", "fleetops");
  const captureRequestId = createStableId("capture_request", "userspage");
  const captureId = createStableId("capture", "userspage");
  const elementId = createStableId("element", "btncreate");
  const normalizedPageId = createStableId("normalized_page", "userspage");
  const normalizedElementId = createStableId("normalized_element", "btncreate");
  const catalogId = createStableId("catalog", "fleetds");
  const matchRequestId = createStableId("match", "requestbtncreate");
  const matchId = createStableId("match", "btncreate");
  const gapId = createStableId("review", "gapbtncreate");
  const decisionId = createStableId("decision", "btncreate");
  const reconstructionId = createStableId("reconstruction", "userspage");
  const validationId = createStableId("validation", "userspage");

  const productContext: ProductContext = ProductContextSchema.parse({
    schemaVersion: version,
    id: productContextId,
    projectId: project.id,
    productName: "FleetOps",
    productionEnvironment: {
      name: "production",
      baseUrl: "https://fleet.example.com"
    },
    designSystemSource: {
      type: "fixture",
      sourceId: "fleet-design-system"
    },
    defaultViewport: {
      width: 1440,
      height: 1024,
      deviceScaleFactor: 1
    },
    productTheme: "legacy-enterprise",
    captureConfiguration: {
      waitStrategy: "networkidle",
      timeoutMs: 15000
    },
    authenticationReference: {
      type: "secret-ref",
      referenceId: "vault://captures/fleetops-prod",
      description: "Fixture reference only"
    }
  });

  const captureRequest: ProductionPageCaptureRequest = ProductionPageCaptureRequestSchema.parse({
    schemaVersion: version,
    id: captureRequestId,
    productContextId,
    targetUrl: "https://fleet.example.com/users",
    viewport: {
      width: 1440,
      height: 1024,
      deviceScaleFactor: 1
    },
    timeoutMs: 15000,
    waitStrategy: "networkidle",
    authenticationReference: productContext.authenticationReference,
    captureTags: ["users", "desktop"],
    correlationId: "corr-foundation-demo"
  });

  const capture: ProductionPageCapture = ProductionPageCaptureSchema.parse({
    schemaVersion: version,
    id: captureId,
    requestId: captureRequestId,
    pageUrl: captureRequest.targetUrl,
    status: "COMPLETED",
    capturedAt: "2026-07-27T10:00:00.000Z",
    artifacts: [
      {
        id: createStableId("asset", "artifactshot"),
        kind: "screenshot",
        type: "VIEWPORT_SCREENSHOT",
        path: ".artifacts/users-page.png"
      }
    ],
    assets: [],
    elements: [
      {
        id: elementId,
        selector: "button[data-testid='create-user']",
        tagName: "button",
        role: "button",
        textContent: "Create user",
        visible: true,
        visibilityState: "VISIBLE",
        nodeType: "element",
        bounds: { x: 1160, y: 96, width: 120, height: 40 },
        attributes: {
          "data-testid": "create-user"
        },
        computedStyles: {
          backgroundColor: "#1D4ED8",
          color: "#FFFFFF",
          borderRadius: "8",
          fontSize: "14"
        },
        childElementIds: [],
        orderedChildIds: [],
        classList: [],
        ariaAttributes: {},
        dataAttributes: {
          "data-testid": "create-user"
        },
        cssVariables: [],
        pseudoElements: [],
        assetReferenceIds: [],
        framePath: [],
        sourcePath: ["html", "body", "main", "button[data-testid='create-user']"],
        warnings: []
      }
    ],
    failures: []
  });
  const buttonElement = capture.elements[0]!;

  const normalizedPage: NormalizedUIPage = {
    schemaVersion: version,
    id: normalizedPageId,
    captureId,
    productContextId,
    viewport: captureRequest.viewport,
    elements: [
      {
        schemaVersion: version,
        id: normalizedElementId,
        type: "button",
        name: "Create user button",
        visible: true,
        bounds: buttonElement.bounds,
        content: {
          text: "Create user"
        },
        style: {
          color: "#FFFFFF",
          backgroundColor: "#1D4ED8",
          borderRadius: 8
        },
        typography: {
          fontFamily: "Inter",
          fontSize: 14,
          fontWeight: 600,
          lineHeight: 20,
          letterSpacing: 0,
          textAlign: "center"
        },
        layoutStyle: {
          direction: "row",
          alignment: "center",
          justification: "center"
        },
        spacing: {
          top: 10,
          right: 16,
          bottom: 10,
          left: 16
        },
        border: {
          radius: 8
        },
        shadow: {},
        layoutRelationship: {
          childIds: [],
          order: 0
        },
        interaction: {
          interactive: true,
          disabled: false
        },
        accessibility: {
          role: "button",
          ariaLabel: "Create user"
        },
        assetReferences: [],
        traceability: {
          captureId,
          sourceElementId: elementId,
          selector: buttonElement.selector,
          pageUrl: capture.pageUrl
        }
      }
    ]
  };

  const catalog: FigmaDesignSystemCatalog = {
    schemaVersion: version,
    id: catalogId,
    fileReference: {
      fileKey: "fixture-fleet-ds",
      sourceType: "fixture",
      fileName: "Fleet Design System",
      fileVersion: "v1",
      lastModified: "2026-07-27T10:01:00.000Z",
      editorType: "figma"
    },
    pages: [
      {
        id: createStableId("page", "core"),
        pageId: "2:1",
        name: "Core",
        nodePath: ["Fleet Design System", "Core"]
      }
    ],
    components: [
      {
        id: "button-primary",
        key: "button-primary-key",
        figmaNodeId: "2:11",
        name: "Button/Primary",
        originalName: "Button/Primary",
        pageId: "2:1",
        pageName: "Core",
        parentPath: ["Fleet Design System", "Core"],
        source: "fixture",
        published: true,
        remote: false,
        componentSetId: "button-set",
        properties: [
          {
            name: "State",
            type: "variant",
            defaultValue: "Default",
            preferredValues: []
          }
        ],
        variantAxes: [
          {
            name: "State",
            values: ["Default"],
            originalNames: ["State"]
          }
        ],
        variants: [
          {
            property: "State",
            value: "Default",
            originalValue: "Default"
          }
        ],
        nestedComponents: [],
        supportedElementTypes: ["button"],
        inferredCategory: {
          category: "BUTTON",
          evidence: ["Fixture button component."],
          confidence: 0.95,
          reviewRecommended: false
        },
        dimensions: {
          width: 120,
          height: 40
        },
        visible: true,
        strokes: [],
        fills: ["SOLID"],
        effects: [],
        variableBindings: ["var-color-brand-600"],
        styleBindings: [],
        exportSettings: [],
        documentationLinks: [],
        deprecated: false,
        productMetadata: {},
        structuralFingerprint: "fixture-button-structure",
        visualSignature: {
          width: 120,
          height: 40,
          aspectRatio: 3,
          fillCategories: ["SOLID"],
          hasBorder: false,
          radius: 8,
          paddingDensity: "comfortable",
          hasIcon: false,
          hasShadow: false,
          typographySummary: "Inter-14"
        },
        textSummary: {
          hasTextNodes: true,
          fontFamilies: ["Inter"],
          fontSizes: [14],
          textStyleIds: [],
          variableBindingIds: []
        },
        warnings: [],
        nodeReference: {
          nodeId: "2:11",
          nodeName: "Button/Primary",
          nodeType: "COMPONENT",
          pageId: "2:1",
          path: ["Fleet Design System", "Core", "Button/Primary"]
        }
      }
    ],
    componentSets: [
      {
        id: "button-set",
        key: "button-set-key",
        name: "Button",
        nodeReference: {
          nodeId: "2:10",
          nodeName: "Button",
          nodeType: "COMPONENT_SET",
          pageId: "2:1",
          path: ["Fleet Design System", "Core", "Button"]
        },
        componentIds: ["button-primary"],
        variantAxes: [
          {
            name: "State",
            values: ["Default"],
            originalNames: ["State"]
          }
        ],
        missingVariantCombinations: [],
        defaultVariant: {
          State: "Default"
        },
        structuralDivergence: false,
        warnings: []
      }
    ],
    variableCollections: [],
    variables: [],
    styles: [],
    nestedRelationships: [],
    searchIndex: [
      {
        id: createStableId("search", "buttonprimary"),
        itemType: "component",
        itemId: "button-primary",
        text: "Button Primary State:Default",
        sourceReference: {
          nodeId: "2:11",
          nodeName: "Button/Primary",
          path: ["Fleet Design System", "Core", "Button/Primary"]
        },
        pageName: "Core",
        componentSetId: "button-set",
        componentCategory: "BUTTON",
        local: true,
        remote: false,
        published: true,
        deprecated: false,
        nestedComponentKeys: [],
        variableCollectionIds: []
      }
    ],
    warnings: [],
    catalogVersion: {
      schemaVersion: version,
      capturedAt: "2026-07-27T10:01:00.000Z",
      sourceFingerprint: "fixture-fleet-ds-v1",
      scannerVersion: "1.0.0",
      fileVersion: "v1",
      lastModified: "2026-07-27T10:01:00.000Z",
      incomplete: false
    }
  };

  const matchRequest: ComponentMatchRequest = {
    schemaVersion: version,
    id: matchRequestId,
    elementId: normalizedElementId,
    catalogId
  };

  const match: ComponentMatch = {
    schemaVersion: version,
    id: matchId,
    requestId: matchRequestId,
    normalizedElementId,
    status: "STRUCTURAL_MATCH",
    candidate: {
      componentId: "button-primary",
      componentName: "Button/Primary"
    },
    score: {
      overall: 0.91,
      breakdown: {
        semanticCompatibility: 1,
        structuralCompatibility: 0.95,
        behavioralCompatibility: 0.9,
        propertyCompatibility: 0.9,
        visualCompatibility: 0.8
      }
    },
    evidence: {
      semantic: ["button semantics align"],
      structural: ["single label button pattern aligns"],
      behavioral: ["interactive and enabled state supported"],
      property: ["existing state variant can be reused"],
      visual: ["minor styling differences can be normalized"]
    },
    differences: [
      {
        field: "backgroundColor",
        productionValue: "#1D4ED8",
        designSystemValue: "token.primary.600",
        note: "Use product theme token mapping later"
      }
    ],
    adaptation: {
      type: "reuse-with-variables",
      rationale: "Existing primary button can be reused with theme-aware color tokens.",
      requiresReview: false
    },
    humanReview: {
      required: false,
      reasons: []
    }
  };

  const governanceDecision: GovernanceDecision = {
    schemaVersion: version,
    id: decisionId,
    gapId,
    status: "PENDING_REVIEW",
    comments: [
      {
        id: createStableId("review", "comment1"),
        author: "system",
        message: "No immediate design-system change required for fixture flow.",
        createdAt: "2026-07-27T10:02:00.000Z"
      }
    ],
    auditTrail: [
      {
        id: createStableId("audit", "audit1"),
        action: "decision-created",
        actor: "system",
        createdAt: "2026-07-27T10:02:00.000Z"
      }
    ]
  };

  const reconstructionPlan: FigmaReconstructionPlan = {
    schemaVersion: version,
    id: reconstructionId,
    productContextId,
    normalizedPageId,
    status: "READY_FOR_REVIEW",
    nodes: [
      {
        id: createStableId("reconstruction", "node1"),
        type: "component-instance",
        sourceMatchId: matchId,
        componentInstance: {
          componentId: "button-primary",
          appliedVariants: {
            State: "Default"
          }
        },
        variableBindings: [],
        autoLayout: {
          direction: "row",
          gap: 0
        }
      }
    ]
  };

  const validationReport: ValidationReport = {
    schemaVersion: version,
    id: validationId,
    reconstructionPlanId: reconstructionId,
    findings: [
      {
        id: createStableId("validation", "finding1"),
        type: "review-required",
        severity: "INFO",
        message: "Fixture validation only; no pixel comparison executed."
      }
    ],
    metrics: [
      {
        name: "design-system-reuse-rate",
        value: 1,
        unit: "ratio"
      }
    ]
  };

  return {
    project,
    productContext,
    captureRequest,
    capture,
    normalizedPage,
    catalog,
    matchRequest,
    match,
    governanceDecision,
    reconstructionPlan,
    validationReport
  };
};
