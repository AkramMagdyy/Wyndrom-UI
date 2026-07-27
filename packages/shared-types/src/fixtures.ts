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
import { createWyndromProject } from "./contracts.js";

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

  const productContext: ProductContext = {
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
  };

  const captureRequest: ProductionPageCaptureRequest = {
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
  };

  const capture: ProductionPageCapture = {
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
        childElementIds: []
      }
    ],
    failures: []
  };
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
      sourceType: "fixture"
    },
    components: [
      {
        id: "button-primary",
        key: "button-primary-key",
        name: "Button/Primary",
        source: "fixture",
        properties: [
          {
            name: "State",
            type: "variant",
            defaultValue: "Default"
          }
        ],
        variants: [
          {
            property: "State",
            value: "Default"
          }
        ],
        nestedComponents: [],
        supportedElementTypes: ["button"],
        deprecated: false
      }
    ],
    componentSets: [
      {
        id: "button-set",
        name: "Button",
        componentIds: ["button-primary"]
      }
    ],
    variableCollections: [],
    variables: [],
    styles: [],
    catalogVersion: {
      schemaVersion: version,
      capturedAt: "2026-07-27T10:01:00.000Z"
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
