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
  NormalizedUIPageSchema,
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
  const classificationId = createStableId("classification_result", "normalizationuserspage");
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

  const normalizedPage: NormalizedUIPage = NormalizedUIPageSchema.parse({
    schemaVersion: version,
    id: normalizedPageId,
    normalizationId: normalizedPageId,
    captureId,
    projectId: project.id,
    productId: productContextId,
    productContextId,
    pageMetadata: {
      pageUrl: capture.pageUrl,
      sourceStatus: capture.status,
      captureWarnings: [],
      truncated: false
    },
    viewport: captureRequest.viewport,
    documentBounds: {
      x: 0,
      y: 0,
      width: 1440,
      height: 1024,
      top: 0,
      right: 1440,
      bottom: 1024,
      left: 0,
      viewportRelativeBounds: {
        x: 0,
        y: 0,
        width: 1440,
        height: 1024
      },
      documentRelativeBounds: {
        x: 0,
        y: 0,
        width: 1440,
        height: 1024
      },
      scrollOffset: {
        x: 0,
        y: 0
      },
      transformMatrix: [],
      zIndex: "0",
      positionType: "static"
    },
    rootElementIds: [normalizedElementId],
    elements: [
      {
        schemaVersion: version,
        id: normalizedElementId,
        type: "button",
        normalizedType: "CONTROL",
        name: "Create user button",
        sourceElementIds: [elementId],
        childIds: [],
        order: 0,
        visible: true,
        bounds: buttonElement.bounds,
        content: {
          text: "Create user",
          textRuns: [
            {
              text: "Create user",
              start: 0,
              end: 11
            }
          ],
          truncated: false,
          ellipsisDetected: false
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
        },
        semanticEvidence: {
          verifiedRole: "button",
          labelText: "Create user",
          evidence: ["Fixture semantic button evidence."]
        },
        geometry: {
          documentBounds: {
            ...buttonElement.bounds,
            top: 96,
            right: 1280,
            bottom: 136,
            left: 1160,
            viewportRelativeBounds: {
              x: 1160,
              y: 96,
              width: 120,
              height: 40
            },
            documentRelativeBounds: {
              x: 1160,
              y: 96,
              width: 120,
              height: 40
            },
            scrollOffset: {
              x: 0,
              y: 0
            },
            transformMatrix: [],
            zIndex: "0",
            positionType: "static"
          },
          width: 120,
          height: 40,
          centerX: 1220,
          centerY: 116,
          aspectRatio: 3,
          rotation: 0,
          scale: 1,
          transform: [],
          coordinateSpace: "DOCUMENT_CSS_PIXELS"
        },
        layout: {
          mode: "FLEX_ROW",
          direction: "row",
          wrap: false,
          gap: 8,
          rowGap: null,
          columnGap: null,
          padding: {
            top: 10,
            right: 16,
            bottom: 10,
            left: 16
          },
          overflow: {
            x: "visible",
            y: "visible"
          },
          scrollBehavior: {
            scrollDirection: "NONE",
            isVirtualizedCandidate: false
          },
          rawLayoutEvidence: ["display:flex"],
          inferredLayout: "FLEX_ROW",
          inferenceReason: "Fixture button layout is horizontally centered.",
          autoLayout: {
            suitable: true,
            suggestedDirection: "row",
            suggestedPadding: {
              top: 10,
              right: 16,
              bottom: 10,
              left: 16
            },
            suggestedGap: 8,
            suggestedWrapping: false,
            requiresAbsolutePositioning: false,
            overlappingChildren: false,
            reviewRequired: false
          }
        },
        assets: [],
        visibility: {
          visible: true,
          visibilityState: "VISIBLE",
          clipped: false,
          partiallyVisible: false
        },
        sourceTraceability: {
          captureId,
          pageUrl: capture.pageUrl,
          primarySourceElementId: elementId,
          primarySelector: buttonElement.selector,
          sourceElementIds: [elementId],
          contributingSources: [
            {
              sourceElementId: elementId,
              selector: buttonElement.selector,
              role: "button",
              tagName: "button",
              contribution: "DIRECT"
            }
          ],
          simplifiedSourceElementIds: [],
          preservedRawEvidence: true
        },
        structuralMetadata: {
          wrapperDepth: 0,
          simplifiedWrapper: false,
          mergedTextNodes: false,
          inferredContainer: false,
          tableLike: false,
          formLike: false,
          overlaps: [],
          sticky: false,
          fixed: false,
          clippedChildren: false
        },
        confidence: {
          confidenceScore: 0.95,
          confidenceLevel: "HIGH",
          evidenceItems: [
            {
              kind: "VERIFIED_EVIDENCE",
              detail: "Fixture button carries verified semantic role evidence.",
              ruleIdentifier: "fixture-button"
            }
          ],
          ruleIdentifiers: ["fixture-button"],
          reviewRequired: false
        },
        warnings: []
      }
    ],
    relationships: [],
    regions: [],
    repeatedPatterns: [],
    assets: [],
    warnings: [],
    statistics: {
      sourceElementCount: 1,
      normalizedElementCount: 1,
      filteredElementCount: 0,
      simplifiedWrapperCount: 0,
      mergedElementCount: 0,
      inferredGroupCount: 0,
      flexRowContainers: 1,
      flexColumnContainers: 0,
      gridContainers: 0,
      flowContainers: 0,
      absoluteLayoutGroups: 0,
      overlapGroups: 0,
      scrollContainers: 0,
      stickyElements: 0,
      fixedElements: 0,
      tableLikeStructures: 0,
      formLikeStructures: 0,
      overlayStructures: 0
    },
    report: {
      id: createStableId("report", "userspage"),
      captureId,
      normalizationId: normalizedPageId,
      sourceStatus: capture.status,
      sourceCoverage: {
        sourceElementCount: 1,
        normalizedElementCount: 1,
        filteredElementCount: 0,
        simplifiedWrapperCount: 0,
        mergedElementCount: 0,
        inferredGroupCount: 0
      },
      layoutSummary: {
        flexRowContainers: 1,
        flexColumnContainers: 0,
        gridContainers: 0,
        flowContainers: 0,
        absoluteLayoutGroups: 0,
        overlapGroups: 0,
        scrollContainers: 0,
        stickyElements: 0,
        fixedElements: 0
      },
      structuralSummary: {
        rootRegions: 0,
        containers: 0,
        groups: 0,
        textElements: 0,
        assetElements: 0,
        repeatedPatterns: 0,
        tableLikeStructures: 0,
        formLikeStructures: 0,
        overlayStructures: 0
      },
      qualitySummary: {
        ambiguousLayouts: 0,
        lowConfidenceGroups: 0,
        incompleteSections: 0,
        virtualizedContent: 0,
        excessiveWrapperDepth: 0,
        unsupportedEvidence: 0,
        reviewRequiredElements: 0
      },
      stageDurations: [],
      evidenceBreakdown: {
        verifiedEvidence: 1,
        deterministicInference: 0,
        heuristicInference: 0,
        unknown: 0
      }
    },
    normalizationEngineVersion: "fixture",
    createdAt: "2026-07-27T10:00:01.000Z",
    status: "COMPLETED"
  });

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
        textSlots: [
          {
            nodeId: "2:11:text",
            name: "Label",
            defaultText: "Create user"
          }
        ],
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
    matchingId: matchId,
    classificationId,
    normalizationId: normalizedPageId,
    captureId,
    figmaCatalogId: catalogId,
    figmaCatalogVersion: catalog.catalogVersion.fileVersion ?? "fixture-fleet-ds-v1",
    projectId: project.id,
    productId: productContextId,
    matchingOptions: {
      minimumCandidateScore: 0.45,
      maximumCandidatesPerElement: 5,
      includeAlternativeCandidates: true,
      enableVisualComparison: true,
      enableCompoundMatching: true,
      enableProductSpecificMatching: true,
      enableLegacyDetection: true,
      enableHeuristicMatching: true,
      enableAIReview: false,
      humanReviewThreshold: 0.7,
      allowedComponentScopes: ["core", "product", "local"],
      excludedComponentScopes: []
    },
    matchingRuleSetVersion: "1.0.0",
    forceRefresh: false
  };

  const match: ComponentMatch = {
    schemaVersion: version,
    id: matchId,
    matchingId: matchId,
    classificationId,
    normalizationId: normalizedPageId,
    captureId,
    figmaCatalogId: catalogId,
    figmaCatalogVersion: catalog.catalogVersion.fileVersion ?? "fixture-fleet-ds-v1",
    projectId: project.id,
    productId: productContextId,
    elementMatches: [
      {
        id: createStableId("match", "elementbtncreate"),
        productionElementId: normalizedElementId,
        classificationElementId: normalizedElementId,
        sourceElementIds: [elementId],
        status: "STRUCTURAL_MATCH",
        bestCandidate: {
          candidate: {
            candidateId: createStableId("match", "candidatebuttonprimary"),
            productionElementId: normalizedElementId,
            figmaComponentId: "button-primary",
            figmaComponentKey: "button-primary-key",
            figmaComponentSetId: "button-set",
            candidateCategory: "BUTTON",
            retrievalReasons: ["Category-compatible button candidate."],
            retrievalStage: "CATEGORY_FILTER",
            preliminaryScore: 0.88,
            sourceCatalogVersion: catalog.catalogVersion.fileVersion ?? "fixture-fleet-ds-v1",
            supportedProperties: ["State"],
            missingProperties: [],
            extraProperties: [],
            compatibleOverrides: ["label text"],
            unsupportedRequirements: []
          },
          status: "STRUCTURAL_MATCH",
          score: {
            overall: 0.91,
            confidenceLevel: "HIGH",
            breakdown: {
              semanticCompatibility: 1,
              structuralCompatibility: 0.95,
              behavioralCompatibility: 0.9,
              propertyCompatibility: 0.9,
              variantCompatibility: 0.7,
              visualCompatibility: 0.61,
              contextCompatibility: 0.95,
              governanceCompatibility: 1
            },
            weights: {
              semanticCompatibility: 0.25,
              structuralCompatibility: 0.25,
              behavioralCompatibility: 0.15,
              propertyCompatibility: 0.15,
              variantCompatibility: 0.05,
              visualCompatibility: 0.1,
              contextCompatibility: 0.03,
              governanceCompatibility: 0.02
            }
          },
          positiveEvidence: [
            {
              source: "SEMANTIC",
              detail: "Button semantics align with the Figma button family.",
              relatedProductionElementIds: [normalizedElementId],
              relatedFigmaComponentIds: ["button-primary"],
              ruleId: "semantic-button"
            }
          ],
          negativeEvidence: [],
          contradictoryEvidence: [],
          missingEvidence: [],
          differences: [
            {
              field: "height",
              productionValue: "36px",
              designSystemValue: "40px",
              severity: "CONFIGURABLE",
              note: "Compact density mode would align the size."
            }
          ],
          reviewRequired: false
        },
        alternativeCandidates: [],
        adaptationRecommendations: [
          {
            adaptationId: createStableId("match", "adaptbuttonprimary"),
            type: "APPLY_EXISTING_VARIABLE_MODE",
            reason: "Existing primary button can be reused with theme-aware color tokens.",
            affectedProductionElements: [normalizedElementId],
            targetFigmaComponents: ["button-primary"],
            requiredProperties: ["State=Default"],
            requiredVariables: ["var-color-brand-600"],
            requiredVariants: ["State=Default"],
            expectedVisualImpact: "CONFIGURABLE",
            governanceImpact: "LOW",
            reviewRequired: false,
            priority: "MEDIUM"
          }
        ],
        traceability: {
          captureId,
          pageUrl: capture.pageUrl,
          primarySourceElementId: elementId,
          primarySelector: buttonElement.selector,
          sourceElementIds: [elementId],
          contributingSources: [
            {
              sourceElementId: elementId,
              selector: buttonElement.selector,
              role: "button",
              tagName: "button",
              contribution: "DIRECT"
            }
          ],
          simplifiedSourceElementIds: [],
          preservedRawEvidence: true
        },
        reviewRequired: false
      }
    ],
    compoundMatches: [],
    patternMatches: [],
    designSystemGaps: [],
    legacyFindings: [],
    reviewItems: [],
    overrides: [],
    statistics: {
      totalClassifiedProductionElements: 1,
      matchableElements: 1,
      exactMatches: 0,
      structuralMatches: 1,
      partialMatches: 0,
      nearMatches: 0,
      noMatches: 0,
      legacyProductionPatterns: 0,
      reviewRequiredElements: 0,
      existingComponentReuseRate: 0,
      existingComponentAdaptationRate: 1,
      composedComponentRate: 0,
      candidateComponentRate: 0,
      unresolvedRate: 0,
      highConfidenceMatches: 1,
      mediumConfidenceMatches: 0,
      lowConfidenceMatches: 0,
      unknownConfidenceMatches: 0
    },
    warnings: [],
    matchingRuleSetVersion: "1.0.0",
    matchingRulesUsed: ["semantic-button@1.0.0"],
    matchingEngineVersion: "1.0.0",
    classificationRuleSetVersion: "1.0.0",
    reportId: createStableId("report", "matchuserspage"),
    createdAt: "2026-07-27T10:01:30.000Z",
    status: "COMPLETED"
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
