import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type { BrowserCaptureService } from "@wyndrom/browser-capture";
import type { ComponentMatchingService } from "@wyndrom/component-matcher";
import type { ComponentResolverService } from "../../component-resolver/src/index.js";
import type { DestinationReadinessService } from "../../destination-readiness/src/index.js";
import type { FigmaDesignGeneratorService } from "../../figma-design-generator/src/index.js";
import type { ReconstructionManifestBuilderService } from "../../reconstruction-manifest/src/index.js";
import type {
  AnalysisExportRepository,
  AnalysisReviewDecisionRepository,
  AnalysisRunReportRepository,
  AnalysisRunRepository,
  CaptureRepository,
  ClassificationResultRepository,
  ComponentMatchRepository,
  ComponentResolutionRepository,
  DestinationReadinessRepository,
  FigmaDesignGenerationRepository,
  ReconstructionManifestRepository,
  DesignSystemDiscoveryRepository,
  FigmaCatalogAuditRepository,
  FigmaCatalogRepository,
  FigmaCatalogScanRepository,
  PageStructureRepository,
  NormalizedPageRepository,
  ProductContextRepository,
  SemanticInterfaceRepository
} from "@wyndrom/persistence";
import type { UINormalizationService } from "@wyndrom/production-model";
import type { PageStructureService } from "../../page-structure/src/index.js";
import {
  CURRENT_SCHEMA_VERSION,
  AnalysisExportSchema,
  AnalysisReviewDecisionSchema,
  AnalysisRunReportSchema,
  AnalysisRunRequestSchema,
  AnalysisRunSchema,
  AnalysisRunStageSchema,
  AnalysisRunSummarySchema,
  SemanticInterfaceArtifactSchema,
  ComponentMatchSchema,
  ComponentMatchRequestSchema,
  ComponentResolutionArtifactSchema,
  ConsoleLogger,
  DestinationReadinessArtifactSchema,
  FigmaDesignGenerationArtifactSchema,
  FigmaDesignGenerationOptionsSchema,
  ReconstructionManifestArtifactSchema,
  DomainError,
  ProductContextSchema,
  createFoundationFixtureBundle,
  createStableId,
  err,
  ok,
  parseConfig,
  type AnalysisExport,
  type AnalysisReviewDecision,
  type AnalysisRun,
  type AnalysisRunFailure,
  type AnalysisRunReport,
  type AnalysisRunRequest,
  type AnalysisRunStage,
  type AppConfig,
  type CaptureArtifact,
  type ComponentMatch,
  type MatchCandidateEvaluation,
  type ComponentResolutionArtifact,
  type DesignSystemDiscoveryArtifact,
  type DestinationReadinessArtifact,
  type SemanticInterfaceArtifact,
  type DomainError as DomainErrorType,
  type FigmaDesignGenerationArtifact,
  type FigmaDesignGenerationOptions,
  type FigmaCatalogAuditSummary,
  type FigmaCatalogScanRequest,
  type FigmaCatalogScanResult,
  type FigmaDesignSystemCatalog,
  type PageStructureArtifact,
  type NormalizedUIPage,
  type ReconstructionManifestArtifact,
  type ProductContext,
  type ProductionPageCapture,
  type Result,
  type UIClassificationResult
} from "@wyndrom/shared-types";
import type { UIClassificationService } from "@wyndrom/ui-classifier";

import { DeterministicFigmaDesignGenerator, FixtureFigmaExecutionAdapter, UnavailableRealFigmaExecutionAdapter } from "../../figma-design-generator/src/index.js";
import {
  FixtureFigmaApiClient,
  FigmaCatalogScannerService,
  HttpFigmaApiClient,
  buildDesignSystemDiscoveryArtifact,
  createFixtureScanRequest,
  type SemanticComponentDemandProfile
} from "@wyndrom/figma-catalog";
import { PlaywrightBrowserCaptureService, LocalArtifactStorage, FixtureBrowserCaptureService, DEFAULT_NETWORK_POLICY } from "@wyndrom/browser-capture";
import { DeterministicComponentResolverService } from "../../component-resolver/src/index.js";
import { DeterministicDestinationReadinessService } from "../../destination-readiness/src/index.js";
import { DeterministicReconstructionManifestBuilder } from "../../reconstruction-manifest/src/index.js";
import { DeterministicPageStructureService } from "../../page-structure/src/index.js";
import { buildSemanticInterfaceArtifact } from "../../semantic-interface/src/index.js";
import { FixtureUINormalizationService, ProductionUINormalizationService } from "@wyndrom/production-model";
import { FixtureComponentMatchingService, ProductionComponentMatchingService } from "@wyndrom/component-matcher";
import { ProductionUIClassificationService, RuleBasedFixtureClassificationService } from "@wyndrom/ui-classifier";
import {
  InMemoryAnalysisExportRepository,
  InMemoryAnalysisReviewDecisionRepository,
  InMemoryAnalysisRunReportRepository,
  InMemoryAnalysisRunRepository,
  InMemoryCaptureRepository,
  InMemoryClassificationRequestRepository,
  InMemoryClassificationResultRepository,
  InMemoryClassificationStatusRepository,
  InMemoryComponentMatchRepository,
  InMemoryComponentResolutionRepository,
  InMemoryDestinationReadinessRepository,
  InMemoryFigmaDesignGenerationRepository,
  InMemoryReconstructionManifestRepository,
  InMemoryDesignSystemDiscoveryRepository,
  InMemorySemanticInterfaceRepository,
  InMemoryFigmaCatalogAuditRepository,
  InMemoryFigmaCatalogRepository,
  InMemoryFigmaCatalogScanRepository,
  InMemoryPageStructureRepository,
  InMemoryNormalizationRequestRepository,
  InMemoryNormalizationStatusRepository,
  InMemoryNormalizedPageRepository,
  InMemoryProductContextRepository
} from "@wyndrom/persistence";

const PIPELINE_STAGE_ORDER: AnalysisRunStageType[] = [
  "INPUT_VALIDATION",
  "PRODUCTION_CAPTURE",
  "PAGE_STRUCTURE_UNDERSTANDING",
  "UI_NORMALIZATION",
  "UI_CLASSIFICATION",
  "SEMANTIC_INTERFACE_GROUPING",
  "DESIGN_SYSTEM_DISCOVERY",
  "COMPONENT_INSTANCE_RESOLUTION",
  "DESTINATION_FIGMA_READINESS",
  "RECONSTRUCTION_MANIFEST",
  "FIGMA_DESIGN_GENERATION",
  "FIGMA_CATALOG_LOADING",
  "COMPONENT_MATCHING",
  "REPORT_GENERATION"
];

type AnalysisRunStageType = AnalysisRunStage["stageType"];

interface AnalysisWorkspacePersistence {
  runs: AnalysisRunRepository;
  reports: AnalysisRunReportRepository;
  reviewDecisions: AnalysisReviewDecisionRepository;
  exports: AnalysisExportRepository;
  products: ProductContextRepository;
  captures: CaptureRepository;
  pageStructures: PageStructureRepository;
  normalizedPages: NormalizedPageRepository;
  classifications: ClassificationResultRepository;
  semanticInterfaces: SemanticInterfaceRepository;
  designSystems: DesignSystemDiscoveryRepository;
  componentResolutions: ComponentResolutionRepository;
  destinationReadiness: DestinationReadinessRepository;
  reconstructionManifests: ReconstructionManifestRepository;
  figmaDesignGenerations: FigmaDesignGenerationRepository;
  catalogs: FigmaCatalogRepository;
  catalogScans: FigmaCatalogScanRepository;
  catalogAudits: FigmaCatalogAuditRepository;
  matches: ComponentMatchRepository;
}

interface AnalysisWorkspaceDependencies {
  captureService: BrowserCaptureService;
  structureService: PageStructureService;
  normalizationService: UINormalizationService;
  classificationService: UIClassificationService;
  figmaScanner: FigmaCatalogScannerService;
  componentResolver: ComponentResolverService;
  destinationReadinessService: DestinationReadinessService;
  reconstructionManifestBuilder: ReconstructionManifestBuilderService;
  figmaDesignGenerator: FigmaDesignGeneratorService;
  matchingService: ComponentMatchingService;
}

const buildSemanticComponentDemandProfile = (
  artifact: SemanticInterfaceArtifact | undefined
): SemanticComponentDemandProfile | undefined => {
  if (!artifact) {
    return undefined;
  }

  const roles = new Map<
    string,
    {
      count: number;
      labels: Set<string>;
      interactionHints: Set<string>;
    }
  >();

  for (const element of artifact.elements) {
    if (element.semanticElementId === artifact.rootSemanticElementId) {
      continue;
    }

    const existing = roles.get(element.role) ?? {
      count: 0,
      labels: new Set<string>(),
      interactionHints: new Set<string>()
    };
    existing.count += 1;
    if (element.label) {
      existing.labels.add(element.label);
    }
    if (element.textSummary) {
      existing.labels.add(element.textSummary);
    }
    if (element.interaction.actionType) {
      existing.interactionHints.add(element.interaction.actionType);
    }
    if (element.interaction.interactive) {
      existing.interactionHints.add("interactive");
    }
    roles.set(element.role, existing);
  }

  const requiredFamilies = [...roles.keys()].sort();
  const optionalFamilies = artifact.repeatedPatterns
    .map((pattern) => pattern.role)
    .filter((role) => !requiredFamilies.includes(role))
    .sort();

  return {
    roles: [...roles.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([role, data]) => ({
        role,
        count: data.count,
        labels: [...data.labels].sort().slice(0, 12),
        interactionHints: [...data.interactionHints].sort().slice(0, 12)
      })),
    requiredFamilies,
    optionalFamilies,
    repeatedPatterns: artifact.repeatedPatterns
      .map((pattern) => pattern.role)
      .sort()
  };
};

interface StageArtifacts {
  capture?: ProductionPageCapture;
  pageStructure?: PageStructureArtifact;
  normalizedPage?: NormalizedUIPage;
  classification?: UIClassificationResult;
  semanticInterface?: SemanticInterfaceArtifact;
  catalog?: FigmaDesignSystemCatalog;
  catalogAudit?: FigmaCatalogAuditSummary;
  catalogScan?: FigmaCatalogScanResult;
  designSystem?: DesignSystemDiscoveryArtifact;
  componentResolution?: ComponentResolutionArtifact;
  destinationReadiness?: DestinationReadinessArtifact;
  reconstructionManifest?: ReconstructionManifestArtifact;
  figmaDesignGeneration?: FigmaDesignGenerationArtifact;
  match?: ComponentMatch;
  report?: AnalysisRunReport;
}

type RealCaptureWaitStrategy = "load" | "domcontentloaded" | "networkidle";

export interface AnalysisWorkspaceRunResult {
  run: AnalysisRun;
  report: AnalysisRunReport;
  exports: AnalysisExport[];
  capture?: ProductionPageCapture;
  pageStructure?: PageStructureArtifact;
  designSystem?: DesignSystemDiscoveryArtifact;
  componentResolution?: ComponentResolutionArtifact;
  destinationReadiness?: DestinationReadinessArtifact;
  reconstructionManifest?: ReconstructionManifestArtifact;
  figmaDesignGeneration?: FigmaDesignGenerationArtifact;
  classification?: UIClassificationResult;
  semanticInterface?: SemanticInterfaceArtifact;
  match?: ComponentMatch;
}

export interface AnalysisWorkspaceData {
  run: AnalysisRun;
  report: AnalysisRunReport | undefined;
  reviewDecisions: AnalysisReviewDecision[];
  sections: {
    overview: Record<string, unknown>;
    productionCapture: Record<string, unknown> | null;
    uiStructure: Record<string, unknown> | null;
    designSystem: Record<string, unknown> | null;
    componentResolution: Record<string, unknown> | null;
    destinationReadiness: Record<string, unknown> | null;
    reconstructionManifest: Record<string, unknown> | null;
    generatedDesign: Record<string, unknown> | null;
    classification: Record<string, unknown> | null;
    componentMatching: Record<string, unknown> | null;
    designSystemGaps: Record<string, unknown> | null;
    reviewQueue: Record<string, unknown>;
    technicalDetails: Record<string, unknown>;
  };
}

const round = (value: number, precision = 4): number => Number(value.toFixed(precision));

const hashSeed = (value: string): string =>
  createHash("sha256").update(value).digest("hex").slice(0, 16);

const serializeError = (error: DomainErrorType, stageType: AnalysisRunStageType): AnalysisRunFailure => ({
  code: error.code,
  message: error.message,
  retryable: error.retryable,
  stageType,
  occurredAt: new Date().toISOString(),
  details: error.details ?? {}
});

const stageIndex = (stageType: AnalysisRunStageType): number =>
  PIPELINE_STAGE_ORDER.indexOf(stageType);

const emptyStages = (): AnalysisRunStage[] =>
  PIPELINE_STAGE_ORDER.map((stageType) =>
    AnalysisRunStageSchema.parse({
      stageId: createStableId("job", stageType.toLowerCase().replace(/_/g, "")),
      stageType,
      status: "PENDING",
      progress: null,
      inputReferences: [],
      outputReferences: [],
      warnings: [],
      failures: [],
      retryable: false,
      attemptCount: 1
    })
  );

const createAnalysisRunFromRequest = (request: AnalysisRunRequest): AnalysisRun =>
  AnalysisRunSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: request.analysisRunId,
    analysisRunId: request.analysisRunId,
    projectId: request.configuration.projectId,
    productId: request.configuration.productId,
    productionUrl: request.configuration.productionUrl,
    viewport: request.configuration.viewport,
    authenticationReference: request.configuration.authenticationReference,
    figmaSource: request.configuration.figmaSource,
    destinationFigma: request.configuration.destinationFigma,
    realSourceBinding: request.configuration.realSourceBinding,
    captureConfiguration: request.configuration.captureConfiguration,
    normalizationConfiguration: request.configuration.normalizationConfiguration,
    classificationConfiguration: request.configuration.classificationConfiguration,
    matchingConfiguration: request.configuration.matchingConfiguration,
    mode: request.configuration.mode,
    status: "DRAFT",
    stages: emptyStages(),
    artifactReferences: [],
    createdAt: new Date().toISOString(),
    createdByReference: request.createdByReference,
    pipelineVersion: request.pipelineVersion,
    requestCorrelationId: request.requestCorrelationId,
    exports: [],
    reviewDecisionIds: []
  });

const createProductContextFromRunRequest = (
  request: AnalysisRunRequest
): ProductContext => {
  const fixture = createFoundationFixtureBundle();
  const baseUrl = new URL(request.configuration.productionUrl).origin;
  const fileKey =
    request.configuration.figmaSource.sourceType === "file-key"
      ? request.configuration.figmaSource.fileKey
      : undefined;
  const authenticationReference = request.configuration.authenticationReference
    ? {
        type:
          request.configuration.authenticationReference.type ===
          "STORAGE_STATE_REFERENCE"
            ? "local-profile"
            : "secret-ref",
        referenceId: request.configuration.authenticationReference.referenceId,
        description: "Derived from analysis run configuration."
      }
    : { type: "none" as const };

  return ProductContextSchema.parse({
    ...fixture.productContext,
    id: request.configuration.productId,
    projectId: request.configuration.projectId,
    productName: request.configuration.productId.replace(/^product_/, ""),
    productionEnvironment: {
      name: "development",
      baseUrl
    },
    designSystemSource: fileKey
      ? {
          type: "figma-file",
          sourceId: fileKey
        }
      : fixture.productContext.designSystemSource,
    defaultViewport: request.configuration.viewport,
    captureConfiguration: fixture.productContext.captureConfiguration,
    authenticationReference
  });
};

const buildMarkdownReport = (report: AnalysisRunReport, run: AnalysisRun): string => {
  const summary = report.summary;
  return `# Wyndrom UI Analysis MVP Report

## Executive Summary

- Analysis Run: \`${run.id}\`
- Production URL: \`${run.productionUrl}\`
- Status: \`${run.status}\`
- Pipeline Version: \`${run.pipelineVersion}\`

### Verified Data
${report.executiveSummary.verifiedData.map((item) => `- ${item}`).join("\n")}

### Deterministic Inference
${report.executiveSummary.deterministicInference.map((item) => `- ${item}`).join("\n")}

### Heuristic Recommendation
${report.executiveSummary.heuristicRecommendation.map((item) => `- ${item}`).join("\n")}

### Human Decision
${report.executiveSummary.humanDecision.map((item) => `- ${item}`).join("\n")}

### Unknown
${report.executiveSummary.unknowns.map((item) => `- ${item}`).join("\n")}

## Production Coverage

- Captured elements: ${summary.captureCoverage.capturedElementCount}
- Visible elements: ${summary.captureCoverage.visibleElementCount}
- Capture warnings: ${summary.captureCoverage.warningCount}

## Design System Reuse

- Exact match rate: ${summary.matchingCoverage.exactMatchRate}
- Structural match rate: ${summary.matchingCoverage.structuralMatchRate}
- Partial match rate: ${summary.matchingCoverage.partialMatchRate}
- No match rate: ${summary.matchingCoverage.noMatchRate}

## Key Gaps

- Gap count: ${summary.designSystemMetrics.designSystemGapCount}
- Legacy findings: ${summary.designSystemMetrics.legacyFindingCount}
- Review items: ${summary.reviewItemCount}

## Technical Limitations

- This MVP does not write to Figma.
- Matching remains deterministic and may still require human review.
- Cross-origin or inaccessible content may lead to partial capture or review-required outputs.
`;
};

const validateRealSourceBinding = (
  run: AnalysisRun
): Result<true, DomainErrorType> => {
  if (run.mode !== "REAL") {
    return ok(true);
  }

  if (!run.realSourceBinding) {
    return err(
      new DomainError({
        code: "REAL_ANALYSIS_SOURCE_BINDING_MISSING",
        message: "Real analysis source binding is missing.",
        details: {
          category: "real_analysis_source_binding"
        }
      })
    );
  }

  if (run.realSourceBinding.designSystem.fileKey !== run.figmaSource.fileKey) {
    return err(
      new DomainError({
        code: "FIGMA_DESIGN_SYSTEM_SOURCE_MISMATCH",
        message: "The Design System source binding does not match the current run configuration.",
        details: {
          category: "real_analysis_source_binding"
        }
      })
    );
  }

  if (
    run.realSourceBinding.destination &&
    run.destinationFigma &&
    run.realSourceBinding.destination.fileKey !== run.destinationFigma.fileKey
  ) {
    return err(
      new DomainError({
        code: "FIGMA_DESTINATION_SOURCE_MISMATCH",
        message: "The destination Figma source binding does not match the current run configuration.",
        details: {
          category: "real_analysis_source_binding"
        }
      })
    );
  }

  return ok(true);
};

const resolveDestinationFigmaForRun = (
  run: AnalysisRun
): AnalysisRun["destinationFigma"] | undefined =>
  run.destinationFigma ??
  (run.realSourceBinding?.destination
    ? {
        normalizedUrl: run.realSourceBinding.destination.originalUrl,
        fileKey: run.realSourceBinding.destination.fileKey,
        ...(run.realSourceBinding.destination.fileName
          ? { fileLabel: run.realSourceBinding.destination.fileName }
          : {})
      }
    : undefined);

const toConfidenceLevel = (
  value: number
): MatchCandidateEvaluation["score"]["confidenceLevel"] =>
  value >= 0.85 ? "HIGH" : value >= 0.65 ? "MEDIUM" : value > 0 ? "LOW" : "UNKNOWN";

const toFigmaComponentCategory = (
  role: string | undefined
): "BUTTON" | "ICON_BUTTON" | "INPUT" | "TEXT_AREA" | "SELECT" | "CHECKBOX" | "RADIO" | "SWITCH" | "TAB" | "BADGE" | "CARD" | "TABLE" | "TABLE_HEADER" | "TABLE_ROW" | "TABLE_CELL" | "PAGINATION" | "FILTER" | "SEARCH" | "NAVIGATION" | "SIDEBAR" | "HEADER" | "MODAL" | "DRAWER" | "TOOLTIP" | "EMPTY_STATE" | "STATUS_INDICATOR" | "ICON" | "FOUNDATION" | "PRODUCT_SPECIFIC" | "UNKNOWN" => {
  switch (role) {
    case "BUTTON":
      return "BUTTON";
    case "ICON_BUTTON":
      return "ICON_BUTTON";
    case "SEARCH_FIELD":
      return "SEARCH";
    case "TEXT_FIELD":
    case "FORM":
    case "FORM_GROUP":
      return "INPUT";
    case "TEXTAREA":
      return "TEXT_AREA";
    case "SELECT":
    case "DROPDOWN":
    case "MENU":
    case "MENU_ITEM":
      return "SELECT";
    case "CHECKBOX":
      return "CHECKBOX";
    case "RADIO":
      return "RADIO";
    case "SWITCH":
      return "SWITCH";
    case "TAB":
    case "TABS":
      return "TAB";
    case "BADGE":
    case "CHIP":
    case "AVATAR":
      return "BADGE";
    case "CARD":
    case "SECTION":
      return "CARD";
    case "DATA_TABLE":
      return "TABLE";
    case "TABLE_ROW_PATTERN":
      return "TABLE_ROW";
    case "TABLE_CELL_PATTERN":
      return "TABLE_CELL";
    case "PAGINATION":
      return "PAGINATION";
    case "NAVIGATION":
    case "NAVIGATION_ITEM":
    case "LINK":
      return "NAVIGATION";
    case "SIDEBAR":
      return "SIDEBAR";
    case "HEADER":
      return "HEADER";
    case "MODAL":
      return "MODAL";
    case "DRAWER":
      return "DRAWER";
    case "ICON":
      return "ICON";
    case "EMPTY_STATE":
      return "EMPTY_STATE";
    default:
      return "UNKNOWN";
  }
};

const buildSemanticCompatibilityMatch = (input: {
  run: AnalysisRun;
  classification: UIClassificationResult;
  catalog: FigmaDesignSystemCatalog;
  componentResolution: ComponentResolutionArtifact;
  semanticInterface: SemanticInterfaceArtifact;
}): ComponentMatch => {
  const semanticById = new Map(
    input.semanticInterface.elements.map((element) => [element.semanticElementId, element] as const)
  );
  const representativeByPattern = new Map<string, string>();
  for (const pattern of input.semanticInterface.repeatedPatterns) {
    representativeByPattern.set(pattern.patternId, pattern.representativeElementId);
  }

  const elementMatches = input.componentResolution.resolutions
    .filter((resolution) => resolution.status !== "NOT_APPLICABLE")
    .map((resolution) => {
      const selectedCandidate = resolution.selectedCandidate;
      const semantic =
        (resolution.semanticElementId
          ? semanticById.get(resolution.semanticElementId)
          : undefined) ??
        input.semanticInterface.elements.find(
          (element) => element.primarySourceNodeId === resolution.structureNodeId
        );
      const productionElementId =
        resolution.sourceCapturedNodeIds[0] ?? resolution.structureNodeId;
      const bestCandidate = selectedCandidate
        ? {
            candidate: {
              candidateId: selectedCandidate.discoveryComponentId,
              productionElementId,
              figmaComponentId: selectedCandidate.componentName,
              ...(selectedCandidate.componentKey
                ? { figmaComponentKey: selectedCandidate.componentKey }
                : {}),
              ...(selectedCandidate.componentSetId
                ? { figmaComponentSetId: selectedCandidate.componentSetId }
                : {}),
              candidateCategory: toFigmaComponentCategory(
                resolution.semanticRole ?? semantic?.role
              ),
              retrievalReasons: [
                `Semantic role: ${resolution.semanticRole ?? resolution.structureKind}`
              ],
              retrievalStage: "SEMANTIC_FILTER" as const,
              preliminaryScore: selectedCandidate.score,
              sourceCatalogVersion: input.catalog.catalogVersion.fileVersion ?? "unknown",
              supportedProperties: selectedCandidate.componentProperties.map(
                (property) => property.propertyName
              ),
              missingProperties: [],
              extraProperties: [],
              compatibleOverrides: [],
              unsupportedRequirements: []
            },
            status:
              resolution.status === "RESOLVED"
                ? resolution.confidence >= 0.92
                  ? ("EXACT_MATCH" as const)
                  : ("STRUCTURAL_MATCH" as const)
                : resolution.status === "REVIEW_REQUIRED"
                  ? ("REQUIRES_HUMAN_REVIEW" as const)
                  : ("NO_MATCH" as const),
            score: {
              overall: resolution.confidence,
              confidenceLevel: toConfidenceLevel(resolution.confidence),
              breakdown: {
                semanticCompatibility:
                  selectedCandidate.scoreBreakdown.semantic,
                structuralCompatibility:
                  selectedCandidate.scoreBreakdown.structure,
                behavioralCompatibility:
                  selectedCandidate.scoreBreakdown.interaction,
                propertyCompatibility:
                  selectedCandidate.scoreBreakdown.propertyCompatibility,
                variantCompatibility: 0.75,
                visualCompatibility:
                  selectedCandidate.scoreBreakdown.layout,
                contextCompatibility:
                  selectedCandidate.scoreBreakdown.content,
                governanceCompatibility:
                  selectedCandidate.scoreBreakdown.publicationReadiness
              },
              weights: {
                semanticCompatibility: 0.3,
                structuralCompatibility: 0.2,
                behavioralCompatibility: 0.15,
                propertyCompatibility: 0.1,
                variantCompatibility: 0.05,
                visualCompatibility: 0.1,
                contextCompatibility: 0.05,
                governanceCompatibility: 0.05
              }
            },
            positiveEvidence: resolution.evidence.map((evidence) => ({
              source: "SEMANTIC" as const,
              detail: evidence.description,
              relatedProductionElementIds: resolution.sourceCapturedNodeIds,
              relatedFigmaComponentIds: [selectedCandidate.componentName]
            })),
            negativeEvidence: [],
            contradictoryEvidence: resolution.contradictions.map((detail) => ({
              source: "HEURISTIC" as const,
              detail,
              relatedProductionElementIds: resolution.sourceCapturedNodeIds,
              relatedFigmaComponentIds: []
            })),
            missingEvidence: [],
            differences: [],
            reviewRequired: resolution.status === "REVIEW_REQUIRED"
          }
        : undefined;

      return {
        id: createStableId(
          "match",
          `${input.run.id.replace("analysis_", "")}${hashSeed(resolution.id)}`
        ),
        productionElementId,
        classificationElementId:
          input.classification.elementClassifications.find((item) =>
            item.sourceElementIds.some((id) => resolution.sourceCapturedNodeIds.includes(id))
          )?.id ??
          input.classification.elementClassifications[0]?.id ??
          createStableId("classification_result", "compatibility"),
        sourceElementIds: resolution.sourceCapturedNodeIds,
        status:
          resolution.status === "RESOLVED"
            ? resolution.confidence >= 0.92
              ? "EXACT_MATCH"
              : "STRUCTURAL_MATCH"
            : resolution.status === "REVIEW_REQUIRED"
              ? "REQUIRES_HUMAN_REVIEW"
              : "NO_MATCH",
        ...(bestCandidate ? { bestCandidate } : {}),
        alternativeCandidates: [],
        adaptationRecommendations: [],
        traceability: {
          captureId: input.run.captureId ?? createStableId("capture", "missing"),
          pageUrl: input.run.productionUrl,
          primarySourceElementId: productionElementId,
          primarySelector: undefined,
          sourceElementIds: resolution.sourceCapturedNodeIds,
          contributingSources: [],
          simplifiedSourceElementIds: [],
          preservedRawEvidence: true
        },
        reviewRequired:
          resolution.status === "REVIEW_REQUIRED" ||
          (resolution.status === "UNRESOLVED" &&
            semantic?.reviewPolicy !== "NO_REVIEW")
      };
    });

  const reviewItems = new Map<string, ComponentMatch["reviewItems"][number]>();
  const designSystemGaps = new Map<string, ComponentMatch["designSystemGaps"][number]>();

  for (const resolution of input.componentResolution.resolutions) {
    if (resolution.status === "NOT_APPLICABLE") {
      continue;
    }

    const semantic =
      (resolution.semanticElementId
        ? semanticById.get(resolution.semanticElementId)
        : undefined) ??
      input.semanticInterface.elements.find(
        (element) => element.primarySourceNodeId === resolution.structureNodeId
      );
    if (!semantic) {
      continue;
    }

    const representativeKey =
      resolution.repeatedPatternId &&
      representativeByPattern.get(resolution.repeatedPatternId) !== resolution.semanticElementId
        ? representativeByPattern.get(resolution.repeatedPatternId)
        : resolution.semanticElementId;
    const affectedCount =
      resolution.repeatedPatternId
        ? input.semanticInterface.repeatedPatterns.find(
            (pattern) => pattern.patternId === resolution.repeatedPatternId
          )?.itemCount ?? 1
        : 1;

    if (
      (resolution.status === "REVIEW_REQUIRED" || resolution.status === "UNRESOLVED") &&
      semantic.reviewPolicy !== "NO_REVIEW"
    ) {
      const key = `${representativeKey}:review:${resolution.semanticRole ?? resolution.structureKind}`;
      if (!reviewItems.has(key)) {
        reviewItems.set(
          key,
          {
            reviewId: createStableId("review", hashSeed(key)),
            productionElementIds: resolution.sourceCapturedNodeIds,
            candidateMatches: [
              ...(resolution.selectedCandidate?.componentName
                ? [resolution.selectedCandidate.componentName]
                : []),
              ...resolution.alternatives.map((candidate) => candidate.componentName)
            ].slice(0, 5),
            ...(resolution.selectedCandidate?.componentName
              ? { recommendedMatch: resolution.selectedCandidate.componentName }
              : {}),
            reason:
              resolution.status === "REVIEW_REQUIRED"
                ? `Semantic ${semantic.role.toLowerCase()} needs human confirmation.`
                : `No suitable ${semantic.role.toLowerCase()} component was found.`,
            evidence: resolution.evidence.map((evidence) => ({
              source: "SEMANTIC",
              detail: evidence.description,
              relatedProductionElementIds: resolution.sourceCapturedNodeIds,
              relatedFigmaComponentIds: resolution.selectedCandidate
                ? [resolution.selectedCandidate.componentName]
                : []
            })),
            impact:
              affectedCount > 1
                ? `This decision affects ${affectedCount} repeated semantic elements.`
                : "This decision affects a meaningful semantic element.",
            priority:
              semantic.interaction.interactive || semantic.role === "DATA_TABLE"
                ? "HIGH"
                : "MEDIUM",
            status: "PENDING"
          }
        );
      }
    }

    if (
      resolution.status === "UNRESOLVED" &&
      semantic.generationPolicy === "MATCH_COMPONENT" &&
      semantic.reviewPolicy !== "NO_REVIEW"
    ) {
      const key = `${resolution.semanticRole ?? resolution.structureKind}:gap`;
      if (!designSystemGaps.has(key)) {
        designSystemGaps.set(
          key,
          {
            schemaVersion: CURRENT_SCHEMA_VERSION,
            id: createStableId("gap", hashSeed(key)),
            type: "MISSING_COMPONENT",
            productionElementIds: resolution.sourceCapturedNodeIds,
            relatedFigmaComponentIds: [],
            description: `No eligible ${semantic.role.toLowerCase().replace(/_/g, " ")} component was available.`,
            evidence: resolution.evidence.map((evidence) => ({
              source: "SEMANTIC",
              detail: evidence.description,
              relatedProductionElementIds: resolution.sourceCapturedNodeIds,
              relatedFigmaComponentIds: []
            })),
            severity:
              semantic.interaction.interactive || semantic.role === "DATA_TABLE"
                ? "HIGH"
                : "MEDIUM",
            recommendedAction: "Review the Design System capability or continue with a safe fallback.",
            governanceImpact: "MEDIUM",
            reviewRequired: true
          }
        );
      }
    }
  }

  const meaningfulMatches = elementMatches.filter((item) => item.status !== "NO_MATCH").length;
  const exactMatches = elementMatches.filter((item) => item.status === "EXACT_MATCH").length;
  const structuralMatches = elementMatches.filter((item) => item.status === "STRUCTURAL_MATCH").length;
  const partialMatches = elementMatches.filter((item) => item.status === "PARTIAL_MATCH").length;
  const nearMatches = elementMatches.filter((item) => item.status === "NEAR_MATCH").length;
  const noMatches = elementMatches.filter((item) => item.status === "NO_MATCH").length;

  return ComponentMatchSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId("match", input.run.id.replace("analysis_", "")),
    matchingId: createStableId("match", input.run.id.replace("analysis_", "")),
    classificationId: input.classification.id,
    normalizationId: input.run.normalizationId ?? input.classification.normalizationId,
    captureId: input.run.captureId ?? input.classification.captureId,
    figmaCatalogId: input.catalog.id,
    figmaCatalogVersion: input.catalog.catalogVersion.fileVersion ?? "unknown",
    projectId: input.run.projectId,
    productId: input.run.productId,
    elementMatches,
    compoundMatches: [],
    patternMatches: [],
    designSystemGaps: Array.from(designSystemGaps.values()),
    legacyFindings: [],
    reviewItems: Array.from(reviewItems.values()),
    overrides: [],
    statistics: {
      totalClassifiedProductionElements: input.classification.elementClassifications.length,
      matchableElements: elementMatches.length,
      exactMatches,
      structuralMatches,
      partialMatches,
      nearMatches,
      noMatches,
      legacyProductionPatterns: 0,
      reviewRequiredElements: Array.from(reviewItems.values()).length,
      existingComponentReuseRate:
        elementMatches.length > 0 ? round(meaningfulMatches / elementMatches.length) : 0,
      existingComponentAdaptationRate: 0,
      composedComponentRate: 0,
      candidateComponentRate:
        elementMatches.length > 0 ? round(meaningfulMatches / elementMatches.length) : 0,
      unresolvedRate: elementMatches.length > 0 ? round(noMatches / elementMatches.length) : 0,
      highConfidenceMatches: elementMatches.filter(
        (item) => item.bestCandidate?.score.confidenceLevel === "HIGH"
      ).length,
      mediumConfidenceMatches: elementMatches.filter(
        (item) => item.bestCandidate?.score.confidenceLevel === "MEDIUM"
      ).length,
      lowConfidenceMatches: elementMatches.filter(
        (item) => item.bestCandidate?.score.confidenceLevel === "LOW"
      ).length,
      unknownConfidenceMatches: elementMatches.filter(
        (item) => item.bestCandidate?.score.confidenceLevel === "UNKNOWN"
      ).length
    },
    warnings: [],
    matchingRuleSetVersion: "semantic-compatibility-v1",
    matchingRulesUsed: ["semantic-compatibility-v1"],
    matchingEngineVersion: "semantic-compatibility-v1",
    classificationRuleSetVersion: input.classification.ruleSetVersion,
    createdAt: new Date().toISOString(),
    status: "COMPLETED"
  });
};

export class AnalysisWorkspaceService {
  public constructor(
    private readonly dependencies: AnalysisWorkspaceDependencies,
    private readonly persistence: AnalysisWorkspacePersistence,
    private readonly config: AppConfig,
    private readonly logger: ConsoleLogger
  ) {}

  public async createRun(requestInput: AnalysisRunRequest): Promise<Result<AnalysisRun, DomainErrorType>> {
    const parsed = AnalysisRunRequestSchema.safeParse(requestInput);

    if (!parsed.success) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "Invalid analysis run request.",
          details: {
            issues: parsed.error.issues.length
          }
        })
      );
    }

    const request = parsed.data;
    const run = createAnalysisRunFromRequest(request);
    const existingProductContext = await this.persistence.products.getById(
      request.configuration.productId
    );

    if (!existingProductContext) {
      await this.persistence.products.save(
        createProductContextFromRunRequest(request)
      );
    }

    await this.persistence.runs.saveRequest(request);
    await this.persistence.runs.save(run);

    return ok(run);
  }

  public async run(analysisRunId: string): Promise<Result<AnalysisWorkspaceRunResult, DomainErrorType>> {
    const existing = await this.persistence.runs.getById(analysisRunId);
    if (!existing) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: `Analysis run "${analysisRunId}" does not exist.`
        })
      );
    }

    let run = await this.updateRun(existing, {
      status: "RUNNING",
      startedAt: existing.startedAt ?? new Date().toISOString(),
      currentStage: "INPUT_VALIDATION"
    });

    const artifacts: StageArtifacts = {};

    for (const stageType of PIPELINE_STAGE_ORDER) {
      const currentStage = this.getStage(run, stageType);
      if (currentStage.status === "COMPLETED" && stageType !== "REPORT_GENERATION") {
        continue;
      }

      run = await this.markStage(run, stageType, {
        status: "RUNNING",
        startedAt: new Date().toISOString(),
        progress: null
      });

      this.logger.info(
        "Analysis stage started.",
        {
          projectId: run.projectId,
          productId: run.productId,
          workflowStage: stageType,
          operation: "analysis-stage",
          resultStatus: "running"
        },
        {
          analysisRunId: run.id
        }
      );

      const result = await this.executeStage(run, stageType, artifacts);
      const latestRun = (await this.persistence.runs.getById(run.id)) ?? run;

      if (!result.ok) {
        run = await this.markStage(latestRun, stageType, {
          status: "FAILED",
          completedAt: new Date().toISOString(),
          retryable: result.error.retryable,
          failures: [...currentStage.failures, serializeError(result.error, stageType)],
          warnings: currentStage.warnings
        });

        run = await this.updateRun(run, {
          status: stageType === "INPUT_VALIDATION" ? "FAILED" : "PARTIALLY_COMPLETED",
          currentStage: stageType,
          completedAt: stageType === "INPUT_VALIDATION" ? new Date().toISOString() : undefined
        });

        this.logger.error(
          "Analysis stage failed.",
          {
            projectId: run.projectId,
            productId: run.productId,
            workflowStage: stageType,
            operation: "analysis-stage",
            resultStatus: "failed"
          },
          {
            analysisRunId: run.id,
            errorCode: result.error.code
          }
        );

        if (stageType === "INPUT_VALIDATION") {
          return err(result.error);
        }

        break;
      }

      run = await this.markStage(latestRun, stageType, {
        status: result.value.status,
        completedAt: new Date().toISOString(),
        outputReferences: result.value.outputReferences,
        warnings: result.value.warnings,
        failures: currentStage.failures,
        retryable: result.value.retryable
      });
      run = await this.updateRun(run, {
        currentStage: stageType
      });

      this.logger.info(
        "Analysis stage completed.",
        {
          projectId: run.projectId,
          productId: run.productId,
          workflowStage: stageType,
          operation: "analysis-stage",
          resultStatus: result.value.status.toLowerCase()
        },
        {
          analysisRunId: run.id
        }
      );
    }

    const report = artifacts.report ?? (await this.persistence.reports.getByAnalysisRunId(run.id));
    const capture =
      artifacts.capture ??
      (run.captureId ? await this.persistence.captures.getById(run.captureId) : undefined);
    const pageStructure =
      artifacts.pageStructure ??
      (run.structureId
        ? await this.persistence.pageStructures.getById(run.structureId)
        : undefined);
    const classification =
      artifacts.classification ??
      (run.classificationId
        ? await this.persistence.classifications.getById(run.classificationId)
        : undefined);
    const semanticInterface =
      artifacts.semanticInterface ??
      (run.semanticInterfaceId
        ? await this.persistence.semanticInterfaces.getById(run.semanticInterfaceId)
        : undefined);
    const designSystem =
      artifacts.designSystem ??
      (run.designSystemId
        ? await this.persistence.designSystems.getById(run.designSystemId)
        : undefined);
    const componentResolution =
      artifacts.componentResolution ??
      (run.componentResolutionId
        ? await this.persistence.componentResolutions.getById(run.componentResolutionId)
        : undefined);
    const destinationReadiness =
      artifacts.destinationReadiness ??
      (run.destinationReadinessId
        ? await this.persistence.destinationReadiness.getById(
            run.destinationReadinessId
          )
        : undefined);
    const reconstructionManifest =
      artifacts.reconstructionManifest ??
      (run.reconstructionManifestId
        ? await this.persistence.reconstructionManifests.getById(
            run.reconstructionManifestId
          )
        : undefined);
    const figmaDesignGeneration =
      artifacts.figmaDesignGeneration ??
      (run.figmaDesignGenerationId
        ? await this.persistence.figmaDesignGenerations.getById(
            run.figmaDesignGenerationId
          )
        : undefined);
    const match =
      artifacts.match ??
      (run.matchId ? await this.persistence.matches.getById(run.matchId) : undefined);
    const exportRecords = await this.persistence.exports.listByAnalysisRunId(run.id);

    run = await this.finalizeRun(run, report, artifacts.match);

    return ok({
      run,
      report:
        report ??
        AnalysisRunReportSchema.parse({
          id: createStableId("report", run.id.replace("analysis_", "")),
          analysisRunId: run.id,
          summary: await this.buildSummary(run, artifacts),
          executiveSummary: {
            verifiedData: [],
            deterministicInference: [],
            heuristicRecommendation: [],
            humanDecision: [],
            unknowns: ["Report generation did not complete."]
          },
          generatedAt: new Date().toISOString(),
          stageDurations: []
        }),
      exports: exportRecords,
      ...(capture ? { capture } : {}),
      ...(pageStructure ? { pageStructure } : {}),
      ...(designSystem ? { designSystem } : {}),
      ...(componentResolution ? { componentResolution } : {}),
      ...(destinationReadiness ? { destinationReadiness } : {}),
      ...(reconstructionManifest ? { reconstructionManifest } : {}),
      ...(figmaDesignGeneration ? { figmaDesignGeneration } : {}),
      ...(classification ? { classification } : {}),
      ...(semanticInterface ? { semanticInterface } : {}),
      ...(match ? { match } : {})
    });
  }

  public async retryStage(
    analysisRunId: string,
    stageType: AnalysisRunStageType
  ): Promise<Result<AnalysisRun, DomainErrorType>> {
    const run = await this.persistence.runs.getById(analysisRunId);

    if (!run) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: `Analysis run "${analysisRunId}" does not exist.`
        })
      );
    }

    const stage = this.getStage(run, stageType);
    if (stage.status !== "FAILED" && stage.status !== "PARTIALLY_COMPLETED") {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: `Stage "${stageType}" cannot be retried from status "${stage.status}".`
        })
      );
    }

    const nextStages = run.stages.map((item) =>
      stageIndex(item.stageType) >= stageIndex(stageType)
        ? {
            ...item,
            status: "PENDING" as const,
            progress: null,
            startedAt: undefined,
            completedAt: undefined,
            durationMs: undefined,
            attemptCount: item.stageType === stageType ? item.attemptCount + 1 : item.attemptCount,
            failures: item.stageType === stageType ? item.failures : [],
            warnings: []
          }
        : item
    );

    const updated = await this.updateRun(run, {
      stages: nextStages,
      status: "READY",
      currentStage: stageType,
      completedAt: undefined
    });

    return ok(updated);
  }

  public async cancelRun(
    analysisRunId: string,
    reason: string = "Cancelled by operator."
  ): Promise<Result<AnalysisRun, DomainErrorType>> {
    const run = await this.persistence.runs.getById(analysisRunId);
    if (!run) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: `Analysis run "${analysisRunId}" does not exist.`
        })
      );
    }

    const currentStageType = run.currentStage;
    const updatedStages = run.stages.map((stage) =>
      currentStageType && stage.stageType === currentStageType && stage.status === "RUNNING"
        ? {
            ...stage,
            status: "CANCELLED" as const,
            completedAt: new Date().toISOString(),
            warnings: [...stage.warnings, reason]
          }
        : stage.status === "PENDING" || stage.status === "QUEUED"
          ? {
              ...stage,
              status: "CANCELLED" as const,
              warnings: [...stage.warnings, "Skipped because the analysis run was cancelled."]
            }
          : stage
    );

    if (run.normalizationId && "cancel" in this.dependencies.normalizationService) {
      await (this.dependencies.normalizationService as ProductionUINormalizationService).cancel(
        run.normalizationId
      );
    }

    const updated = await this.updateRun(run, {
      status: "CANCELLED",
      completedAt: new Date().toISOString(),
      stages: updatedStages
    });

    return ok(updated);
  }

  public async saveReviewDecision(
    decisionInput: AnalysisReviewDecision
  ): Promise<Result<AnalysisReviewDecision, DomainErrorType>> {
    const parsed = AnalysisReviewDecisionSchema.safeParse(decisionInput);

    if (!parsed.success) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "Invalid analysis review decision.",
          details: {
            issues: parsed.error.issues.length
          }
        })
      );
    }

    await this.persistence.reviewDecisions.save(parsed.data);

    const run = await this.persistence.runs.getById(parsed.data.analysisRunId);
    if (run) {
      await this.updateRun(run, {
        reviewDecisionIds: [...run.reviewDecisionIds, parsed.data.id]
      });
    }

    return ok(parsed.data);
  }

  public async listRuns(): Promise<AnalysisRun[]> {
    return this.persistence.runs.list();
  }

  public async getRun(analysisRunId: string): Promise<AnalysisRun | undefined> {
    return this.persistence.runs.getById(analysisRunId);
  }

  public async generateDesign(
    analysisRunId: string,
    options: Partial<FigmaDesignGenerationOptions> = {}
  ): Promise<Result<FigmaDesignGenerationArtifact, DomainErrorType>> {
    const run = await this.persistence.runs.getById(analysisRunId);

    if (!run) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: `Analysis run "${analysisRunId}" does not exist.`
        })
      );
    }

    const stage = this.getStage(run, "FIGMA_DESIGN_GENERATION");
    const normalizedOptions = FigmaDesignGenerationOptionsSchema.parse(options);
    const destinationReadiness =
      run.destinationReadinessId
        ? await this.persistence.destinationReadiness.getById(run.destinationReadinessId)
        : undefined;
    const reconstructionManifest =
      run.reconstructionManifestId
        ? await this.persistence.reconstructionManifests.getById(run.reconstructionManifestId)
        : undefined;

    if (!destinationReadiness || !reconstructionManifest) {
      return err(
        new DomainError({
          code: "FIGMA_GENERATION_PREREQUISITES_MISSING",
          message:
            "Figma design generation requires persisted destination readiness and reconstruction manifest artifacts."
        })
      );
    }

    const markedRunning = await this.markStage(run, "FIGMA_DESIGN_GENERATION", {
      status: "RUNNING",
      startedAt: new Date().toISOString(),
      progress: null,
      warnings: []
    });

    const result = await this.dependencies.figmaDesignGenerator.generate({
      runId: markedRunning.id,
      destinationReadiness,
      reconstructionManifest,
      options: normalizedOptions
    });

    if (!result.ok) {
      await this.markStage(markedRunning, "FIGMA_DESIGN_GENERATION", {
        status: "FAILED",
        completedAt: new Date().toISOString(),
        failures: [
          ...stage.failures,
          serializeError(result.error, "FIGMA_DESIGN_GENERATION")
        ],
        retryable: result.error.retryable
      });

      return result;
    }

    const artifact = FigmaDesignGenerationArtifactSchema.parse(result.value);
    await this.persistence.figmaDesignGenerations.save(artifact);

    const status =
      artifact.status === "COMPLETED"
        ? "COMPLETED"
        : artifact.status === "COMPLETED_WITH_WARNINGS"
          ? "PARTIALLY_COMPLETED"
          : "FAILED";

    const runWithGeneration = await this.updateRun(markedRunning, {
      figmaDesignGenerationId: artifact.id,
      artifactReferences: [
        ...markedRunning.artifactReferences,
        {
          id: createStableId(
            "asset",
            artifact.id.replace(
              "figma_design_generation_",
              "figmadesigngenerationartifact"
            )
          ),
          artifactType: "FIGMA_DESIGN_GENERATION_ARTIFACT",
          referenceId: artifact.id,
          label: "Figma design generation artifact",
          contentType: "application/json",
          createdAt: artifact.generatedAt
        }
      ]
    });

    await this.markStage(runWithGeneration, "FIGMA_DESIGN_GENERATION", {
      status,
      completedAt: new Date().toISOString(),
      outputReferences: [artifact.id],
      warnings: artifact.diagnostics
        .filter((diagnostic) => diagnostic.severity !== "INFO")
        .map((diagnostic) => diagnostic.code),
      retryable: artifact.diagnostics.some((diagnostic) => diagnostic.retryable)
    });

    return ok(artifact);
  }

  public async getWorkspaceData(
    analysisRunId: string
  ): Promise<Result<AnalysisWorkspaceData, DomainErrorType>> {
    const run = await this.persistence.runs.getById(analysisRunId);
    if (!run) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: `Analysis run "${analysisRunId}" does not exist.`
        })
      );
    }

    const [report, reviewDecisions, capture, pageStructure, designSystem, componentResolution, destinationReadiness, reconstructionManifest, figmaDesignGeneration, _normalizedPage, classification, match] =
      await Promise.all([
        this.persistence.reports.getByAnalysisRunId(analysisRunId),
        this.persistence.reviewDecisions.listByAnalysisRunId(analysisRunId),
        run.captureId ? this.persistence.captures.getById(run.captureId) : Promise.resolve(undefined),
        run.structureId
          ? this.persistence.pageStructures.getById(run.structureId)
          : Promise.resolve(undefined),
        run.designSystemId
          ? this.persistence.designSystems.getById(run.designSystemId)
          : Promise.resolve(undefined),
        run.componentResolutionId
          ? this.persistence.componentResolutions.getById(run.componentResolutionId)
          : Promise.resolve(undefined),
        run.destinationReadinessId
          ? this.persistence.destinationReadiness.getById(run.destinationReadinessId)
          : Promise.resolve(undefined),
        run.reconstructionManifestId
          ? this.persistence.reconstructionManifests.getById(
              run.reconstructionManifestId
            )
          : Promise.resolve(undefined),
        run.figmaDesignGenerationId
          ? this.persistence.figmaDesignGenerations.getById(
              run.figmaDesignGenerationId
            )
          : Promise.resolve(undefined),
        run.normalizationId
          ? this.persistence.normalizedPages.getById(run.normalizationId)
          : Promise.resolve(undefined),
        run.classificationId
          ? this.persistence.classifications.getById(run.classificationId)
          : Promise.resolve(undefined),
        run.matchId ? this.persistence.matches.getById(run.matchId) : Promise.resolve(undefined)
      ]);

    return ok({
      run,
      report,
      reviewDecisions,
      sections: {
        overview: {
          productionUrl: run.productionUrl,
          viewport: run.viewport,
          figmaSource: run.figmaSource,
          destinationFigma: run.destinationFigma ?? null,
          realSourceBinding: run.realSourceBinding ?? null,
          status: run.status,
          durationMs: report?.summary.durationMs ?? 0,
          reviewItemCount: report?.summary.reviewItemCount ?? 0,
          warningCount: report?.summary.warningCount ?? 0
        },
        productionCapture: capture
          ? {
              pageTitle: capture.pageMetadata?.title ?? null,
              requestedUrl: run.productionUrl,
              finalUrl: capture.pageUrl,
              documentDimensions: capture.pageMetadata?.documentHeight ?? null,
              elementCount: capture.elements.length,
              assetCount: capture.assets.length,
              warnings: capture.warnings ?? [],
              artifacts: capture.artifacts.map((artifact) => ({
                type: artifact.type,
                path: artifact.path ?? null
              }))
            }
          : null,
        uiStructure: pageStructure
          ? {
              rootNodeId: pageStructure.root.id,
              totalStructureNodes: pageStructure.summary.totalStructureNodes,
              forms: pageStructure.summary.forms,
              repeatedGroups: pageStructure.summary.repeatedGroups,
              warnings: pageStructure.diagnostics
                .filter((diagnostic) => diagnostic.severity !== "INFO")
                .map((diagnostic) => diagnostic.code)
            }
          : null,
        designSystem: designSystem
          ? {
              fileName: designSystem.source.fileName,
              libraryStatus: designSystem.library.status,
              crossFileInstanceReady: designSystem.library.crossFileInstanceReady,
              componentCount: designSystem.summary.totalComponents,
              componentSetCount: designSystem.summary.totalComponentSets,
              variableCount: designSystem.summary.totalVariables,
              styleCount: designSystem.summary.totalStyles,
              warnings: designSystem.diagnostics
                .filter((diagnostic) => diagnostic.severity !== "INFO")
                .map((diagnostic) => diagnostic.code)
            }
          : null,
        componentResolution: componentResolution
          ? {
              resolved: componentResolution.summary.resolved,
              reviewRequired: componentResolution.summary.reviewRequired,
              unresolved: componentResolution.summary.unresolved,
              crossFileEligible: componentResolution.summary.crossFileEligible,
              averageConfidence: componentResolution.summary.averageConfidence,
              warnings: componentResolution.diagnostics
                .filter((diagnostic) => diagnostic.severity !== "INFO")
                .map((diagnostic) => diagnostic.code)
            }
          : null,
        classification: classification
          ? {
              categories: classification.elementClassifications.map((item) => ({
                elementId: item.elementId,
                category: item.category,
                confidence: item.confidenceLevel,
                reviewRequired: item.reviewRequired
              })),
              compounds: classification.compoundClassifications.map((item) => ({
                compoundId: item.compoundId,
                category: item.category,
                confidence: item.confidenceLevel
              })),
              reviewItems: classification.reviewItems.length
            }
          : null,
        destinationReadiness: destinationReadiness
          ? {
              overallStatus: destinationReadiness.summary.overallStatus,
              readableDestination:
                destinationReadiness.summary.readableDestination,
              sameAsDesignSystem:
                destinationReadiness.summary.sameAsDesignSystem,
              readyComponents: destinationReadiness.summary.readyComponents,
              blockedLocalOnly:
                destinationReadiness.summary.blockedLocalOnly,
              blockedMissingComponentKey:
                destinationReadiness.summary.blockedMissingComponentKey,
              warnings: destinationReadiness.diagnostics
                .filter((diagnostic) => diagnostic.severity !== "INFO")
                .map((diagnostic) => diagnostic.code)
            }
          : null,
        reconstructionManifest: reconstructionManifest
          ? {
              status: reconstructionManifest.summary.status,
              totalManifestNodes:
                reconstructionManifest.summary.totalManifestNodes,
              linkedComponentInstances:
                reconstructionManifest.summary.linkedComponentInstances,
              unresolvedPlaceholders:
                reconstructionManifest.summary.unresolvedPlaceholders,
              blockingNodes: reconstructionManifest.summary.blockingNodes,
              warnings: reconstructionManifest.diagnostics
                .filter((diagnostic) => diagnostic.severity !== "INFO")
                .map((diagnostic) => diagnostic.code)
            }
          : null,
        generatedDesign: figmaDesignGeneration
          ? {
              status: figmaDesignGeneration.status,
              createdNodeCount: figmaDesignGeneration.summary.createdNodeCount,
              linkedInstanceCount:
                figmaDesignGeneration.summary.linkedInstanceCount,
              placeholderCount: figmaDesignGeneration.summary.placeholderCount,
              resultUrl: figmaDesignGeneration.destination.resultUrl ?? null,
              warnings: figmaDesignGeneration.diagnostics
                .filter((diagnostic) => diagnostic.severity !== "INFO")
                .map((diagnostic) => diagnostic.code)
            }
          : null,
        componentMatching: match
          ? {
              elementMatches: match.elementMatches.map((item) => ({
                productionElementId: item.productionElementId,
                status: item.status,
                figmaComponentId: item.bestCandidate?.candidate.figmaComponentId ?? null,
                confidence: item.bestCandidate?.score.confidenceLevel ?? "UNKNOWN"
              })),
              gapCount: match.designSystemGaps.length,
              reviewItemCount: match.reviewItems.length
            }
          : null,
        designSystemGaps: match
          ? {
              gaps: match.designSystemGaps.map((gap) => ({
                type: gap.type,
                severity: gap.severity,
                productionElementIds: gap.productionElementIds,
                relatedFigmaComponentIds: gap.relatedFigmaComponentIds
              })),
              legacyFindings: match.legacyFindings.length
            }
          : null,
        reviewQueue: {
          automatedReviewItems: match?.reviewItems.map((item) => ({
            reviewId: item.reviewId,
            reason: item.reason,
            priority: item.priority
          })) ?? [],
          reviewDecisions
        },
        technicalDetails: {
          currentStage: run.currentStage ?? null,
          stages: run.stages,
          exports: run.exports,
          realSourceBinding: run.realSourceBinding ?? null
        }
      }
    });
  }

  public async smokeTest(): Promise<Result<AnalysisWorkspaceRunResult, DomainErrorType>> {
    const request = createFixtureAnalysisRunRequest(this.config);
    const created = await this.createRun(request);
    if (!created.ok) {
      return created;
    }

    const executed = await this.run(created.value.id);
    if (!executed.ok) {
      return executed;
    }

    const retrieved = await this.persistence.runs.getById(created.value.id);
    if (!retrieved) {
      return err(
        new DomainError({
          code: "PERSISTENCE_ERROR",
          message: "Smoke test could not retrieve the persisted analysis run."
        })
      );
    }

    return executed;
  }

  private async executeStage(
    run: AnalysisRun,
    stageType: AnalysisRunStageType,
    artifacts: StageArtifacts
  ): Promise<
    Result<
      {
        status: AnalysisRunStage["status"];
        outputReferences: string[];
        warnings: string[];
        retryable: boolean;
      },
      DomainErrorType
    >
  > {
    switch (stageType) {
      case "INPUT_VALIDATION":
        return this.validateRun(run);
      case "PRODUCTION_CAPTURE":
        return this.executeCapture(run, artifacts);
      case "PAGE_STRUCTURE_UNDERSTANDING":
        return this.executePageStructure(run, artifacts);
      case "UI_NORMALIZATION":
        return this.executeNormalization(run, artifacts);
      case "UI_CLASSIFICATION":
        return this.executeClassification(run, artifacts);
      case "SEMANTIC_INTERFACE_GROUPING":
        return this.executeSemanticInterface(run, artifacts);
      case "DESIGN_SYSTEM_DISCOVERY":
        return this.executeDesignSystemDiscovery(run, artifacts);
      case "COMPONENT_INSTANCE_RESOLUTION":
        return this.executeComponentResolution(run, artifacts);
      case "DESTINATION_FIGMA_READINESS":
        return this.executeDestinationReadiness(run, artifacts);
      case "RECONSTRUCTION_MANIFEST":
        return this.executeReconstructionManifest(run, artifacts);
      case "FIGMA_DESIGN_GENERATION":
        return this.executeGenerationPlaceholder(run);
      case "FIGMA_CATALOG_LOADING":
        return this.executeCatalogLoading(run, artifacts);
      case "COMPONENT_MATCHING":
        return this.executeMatching(run, artifacts);
      case "REPORT_GENERATION":
        return this.executeReportGeneration(run, artifacts);
    }

    throw new DomainError({
      code: "VALIDATION_ERROR",
      message: `Unsupported analysis stage "${stageType}".`
    });
  }

  private async validateRun(
    run: AnalysisRun
  ): Promise<Result<{ status: AnalysisRunStage["status"]; outputReferences: string[]; warnings: string[]; retryable: boolean }, DomainErrorType>> {
    const warnings: string[] = [];

    if (run.mode === "REAL" && !this.config.analysis.allowRealMode) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "Real analysis mode is disabled. Enable ANALYSIS_ALLOW_REAL_MODE to proceed."
        })
      );
    }

    if (run.mode === "REAL" && run.figmaSource.sourceType === "file-key" && !run.figmaSource.fileKey) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "A real analysis run requires a Figma file key."
        })
      );
    }

    if (run.authenticationReference?.type && run.authenticationReference.type !== "NONE" && !run.authenticationReference.referenceId) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "Authentication references must use a stored secure reference id."
        })
      );
    }

    if (run.captureConfiguration.textPrivacyPolicy.textPolicy === "FULL_TEXT") {
      warnings.push("Full production text capture is enabled for this analysis run.");
    }

    return ok({
      status: warnings.length > 0 ? "PARTIALLY_COMPLETED" : "COMPLETED",
      outputReferences: [run.productionUrl, run.figmaSource.fileKey ?? run.figmaSource.sourceType],
      warnings,
      retryable: false
    });
  }

  private async executeCapture(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<Result<{ status: AnalysisRunStage["status"]; outputReferences: string[]; warnings: string[]; retryable: boolean }, DomainErrorType>> {
    const fixture = createFoundationFixtureBundle();
    const captureRequest = {
      ...fixture.captureRequest,
      productContextId: run.productId,
      targetUrl: run.productionUrl,
      viewport: run.viewport,
      authenticationReference: run.authenticationReference,
      timeoutMs: run.captureConfiguration.timeoutMs,
      waitStrategy: run.captureConfiguration.waitStrategy as RealCaptureWaitStrategy,
      waitConditions: run.captureConfiguration.readySelector
        ? [
            {
              type: "SELECTOR_VISIBLE" as const,
              selector: run.captureConfiguration.readySelector,
              timeoutMs: run.captureConfiguration.timeoutMs
            }
          ]
        : [
            {
              type: "FIXED_DELAY" as const,
              delayMs: run.captureConfiguration.fixedDelayMs
            }
          ],
      captureMode: run.captureConfiguration.captureMode
    };
    const result = await this.dependencies.captureService.capture(captureRequest);
    if (!result.ok) {
      return result;
    }

    artifacts.capture = result.value;
    await this.persistence.captures.save(result.value);
    await this.updateRun(run, {
      captureId: result.value.id,
      artifactReferences: [
        ...run.artifactReferences,
        ...this.captureArtifactsToReferences(result.value.artifacts)
      ]
    });

    return ok({
      status: result.value.status === "PARTIALLY_COMPLETED" ? "PARTIALLY_COMPLETED" : "COMPLETED",
      outputReferences: [result.value.id],
      warnings: result.value.warnings ?? [],
      retryable: false
    });
  }

  private async executeNormalization(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<Result<{ status: AnalysisRunStage["status"]; outputReferences: string[]; warnings: string[]; retryable: boolean }, DomainErrorType>> {
    const capture = artifacts.capture ?? (run.captureId ? await this.persistence.captures.getById(run.captureId) : undefined);
    const productContext = await this.persistence.products.getById(run.productId);

    if (!capture || !productContext) {
      return err(
        new DomainError({
          code: "NORMALIZATION_ERROR",
          message: "Normalization requires a captured page and product context."
        })
      );
    }

    const result = await this.dependencies.normalizationService.normalize(capture, productContext, run.normalizationConfiguration);
    if (!result.ok) {
      return result;
    }

    artifacts.normalizedPage = result.value;
    await this.persistence.normalizedPages.save(result.value);
    await this.updateRun(run, {
      normalizationId: result.value.id
    });

    return ok({
      status: result.value.status === "PARTIALLY_COMPLETED" ? "PARTIALLY_COMPLETED" : "COMPLETED",
      outputReferences: [result.value.id],
      warnings: result.value.warnings.map((warning) => warning.code),
      retryable: false
    });
  }

  private async executePageStructure(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<Result<{ status: AnalysisRunStage["status"]; outputReferences: string[]; warnings: string[]; retryable: boolean }, DomainErrorType>> {
    const capture =
      artifacts.capture ??
      (run.captureId ? await this.persistence.captures.getById(run.captureId) : undefined);

    if (!capture) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "Page structure building requires a captured page."
        })
      );
    }

    const result = await this.dependencies.structureService.build({
      runId: run.id,
      capture
    });

    if (!result.ok) {
      return result;
    }

    artifacts.pageStructure = result.value;
    await this.persistence.pageStructures.save(result.value);
    await this.updateRun(run, {
      structureId: result.value.id,
      artifactReferences: [
        ...run.artifactReferences,
        {
          id: createStableId("asset", result.value.id.replace("page_structure_", "structureartifact")),
          artifactType: "PAGE_STRUCTURE_ARTIFACT",
          referenceId: result.value.id,
          label: "Page structure artifact",
          contentType: "application/json",
          createdAt: result.value.generatedAt
        }
      ]
    });

    return ok({
      status:
        result.value.truncated ||
        result.value.diagnostics.some((diagnostic) => diagnostic.severity === "WARNING")
          ? "PARTIALLY_COMPLETED"
          : "COMPLETED",
      outputReferences: [result.value.id],
      warnings: result.value.diagnostics
        .filter((diagnostic) => diagnostic.severity !== "INFO")
        .map((diagnostic) => diagnostic.code),
      retryable: false
    });
  }

  private async executeClassification(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<Result<{ status: AnalysisRunStage["status"]; outputReferences: string[]; warnings: string[]; retryable: boolean }, DomainErrorType>> {
    const normalizedPage =
      artifacts.normalizedPage ??
      (run.normalizationId ? await this.persistence.normalizedPages.getById(run.normalizationId) : undefined);

    if (!normalizedPage) {
      return err(
        new DomainError({
          code: "CLASSIFICATION_ERROR",
          message: "Classification requires a normalized UI page."
        })
      );
    }

    const result = await this.dependencies.classificationService.classify(
      normalizedPage,
      run.classificationConfiguration
    );
    if (!result.ok) {
      return result;
    }

    artifacts.classification = result.value;
    await this.persistence.classifications.save(result.value);
    await this.updateRun(run, {
      classificationId: result.value.id
    });

    return ok({
      status: result.value.status === "PARTIALLY_COMPLETED" ? "PARTIALLY_COMPLETED" : "COMPLETED",
      outputReferences: [result.value.id],
      warnings: result.value.warnings.map((warning) => warning.message),
      retryable: false
    });
  }

  private async executeSemanticInterface(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<
    Result<
      {
        status: AnalysisRunStage["status"];
        outputReferences: string[];
        warnings: string[];
        retryable: boolean;
      },
      DomainErrorType
    >
  > {
    const capture =
      artifacts.capture ??
      (run.captureId ? await this.persistence.captures.getById(run.captureId) : undefined);
    const pageStructure =
      artifacts.pageStructure ??
      (run.structureId
        ? await this.persistence.pageStructures.getById(run.structureId)
        : undefined);
    const classification =
      artifacts.classification ??
      (run.classificationId
        ? await this.persistence.classifications.getById(run.classificationId)
        : undefined);

    if (!capture || !pageStructure || !classification) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message:
            "Semantic grouping requires capture, page structure, and classification artifacts."
        })
      );
    }

    const artifact = SemanticInterfaceArtifactSchema.parse(
      buildSemanticInterfaceArtifact({
        runId: run.id,
        capture,
        pageStructure,
        classification
      })
    );

    artifacts.semanticInterface = artifact;
    await this.persistence.semanticInterfaces.save(artifact);
    await this.updateRun(run, {
      semanticInterfaceId: artifact.id,
      artifactReferences: [
        ...run.artifactReferences,
        {
          id: createStableId(
            "asset",
            artifact.id.replace("semantic_interface_", "semanticinterfaceartifact")
          ),
          artifactType: "SEMANTIC_INTERFACE_ARTIFACT",
          referenceId: artifact.id,
          label: "Semantic interface artifact",
          contentType: "application/json",
          createdAt: artifact.createdAt
        }
      ]
    });

    return ok({
      status: "COMPLETED",
      outputReferences: [artifact.id],
      warnings: artifact.diagnostics
        .filter((diagnostic) => diagnostic.severity !== "INFO")
        .map((diagnostic) => diagnostic.code),
      retryable: false
    });
  }

  private async executeDesignSystemDiscovery(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<Result<{ status: AnalysisRunStage["status"]; outputReferences: string[]; warnings: string[]; retryable: boolean }, DomainErrorType>> {
    const scanRequest = this.createScanRequest(run);
    const demandProfile = buildSemanticComponentDemandProfile(
      artifacts.semanticInterface
    );
    const result = await this.dependencies.figmaScanner.scan(scanRequest, {
      ...(demandProfile ? { demandProfile } : {})
    });

    if (!result.ok) {
      return result;
    }

    artifacts.catalog = result.value.catalog;
    artifacts.catalogAudit = result.value.audit;
    artifacts.catalogScan = result.value.scanResult;

    const discovery = buildDesignSystemDiscoveryArtifact({
      runId: run.id,
      catalog: result.value.catalog,
      audit: result.value.audit,
      scanResult: result.value.scanResult
    });
    artifacts.designSystem = discovery;

    await this.persistence.designSystems.save(discovery);
    await this.updateRun(run, {
      catalogId: result.value.catalog.id,
      designSystemId: discovery.id
    });

    return ok({
      status:
        result.value.scanResult.status === "PARTIALLY_COMPLETED" ||
        discovery.diagnostics.some((diagnostic) => diagnostic.severity === "WARNING")
          ? "PARTIALLY_COMPLETED"
          : "COMPLETED",
      outputReferences: [
        discovery.id,
        result.value.catalog.id,
        result.value.audit.id,
        result.value.scanResult.id
      ],
      warnings: discovery.diagnostics
        .filter((diagnostic) => diagnostic.severity === "WARNING")
        .map((diagnostic) => diagnostic.message),
      retryable: result.value.scanResult.failedStages.some((stage) => stage.retryable)
    });
  }

  private async executeComponentResolution(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<Result<{ status: AnalysisRunStage["status"]; outputReferences: string[]; warnings: string[]; retryable: boolean }, DomainErrorType>> {
    const pageStructure =
      artifacts.pageStructure ??
      (run.structureId
        ? await this.persistence.pageStructures.getById(run.structureId)
        : undefined);
    const semanticInterface =
      artifacts.semanticInterface ??
      (run.semanticInterfaceId
        ? await this.persistence.semanticInterfaces.getById(run.semanticInterfaceId)
        : undefined);
    const designSystem =
      artifacts.designSystem ??
      (run.designSystemId
        ? await this.persistence.designSystems.getById(run.designSystemId)
        : undefined);

    if (!pageStructure || !semanticInterface || !designSystem) {
      return err(
        new DomainError({
          code: "MATCHING_ERROR",
          message:
            "Component instance resolution requires page structure, semantic interface, and design-system discovery artifacts."
        })
      );
    }

    const result = await this.dependencies.componentResolver.resolve({
      runId: run.id,
      pageStructure,
      semanticInterface,
      designSystem
    });
    if (!result.ok) {
      return result;
    }

    const artifact = ComponentResolutionArtifactSchema.parse(result.value);
    artifacts.componentResolution = artifact;
    await this.persistence.componentResolutions.save(artifact);
    await this.updateRun(run, {
      componentResolutionId: artifact.id,
      artifactReferences: [
        ...run.artifactReferences,
        {
          id: createStableId("asset", artifact.id.replace("component_resolution_", "resolutionartifact")),
          artifactType: "COMPONENT_RESOLUTION_ARTIFACT",
          referenceId: artifact.id,
          label: "Component resolution artifact",
          contentType: "application/json",
          createdAt: artifact.generatedAt
        }
      ]
    });

    return ok({
      status:
        artifact.truncated ||
        artifact.summary.reviewRequired > 0 ||
        artifact.summary.unresolved > 0
          ? "PARTIALLY_COMPLETED"
          : "COMPLETED",
      outputReferences: [artifact.id],
      warnings: artifact.diagnostics
        .filter((diagnostic) => diagnostic.severity !== "INFO")
        .map((diagnostic) => diagnostic.code),
      retryable: false
    });
  }

  private async executeDestinationReadiness(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<
    Result<
      {
        status: AnalysisRunStage["status"];
        outputReferences: string[];
        warnings: string[];
        retryable: boolean;
      },
      DomainErrorType
    >
  > {
    const designSystem =
      artifacts.designSystem ??
      (run.designSystemId
        ? await this.persistence.designSystems.getById(run.designSystemId)
        : undefined);
    const componentResolution =
      artifacts.componentResolution ??
      (run.componentResolutionId
        ? await this.persistence.componentResolutions.getById(
            run.componentResolutionId
          )
        : undefined);

    if (!designSystem || !componentResolution) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message:
            "Destination readiness requires both the design-system discovery and component-resolution artifacts."
        })
      );
    }

    const resolvedDestinationFigma = resolveDestinationFigmaForRun(run);

    if (!resolvedDestinationFigma) {
      const bindingLost =
        run.mode === "REAL" &&
        run.realSourceBinding?.source === "USER_SUBMITTED";
      const artifact = DestinationReadinessArtifactSchema.parse({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: createStableId(
          "destination_readiness",
          run.id.replace("analysis_", "")
        ),
        version: "1",
        runId: run.id,
        generatedAt: new Date().toISOString(),
        designSystemId: designSystem.id,
        componentResolutionId: componentResolution.id,
        policy: {
          requireReadableDestination: true,
          requireDifferentSourceAndDestination: true,
          requirePublishedComponentKeys: true,
          requireVerifiedLibraryAvailability: false,
          allowUnverifiedLibraryAvailability: true,
          unresolvedBlockingThreshold: 1,
          reviewRequiredBlockingThreshold: 2
        },
        destination: {
          normalizedUrl: "https://www.figma.com/design/not-configured",
          fileKey: "notconfigured",
          accessStatus: "UNKNOWN",
          writeReadiness: "NOT_AVAILABLE",
          readable: false,
          sameAsDesignSystem: false
        },
        sourceLibrary: {
          designSystemFileKey: designSystem.source.fileKey,
          publicationStatus: designSystem.library.status,
          publishedComponents: designSystem.library.publishedComponents,
          publishedComponentSets: designSystem.library.publishedComponentSets,
          crossFilePotential: designSystem.library.crossFileInstanceReady
        },
        libraryAvailability: {
          status: "NOT_APPLICABLE",
          verified: false,
          explanation:
            "Destination file is not configured for this run, so readiness could not be evaluated."
        },
        componentEligibility: [],
        summary: {
          overallStatus: "NOT_CONFIGURED",
          readyComponents: 0,
          readyWithUnverifiedLibraryAccess: 0,
          blockedLocalOnly: 0,
          blockedMissingComponentKey: 0,
          blockedLibraryUnavailable: 0,
          reviewRequired: 0,
          unresolved: 0,
          notApplicable: 0,
          eligibleResolutionCount: 0,
          readableDestination: false,
          sameAsDesignSystem: false,
          sourcePublishedComponents: designSystem.library.publishedComponents,
          sourcePublishedComponentSets: designSystem.library.publishedComponentSets,
          crossFilePotential: designSystem.library.crossFileInstanceReady,
          truncated: false
        },
        diagnostics: [
          {
            code: bindingLost ? "DESTINATION_BINDING_LOST" : "DESTINATION_URL_MISSING",
            severity: bindingLost ? "ERROR" : "WARNING",
            stage: "URL_VALIDATION",
            message: bindingLost
              ? "Wyndrom lost the Destination File connection. Reconnect the file to continue."
              : "Destination Figma File is not configured for this run. Older runs remain compatible.",
            retryable: false
          }
        ],
        truncated: false
      });

      artifacts.destinationReadiness = artifact;
      await this.persistence.destinationReadiness.save(artifact);
      await this.updateRun(run, {
        destinationReadinessId: artifact.id
      });

      return ok({
        status: "PARTIALLY_COMPLETED",
        outputReferences: [artifact.id],
        warnings: ["DESTINATION_URL_MISSING"],
        retryable: false
      });
    }

    const metadata = await this.loadDestinationMetadata(run);
    if (!metadata.ok) {
      return metadata;
    }

    const result =
      await this.dependencies.destinationReadinessService.resolve({
        runId: run.id,
        destination: resolvedDestinationFigma,
        designSystem,
        componentResolution,
        metadata: metadata.value
      });

    if (!result.ok) {
      return result;
    }

    const artifact = DestinationReadinessArtifactSchema.parse(result.value);
    artifacts.destinationReadiness = artifact;
    await this.persistence.destinationReadiness.save(artifact);
    await this.updateRun(run, {
      destinationReadinessId: artifact.id,
      artifactReferences: [
        ...run.artifactReferences,
        {
          id: createStableId(
            "asset",
            artifact.id.replace(
              "destination_readiness_",
              "destinationreadinessartifact"
            )
          ),
          artifactType: "DESTINATION_READINESS_ARTIFACT",
          referenceId: artifact.id,
          label: "Destination readiness artifact",
          contentType: "application/json",
          createdAt: artifact.generatedAt
        }
      ]
    });

    return ok({
      status:
        artifact.summary.overallStatus === "READY"
          ? "COMPLETED"
          : artifact.summary.overallStatus === "BLOCKED"
            ? "FAILED"
            : "PARTIALLY_COMPLETED",
      outputReferences: [artifact.id],
      warnings: artifact.diagnostics
        .filter((diagnostic) => diagnostic.severity !== "INFO")
        .map((diagnostic) => diagnostic.code),
      retryable: artifact.diagnostics.some((diagnostic) => diagnostic.retryable)
    });
  }

  private async executeReconstructionManifest(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<
    Result<
      {
        status: AnalysisRunStage["status"];
        outputReferences: string[];
        warnings: string[];
        retryable: boolean;
      },
      DomainErrorType
    >
  > {
    const pageStructure =
      artifacts.pageStructure ??
      (run.structureId
        ? await this.persistence.pageStructures.getById(run.structureId)
        : undefined);
    const semanticInterface =
      artifacts.semanticInterface ??
      (run.semanticInterfaceId
        ? await this.persistence.semanticInterfaces.getById(run.semanticInterfaceId)
        : undefined);
    const componentResolution =
      artifacts.componentResolution ??
      (run.componentResolutionId
        ? await this.persistence.componentResolutions.getById(
            run.componentResolutionId
          )
        : undefined);
    const destinationReadiness =
      artifacts.destinationReadiness ??
      (run.destinationReadinessId
        ? await this.persistence.destinationReadiness.getById(
            run.destinationReadinessId
          )
        : undefined);

    if (
      !pageStructure ||
      !semanticInterface ||
      !componentResolution ||
      !destinationReadiness
    ) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message:
            "Reconstruction manifest requires page structure, semantic interface, component resolution, and destination readiness artifacts."
        })
      );
    }

    const result = await this.dependencies.reconstructionManifestBuilder.build({
      runId: run.id,
      pageStructure,
      semanticInterface,
      componentResolution,
      destinationReadiness
    });
    if (!result.ok) {
      return result;
    }

    const artifact = ReconstructionManifestArtifactSchema.parse(result.value);
    artifacts.reconstructionManifest = artifact;
    await this.persistence.reconstructionManifests.save(artifact);
    await this.updateRun(run, {
      reconstructionManifestId: artifact.id,
      artifactReferences: [
        ...run.artifactReferences,
        {
          id: createStableId(
            "asset",
            artifact.id.replace(
              "reconstruction_manifest_",
              "reconstructionmanifestartifact"
            )
          ),
          artifactType: "RECONSTRUCTION_MANIFEST_ARTIFACT",
          referenceId: artifact.id,
          label: "Reconstruction manifest artifact",
          contentType: "application/json",
          createdAt: artifact.generatedAt
        }
      ]
    });

    return ok({
      status:
        artifact.summary.status === "READY"
          ? "COMPLETED"
          : "PARTIALLY_COMPLETED",
      outputReferences: [artifact.id],
      warnings: artifact.diagnostics
        .filter((diagnostic) => diagnostic.severity !== "INFO")
        .map((diagnostic) => diagnostic.code),
      retryable: artifact.diagnostics.some((diagnostic) => diagnostic.retryable)
    });
  }

  private async executeGenerationPlaceholder(
    run: AnalysisRun
  ): Promise<
    Result<
      {
        status: AnalysisRunStage["status"];
        outputReferences: string[];
        warnings: string[];
        retryable: boolean;
      },
      DomainErrorType
    >
  > {
    const existing =
      run.figmaDesignGenerationId
        ? await this.persistence.figmaDesignGenerations.getById(
            run.figmaDesignGenerationId
          )
        : undefined;

    if (existing) {
      return ok({
        status:
          existing.status === "COMPLETED"
            ? "COMPLETED"
            : existing.status === "COMPLETED_WITH_WARNINGS"
              ? "PARTIALLY_COMPLETED"
              : "FAILED",
        outputReferences: [existing.id],
        warnings: existing.diagnostics
          .filter((diagnostic) => diagnostic.severity !== "INFO")
          .map((diagnostic) => diagnostic.code),
        retryable: existing.diagnostics.some((diagnostic) => diagnostic.retryable)
      });
    }

    return ok({
      status: "SKIPPED",
      outputReferences: [],
      warnings: [
        "Generate design in Figma is available as a separate Phase 7 action."
      ],
      retryable: false
    });
  }

  private async executeCatalogLoading(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<Result<{ status: AnalysisRunStage["status"]; outputReferences: string[]; warnings: string[]; retryable: boolean }, DomainErrorType>> {
    if (!artifacts.catalog) {
      const existingCatalog =
        run.catalogId ? await this.persistence.catalogs.getById(run.catalogId) : undefined;
      if (!existingCatalog) {
        return err(
          new DomainError({
            code: "FIGMA_CATALOG_ERROR",
            message: "Design System discovery must complete before catalog loading can continue."
          })
        );
      }

      artifacts.catalog = existingCatalog;
    }

    return ok({
      status: "COMPLETED",
      outputReferences: [artifacts.catalog.id],
      warnings: [],
      retryable: false
    });
  }

  private async executeMatching(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<Result<{ status: AnalysisRunStage["status"]; outputReferences: string[]; warnings: string[]; retryable: boolean }, DomainErrorType>> {
    const classification =
      artifacts.classification ??
      (run.classificationId ? await this.persistence.classifications.getById(run.classificationId) : undefined);
    const semanticInterface =
      artifacts.semanticInterface ??
      (run.semanticInterfaceId
        ? await this.persistence.semanticInterfaces.getById(run.semanticInterfaceId)
        : undefined);
    const componentResolution =
      artifacts.componentResolution ??
      (run.componentResolutionId
        ? await this.persistence.componentResolutions.getById(run.componentResolutionId)
        : undefined);
    const catalog =
      artifacts.catalog ?? (run.catalogId ? await this.persistence.catalogs.getById(run.catalogId) : undefined);

    if (
      !classification ||
      !semanticInterface ||
      !componentResolution ||
      !catalog ||
      !run.normalizationId ||
      !run.captureId
    ) {
      return err(
        new DomainError({
          code: "MATCHING_ERROR",
          message:
            "Component matching requires classification, semantic interface, component resolution, catalog, capture, and normalization results."
        })
      );
    }

    const matchRequest = ComponentMatchRequestSchema.parse({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: createStableId("match", run.id.replace("analysis_", "request")),
      matchingId: createStableId("match", run.id.replace("analysis_", "")),
      classificationId: classification.id,
      normalizationId: run.normalizationId,
      captureId: run.captureId,
      figmaCatalogId: catalog.id,
      figmaCatalogVersion: catalog.catalogVersion.fileVersion ?? "unknown",
      projectId: run.projectId,
      productId: run.productId,
      matchingOptions: {
        minimumCandidateScore: run.matchingConfiguration.minimumCandidateScore,
        maximumCandidatesPerElement: run.matchingConfiguration.maximumCandidatesPerElement,
        includeAlternativeCandidates: true,
        enableVisualComparison: true,
        enableCompoundMatching: true,
        enableProductSpecificMatching: true,
        enableLegacyDetection: true,
        enableHeuristicMatching: true,
        enableAIReview: false,
        humanReviewThreshold: this.config.matching.humanReviewThreshold,
        preferredProductTheme: run.matchingConfiguration.productTheme,
        allowedComponentScopes: this.config.matching.allowedComponentScopes,
        excludedComponentScopes: this.config.matching.excludedComponentScopes
      },
      matchingRuleSetVersion: "1.0.0",
      requestCorrelationId: run.requestCorrelationId,
      forceRefresh: run.matchingConfiguration.forceCatalogRefresh
    });

    const match = buildSemanticCompatibilityMatch({
      run,
      classification,
      catalog,
      componentResolution,
      semanticInterface
    });
    artifacts.match = match;
    await this.persistence.matches.saveRequest(matchRequest);
    await this.persistence.matches.save(match);
    await this.updateRun(run, {
      matchId: match.id
    });

    return ok({
      status: match.reviewItems.length > 0 ? "PARTIALLY_COMPLETED" : "COMPLETED",
      outputReferences: [match.id],
      warnings: match.warnings,
      retryable: false
    });
  }

  private async executeReportGeneration(
    run: AnalysisRun,
    artifacts: StageArtifacts
  ): Promise<Result<{ status: AnalysisRunStage["status"]; outputReferences: string[]; warnings: string[]; retryable: boolean }, DomainErrorType>> {
    const summary = await this.buildSummary(run, artifacts);
    const match =
      artifacts.match ?? (run.matchId ? await this.persistence.matches.getById(run.matchId) : undefined);
    const classification =
      artifacts.classification ??
      (run.classificationId ? await this.persistence.classifications.getById(run.classificationId) : undefined);

    const report = AnalysisRunReportSchema.parse({
      id: createStableId("report", run.id.replace("analysis_", "")),
      analysisRunId: run.id,
      summary,
      executiveSummary: {
        verifiedData: [
          `${summary.captureCoverage.capturedElementCount} production elements were captured.`,
          `${summary.classificationCoverage.classifiedElementCount} elements received classifications.`
        ],
        deterministicInference: [
          `${summary.matchingCoverage.structuralMatchRate} of matchable elements resolved as structural matches or better.`
        ],
        heuristicRecommendation: match
          ? [
              `${match.designSystemGaps.length} design-system gaps were identified for review.`,
              `${match.reviewItems.length} automated review items were created.`
            ]
          : [],
        humanDecision: [],
        unknowns: [
          ...(classification?.reviewItems.length ? ["Some classifications still require human review."] : []),
          ...(match?.reviewItems.length ? ["Some component matches still require human review."] : [])
        ]
      },
      generatedAt: new Date().toISOString(),
      stageDurations: run.stages
        .filter((stage) => typeof stage.durationMs === "number")
        .map((stage) => ({
          stage: stage.stageType,
          durationMs: stage.durationMs ?? 0
        }))
    });

    artifacts.report = report;
    await this.persistence.reports.save(report);

    const outputReferences = [report.id];
    const exports: AnalysisExport[] = [];

    if (this.config.analysis.enableJsonExport) {
      const exportRecord = await this.writeExport(run, report, "json");
      exports.push(exportRecord);
      outputReferences.push(exportRecord.id);
    }

    if (this.config.analysis.enableMarkdownExport) {
      const exportRecord = await this.writeExport(run, report, "markdown");
      exports.push(exportRecord);
      outputReferences.push(exportRecord.id);
    }

    await this.updateRun(run, {
      reportId: report.id,
      exports: [...run.exports, ...exports]
    });

    return ok({
      status: "COMPLETED",
      outputReferences,
      warnings: [],
      retryable: true
    });
  }

  private async buildSummary(run: AnalysisRun, artifacts: StageArtifacts) {
    const capture =
      artifacts.capture ?? (run.captureId ? await this.persistence.captures.getById(run.captureId) : undefined);
    const classification =
      artifacts.classification ??
      (run.classificationId ? await this.persistence.classifications.getById(run.classificationId) : undefined);
    const match = artifacts.match ?? (run.matchId ? await this.persistence.matches.getById(run.matchId) : undefined);

    const totalClassified = classification?.elementClassifications.length ?? 0;
    const lowConfidence = classification?.elementClassifications.filter(
      (item) => item.confidenceLevel === "LOW" || item.confidenceLevel === "UNKNOWN"
    ).length ?? 0;

    return AnalysisRunSummarySchema.parse({
      analysisRunId: run.id,
      projectId: run.projectId,
      productId: run.productId,
      productionUrl: run.productionUrl,
      viewport: run.viewport,
      figmaSource: run.figmaSource,
      captureCoverage: {
        capturedElementCount: capture?.elements.length ?? 0,
        visibleElementCount: capture?.elements.filter((element) => element.visible).length ?? 0,
        truncatedElementCount: 0,
        warningCount: capture?.warnings.length ?? 0
      },
      classificationCoverage: {
        classifiedElementCount: totalClassified,
        classificationCoverageRate: totalClassified === 0 ? 0 : 1,
        unknownRate:
          totalClassified === 0
            ? 0
            : round(
                (classification?.elementClassifications.filter((item) => item.category === "UNKNOWN").length ?? 0) /
                  totalClassified
              ),
        lowConfidenceRate: totalClassified === 0 ? 0 : round(lowConfidence / totalClassified),
        compoundComponentCount: classification?.compoundClassifications.length ?? 0
      },
      matchingCoverage: {
        exactMatchRate: match?.statistics.exactMatches && match.statistics.matchableElements > 0
          ? round(match.statistics.exactMatches / match.statistics.matchableElements)
          : 0,
        structuralMatchRate: match?.statistics.structuralMatches && match.statistics.matchableElements > 0
          ? round(match.statistics.structuralMatches / match.statistics.matchableElements)
          : 0,
        partialMatchRate: match?.statistics.partialMatches && match.statistics.matchableElements > 0
          ? round(match.statistics.partialMatches / match.statistics.matchableElements)
          : 0,
        nearMatchRate: match?.statistics.nearMatches && match.statistics.matchableElements > 0
          ? round(match.statistics.nearMatches / match.statistics.matchableElements)
          : 0,
        noMatchRate: match?.statistics.noMatches && match.statistics.matchableElements > 0
          ? round(match.statistics.noMatches / match.statistics.matchableElements)
          : 0,
        reviewRequiredRate:
          match?.statistics.reviewRequiredElements && match.statistics.matchableElements > 0
            ? round(match.statistics.reviewRequiredElements / match.statistics.matchableElements)
            : 0
      },
      designSystemMetrics: {
        existingComponentReuseRate: match?.statistics.existingComponentReuseRate ?? 0,
        existingComponentAdaptationRate: match?.statistics.existingComponentAdaptationRate ?? 0,
        composedComponentRate: match?.statistics.composedComponentRate ?? 0,
        candidateComponentRate: match?.statistics.candidateComponentRate ?? 0,
        legacyFindingCount: match?.legacyFindings.length ?? 0,
        designSystemGapCount: match?.designSystemGaps.length ?? 0
      },
      warningCount: run.stages.reduce((sum, stage) => sum + stage.warnings.length, 0),
      blockingIssueCount: run.stages.reduce((sum, stage) => sum + stage.failures.length, 0),
      reviewItemCount: match?.reviewItems.length ?? 0,
      durationMs: run.stages.reduce((sum, stage) => sum + (stage.durationMs ?? 0), 0)
    });
  }

  private createScanRequest(run: AnalysisRun): FigmaCatalogScanRequest {
    if (run.mode === "FIXTURE") {
      const fixture = createFixtureScanRequest();
      return {
        ...fixture,
        fileKey: run.figmaSource.fileKey ?? fixture.fileKey,
        productContextId: run.productId,
        forceRefresh: run.figmaSource.forceRefresh
      };
    }

    const bindingValidation = validateRealSourceBinding(run);
    if (!bindingValidation.ok) {
      throw bindingValidation.error;
    }

    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: createStableId("scan", run.id.replace("analysis_", "")),
      fileKey: run.figmaSource.fileKey ?? "",
      targetPageIds: [],
      targetNodeIds: [],
      libraryKeys: [],
      scanMode: "FULL_FILE",
      productContextId: run.productId,
      includeFilters: [],
      excludeFilters: [],
      correlationId: run.requestCorrelationId,
      allowCached: run.figmaSource.allowCachedCatalog,
      forceRefresh: run.figmaSource.forceRefresh
    };
  }

  private async loadDestinationMetadata(
    run: AnalysisRun
  ): Promise<
    Result<
      {
        accessStatus:
          | "READABLE"
          | "NOT_FOUND"
          | "PERMISSION_DENIED"
          | "AUTHENTICATION_FAILED"
          | "RATE_LIMITED"
          | "TIMEOUT"
          | "UNAVAILABLE"
          | "UNKNOWN";
        writeReadiness: "VERIFIED" | "UNVERIFIED" | "NOT_AVAILABLE" | "UNKNOWN";
        readable: boolean;
        fileName?: string;
        lastModified?: string;
        version?: string;
        libraryAvailabilityStatus?:
          | "VERIFIED_AVAILABLE"
          | "VERIFIED_UNAVAILABLE"
          | "POTENTIALLY_AVAILABLE"
          | "UNVERIFIED"
          | "NOT_APPLICABLE"
          | "UNKNOWN";
        libraryAvailabilityVerified?: boolean;
        libraryAvailabilityExplanation?: string;
      },
      DomainErrorType
    >
  > {
    const bindingValidation = validateRealSourceBinding(run);
    if (!bindingValidation.ok) {
      return err(bindingValidation.error);
    }

    const resolvedDestinationFigma = resolveDestinationFigmaForRun(run);

    if (!resolvedDestinationFigma) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "Destination Figma source is missing."
        })
      );
    }

    if (run.mode === "FIXTURE") {
      return ok({
        accessStatus: "READABLE",
        writeReadiness: "UNVERIFIED",
        readable: true,
        fileName: resolvedDestinationFigma.fileLabel ?? "Fixture Destination File",
        lastModified: "2026-08-03T09:00:00.000Z",
        version: "fixture-destination-v1",
        libraryAvailabilityStatus: "VERIFIED_AVAILABLE",
        libraryAvailabilityVerified: true,
        libraryAvailabilityExplanation:
          "Fixture destination file is configured as subscribed to the fixture design system."
      });
    }

    if (!this.config.figma.accessToken) {
      return ok({
        accessStatus: "AUTHENTICATION_FAILED",
        writeReadiness: "UNKNOWN",
        readable: false,
        libraryAvailabilityStatus: "UNKNOWN",
        libraryAvailabilityVerified: false,
        libraryAvailabilityExplanation:
          "Destination readiness could not verify Figma access because no server-side token is configured."
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      this.config.figma.requestTimeoutMs
    );

    try {
      const response = await fetch(
        `${this.config.figma.apiBaseUrl}/v1/files/${resolvedDestinationFigma.fileKey}?depth=1`,
        {
          method: "GET",
          headers: {
            "X-Figma-Token": this.config.figma.accessToken
          },
          signal: controller.signal
        }
      );

      if (response.status === 401 || response.status === 403) {
        return ok({
          accessStatus:
            response.status === 401
              ? "AUTHENTICATION_FAILED"
              : "PERMISSION_DENIED",
          writeReadiness: "UNKNOWN",
          readable: false,
          libraryAvailabilityStatus: "UNKNOWN",
          libraryAvailabilityVerified: false,
          libraryAvailabilityExplanation:
            "Destination file access could not be verified with the current server-side credential."
        });
      }

      if (response.status === 404) {
        return ok({
          accessStatus: "NOT_FOUND",
          writeReadiness: "NOT_AVAILABLE",
          readable: false,
          libraryAvailabilityStatus: "NOT_APPLICABLE",
          libraryAvailabilityVerified: false,
          libraryAvailabilityExplanation:
            "Destination file could not be found."
        });
      }

      if (response.status === 429) {
        return ok({
          accessStatus: "RATE_LIMITED",
          writeReadiness: "UNKNOWN",
          readable: false,
          libraryAvailabilityStatus: "UNKNOWN",
          libraryAvailabilityVerified: false,
          libraryAvailabilityExplanation:
            "Destination validation was rate-limited by Figma."
        });
      }

      if (!response.ok) {
        return ok({
          accessStatus: "UNAVAILABLE",
          writeReadiness: "UNKNOWN",
          readable: false,
          libraryAvailabilityStatus: "UNKNOWN",
          libraryAvailabilityVerified: false,
          libraryAvailabilityExplanation:
            "Destination file metadata could not be loaded from Figma."
        });
      }

      const payload = (await response.json()) as {
        name?: string;
        version?: string;
        lastModified?: string;
        editorType?: string;
      };

      return ok({
        accessStatus:
          payload.editorType && payload.editorType !== "figma"
            ? "UNAVAILABLE"
            : "READABLE",
        writeReadiness: "UNVERIFIED",
        readable: payload.editorType ? payload.editorType === "figma" : true,
        ...(typeof payload.name === "string" && payload.name.trim()
          ? { fileName: payload.name.trim().slice(0, 120) }
          : {}),
        ...(typeof payload.lastModified === "string"
          ? { lastModified: payload.lastModified }
          : {}),
        ...(typeof payload.version === "string"
          ? { version: payload.version }
          : {}),
        libraryAvailabilityStatus: "UNVERIFIED",
        libraryAvailabilityVerified: false,
        libraryAvailabilityExplanation:
          "Destination file is readable, but library subscription availability cannot be verified with the current bounded API checks."
      });
    } catch (error) {
      const aborted = error instanceof Error && error.name === "AbortError";
      return ok({
        accessStatus: aborted ? "TIMEOUT" : "UNAVAILABLE",
        writeReadiness: "UNKNOWN",
        readable: false,
        libraryAvailabilityStatus: "UNKNOWN",
        libraryAvailabilityVerified: false,
        libraryAvailabilityExplanation: aborted
          ? "Destination metadata request timed out."
          : "Destination metadata request failed."
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  private captureArtifactsToReferences(artifacts: CaptureArtifact[]): AnalysisRun["artifactReferences"] {
    return artifacts.map((artifact) => ({
      id: createStableId("asset", artifact.id.replace("asset_", "")),
      artifactType: artifact.type,
      referenceId: artifact.id,
      label: artifact.type,
      contentType: artifact.contentType ?? "application/octet-stream",
      path: artifact.path,
      createdAt: new Date().toISOString()
    }));
  }

  private async writeExport(
    run: AnalysisRun,
    report: AnalysisRunReport,
    format: AnalysisExport["format"]
  ): Promise<AnalysisExport> {
    const outputDirectory = path.join(this.config.analysis.outputDirectory, run.id);
    await mkdir(outputDirectory, { recursive: true });

    const filePath = path.join(
      outputDirectory,
      format === "json" ? "analysis-report.json" : "analysis-report.md"
    );
    const content =
      format === "json"
        ? JSON.stringify(
            {
              run: {
                id: run.id,
                status: run.status,
                productionUrl: run.productionUrl,
                figmaSource: run.figmaSource,
                artifactReferences: run.artifactReferences
              },
              report
            },
            null,
            2
          )
        : buildMarkdownReport(report, run);

    await writeFile(filePath, content, "utf8");

    const exportRecord = AnalysisExportSchema.parse({
      id: createStableId("export", `${run.id.replace("analysis_", "")}${format}`),
      analysisRunId: run.id,
      format,
      path: filePath,
      contentType: format === "json" ? "application/json" : "text/markdown",
      createdAt: new Date().toISOString(),
      redacted: true
    });

    await this.persistence.exports.save(exportRecord);
    return exportRecord;
  }

  private getStage(run: AnalysisRun, stageType: AnalysisRunStageType): AnalysisRunStage {
    const stage = run.stages.find((item) => item.stageType === stageType);
    if (!stage) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        message: `Analysis run is missing stage "${stageType}".`
      });
    }

    return stage;
  }

  private async markStage(
    run: AnalysisRun,
    stageType: AnalysisRunStageType,
    patch: Partial<AnalysisRunStage>
  ): Promise<AnalysisRun> {
    const updatedStages = run.stages.map((stage) => {
      if (stage.stageType !== stageType) {
        return stage;
      }

      const startedAt = patch.startedAt ?? stage.startedAt;
      const completedAt =
        patch.completedAt ??
        (patch.status === "RUNNING" && patch.startedAt ? undefined : stage.completedAt);
      const durationMs =
        patch.durationMs ??
        (startedAt && completedAt ? new Date(completedAt).getTime() - new Date(startedAt).getTime() : stage.durationMs);

      return AnalysisRunStageSchema.parse({
        ...stage,
        ...patch,
        startedAt,
        completedAt,
        durationMs
      });
    });

    return this.updateRun(run, {
      stages: updatedStages,
      currentStage: stageType
    });
  }

  private async updateRun(run: AnalysisRun, patch: Partial<AnalysisRun>): Promise<AnalysisRun> {
    const next = AnalysisRunSchema.parse({
      ...run,
      ...patch
    });
    await this.persistence.runs.save(next);
    return next;
  }

  private async finalizeRun(
    run: AnalysisRun,
    report?: AnalysisRunReport,
    match?: ComponentMatch
  ): Promise<AnalysisRun> {
    const hasFailures = run.stages.some((stage) => stage.status === "FAILED");
    const reviewCount = report?.summary.reviewItemCount ?? match?.reviewItems.length ?? 0;
    const partial = run.stages.some((stage) => stage.status === "PARTIALLY_COMPLETED");

    return this.updateRun(run, {
      status: hasFailures
        ? "PARTIALLY_COMPLETED"
        : reviewCount > 0
          ? "REVIEW_REQUIRED"
          : partial
            ? "PARTIALLY_COMPLETED"
            : "COMPLETED",
      completedAt: run.completedAt ?? new Date().toISOString()
    });
  }
}

export const createFixtureAnalysisRunRequest = (config: AppConfig): AnalysisRunRequest => {
  const fixtures = createFoundationFixtureBundle();
  return AnalysisRunRequestSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId("analysis", "requestfixture"),
    analysisRunId: createStableId("analysis", "fixture"),
    configuration: {
      mode: "FIXTURE",
      projectId: fixtures.project.id,
      productId: fixtures.productContext.id,
      productionUrl: fixtures.captureRequest.targetUrl,
      viewport: fixtures.captureRequest.viewport,
      authenticationReference: fixtures.captureRequest.authenticationReference?.referenceId
        ? {
            type: "MANUAL_SESSION_REFERENCE",
            referenceId: fixtures.captureRequest.authenticationReference.referenceId
          }
        : undefined,
      figmaSource: {
        sourceType: "fixture",
        fileKey: createFixtureScanRequest().fileKey,
        allowCachedCatalog: true,
        forceRefresh: false
      },
      destinationFigma: {
        normalizedUrl: "https://www.figma.com/design/fixturedestination/FleetOps-Generated",
        fileKey: "fixturedestination",
        fileLabel: "FleetOps Generated"
      },
      captureConfiguration: {
        captureMode: fixtures.captureRequest.captureMode,
        waitStrategy: fixtures.captureRequest.waitStrategy,
        timeoutMs: fixtures.captureRequest.timeoutMs,
        fixedDelayMs: 0,
        targetSelectors: [],
        excludedSelectors: [],
        maskedSelectors: [],
        textPrivacyPolicy: fixtures.captureRequest.sensitiveDataPolicy,
        diagnosticMode: false
      },
      normalizationConfiguration: {
        simplifyWrappers: config.normalization.simplifyWrappers,
        detectRepeatedPatterns: config.normalization.detectRepeatedPatterns,
        detectPageRegions: config.normalization.detectPageRegions,
        preserveRawEvidence: config.normalization.preserveRawEvidence
      },
      classificationConfiguration: {
        minimumConfidence: config.classification.minimumConfidence,
        reviewThreshold: config.classification.reviewThreshold,
        includeAlternativeCandidates: config.classification.includeAlternativeCandidates
      },
      matchingConfiguration: {
        minimumCandidateScore: config.matching.minimumCandidateScore,
        maximumCandidatesPerElement: config.matching.maximumCandidatesPerElement,
        forceCatalogRefresh: false,
        productTheme: fixtures.productContext.productTheme,
        diagnosticMode: false
      }
    },
    createdByReference: "fixture-operator",
    requestCorrelationId: fixtures.captureRequest.correlationId,
    pipelineVersion: config.analysis.pipelineVersion
  });
};

export const createRealAnalysisRunRequest = (
  config: AppConfig,
  input: {
    projectId: string;
    productId: string;
    productionUrl: string;
    figmaLink?: string;
    figmaFileKey: string;
    sourceBinding?: {
      version: "1";
      runId: string;
      productionUrl: string;
      designSystem: {
        originalUrl: string;
        fileKey: string;
        fileName?: string;
      };
      destination?: {
        originalUrl: string;
        fileKey: string;
        fileName?: string;
      };
      source: "USER_SUBMITTED" | "DEVELOPMENT_DEFAULT";
    };
    destinationFigma?: {
      normalizedUrl: string;
      fileKey: string;
      fileLabel?: string;
      branchKey?: string;
      nodeId?: string;
    };
    viewportWidth: number;
    viewportHeight: number;
    authenticationReferenceId?: string;
    captureWaitStrategy: RealCaptureWaitStrategy;
    captureTimeoutMs: number;
    captureFixedDelayMs: number;
    captureReadySelector?: string;
  }
): AnalysisRunRequest => {
  const analysisRunId = createStableId("analysis", randomUUID().replace(/-/g, ""));
  const resolvedDestinationFigma =
    input.destinationFigma ??
    (input.sourceBinding?.destination
      ? {
          normalizedUrl: input.sourceBinding.destination.originalUrl,
          fileKey: input.sourceBinding.destination.fileKey,
          ...(input.sourceBinding.destination.fileName
            ? { fileLabel: input.sourceBinding.destination.fileName }
            : {})
        }
      : undefined);
  const sourceBinding = {
    version: "1" as const,
    runId: analysisRunId,
    productionUrl: input.productionUrl,
    designSystem: {
      originalUrl:
        input.sourceBinding?.designSystem.originalUrl ??
        input.figmaLink ??
        `https://www.figma.com/design/${input.figmaFileKey}`,
      fileKey: input.sourceBinding?.designSystem.fileKey ?? input.figmaFileKey,
      ...(input.sourceBinding?.designSystem.fileName
        ? { fileName: input.sourceBinding.designSystem.fileName }
        : {})
    },
    ...(resolvedDestinationFigma
      ? {
          destination: {
            originalUrl:
              input.sourceBinding?.destination?.originalUrl ??
              resolvedDestinationFigma.normalizedUrl,
            fileKey:
              input.sourceBinding?.destination?.fileKey ??
              resolvedDestinationFigma.fileKey,
            ...(input.sourceBinding?.destination?.fileName
              ? { fileName: input.sourceBinding.destination.fileName }
              : resolvedDestinationFigma.fileLabel
                ? { fileName: resolvedDestinationFigma.fileLabel }
                : {})
          }
        }
      : {}),
    source: input.sourceBinding?.source ?? "DEVELOPMENT_DEFAULT"
  };

  return AnalysisRunRequestSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId("analysis"),
    analysisRunId,
    configuration: {
      mode: "REAL",
      projectId: input.projectId,
      productId: input.productId,
      productionUrl: input.productionUrl,
      viewport: {
        width: input.viewportWidth,
        height: input.viewportHeight,
        deviceScaleFactor: 1,
        locale: "en-US",
        timezone: "UTC",
        colorScheme: "light",
        reducedMotion: "reduce",
        isMobile: false,
        hasTouch: false
      },
      authenticationReference: input.authenticationReferenceId
        ? {
            type: "STORAGE_STATE_REFERENCE",
            referenceId: input.authenticationReferenceId
          }
        : undefined,
      figmaSource: {
        sourceType: "file-key",
        fileKey: input.figmaFileKey,
        originalUrl: sourceBinding.designSystem.originalUrl,
        ...(sourceBinding.designSystem.fileName
          ? { fileName: sourceBinding.designSystem.fileName }
          : {}),
        allowCachedCatalog: config.figma.allowCachedCatalog,
        forceRefresh: false
      },
      realSourceBinding: sourceBinding,
      ...(resolvedDestinationFigma
        ? {
            destinationFigma: resolvedDestinationFigma
          }
        : {}),
      captureConfiguration: {
        captureMode: "VIEWPORT",
        waitStrategy: input.captureWaitStrategy,
        timeoutMs: input.captureTimeoutMs,
        fixedDelayMs: input.captureFixedDelayMs,
        ...(input.captureReadySelector
          ? { readySelector: input.captureReadySelector }
          : {}),
        targetSelectors: [],
        excludedSelectors: [],
        maskedSelectors: [],
        textPrivacyPolicy: {
          textPolicy: config.logging.redactProductionText ? "REDACTED_TEXT" : "FULL_TEXT",
          patterns: [],
          maskSelectors: [],
          redactQueryParams: true
        },
        diagnosticMode: false
      },
      normalizationConfiguration: {
        simplifyWrappers: config.normalization.simplifyWrappers,
        detectRepeatedPatterns: config.normalization.detectRepeatedPatterns,
        detectPageRegions: config.normalization.detectPageRegions,
        preserveRawEvidence: config.normalization.preserveRawEvidence
      },
      classificationConfiguration: {
        minimumConfidence: config.classification.minimumConfidence,
        reviewThreshold: config.classification.reviewThreshold,
        includeAlternativeCandidates: config.classification.includeAlternativeCandidates
      },
      matchingConfiguration: {
        minimumCandidateScore: config.matching.minimumCandidateScore,
        maximumCandidatesPerElement: config.matching.maximumCandidatesPerElement,
        forceCatalogRefresh: false,
        productTheme: config.matching.preferredProductTheme,
        diagnosticMode: false
      }
    },
    createdByReference: "real-operator",
    pipelineVersion: config.analysis.pipelineVersion
  });
};

export const createFixtureAnalysisWorkspace = (
  config: AppConfig = parseConfig(process.env),
  productContextRepository: ProductContextRepository = new InMemoryProductContextRepository()
): AnalysisWorkspaceService => {
  const artifactStorage = new LocalArtifactStorage(config.artifactStorage.directory);
  const fixtures = createFoundationFixtureBundle();
  void productContextRepository.save(fixtures.productContext);

  const persistence: AnalysisWorkspacePersistence = {
    runs: new InMemoryAnalysisRunRepository(),
    reports: new InMemoryAnalysisRunReportRepository(),
    reviewDecisions: new InMemoryAnalysisReviewDecisionRepository(),
    exports: new InMemoryAnalysisExportRepository(),
    products: productContextRepository,
    captures: new InMemoryCaptureRepository(),
    pageStructures: new InMemoryPageStructureRepository(),
    normalizedPages: new InMemoryNormalizedPageRepository(),
    classifications: new InMemoryClassificationResultRepository(),
    semanticInterfaces: new InMemorySemanticInterfaceRepository(),
    designSystems: new InMemoryDesignSystemDiscoveryRepository(),
    componentResolutions: new InMemoryComponentResolutionRepository(),
    destinationReadiness: new InMemoryDestinationReadinessRepository(),
    reconstructionManifests: new InMemoryReconstructionManifestRepository(),
    figmaDesignGenerations: new InMemoryFigmaDesignGenerationRepository(),
    catalogs: new InMemoryFigmaCatalogRepository(),
    catalogScans: new InMemoryFigmaCatalogScanRepository(),
    catalogAudits: new InMemoryFigmaCatalogAuditRepository(),
    matches: new InMemoryComponentMatchRepository()
  };

  const dependencies: AnalysisWorkspaceDependencies = {
    captureService: new FixtureBrowserCaptureService({ artifactStorage }),
    structureService: new DeterministicPageStructureService(),
    normalizationService: new FixtureUINormalizationService({
      requests: new InMemoryNormalizationRequestRepository(),
      statuses: new InMemoryNormalizationStatusRepository(),
      pages: persistence.normalizedPages
    }),
    classificationService: new RuleBasedFixtureClassificationService({
      requests: new InMemoryClassificationRequestRepository(),
      statuses: new InMemoryClassificationStatusRepository(),
      results: persistence.classifications
    }),
    figmaScanner: new FigmaCatalogScannerService(new FixtureFigmaApiClient(), {
      catalogs: persistence.catalogs,
      scans: persistence.catalogScans,
      audits: persistence.catalogAudits
    }),
    componentResolver: new DeterministicComponentResolverService(),
    destinationReadinessService: new DeterministicDestinationReadinessService(),
    reconstructionManifestBuilder: new DeterministicReconstructionManifestBuilder(),
    figmaDesignGenerator: new DeterministicFigmaDesignGenerator(
      new FixtureFigmaExecutionAdapter()
    ),
    matchingService: new FixtureComponentMatchingService({
      requests: persistence.matches,
      results: persistence.matches
    })
  };

  return new AnalysisWorkspaceService(
    dependencies,
    persistence,
    config,
    new ConsoleLogger({
      redactProductionText: config.logging.redactProductionText,
      sensitiveQueryParams: config.security.sensitiveQueryParams
    })
  );
};

export const createRealAnalysisWorkspace = (
  config: AppConfig = parseConfig(process.env),
  productContextRepository: ProductContextRepository = new InMemoryProductContextRepository()
): AnalysisWorkspaceService => {
  const artifactStorage = new LocalArtifactStorage(config.artifactStorage.directory);
  const logger = new ConsoleLogger({
    redactProductionText: config.logging.redactProductionText,
    sensitiveQueryParams: config.security.sensitiveQueryParams
  });
  const persistence: AnalysisWorkspacePersistence = {
    runs: new InMemoryAnalysisRunRepository(),
    reports: new InMemoryAnalysisRunReportRepository(),
    reviewDecisions: new InMemoryAnalysisReviewDecisionRepository(),
    exports: new InMemoryAnalysisExportRepository(),
    products: productContextRepository,
    captures: new InMemoryCaptureRepository(),
    pageStructures: new InMemoryPageStructureRepository(),
    normalizedPages: new InMemoryNormalizedPageRepository(),
    classifications: new InMemoryClassificationResultRepository(),
    semanticInterfaces: new InMemorySemanticInterfaceRepository(),
    designSystems: new InMemoryDesignSystemDiscoveryRepository(),
    componentResolutions: new InMemoryComponentResolutionRepository(),
    destinationReadiness: new InMemoryDestinationReadinessRepository(),
    reconstructionManifests: new InMemoryReconstructionManifestRepository(),
    figmaDesignGenerations: new InMemoryFigmaDesignGenerationRepository(),
    catalogs: new InMemoryFigmaCatalogRepository(),
    catalogScans: new InMemoryFigmaCatalogScanRepository(),
    catalogAudits: new InMemoryFigmaCatalogAuditRepository(),
    matches: new InMemoryComponentMatchRepository()
  };

  const dependencies: AnalysisWorkspaceDependencies = {
    captureService: new PlaywrightBrowserCaptureService(
      artifactStorage,
      {
        ...(config.browserCapture.executablePath
          ? { executablePath: config.browserCapture.executablePath }
          : {}),
        requestTimeoutMs: config.browserCapture.defaultTimeoutMs,
        launchTimeoutMs: config.browserCapture.launchTimeoutMs,
        logger,
        networkPolicy: {
          ...DEFAULT_NETWORK_POLICY,
          allowPrivateNetworks: config.browserCapture.allowPrivateNetworks,
          allowedDomains: config.browserCapture.allowedDomains,
          blockedPorts: config.browserCapture.blockedPorts
        }
      }
    ),
    structureService: new DeterministicPageStructureService(),
    normalizationService: new ProductionUINormalizationService({
      requests: new InMemoryNormalizationRequestRepository(),
      statuses: new InMemoryNormalizationStatusRepository(),
      pages: persistence.normalizedPages
    }),
    classificationService: new ProductionUIClassificationService({
      requests: new InMemoryClassificationRequestRepository(),
      statuses: new InMemoryClassificationStatusRepository(),
      results: persistence.classifications
    }),
    figmaScanner: new FigmaCatalogScannerService(
      new HttpFigmaApiClient({
        apiBaseUrl: config.figma.apiBaseUrl,
        requestTimeoutMs: config.figma.requestTimeoutMs,
        maxRetries: config.figma.maxRetries,
        maxResponseBytes: config.figma.maxResponseBytes,
        nodeBatchSize: config.figma.nodeBatchSize,
        nodeBatchConcurrency: config.figma.nodeBatchConcurrency,
        maxDetailedCandidatesPerRole: config.figma.maxDetailedCandidatesPerRole,
        maxTotalDetailedComponents: config.figma.maxTotalDetailedComponents,
        ...(config.figma.accessToken ? { accessToken: config.figma.accessToken } : {})
      }),
      {
        catalogs: persistence.catalogs,
        scans: persistence.catalogScans,
        audits: persistence.catalogAudits
      }
    ),
    componentResolver: new DeterministicComponentResolverService(),
    destinationReadinessService: new DeterministicDestinationReadinessService(),
    reconstructionManifestBuilder: new DeterministicReconstructionManifestBuilder(),
    figmaDesignGenerator: new DeterministicFigmaDesignGenerator(
      new UnavailableRealFigmaExecutionAdapter()
    ),
    matchingService: new ProductionComponentMatchingService({
      requests: persistence.matches,
      results: persistence.matches
    })
  };

  return new AnalysisWorkspaceService(
    dependencies,
    persistence,
    config,
    logger
  );
};

export const loadExportContent = async (exportRecord: AnalysisExport): Promise<string> =>
  readFile(exportRecord.path, "utf8");
