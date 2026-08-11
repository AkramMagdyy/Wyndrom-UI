import "server-only";

import { createHash } from "node:crypto";
import { access, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { AnalysisWorkspaceRunResult } from "../../../../dist/packages/analysis-workspace/src/index.js";
import type {
  AnalysisRunFailure,
  ComponentMatch,
  ComponentResolutionArtifact,
  DesignSystemDiscoveryArtifact,
  DestinationReadinessArtifact,
  FigmaDesignGenerationArtifact,
  PageStructureArtifact,
  ProductionPageCapture,
  ReconstructionManifestArtifact,
  UIClassificationResult
} from "../../../../dist/packages/shared-types/src/index.js";
import {
  createNormalizedFigmaDesignLink,
  parseFigmaDesignLink,
  validateDistinctFigmaFiles,
  validateFigmaFileKey,
  validateProductionUrl
} from "./run-setup";
import type {
  FigmaGenerationClientState,
  GenerationStorageHealth
} from "./figma-generation-jobs";
import {
  getFigmaGenerationJobService,
  getGenerationStorageHealth
} from "./figma-generation-jobs";

const isServerlessRuntime = (
  env: Record<string, string | undefined>
): boolean =>
  env.VERCEL === "1" ||
  env.VERCEL === "true" ||
  typeof env.VERCEL_ENV === "string" ||
  typeof env.AWS_LAMBDA_FUNCTION_NAME === "string" ||
  env.AWS_EXECUTION_ENV?.startsWith("AWS_Lambda_") === true;

const getWebAnalysisPaths = (
  env: Record<string, string | undefined>
): {
  outputDirectory: string;
  artifactDirectory: string;
} => {
  if (!isServerlessRuntime(env)) {
    return {
      outputDirectory: ".artifacts/web-analysis",
      artifactDirectory: ".artifacts"
    };
  }

  return {
    outputDirectory: path.join("/tmp", "wyndrom-ui", "analysis-runs"),
    artifactDirectory: path.join("/tmp", "wyndrom-ui", "capture-artifacts")
  };
};

export const resolveWebAnalysisEnvironment = (
  env: Record<string, string | undefined> = process.env
) => {
  const paths = getWebAnalysisPaths(env);

  return {
    ...env,
    ANALYSIS_OUTPUT_DIRECTORY:
      env.ANALYSIS_OUTPUT_DIRECTORY ?? paths.outputDirectory,
    CAPTURE_ARTIFACT_DIRECTORY:
      env.CAPTURE_ARTIFACT_DIRECTORY ?? paths.artifactDirectory,
    ANALYSIS_ENABLE_JSON_EXPORT:
      env.ANALYSIS_ENABLE_JSON_EXPORT ?? "true",
    ANALYSIS_ENABLE_MARKDOWN_EXPORT:
      env.ANALYSIS_ENABLE_MARKDOWN_EXPORT ?? "true"
  };
};

const createConfig = () => resolveWebAnalysisEnvironment(process.env);

interface CachedRealAnalysisSession {
  input: RealAnalysisInput;
  analyzed: AnalysisWorkspaceRunResult;
  snapshot: DashboardSnapshot;
  cachedAt: string;
}

const completedRealAnalysisSessions = new Map<string, CachedRealAnalysisSession>();

const createRealAnalysisCacheKey = (input: {
  productionUrl: string;
  figmaFileKey: string;
  destinationFileKey?: string;
}): string =>
  JSON.stringify({
    productionUrl: input.productionUrl,
    figmaFileKey: input.figmaFileKey,
    destinationFileKey: input.destinationFileKey ?? null
  });

const rememberCompletedRealAnalysisSession = (
  input: RealAnalysisInput,
  analyzed: AnalysisWorkspaceRunResult,
  snapshot: DashboardSnapshot
): void => {
  const cached: CachedRealAnalysisSession = {
    input,
    analyzed,
    snapshot,
    cachedAt: new Date().toISOString()
  };

  completedRealAnalysisSessions.set(snapshot.runId, cached);
  completedRealAnalysisSessions.set(
    createRealAnalysisCacheKey({
      productionUrl: input.productionUrl,
      figmaFileKey: input.figmaFileKey,
      ...(input.destinationFileKey
        ? { destinationFileKey: input.destinationFileKey }
        : {})
    }),
    cached
  );
};

const getCachedRealAnalysisSession = (input: {
  analysisRunId?: string;
  realInput: RealAnalysisInput;
}): CachedRealAnalysisSession | null => {
  if (input.analysisRunId) {
    const byRunId = completedRealAnalysisSessions.get(input.analysisRunId);
    if (byRunId) {
      return byRunId;
    }
  }

  return (
    completedRealAnalysisSessions.get(
      createRealAnalysisCacheKey({
        productionUrl: input.realInput.productionUrl,
        figmaFileKey: input.realInput.figmaFileKey,
        ...(input.realInput.destinationFileKey
          ? { destinationFileKey: input.realInput.destinationFileKey }
          : {})
      })
    ) ?? null
  );
};

export interface DashboardSnapshot {
  runId: string;
  status: string;
  projectId: string;
  productId: string;
  productionUrl: string;
  sourceBinding?: SourceBindingSnapshot;
  captureOverview?: CaptureOverviewSnapshot;
  pageStructure?: PageStructureSnapshot;
  designSystem?: DesignSystemSnapshot;
  designSystemMatchReadiness?: DesignSystemMatchReadinessSnapshot;
  stageStatuses: Array<{
    stage: string;
    status: string;
    attempts: number;
    failure?: SafeStageFailureSnapshot;
  }>;
  exports: Array<{
    format: string;
    path: string;
  }>;
  capturedUiElements?: CapturedUiElementSnapshot[];
  classifiedUiElements?: ClassifiedUiElementSnapshot[];
  componentResolutionSummary?: ComponentResolutionSummarySnapshot;
  componentResolutionResults?: ComponentResolutionResultSnapshot[];
  destinationReadinessSummary?: DestinationReadinessSummarySnapshot;
  destinationReadinessResults?: DestinationReadinessResultSnapshot[];
  reconstructionManifestSummary?: ReconstructionManifestSummarySnapshot;
  reconstructionManifestNodes?: ReconstructionManifestNodeSnapshot[];
  generatedDesignSummary?: GeneratedDesignSummarySnapshot;
  generatedDesignOperationResults?: GeneratedDesignOperationSnapshot[];
  componentMatchResults?: ComponentMatchResultSnapshot[];
  reviewQueueItems?: ReviewQueueItemSnapshot[];
  designSystemGapItems?: DesignSystemGapItemSnapshot[];
  blockingIssueItems?: BlockingIssueSnapshot[];
  summary: {
    capturedElements: number;
    classifiedElements: number;
    reviewItems: number;
    blockingIssues: number;
    exactMatchRate: number;
    structuralMatchRate: number;
    designSystemGapCount: number;
    durationMs: number;
  };
}

export interface SourceBindingSnapshot {
  runId: string;
  source: "USER_SUBMITTED" | "DEVELOPMENT_DEFAULT";
  productionUrl: string;
  designSystem: {
    originalUrl: string;
    fileKeyReference: string;
    fileName?: string;
  };
  destination?: {
    originalUrl: string;
    fileKeyReference: string;
    fileName?: string;
  };
}

export interface GenerationJobSnapshot {
  jobId: string;
  runId: string;
  revision?: number;
  status: string;
  createdAt: string;
  expiresAt: string;
  bridgeOrigin: string;
  pairingCode?: string;
  pairingExpiresAt: string;
  connectedToPlugin: boolean;
  destinationFileName?: string;
  destinationFileUrl?: string;
  progress?: {
    sequence: number;
    stage: string;
    completedOperations: number;
    totalOperations: number;
    createdNodes: number;
    warningCount: number;
    errorCount: number;
    message: string;
    timestamp: string;
    pluginConnected: boolean;
  };
  diagnostics: Array<{
    code: string;
    severity: "INFO" | "WARNING" | "ERROR";
    stage: string;
    message: string;
    retryable: boolean;
  }>;
}

export interface RealGenerationSessionSnapshot {
  snapshot: DashboardSnapshot;
  job: GenerationJobSnapshot;
}

export interface SafeStageFailureSnapshot {
  code: string;
  category: string;
  safeMessage: string;
  safeCauseSummary?: string;
  retryable: boolean;
  environment?: string;
  adapter?: string;
}

export interface BlockingIssueSnapshot {
  id: string;
  stage: string;
  code: string;
  title: string;
  safeMessage: string;
  recommendedAction: string;
  retryable: boolean;
  severity: "low" | "medium" | "high";
}

export interface CapturedUiElementSnapshot {
  id: string;
  parentId?: string | null;
  tagName: string;
  semanticRole?: string;
  accessibleName?: string;
  elementType: string;
  textPreview?: string;
  selector?: string;
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  visible: boolean;
  interactive: boolean;
  disabled: boolean;
  attributesSummary: string[];
  layoutSummary?: string[];
  appearanceSummary?: string[];
  sourceOrder: number;
  captureStatus: string;
}

export interface CaptureOverviewSnapshot {
  requestedUrl: string;
  finalUrl: string;
  pageTitle?: string;
  viewport: {
    width: number;
    height: number;
  };
  totalNodes: number;
  visibleNodes: number;
  interactiveElements: number;
  formControls: number;
  screenshot: {
    available: boolean;
    dataUrl?: string;
    width?: number;
    height?: number;
    message: string;
  };
  captureDurationMs: number;
  truncated: boolean;
  diagnostics: Array<{
    code: string;
    severity: "INFO" | "WARNING" | "ERROR";
    stage: string;
    message: string;
    retryable: boolean;
  }>;
}

export interface PageStructureNodeSnapshot {
  id: string;
  parentId: string | null;
  sourceNodeIds: string[];
  kind: string;
  name: string;
  confidence: number;
  confidenceLabel: "High" | "Medium" | "Low";
  geometry: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  layout: {
    mode: string;
    gap?: number;
    padding?: string;
    sizing?: string;
    columns?: number;
  };
  evidence: Array<{
    signal: string;
    weight: number;
    description: string;
  }>;
  childIds: string[];
  children: PageStructureNodeSnapshot[];
}

export interface PageStructureSnapshot {
  root: PageStructureNodeSnapshot;
  totalNodes: number;
  maximumDepth: number;
  diagnostics: Array<{
    code: string;
    severity: "INFO" | "WARNING" | "ERROR";
    message: string;
    retryable: boolean;
  }>;
  summary: {
    totalStructureNodes: number;
    forms: number;
    fieldGroups: number;
    inputs: number;
    buttons: number;
    cards: number;
    tables: number;
    repeatedGroups: number;
    lowConfidenceNodes: number;
    truncated: boolean;
    pageRegions: string[];
  };
}

export interface DesignSystemSnapshot {
  source: {
    fileName: string;
    normalizedUrl: string;
    version?: string;
  };
  library: {
    status: string;
    crossFileInstanceReady: boolean;
    explanation: string;
    publishedComponents: number;
    publishedComponentSets: number;
    localOnlyComponents: number;
  };
  summary: {
    pages: number;
    totalComponents: number;
    publishedComponents: number;
    localOnlyComponents: number;
    totalComponentSets: number;
    publishedComponentSets: number;
    totalVariantAxes: number;
    totalComponentProperties: number;
    totalVariables: number;
    totalStyles: number;
    indexedComponents?: number;
    rawIndexRecords?: number;
    normalizedRecords?: number;
    partiallyNormalizedRecords?: number;
    demandedSemanticRoles?: number;
    prefilteredCandidates?: number;
    hydratedCandidates?: number;
    eligibleCandidates?: number;
    componentSetsHydrated?: number;
    skippedUnrelatedComponents?: number;
    malformedRecordsSkipped?: number;
    normalizationWarnings?: number;
    publicationEvidenceRetained?: number;
    hydrationMergeFallbacks?: number;
    hydrationRequests?: number;
    largestHydrationBatch?: number;
    largestResponseBytes?: number;
    sizeGuardTriggers?: number;
    candidateBudgetReached?: boolean;
    cacheHits?: number;
    cacheMisses?: number;
    truncated: boolean;
  };
  pages: DesignSystemPageSnapshot[];
  components: DesignSystemComponentSnapshot[];
  componentSets: DesignSystemComponentSetSnapshot[];
  variables: DesignSystemVariableSnapshot[];
  styles: DesignSystemStyleSnapshot[];
  diagnostics: Array<{
    code: string;
    severity: "INFO" | "WARNING" | "ERROR";
    stage: string;
    message: string;
    retryable: boolean;
  }>;
}

export interface DesignSystemMatchReadinessSnapshot {
  discoveredComponents: number;
  publishedComponents: number;
  eligibleComponents: number;
  componentSets: number;
  componentsWithUsableKeys: number;
  libraryAvailability: string;
  message: string;
  blockers: Array<{
    code: string;
    severity: "INFO" | "WARNING" | "ERROR";
    stage: string;
    message: string;
    retryable: boolean;
  }>;
  warnings: Array<{
    code: string;
    severity: "INFO" | "WARNING" | "ERROR";
    stage: string;
    message: string;
    retryable: boolean;
  }>;
}

export interface DesignSystemPageSnapshot {
  id: string;
  name: string;
  componentCount: number;
  componentSetCount: number;
  includedInDiscovery: boolean;
}

export interface DesignSystemComponentSnapshot {
  id: string;
  nodeId: string;
  componentKeyAvailable: boolean;
  componentKey?: string;
  name: string;
  description?: string;
  pageName?: string;
  componentSetName?: string;
  publicationStatus: "PUBLISHED" | "LOCAL_ONLY" | "UNVERIFIED" | "INVALID" | "UNKNOWN";
  variantProperties: Record<string, string>;
  propertyDefinitions: Array<{
    name: string;
    type: string;
    options: string[];
  }>;
  textSlots: Array<{
    nodeId: string;
    name: string;
    defaultText?: string;
    propertyReference?: string;
  }>;
  nestedInstances: Array<{
    nodeId: string;
    name: string;
    componentKey?: string;
  }>;
  layout?: {
    mode?: string;
    itemSpacing?: number;
    paddingTop?: number;
    paddingRight?: number;
    paddingBottom?: number;
    paddingLeft?: number;
  };
  geometry?: {
    width: number;
    height: number;
  };
  variableReferences: string[];
  styleReferences: string[];
  warnings: string[];
  searchableText: string;
}

export interface DesignSystemComponentSetSnapshot {
  id: string;
  nodeId: string;
  componentSetKey?: string;
  name: string;
  publicationStatus: "PUBLISHED" | "LOCAL_ONLY" | "UNVERIFIED" | "INVALID" | "UNKNOWN";
  variantAxes: Array<{
    name: string;
    options: string[];
  }>;
  propertyDefinitions: Array<{
    name: string;
    type: string;
  }>;
  componentIds: string[];
  defaultVariantId?: string;
  defaultVariantKey?: string;
  warnings: string[];
}

export interface DesignSystemVariableSnapshot {
  id: string;
  name: string;
  collectionId: string;
  resolvedType: string;
  scopes: string[];
}

export interface DesignSystemStyleSnapshot {
  id: string;
  name: string;
  styleType: string;
  publicationStatus: "PUBLISHED" | "LOCAL_ONLY" | "UNVERIFIED" | "INVALID" | "UNKNOWN";
}

export interface ClassifiedUiElementSnapshot {
  id: string;
  capturedElementId: string;
  primaryType: string;
  semanticRole?: string;
  confidence?: number;
  confidenceLabel: "High" | "Medium" | "Low" | "Unknown";
  classificationStatus: string;
  reviewRequired: boolean;
  reasoningSummary?: string;
  evidence: string[];
  alternativeTypes: string[];
  sourceOrder: number;
}

export interface ComponentResolutionSummarySnapshot {
  eligibleStructureNodes: number;
  resolved: number;
  reviewRequired: number;
  unresolved: number;
  notApplicable: number;
  crossFileEligible: number;
  localOnlyMatches: number;
  averageConfidence: number;
  variantAssignments: number;
  textAssignments: number;
  booleanAssignments: number;
  instanceSwapAssignments: number;
  compositeResolutions: number;
  truncated: boolean;
}

export interface ComponentResolutionResultSnapshot {
  id: string;
  structureNodeId: string;
  structureKind: string;
  structureName: string;
  sourceCapturedNodeIds: string[];
  status: "RESOLVED" | "REVIEW_REQUIRED" | "UNRESOLVED" | "NOT_APPLICABLE";
  selectedComponentId?: string;
  selectedComponentName?: string;
  selectedComponentSetName?: string;
  publicationStatus?: "PUBLISHED" | "LOCAL_ONLY" | "UNVERIFIED" | "INVALID" | "UNKNOWN";
  crossFileEligible: boolean;
  confidence: number;
  confidenceLabel: "High" | "Medium" | "Low" | "Unknown";
  selectedVariantSummary: string[];
  componentPropertySummary: string[];
  textAssignmentSummary: string[];
  instanceSwapSummary: string[];
  evidenceSummary: string[];
  contradictionSummary: string[];
  warningSummary: string[];
  alternativeComponents: string[];
  unresolvedReason?: string;
  unresolvedSuggestedAction?: string;
  geometry: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  layoutSummary: string[];
  childSignature: string[];
  coveredStructureNodeIds: string[];
  unrepresentedStructureNodeIds: string[];
  componentKeyAvailable: boolean;
  componentSetKeyAvailable: boolean;
  availableVariantAxes: string[];
  sourceOrder: number;
}

export interface ComponentMatchResultSnapshot {
  id: string;
  capturedElementId: string;
  classificationId: string;
  productionElementType: string;
  classifiedType: string;
  suggestedComponentId?: string;
  suggestedComponentName?: string;
  suggestedComponentSetName?: string;
  matchType: "EXACT" | "STRUCTURAL" | "PARTIAL" | "NEAR" | "NO_MATCH";
  confidence?: number;
  confidenceLabel: "High" | "Medium" | "Low" | "Unknown";
  reviewRequired: boolean;
  matchStatus: string;
  reasoningSummary?: string;
  matchedProperties: string[];
  mismatchedProperties: string[];
  alternativeComponents: string[];
  recommendedAction?: string;
  designSystemGapId?: string;
  sourceOrder: number;
}

export interface DestinationReadinessSummarySnapshot {
  overallStatus:
    | "READY"
    | "READY_WITH_WARNINGS"
    | "BLOCKED"
    | "UNVERIFIED"
    | "NOT_CONFIGURED";
  destinationFileName?: string;
  normalizedUrl: string;
  readAccess:
    | "READABLE"
    | "NOT_FOUND"
    | "PERMISSION_DENIED"
    | "AUTHENTICATION_FAILED"
    | "RATE_LIMITED"
    | "TIMEOUT"
    | "UNAVAILABLE"
    | "UNKNOWN";
  writeReadiness: "VERIFIED" | "UNVERIFIED" | "NOT_AVAILABLE" | "UNKNOWN";
  sameAsDesignSystem: boolean;
  sourceLibraryStatus: string;
  destinationLibraryAvailability:
    | "VERIFIED_AVAILABLE"
    | "VERIFIED_UNAVAILABLE"
    | "POTENTIALLY_AVAILABLE"
    | "UNVERIFIED"
    | "NOT_APPLICABLE"
    | "UNKNOWN";
  destinationLibraryVerified: boolean;
  destinationLibraryExplanation: string;
  readyComponents: number;
  readyWithUnverifiedLibraryAccess: number;
  blockedLocalOnly: number;
  blockedMissingComponentKey: number;
  blockedLibraryUnavailable: number;
  reviewRequired: number;
  unresolved: number;
  notApplicable: number;
  readableDestination: boolean;
  crossFilePotential: boolean;
  truncated: boolean;
  diagnostics: Array<{
    code: string;
    severity: "INFO" | "WARNING" | "ERROR";
    stage: string;
    message: string;
    retryable: boolean;
  }>;
}

export interface DestinationReadinessResultSnapshot {
  resolutionId: string;
  structureNodeId: string;
  structureName: string;
  componentName?: string;
  componentSetName?: string;
  componentKey?: string;
  componentSetKey?: string;
  componentKeyAvailable: boolean;
  publicationStatus: "PUBLISHED" | "LOCAL_ONLY" | "UNVERIFIED" | "INVALID" | "UNKNOWN";
  phase4CrossFileEligible: boolean;
  destinationAvailability:
    | "VERIFIED_AVAILABLE"
    | "VERIFIED_UNAVAILABLE"
    | "POTENTIALLY_AVAILABLE"
    | "UNVERIFIED"
    | "NOT_APPLICABLE"
    | "UNKNOWN";
  generationEligibility:
    | "READY"
    | "READY_WITH_UNVERIFIED_DESTINATION"
    | "REVIEW_REQUIRED"
    | "BLOCKED_LOCAL_ONLY"
    | "BLOCKED_MISSING_KEY"
    | "BLOCKED_DESTINATION_UNAVAILABLE"
    | "BLOCKED_RESOLUTION_UNRESOLVED"
    | "NOT_APPLICABLE";
  destinationStatus:
    | "READY"
    | "READY_WITH_UNVERIFIED_LIBRARY_ACCESS"
    | "REVIEW_REQUIRED"
    | "BLOCKED_LOCAL_ONLY"
    | "BLOCKED_MISSING_COMPONENT_KEY"
    | "BLOCKED_LIBRARY_UNAVAILABLE"
    | "BLOCKED_RESOLUTION_UNRESOLVED"
    | "NOT_APPLICABLE";
  blockingReasons: string[];
  warnings: string[];
  searchableText: string;
  sourceOrder: number;
}

export interface ReconstructionManifestSummarySnapshot {
  status:
    | "READY"
    | "READY_WITH_WARNINGS"
    | "REVIEW_REQUIRED"
    | "BLOCKED"
    | "NOT_CONFIGURED";
  plannerVersion: string;
  destinationReadiness:
    | "READY"
    | "READY_WITH_WARNINGS"
    | "UNVERIFIED"
    | "BLOCKED";
  generationAllowed: boolean;
  proposedPageName: string;
  proposedSectionName: string;
  proposedRootFrameName: string;
  totalManifestNodes: number;
  totalOperations: number;
  linkedComponentInstances: number;
  primitiveNodes: number;
  standaloneTextNodes: number;
  imageNodes: number;
  unresolvedPlaceholders: number;
  reviewRequiredNodes: number;
  blockingNodes: number;
  uniqueComponentKeys: number;
  truncated: boolean;
  warnings: Array<{
    code: string;
    severity: "INFO" | "WARNING" | "ERROR";
    stage: string;
    message: string;
    retryable: boolean;
  }>;
}

export interface ReconstructionManifestNodeSnapshot {
  id: string;
  parentId: string | null;
  kind:
    | "ROOT_FRAME"
    | "FRAME"
    | "AUTO_LAYOUT_FRAME"
    | "COMPONENT_INSTANCE"
    | "TEXT"
    | "IMAGE"
    | "RECTANGLE"
    | "DIVIDER"
    | "PLACEHOLDER"
    | "SKIP";
  name: string;
  creationStrategy:
    | "CREATE_PRIMITIVE"
    | "CREATE_LINKED_COMPONENT_INSTANCE"
    | "CREATE_TEXT_NODE"
    | "CREATE_IMAGE_NODE"
    | "CREATE_PLACEHOLDER"
    | "SKIP_COVERED_BY_PARENT"
    | "BLOCKED";
  componentName?: string;
  componentKey?: string;
  sourceStructureNodeIds: string[];
  sourceResolutionIds: string[];
  childCount: number;
  warningCount: number;
  blocking: boolean;
  fallbackDecision?: string;
  geometry: {
    width: number;
    height: number;
  };
  searchableText: string;
  sourceOrder: number;
}

export interface GeneratedDesignSummarySnapshot {
  status:
    | "NOT_STARTED"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "COMPLETED_WITH_WARNINGS"
    | "PARTIALLY_GENERATED"
    | "FAILED"
    | "ROLLED_BACK";
  generatorVersion: string;
  generatedAt: string;
  generatedPageName?: string;
  generatedSectionName?: string;
  generatedRootFrameName?: string;
  resultUrl?: string;
  dryRun: boolean;
  totalOperations: number;
  completedOperations: number;
  failedOperations: number;
  skippedOperations: number;
  createdNodeCount: number;
  linkedInstanceCount: number;
  placeholderCount: number;
  diagnostics: Array<{
    code: string;
    severity: "INFO" | "WARNING" | "ERROR";
    stage: string;
    message: string;
    retryable: boolean;
  }>;
}

export interface GeneratedDesignOperationSnapshot {
  id: string;
  operationId: string;
  operationKind: string;
  manifestNodeId?: string;
  status: "COMPLETED" | "WARNING" | "FAILED" | "SKIPPED" | "BLOCKED";
  createdNodeId?: string;
  linkedComponentKeyVerified?: boolean;
  warnings: string[];
  diagnostics: string[];
  sourceOrder: number;
}

export interface ReviewQueueItemSnapshot {
  id: string;
  capturedElementId: string;
  classificationId: string;
  componentMatchId?: string;
  designSystemGapId?: string;
  productionElementType: string;
  classifiedType: string;
  textPreview?: string;
  suggestedComponentName?: string;
  reviewType: string;
  priority: "Low" | "Medium" | "High" | "Critical";
  severity: "Low" | "Medium" | "High" | "Critical";
  blocking: boolean;
  status: "PENDING" | "APPROVED" | "CHANGED" | "REJECTED" | "DEFERRED";
  statusLabel: string;
  reasonSummary: string;
  impactSummary: string;
  evidenceSummary: string[];
  candidateComponents: string[];
  recommendedComponentName?: string;
  recommendedAction?: string;
  decisionOptions: string[];
  sourceOrder: number;
}

export interface DesignSystemGapItemSnapshot {
  id: string;
  capturedElementId: string;
  classificationId: string;
  componentMatchId: string;
  reviewItemId?: string;
  gapType: string;
  title: string;
  description: string;
  severity: "Low" | "Medium" | "High" | "Critical";
  priority: "Low" | "Medium" | "High" | "Critical";
  gapStatus: string;
  recommendedAction: string;
  candidateComponentName?: string;
  candidateVariantName?: string;
  compositionSuggestion?: string;
  legacyPattern: boolean;
  impactSummary: string;
  evidenceSummary: string[];
  affectedProperties: string[];
  sourceOrder: number;
}

export interface RealAnalysisInput {
  projectId: string;
  productId: string;
  productionUrl: string;
  figmaLink: string;
  figmaFileKey: string;
  destinationLink?: string;
  destinationFileKey?: string;
  sourceBinding: {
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
  sourceDefaultUsed: boolean;
  viewportWidth: number;
  viewportHeight: number;
  authenticationReferenceId?: string;
  captureWaitStrategy: "load" | "domcontentloaded" | "networkidle";
  captureTimeoutMs: number;
  captureFixedDelayMs: number;
  captureReadySelector?: string;
}

export interface PreflightCheck {
  name: string;
  status: "pass" | "warning" | "fail";
  detail: string;
}

export interface RealModePreflightReport {
  ready: boolean;
  checks: PreflightCheck[];
  resolvedInput: Omit<
    RealAnalysisInput,
    "authenticationReferenceId" | "sourceBinding" | "figmaLink" | "sourceDefaultUsed"
  > & {
    authenticationReferenceConfigured: boolean;
  };
}

export interface RealModeExecutionPreparation {
  input: RealAnalysisInput;
  preflight: RealModePreflightReport;
}

interface GenerationConnectionReadinessReport {
  ready: boolean;
  checks: PreflightCheck[];
}

const DEFAULT_REAL_VIEWPORT = {
  width: 1440,
  height: 900
} as const;

const DEFAULT_REAL_CAPTURE_CONFIGURATION = {
  waitStrategy: "domcontentloaded",
  timeoutMs: 45_000,
  fixedDelayMs: 2_000
} as const;

const MAX_TEXT_PREVIEW_LENGTH = 80;
const MAX_SELECTOR_LENGTH = 120;
const MAX_ATTRIBUTE_SUMMARY_ITEMS = 6;
const MAX_REASONING_SUMMARY_LENGTH = 140;
const MAX_CLASSIFICATION_EVIDENCE_ITEMS = 3;
const MAX_CLASSIFICATION_ALTERNATIVES = 3;
const MAX_MATCH_PROPERTY_ITEMS = 4;
const MAX_ALTERNATIVE_COMPONENTS = 3;
const MAX_REVIEW_EVIDENCE_ITEMS = 3;
const MAX_REVIEW_CANDIDATE_COMPONENTS = 3;
const MAX_SAFE_CAUSE_SUMMARY_LENGTH = 180;
const SENSITIVE_ATTRIBUTE_NAME_PATTERN =
  /(auth|authorization|cookie|csrf|password|secret|session|token|value)/i;

const EMAIL_PATTERN =
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_PATTERN =
  /\+?\d(?:[\d\s().-]{7,}\d)/g;

const CAPTURE_ERROR_RECOMMENDATIONS: Record<string, string> = {
  CAPTURE_BROWSER_UNAVAILABLE:
    "Deploy the serverless-compatible Chromium runtime and verify the preview uses the Node.js runtime.",
  CAPTURE_BROWSER_LAUNCH_FAILED:
    "Verify the serverless Chromium executable path and launch configuration for the deployed runtime.",
  CAPTURE_NAVIGATION_FAILED:
    "Review the configured page wait strategy or ready selector and confirm the public page can finish initial navigation.",
  CAPTURE_NAVIGATION_TIMEOUT:
    "Increase the navigation timeout or confirm the public page can complete its initial load under the current wait strategy.",
  CAPTURE_WAIT_TIMEOUT:
    "Increase the bounded capture timeout or adjust the ready-state configuration for the target page.",
  CAPTURE_DOM_EXTRACTION_FAILED:
    "Confirm the target page renders meaningful visible elements and retry the bounded DOM extraction.",
  CAPTURE_SCREENSHOT_FAILED:
    "DOM capture succeeded; retry if a screenshot artifact is required for review.",
  CAPTURE_TARGET_BLOCKED:
    "Review the target URL and ensure it resolves only to a public allowed destination.",
  CAPTURE_DNS_RESOLUTION_FAILED:
    "Confirm the public hostname resolves correctly from the deployment environment.",
  CAPTURE_REDIRECT_BLOCKED:
    "Review redirect behavior and ensure every destination remains public and allowed.",
  CAPTURE_UNEXPECTED_ERROR:
    "Inspect the sanitized capture diagnostics and retry after confirming the target page can be loaded safely."
};

const stageTitles: Record<string, string> = {
  INPUT_VALIDATION: "Input Validation",
  PRODUCTION_CAPTURE: "Production Capture",
  PAGE_STRUCTURE_UNDERSTANDING: "Page Structure Understanding",
  DESIGN_SYSTEM_DISCOVERY: "Design System Discovery",
  COMPONENT_INSTANCE_RESOLUTION: "Component Instance Resolution",
  RECONSTRUCTION_MANIFEST: "Reconstruction Manifest",
  UI_NORMALIZATION: "UI Normalization",
  UI_CLASSIFICATION: "UI Classification",
  FIGMA_CATALOG_LOADING: "Figma Catalog Loading",
  COMPONENT_MATCHING: "Component Matching",
  REPORT_GENERATION: "Report Generation"
};

const getFailureDetail = (
  failure: AnalysisRunFailure,
  key: string
): string | undefined => {
  const value = failure.details?.[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
};

const toFailureCategory = (failure: AnalysisRunFailure): string => {
  const detailCategory = getFailureDetail(failure, "category");
  if (detailCategory) {
    return detailCategory;
  }

  if (failure.code.startsWith("BROWSER_") || failure.code.startsWith("CAPTURE_BROWSER_")) {
    return "browser-runtime";
  }

  if (failure.code.includes("NAVIGATION") || failure.code.includes("REDIRECT")) {
    return "navigation";
  }

  if (failure.code.includes("TIMEOUT")) {
    return "timeout";
  }

  if (
    failure.stageType === "FIGMA_CATALOG_LOADING" ||
    failure.stageType === "DESIGN_SYSTEM_DISCOVERY"
  ) {
    return "figma-catalog";
  }

  return "pipeline";
};

const toSafeStageFailure = (
  failure: AnalysisRunFailure
): SafeStageFailureSnapshot => {
  const safeCauseSummary = normalizeBoundedText(
    getFailureDetail(failure, "safeCauseSummary"),
    MAX_SAFE_CAUSE_SUMMARY_LENGTH
  );
  const environment = getFailureDetail(failure, "environment");
  const adapter = getFailureDetail(failure, "adapter");

  return {
    code: failure.code,
    category: toFailureCategory(failure),
    safeMessage: failure.message,
    retryable: failure.retryable,
    ...(safeCauseSummary ? { safeCauseSummary } : {}),
    ...(environment ? { environment } : {}),
    ...(adapter ? { adapter } : {})
  };
};

const toBlockingIssue = (
  stageType: string,
  failure: AnalysisRunFailure,
  index: number
): BlockingIssueSnapshot => ({
  id: `${stageType.toLowerCase()}-${index + 1}`,
  stage: stageType,
  code: failure.code,
  title: `${stageTitles[stageType] ?? stageType} requires attention`,
  safeMessage: failure.message,
  recommendedAction:
    CAPTURE_ERROR_RECOMMENDATIONS[failure.code] ??
    "Review the safe diagnostics for this stage and retry after addressing the blocking cause.",
  retryable: failure.retryable,
  severity:
    stageType === "PRODUCTION_CAPTURE" ||
    stageType === "FIGMA_CATALOG_LOADING" ||
    stageType === "DESIGN_SYSTEM_DISCOVERY"
      ? "high"
      : "medium"
});

const IDENTIFIER_PATTERN =
  /\b(?:account|session|token|user)[-_:]?[A-Z0-9]{4,}\b/gi;

const normalizeBoundedText = (
  value: string | undefined,
  maximumLength: number
): string | undefined => {
  if (!value) {
    return undefined;
  }

  const normalized = value.replace(/\s+/g, " ").trim();

  if (!normalized) {
    return undefined;
  }

  if (normalized.length <= maximumLength) {
    return normalized;
  }

  return `${normalized.slice(0, maximumLength - 3).trimEnd()}...`;
};

const sanitizeTextPreview = (value: string | undefined): string | undefined =>
  normalizeBoundedText(
    value
      ?.replace(EMAIL_PATTERN, "[redacted email]")
      .replace(PHONE_PATTERN, "[redacted phone]")
      .replace(IDENTIFIER_PATTERN, "[redacted identifier]"),
    MAX_TEXT_PREVIEW_LENGTH
  );

const sanitizeSelector = (value: string | undefined): string | undefined =>
  normalizeBoundedText(
    value
      ?.replace(EMAIL_PATTERN, "[redacted email]")
      .replace(PHONE_PATTERN, "[redacted phone]")
      .replace(IDENTIFIER_PATTERN, "[redacted identifier]"),
    MAX_SELECTOR_LENGTH
  );

const toTitleCase = (value: string): string =>
  value
    .split(/[_\s-]+/g)
    .filter((part) => part.length > 0)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1).toLowerCase()}`)
    .join(" ");

const sanitizeSafeLabel = (
  value: string | undefined,
  maximumLength = MAX_TEXT_PREVIEW_LENGTH
): string | undefined =>
  normalizeBoundedText(
    value
      ?.replace(EMAIL_PATTERN, "[redacted email]")
      .replace(PHONE_PATTERN, "[redacted phone]")
      .replace(IDENTIFIER_PATTERN, "[redacted identifier]"),
    maximumLength
  );

const SEMANTIC_INTERACTIVE_KINDS = new Set([
  "BUTTON",
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "CHECKBOX",
  "RADIO",
  "NAVIGATION",
  "SIDEBAR",
  "TABLE",
  "TABLE_ROW",
  "REPEATED_GROUP",
  "FORM",
  "FIELD_GROUP",
  "MODAL"
]);

const SEMANTIC_STRUCTURAL_KINDS = new Set([
  "HEADER",
  "SECTION",
  "CARD",
  "TABLE",
  "TABLE_ROW",
  "LIST_ITEM",
  "REPEATED_GROUP",
  "FORM",
  "FIELD_GROUP",
  "MODAL"
]);

const humanizeSemanticKind = (value: string): string =>
  value
    .toLowerCase()
    .split("_")
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
    .join(" ");

const isGenericSemanticName = (value: string | undefined): boolean => {
  if (!value) {
    return true;
  }

  const normalized = value.trim().toLowerCase();
  return (
    normalized.length === 0 ||
    normalized === "section" ||
    normalized === "card" ||
    normalized === "group" ||
    normalized === "container" ||
    normalized === "layout" ||
    normalized === "navigation" ||
    normalized === "table row"
  );
};

const getSemanticElementLabel = (input: {
  structureKind: string;
  structureName: string;
  selectedComponentName: string | undefined;
}): string =>
  isGenericSemanticName(input.structureName)
    ? humanizeSemanticKind(input.structureKind)
    : sanitizeSafeLabel(input.structureName, 80) ??
      sanitizeSafeLabel(input.selectedComponentName, 80) ??
      humanizeSemanticKind(input.structureKind);

const isInteractiveSemanticKind = (value: string): boolean =>
  SEMANTIC_INTERACTIVE_KINDS.has(value);

const usesStructuralFrameFallback = (
  resolution: ComponentResolutionResultSnapshot
): boolean =>
  resolution.status === "UNRESOLVED" &&
  SEMANTIC_STRUCTURAL_KINDS.has(resolution.structureKind);

const isHardDestinationBlocker = (
  destination?: DestinationReadinessResultSnapshot
): boolean =>
  Boolean(
    destination &&
      destination.destinationStatus.startsWith("BLOCKED_") &&
      destination.destinationStatus !== "BLOCKED_RESOLUTION_UNRESOLVED"
  );

const getSemanticReviewType = (input: {
  resolution: ComponentResolutionResultSnapshot;
  destination: DestinationReadinessResultSnapshot | undefined;
  systemicDesignSystemIssue: boolean;
}): string => {
  if (input.systemicDesignSystemIssue) {
    return "Design System blocker";
  }

  if (isHardDestinationBlocker(input.destination)) {
    return "Destination component blocker";
  }

  if (input.resolution.status === "REVIEW_REQUIRED") {
    return input.resolution.selectedComponentName
      ? "Recommendation confirmation"
      : "Component selection";
  }

  if (usesStructuralFrameFallback(input.resolution) && input.resolution.selectedComponentName) {
    return "Recommendation confirmation";
  }

  if (usesStructuralFrameFallback(input.resolution)) {
    return "Editable frame fallback";
  }

  if (input.resolution.status === "UNRESOLVED") {
    return isInteractiveSemanticKind(input.resolution.structureKind)
      ? "Interactive fallback decision"
      : "Structural fallback";
  }

  return "Semantic review";
};

const getSemanticReviewPriority = (input: {
  resolution: ComponentResolutionResultSnapshot;
  destination: DestinationReadinessResultSnapshot | undefined;
  systemicDesignSystemIssue: boolean;
}): ReviewQueueItemSnapshot["priority"] => {
  if (
    input.systemicDesignSystemIssue ||
    isHardDestinationBlocker(input.destination)
  ) {
    return "High";
  }

  if (
    input.resolution.status === "UNRESOLVED" &&
    isInteractiveSemanticKind(input.resolution.structureKind)
  ) {
    return "Medium";
  }

  if (input.resolution.status === "REVIEW_REQUIRED") {
    return "Medium";
  }

  return "Low";
};

const getSemanticReviewSeverity = (input: {
  reviewType: string;
  resolution: ComponentResolutionResultSnapshot;
  destination: DestinationReadinessResultSnapshot | undefined;
  systemicDesignSystemIssue: boolean;
}): ReviewQueueItemSnapshot["severity"] => {
  if (
    input.systemicDesignSystemIssue ||
    isHardDestinationBlocker(input.destination)
  ) {
    return "High";
  }

  if (input.reviewType === "Editable frame fallback") {
    return "Low";
  }

  if (input.resolution.status === "REVIEW_REQUIRED") {
    return "Medium";
  }

  return isInteractiveSemanticKind(input.resolution.structureKind) ? "Medium" : "Low";
};

const getSemanticReviewRecommendedAction = (input: {
  resolution: ComponentResolutionResultSnapshot;
  destination: DestinationReadinessResultSnapshot | undefined;
  systemicDesignSystemIssue: boolean;
  selectedComponentName: string | undefined;
}): string => {
  if (input.systemicDesignSystemIssue) {
    return "Review Design System setup or continue with editable layout frames where safe.";
  }

  if (input.destination?.destinationStatus === "BLOCKED_LIBRARY_UNAVAILABLE") {
    return "Verify destination library access before using linked component instances.";
  }

  if (input.destination?.destinationStatus === "BLOCKED_LOCAL_ONLY") {
    return "Choose a published reusable component or accept an editable frame fallback.";
  }

  if (input.destination?.destinationStatus === "BLOCKED_MISSING_COMPONENT_KEY") {
    return "Use a reusable component with a published key or accept a safe fallback.";
  }

  if (usesStructuralFrameFallback(input.resolution)) {
    return "Wyndrom will create this area as an editable layout frame.";
  }

  if (input.resolution.status === "REVIEW_REQUIRED" && input.selectedComponentName) {
    return `Confirm ${input.selectedComponentName} or choose another safe fallback.`;
  }

  if (input.resolution.status === "UNRESOLVED" && isInteractiveSemanticKind(input.resolution.structureKind)) {
    return "Choose an eligible component or accept an editable fallback for this control.";
  }

  return (
    input.resolution.unresolvedSuggestedAction ??
    "Review the recommendation and continue with the safest available output."
  );
};

const getSemanticReviewDecisionOptions = (input: {
  resolution: ComponentResolutionResultSnapshot;
  destination: DestinationReadinessResultSnapshot | undefined;
  selectedComponentName: string | undefined;
  systemicDesignSystemIssue: boolean;
}): string[] => {
  if (input.systemicDesignSystemIssue) {
    return ["Review Design System setup", "Continue with editable layout frames"];
  }

  if (usesStructuralFrameFallback(input.resolution)) {
    return ["Accept editable frame fallback"];
  }

  if (input.selectedComponentName) {
    return [
      `Use ${input.selectedComponentName}`,
      "Choose another component",
      "Use editable fallback"
    ];
  }

  if (
    isHardDestinationBlocker(input.destination) ||
    input.resolution.status === "UNRESOLVED"
  ) {
    return ["Choose an eligible component", "Use editable fallback"];
  }

  return ["Continue"];
};

const getLinkedCapturedElementId = (input: {
  sourceCapturedNodeIds: string[];
  capturedElements: CapturedUiElementSnapshot[];
  sourceOrder: number;
}): string => {
  const capturedElementById = new Map(
    input.capturedElements.map((element) => [element.id, element] as const)
  );
  const directMatch = input.sourceCapturedNodeIds.find((elementId) =>
    capturedElementById.has(elementId)
  );

  if (directMatch) {
    return directMatch;
  }

  return (
    input.capturedElements.find((element) => element.sourceOrder === input.sourceOrder)?.id ??
    input.capturedElements[0]?.id ??
    ""
  );
};

const getLinkedClassificationId = (input: {
  linkedCapturedElementId: string;
  linkedCapturedElement?: CapturedUiElementSnapshot;
  classifiedElements: ClassifiedUiElementSnapshot[];
  sourceOrder: number;
  preferredSemanticRole?: string;
}): string => {
  const direct = input.classifiedElements.find(
    (classification) => classification.id === input.linkedCapturedElementId
  );

  if (direct) {
    return direct.id;
  }

  const roleMatch = input.classifiedElements.find(
    (classification) =>
      classification.sourceOrder === input.sourceOrder &&
      input.preferredSemanticRole &&
      classification.semanticRole?.toLowerCase() === input.preferredSemanticRole.toLowerCase()
  );

  if (roleMatch) {
    return roleMatch.id;
  }

  const sourceOrderMatch = input.classifiedElements.find(
    (classification) => classification.sourceOrder === input.sourceOrder
  );

  if (sourceOrderMatch) {
    return sourceOrderMatch.id;
  }

  return (
    input.classifiedElements.find(
      (classification) =>
        classification.primaryType.toLowerCase() ===
        (input.linkedCapturedElement?.elementType ?? "").toLowerCase()
    )?.id ??
    input.classifiedElements[0]?.id ??
    ""
  );
};

const findLinkedRawMatch = (
  resolution: ComponentResolutionResultSnapshot,
  rawMatches: ComponentMatch["elementMatches"]
): ComponentMatch["elementMatches"][number] | undefined =>
  rawMatches.find((item) =>
    item.sourceElementIds.some((elementId) =>
      resolution.sourceCapturedNodeIds.includes(elementId)
    )
  );

const getConfidenceLabel = (
  value: UIClassificationResult["elementClassifications"][number]["confidenceLevel"]
): ClassifiedUiElementSnapshot["confidenceLabel"] => {
  if (value === "HIGH") {
    return "High";
  }

  if (value === "MEDIUM") {
    return "Medium";
  }

  if (value === "LOW") {
    return "Low";
  }

  return "Unknown";
};

const getPrimaryClassificationType = (
  classification: UIClassificationResult["elementClassifications"][number],
  linkedCapturedElement: CapturedUiElementSnapshot | undefined
): string => {
  if (linkedCapturedElement?.tagName === "form") {
    return "Form";
  }

  if (linkedCapturedElement?.tagName === "label") {
    return "Label";
  }

  if (linkedCapturedElement?.tagName === "input") {
    if (linkedCapturedElement.elementType === "input-checkbox") {
      return "Checkbox";
    }

    return "Text Input";
  }

  if (
    linkedCapturedElement?.tagName === "select" ||
    linkedCapturedElement?.semanticRole === "combobox"
  ) {
    return "Select / Combobox";
  }

  if (linkedCapturedElement?.tagName === "button") {
    return "Button";
  }

  return toTitleCase(classification.category);
};

const getMatchConfidenceLabel = (
  value: ComponentMatch["elementMatches"][number]["bestCandidate"] extends infer T
    ? T extends { score: { confidenceLevel: infer U } }
      ? U
      : "UNKNOWN"
    : "UNKNOWN"
): ComponentMatchResultSnapshot["confidenceLabel"] => {
  if (value === "HIGH") {
    return "High";
  }

  if (value === "MEDIUM") {
    return "Medium";
  }

  if (value === "LOW") {
    return "Low";
  }

  return "Unknown";
};

const getMatchType = (
  status: ComponentMatch["elementMatches"][number]["status"]
): ComponentMatchResultSnapshot["matchType"] => {
  if (status === "EXACT_MATCH") {
    return "EXACT";
  }

  if (status === "STRUCTURAL_MATCH") {
    return "STRUCTURAL";
  }

  if (status === "PARTIAL_MATCH") {
    return "PARTIAL";
  }

  if (status === "NEAR_MATCH" || status === "REQUIRES_HUMAN_REVIEW") {
    return "NEAR";
  }

  return "NO_MATCH";
};

const getRecommendedActionLabel = (
  recommendation: ComponentMatch["elementMatches"][number]["adaptationRecommendations"][number] | undefined,
  hasSuggestedComponent: boolean,
  reviewRequired: boolean
): string | undefined => {
  if (!recommendation) {
    if (reviewRequired) {
      return "Human review required";
    }

    if (hasSuggestedComponent) {
      return "Reuse existing component";
    }

    return undefined;
  }

  switch (recommendation.type) {
    case "USE_EXISTING_VARIANT":
    case "APPLY_EXISTING_VARIABLE_MODE":
      return "Reuse component with variant";
    case "CHANGE_COMPONENT_PROPERTIES":
    case "APPLY_VARIABLE_OVERRIDES":
    case "ADD_VARIABLE_MODE":
      return "Reuse existing component";
    case "COMPOSE_FROM_EXISTING_COMPONENTS":
      return "Compose existing components";
    case "ADD_COMPONENT_VARIANT":
      return "Add a new variant";
    case "CREATE_PRODUCT_EXTENSION":
      return "Review legacy production pattern";
    case "CREATE_CANDIDATE_COMPONENT":
      return "Create candidate Design System component";
    case "NORMALIZE_TO_EXISTING_DESIGN_SYSTEM":
      return "Reuse existing component";
    case "PRESERVE_PRODUCTION_DIFFERENCE":
    case "REQUIRES_DESIGN_REVIEW":
      return "Human review required";
    default:
      return recommendation.reviewRequired
        ? "Human review required"
        : "Reuse existing component";
  }
};

const getReviewPriorityLabel = (
  value: ReviewQueueItemSnapshot["priority"]
): ReviewQueueItemSnapshot["priority"] => value;

const getReviewStatusLabel = (
  value: ReviewQueueItemSnapshot["status"]
): string => {
  switch (value) {
    case "PENDING":
      return "Pending human review";
    case "APPROVED":
      return "Approved";
    case "CHANGED":
      return "Needs changes";
    case "REJECTED":
      return "Rejected";
    case "DEFERRED":
      return "Deferred";
    default:
      return "Pending human review";
  }
};

const getReviewTypeLabel = (input: {
  reason: string;
  candidateComponents: string[];
  linkedGapType?: string;
}): string => {
  const normalizedReason = input.reason.toLowerCase();

  if (input.linkedGapType === "MISSING_COMPONENT") {
    return "Missing component";
  }

  if (normalizedReason.includes("minimum matching threshold")) {
    return input.candidateComponents.length > 0
      ? "Candidate gap review"
      : "Missing component";
  }

  if (normalizedReason.includes("human confirmation")) {
    return "Recommendation confirmation";
  }

  if (normalizedReason.includes("too close")) {
    return "Candidate selection";
  }

  if (input.linkedGapType === "MISSING_PROPERTY") {
    return "Property alignment";
  }

  return "Design review";
};

const getReviewSeverityLabel = (input: {
  priority: ReviewQueueItemSnapshot["priority"];
  linkedGapSeverity?: string;
  linkedGapType?: string;
}): ReviewQueueItemSnapshot["severity"] => {
  if (input.priority === "Critical" || input.linkedGapSeverity === "CRITICAL") {
    return "Critical";
  }

  if (
    input.priority === "High" ||
    input.linkedGapType === "MISSING_COMPONENT" ||
    input.linkedGapSeverity === "HIGH"
  ) {
    return "High";
  }

  if (input.priority === "Low" || input.linkedGapSeverity === "LOW") {
    return "Low";
  }

  return "Medium";
};

const isBlockingReviewItem = (input: {
  priority: ReviewQueueItemSnapshot["priority"];
  status: ReviewQueueItemSnapshot["status"];
}): boolean =>
  input.status === "PENDING" &&
  (input.priority === "Critical" || input.priority === "High");

const getReviewRecommendedAction = (input: {
  reviewType: string;
  linkedComponentMatchAction?: string;
  linkedGapAction?: string;
  suggestedComponentName?: string;
  recommendedComponentName?: string;
}): string | undefined => {
  const linkedAction = sanitizeSafeLabel(
    input.linkedComponentMatchAction ?? input.linkedGapAction,
    MAX_REASONING_SUMMARY_LENGTH
  );

  if (linkedAction) {
    return linkedAction;
  }

  switch (input.reviewType) {
    case "Missing component":
      return "Create or extend a design-system component before implementation.";
    case "Candidate gap review":
      return "Review the closest candidate component and decide whether to extend it.";
    case "Recommendation confirmation":
      return input.recommendedComponentName || input.suggestedComponentName
        ? "Confirm the recommended component before downstream reuse."
        : "Confirm the suggested component before downstream reuse.";
    case "Candidate selection":
      return "Choose one candidate component before design-system alignment continues.";
    case "Property alignment":
      return "Confirm which existing component properties should be added or remapped.";
    default:
      return "Complete a focused design review before accepting the match.";
  }
};

const getReviewDecisionOptions = (input: {
  reviewType: string;
  recommendedComponentName?: string;
  candidateComponents: string[];
}): string[] => {
  switch (input.reviewType) {
    case "Missing component":
      return [
        "Create a new component",
        "Extend an existing component",
        "Defer to design-system review"
      ];
    case "Candidate gap review":
      return [
        "Approve the closest candidate",
        "Request a component extension",
        "Defer to design-system review"
      ];
    case "Recommendation confirmation":
      return [
        input.recommendedComponentName
          ? `Approve ${input.recommendedComponentName}`
          : "Approve the recommended component",
        "Choose a different component",
        "Defer to design-system review"
      ];
    case "Candidate selection":
      return [
        input.candidateComponents[0]
          ? `Select ${input.candidateComponents[0]}`
          : "Select the best candidate",
        "Choose an alternative candidate",
        "Defer to design-system review"
      ];
    case "Property alignment":
      return [
        "Approve the property mapping",
        "Request additional properties",
        "Defer to design-system review"
      ];
    default:
      return [
        "Approve the recommendation",
        "Request design changes",
        "Defer to design-system review"
      ];
  }
};

const getDesignSystemGapTypeLabel = (value: string): string => {
  switch (value) {
    case "MISSING_COMPONENT":
      return "Missing component";
    case "MISSING_VARIANT":
      return "Missing variant";
    case "MISSING_PROPERTY":
      return "Missing property";
    case "MISSING_PRODUCT_EXTENSION":
      return "Candidate component decision";
    case "MISSING_STATE":
      return "Unsupported interaction pattern";
    case "MISSING_VARIABLE":
    case "MISSING_VARIABLE_MODE":
      return "Missing token";
    case "ACCESSIBILITY_GAP":
      return "Accessibility gap";
    case "LEGACY_PRODUCTION_PATTERN":
      return "Legacy production pattern";
    default:
      return toTitleCase(value).replace(/\s+/g, " ");
  }
};

const getDesignSystemGapTitle = (input: {
  gapType: string;
  classifiedType: string;
  candidateComponentName?: string;
}): string => {
  switch (input.gapType) {
    case "Missing component":
      return `Missing component for ${input.classifiedType}`;
    case "Missing variant":
      return `Missing variant for ${input.classifiedType}`;
    case "Missing property":
      return input.candidateComponentName
        ? `${input.candidateComponentName} needs additional properties`
        : `Missing property for ${input.classifiedType}`;
    case "Candidate component decision":
      return `Candidate component decision for ${input.classifiedType}`;
    default:
      return `${input.gapType} for ${input.classifiedType}`;
  }
};

const getGapStatusLabel = (input: {
  reviewStatus?: ReviewQueueItemSnapshot["status"];
  reviewRequired: boolean;
}): string => {
  switch (input.reviewStatus) {
    case "APPROVED":
      return "Approved";
    case "CHANGED":
      return "Needs changes";
    case "REJECTED":
      return "Rejected";
    case "DEFERRED":
      return "Deferred";
    case "PENDING":
      return "Open";
    default:
      return input.reviewRequired ? "Open" : "Resolved";
  }
};

const getGapPriorityLabel = (input: {
  reviewPriority?: ReviewQueueItemSnapshot["priority"];
  severity: DesignSystemGapItemSnapshot["severity"];
}): DesignSystemGapItemSnapshot["priority"] =>
  input.reviewPriority ??
  (input.severity === "Critical" || input.severity === "High"
    ? "High"
    : input.severity === "Low"
      ? "Low"
      : "Medium");

const getGapRecommendedActionLabel = (input: {
  gapType: string;
  rawRecommendedAction?: string;
  adaptationType?: string;
  affectedProperties: string[];
  hasCandidateComponent: boolean;
  hasAlternativeCandidates: boolean;
}): string => {
  if (input.adaptationType === "COMPOSE_FROM_EXISTING_COMPONENTS") {
    return "Compose existing components";
  }

  if (
    input.adaptationType === "REQUIRES_DESIGN_REVIEW" &&
    input.hasAlternativeCandidates
  ) {
    return "Human Design System review required";
  }

  if (
    input.adaptationType === "CHANGE_COMPONENT_PROPERTIES" ||
    input.affectedProperties.includes("state") ||
    input.affectedProperties.includes("review")
  ) {
    return "Add a new component variant";
  }

  if (input.gapType === "Missing component") {
    return "Create candidate Design System component";
  }

  if (input.hasCandidateComponent) {
    return "Extend an existing component";
  }

  return (
    sanitizeSafeLabel(input.rawRecommendedAction, MAX_REASONING_SUMMARY_LENGTH) ??
    "Human Design System review required"
  );
};

const getGapCandidateVariantName = (affectedProperties: string[]): string | undefined => {
  if (affectedProperties.includes("review")) {
    return "Review state variant";
  }

  if (affectedProperties.includes("state")) {
    return "State variant";
  }

  return undefined;
};

const getGapCompositionSuggestion = (adaptationType?: string): string | undefined =>
  adaptationType === "COMPOSE_FROM_EXISTING_COMPONENTS"
    ? "Compose existing components"
    : undefined;

const projectDesignSystemGapItems = (
  match: Pick<ComponentMatch, "designSystemGaps" | "elementMatches" | "reviewItems">,
  capturedElements: CapturedUiElementSnapshot[],
  classifiedElements: ClassifiedUiElementSnapshot[],
  componentMatchResults: ComponentMatchResultSnapshot[],
  reviewQueueItems: ReviewQueueItemSnapshot[]
): DesignSystemGapItemSnapshot[] => {
  const capturedElementById = new Map(
    capturedElements.map((element) => [element.id, element] as const)
  );
  const classificationById = new Map(
    classifiedElements.map((classification) => [classification.id, classification] as const)
  );
  const componentMatchByProductionElementId = new Map(
    match.elementMatches.map((item) => [item.productionElementId, item] as const)
  );
  const reviewItemByProductionElementId = new Map(
    match.reviewItems.map((item) => [item.productionElementIds[0] ?? "", item] as const)
  );

  return match.designSystemGaps.map((gap, index) => {
    const productionElementId = gap.productionElementIds[0] ?? "";
    const linkedRawMatch = componentMatchByProductionElementId.get(productionElementId);
    const linkedReviewItem = reviewItemByProductionElementId.get(productionElementId);
    const capturedElementId =
      linkedRawMatch?.sourceElementIds.find((elementId) => capturedElementById.has(elementId)) ??
      linkedRawMatch?.sourceElementIds[0] ??
      "";
    const classificationId = linkedRawMatch?.classificationElementId ?? "";
    const linkedClassification = classificationById.get(classificationId);
    const linkedComponentMatch =
      linkedRawMatch && capturedElementId
        ? componentMatchResults.find(
            (item) =>
              item.capturedElementId === capturedElementId &&
              item.classificationId === classificationId
          )
        : undefined;
    const linkedReviewQueueItem = linkedReviewItem
      ? reviewQueueItems.find((item) => item.id === linkedReviewItem.reviewId)
      : undefined;
    const candidateComponentName = sanitizeSafeLabel(
      linkedReviewQueueItem?.recommendedComponentName ??
        linkedComponentMatch?.suggestedComponentName ??
        (gap.relatedFigmaComponentIds[0]
          ? toTitleCase(gap.relatedFigmaComponentIds[0])
          : undefined)
    );
    const affectedProperties = Array.from(
      new Set(
        [
          ...(linkedRawMatch?.adaptationRecommendations[0]?.requiredProperties ?? []),
          ...(linkedRawMatch?.bestCandidate?.candidate.missingProperties ?? []),
          ...(linkedRawMatch?.bestCandidate?.differences.map((item) => item.field) ?? [])
        ]
          .map((value) => sanitizeSafeLabel(value))
          .filter((value): value is string => Boolean(value))
      )
    ).slice(0, MAX_MATCH_PROPERTY_ITEMS);
    const gapType = getDesignSystemGapTypeLabel(gap.type);
    const candidateVariantName = getGapCandidateVariantName(
      affectedProperties.map((value) => value.toLowerCase())
    );
    const compositionSuggestion = getGapCompositionSuggestion(
      linkedRawMatch?.adaptationRecommendations[0]?.type
    );
    const evidenceSummary = Array.from(
      new Set(
        gap.evidence
          .map((entry) => sanitizeSafeLabel(entry.detail, MAX_REASONING_SUMMARY_LENGTH))
          .filter((value): value is string => Boolean(value))
      )
    ).slice(0, MAX_REVIEW_EVIDENCE_ITEMS);
    const severity = toTitleCase(gap.severity) as DesignSystemGapItemSnapshot["severity"];
    const priority = getGapPriorityLabel({
      ...(linkedReviewQueueItem?.priority
        ? { reviewPriority: linkedReviewQueueItem.priority }
        : {}),
      severity
    });
    const recommendedAction = getGapRecommendedActionLabel({
      gapType,
      ...(gap.recommendedAction ? { rawRecommendedAction: gap.recommendedAction } : {}),
      ...(linkedRawMatch?.adaptationRecommendations[0]?.type
        ? { adaptationType: linkedRawMatch.adaptationRecommendations[0].type }
        : {}),
      affectedProperties: affectedProperties.map((value) => value.toLowerCase()),
      hasCandidateComponent: Boolean(candidateComponentName),
      hasAlternativeCandidates:
        (linkedRawMatch?.alternativeCandidates.length ?? 0) > 1
    });
    const impactSummary =
      sanitizeSafeLabel(
        linkedReviewQueueItem?.impactSummary ?? gap.recommendedAction,
        MAX_REASONING_SUMMARY_LENGTH
      ) ?? "Impact not available";
    const legacyPattern =
      linkedRawMatch?.status === "LEGACY_PRODUCTION_PATTERN";

    return {
      id: gap.id,
      capturedElementId,
      classificationId,
      componentMatchId: linkedComponentMatch?.id ?? "",
      ...(linkedReviewQueueItem ? { reviewItemId: linkedReviewQueueItem.id } : {}),
      gapType,
      title: getDesignSystemGapTitle({
        gapType,
        classifiedType: linkedClassification?.primaryType ?? "Unknown",
        ...(candidateComponentName ? { candidateComponentName } : {})
      }),
      description:
        sanitizeSafeLabel(gap.description, MAX_REASONING_SUMMARY_LENGTH) ??
        "Description not available",
      severity,
      priority,
      gapStatus: getGapStatusLabel({
        ...(linkedReviewQueueItem?.status
          ? { reviewStatus: linkedReviewQueueItem.status }
          : {}),
        reviewRequired: gap.reviewRequired
      }),
      recommendedAction,
      ...(candidateComponentName ? { candidateComponentName } : {}),
      ...(candidateVariantName ? { candidateVariantName } : {}),
      ...(compositionSuggestion ? { compositionSuggestion } : {}),
      legacyPattern,
      impactSummary,
      evidenceSummary,
      affectedProperties,
      sourceOrder: capturedElementById.get(capturedElementId)?.sourceOrder ?? index + 1
    };
  });
};

const getCapturedElementRole = (element: {
  role?: string | undefined;
  accessibility?: {
    explicitRole?: string | undefined;
    nativeRole?: string | undefined;
  } | undefined;
}): string | undefined =>
  element.accessibility?.explicitRole ??
  element.accessibility?.nativeRole ??
  element.role;

const getCapturedElementType = (element: {
  tagName: string;
  inputType?: string | undefined;
  role?: string | undefined;
  accessibility?: {
    explicitRole?: string | undefined;
    nativeRole?: string | undefined;
  } | undefined;
}): string => {
  const semanticRole = getCapturedElementRole(element);

  if (element.tagName === "input" && element.inputType) {
    return `input-${element.inputType}`;
  }

  if (semanticRole) {
    return semanticRole;
  }

  return element.tagName;
};

const buildAttributesSummary = (element: {
  attributes: Record<string, string>;
  dataAttributes: Record<string, string>;
  inputType?: string | undefined;
  interaction?: {
    disabled?: boolean | undefined;
  } | undefined;
  accessibility?: {
    disabled?: boolean | undefined;
  } | undefined;
}): string[] => {
  const summaryItems = new Set<string>();

  for (const key of Object.keys(element.attributes).sort()) {
    if (SENSITIVE_ATTRIBUTE_NAME_PATTERN.test(key)) {
      continue;
    }

    if (key === "data-testid") {
      const safeValue = normalizeBoundedText(
        element.attributes[key],
        MAX_TEXT_PREVIEW_LENGTH
      );

      if (safeValue) {
        summaryItems.add(`data-testid=${safeValue}`);
        continue;
      }
    }

    summaryItems.add(key);

    if (summaryItems.size >= MAX_ATTRIBUTE_SUMMARY_ITEMS) {
      break;
    }
  }

  if (element.inputType && summaryItems.size < MAX_ATTRIBUTE_SUMMARY_ITEMS) {
    summaryItems.add(`type=${element.inputType}`);
  }

  if (
    (element.interaction?.disabled || element.accessibility?.disabled) &&
    summaryItems.size < MAX_ATTRIBUTE_SUMMARY_ITEMS
  ) {
    summaryItems.add("disabled");
  }

  const dataKeys = Object.keys(element.dataAttributes)
    .filter((key) => key !== "data-testid")
    .sort();

  for (const key of dataKeys) {
    if (summaryItems.size >= MAX_ATTRIBUTE_SUMMARY_ITEMS) {
      break;
    }

    summaryItems.add(key);
  }

  return Array.from(summaryItems).slice(0, MAX_ATTRIBUTE_SUMMARY_ITEMS);
};

const buildLayoutSummary = (element: ProductionPageCapture["elements"][number]): string[] => {
  const summary = new Set<string>();

  if (element.computedStyles.display) {
    summary.add(`display=${element.computedStyles.display}`);
  }

  if (element.computedStyles.position) {
    summary.add(`position=${element.computedStyles.position}`);
  }

  if (element.computedStyles.flexDirection) {
    summary.add(`flex-direction=${element.computedStyles.flexDirection}`);
  }

  if (element.computedStyles.justifyContent) {
    summary.add(`justify=${element.computedStyles.justifyContent}`);
  }

  if (element.computedStyles.alignItems) {
    summary.add(`align=${element.computedStyles.alignItems}`);
  }

  if (element.computedStyles.gap) {
    summary.add(`gap=${element.computedStyles.gap}`);
  }

  if (element.computedStyles.gridTemplateColumns) {
    summary.add(
      `grid=${normalizeBoundedText(
        element.computedStyles.gridTemplateColumns,
        48
      )}`
    );
  }

  return Array.from(summary).slice(0, 6);
};

const buildAppearanceSummary = (
  element: ProductionPageCapture["elements"][number]
): string[] => {
  const summary = new Set<string>();

  if (element.computedStyles.backgroundColor) {
    summary.add(`background=${element.computedStyles.backgroundColor}`);
  }

  if (element.computedStyles.color) {
    summary.add(`color=${element.computedStyles.color}`);
  }

  if (element.computedStyles.borderColor) {
    summary.add(`border=${element.computedStyles.borderColor}`);
  }

  if (element.computedStyles.borderWidth) {
    summary.add(`border-width=${element.computedStyles.borderWidth}`);
  }

  if (element.computedStyles.borderRadius) {
    summary.add(`radius=${element.computedStyles.borderRadius}`);
  }

  if (element.computedStyles.fontFamily) {
    summary.add(
      `font=${normalizeBoundedText(element.computedStyles.fontFamily, 48)}`
    );
  }

  if (element.computedStyles.fontSize) {
    summary.add(`font-size=${element.computedStyles.fontSize}`);
  }

  if (element.computedStyles.fontWeight) {
    summary.add(`font-weight=${element.computedStyles.fontWeight}`);
  }

  if (element.computedStyles.lineHeight) {
    summary.add(`line-height=${element.computedStyles.lineHeight}`);
  }

  return Array.from(summary).slice(0, 6);
};

const projectCapturedUiElements = (
  capture: Pick<ProductionPageCapture, "status" | "elements">
): CapturedUiElementSnapshot[] =>
  capture.elements.map((element, index) => {
    const semanticRole = getCapturedElementRole(element);
    const accessibleName = sanitizeTextPreview(
      element.accessibility?.accessibleName
    );
    const textPreview = sanitizeTextPreview(
      element.textContent ??
        element.accessibility?.accessibleName ??
        element.accessibility?.label
    );
    const selector = sanitizeSelector(element.selector);
    const layoutSummary = buildLayoutSummary(element);
    const appearanceSummary = buildAppearanceSummary(element);

    return {
      id: element.id,
      ...(element.parentElementId ? { parentId: element.parentElementId } : {}),
      tagName: element.tagName,
      ...(semanticRole ? { semanticRole } : {}),
      ...(accessibleName ? { accessibleName } : {}),
      elementType: getCapturedElementType(element),
      ...(textPreview ? { textPreview } : {}),
      ...(selector ? { selector } : {}),
      boundingBox: {
        x: element.bounds.x,
        y: element.bounds.y,
        width: element.bounds.width,
        height: element.bounds.height
      },
      visible: element.visible,
      interactive: Boolean(
        element.interaction?.clickable ||
          element.interaction?.focusable ||
          element.interaction?.keyboardReachable ||
          element.interaction?.formControl ||
          element.interaction?.link ||
          element.interaction?.expandable ||
          element.interaction?.selectable
      ),
      disabled: Boolean(
        element.interaction?.disabled || element.accessibility?.disabled
      ),
      attributesSummary: buildAttributesSummary(element),
      ...(layoutSummary.length > 0 ? { layoutSummary } : {}),
      ...(appearanceSummary.length > 0 ? { appearanceSummary } : {}),
      sourceOrder: index + 1,
      captureStatus: capture.status
    };
  });

const createCaptureOverview = async (
  capture: ProductionPageCapture
): Promise<CaptureOverviewSnapshot> => {
  const screenshotArtifact = capture.artifacts.find(
    (artifact) => artifact.type === "VIEWPORT_SCREENSHOT"
  );
  let screenshot: CaptureOverviewSnapshot["screenshot"] = {
    available: false,
    message: "Screenshot unavailable."
  };

  if (screenshotArtifact?.path) {
    try {
      const screenshotBuffer = await readFile(screenshotArtifact.path);
      screenshot = {
        available: true,
        dataUrl: `data:${screenshotArtifact.contentType ?? "image/png"};base64,${screenshotBuffer.toString("base64")}`,
        ...(screenshotArtifact.width ? { width: screenshotArtifact.width } : {}),
        ...(screenshotArtifact.height ? { height: screenshotArtifact.height } : {}),
        message: "Screenshot captured successfully."
      };
    } catch {
      screenshot = {
        available: false,
        message: "Screenshot artifact could not be loaded."
      };
    }
  } else if (
    capture.diagnostics.some((diagnostic) => diagnostic.code === "CAPTURE_SCREENSHOT_FAILED")
  ) {
    screenshot = {
      available: false,
      message: "Screenshot capture failed, but DOM capture succeeded."
    };
  } else {
    screenshot = {
      available: false,
      message: "DOM capture completed without a screenshot artifact."
    };
  }

  return {
    requestedUrl: capture.requestedUrl ?? capture.pageUrl,
    finalUrl: capture.finalUrl ?? capture.pageUrl,
    ...(capture.pageMetadata?.title ? { pageTitle: capture.pageMetadata.title } : {}),
    viewport: {
      width: capture.viewport?.width ?? 1440,
      height: capture.viewport?.height ?? 900
    },
    totalNodes: capture.elements.length,
    visibleNodes: capture.elements.filter((element) => element.visible).length,
    interactiveElements: capture.elements.filter((element) =>
      Boolean(
        element.interaction?.clickable ||
          element.interaction?.focusable ||
          element.interaction?.keyboardReachable ||
          element.interaction?.formControl ||
          element.interaction?.link
      )
    ).length,
    formControls: capture.elements.filter((element) =>
      Boolean(element.interaction?.formControl || element.inputType)
    ).length,
    screenshot,
    captureDurationMs:
      capture.timing?.totalMs ??
      capture.summary?.pageInformation.captureDurationMs ??
      0,
    truncated: capture.truncated,
    diagnostics: capture.diagnostics.map((diagnostic) => ({
      code: diagnostic.code,
      severity: diagnostic.severity,
      stage: diagnostic.stage,
      message: diagnostic.message,
      retryable: diagnostic.retryable
    }))
  };
};

const toConfidenceLabel = (confidence: number): "High" | "Medium" | "Low" =>
  confidence >= 0.85 ? "High" : confidence >= 0.6 ? "Medium" : "Low";

const formatPaddingSummary = (
  padding:
    | {
        top: number;
        right: number;
        bottom: number;
        left: number;
      }
    | undefined
): string | undefined =>
  padding
    ? `${padding.top}/${padding.right}/${padding.bottom}/${padding.left}`
    : undefined;

const formatSizingSummary = (
  sizing:
    | {
        width: string;
        height: string;
      }
    | undefined
): string | undefined =>
  sizing ? `${sizing.width}/${sizing.height}` : undefined;

const projectPageStructureNode = (
  node: PageStructureArtifact["root"]
): PageStructureNodeSnapshot => {
  const padding = formatPaddingSummary(node.layout.padding);
  const sizing = formatSizingSummary(node.layout.sizing);

  return {
    id: node.id,
    parentId: node.parentId,
    sourceNodeIds: node.sourceNodeIds,
    kind: node.kind,
    name: node.name,
    confidence: node.confidence,
    confidenceLabel: toConfidenceLabel(node.confidence),
    geometry: node.geometry,
    layout: {
      mode: node.layout.mode,
      ...(typeof node.layout.gap === "number" ? { gap: node.layout.gap } : {}),
      ...(padding ? { padding } : {}),
      ...(sizing ? { sizing } : {}),
      ...(typeof node.layout.columns === "number"
        ? { columns: node.layout.columns }
        : {})
    },
    evidence: node.evidence.map((item) => ({
      signal: item.signal,
      weight: item.weight,
      description: item.description
    })),
    childIds: node.childIds,
    children: node.children.map((child) => projectPageStructureNode(child))
  };
};

const createPageStructureSnapshot = (
  structure: PageStructureArtifact
): PageStructureSnapshot => ({
  root: projectPageStructureNode(structure.root),
  totalNodes: structure.flatNodes.length,
  maximumDepth: structure.summary.maximumDepth,
  diagnostics: structure.diagnostics.map((item) => ({
    code: item.code,
    severity: item.severity,
    message: item.message,
    retryable: item.retryable
  })),
  summary: {
    totalStructureNodes: structure.summary.totalStructureNodes,
    forms: structure.summary.forms,
    fieldGroups: structure.summary.fieldGroups,
    inputs: structure.summary.inputs,
    buttons: structure.summary.buttons,
    cards: structure.summary.cards,
    tables: structure.summary.tables,
    repeatedGroups: structure.summary.repeatedGroups,
    lowConfidenceNodes: structure.summary.lowConfidenceNodes,
    truncated: structure.summary.truncated,
    pageRegions: Object.entries(structure.summary.regionCounts)
      .filter(([, count]) => count > 0)
      .map(([kind]) => kind)
      .filter((kind) =>
        ["HEADER", "FOOTER", "NAVIGATION", "SIDEBAR", "MAIN", "SECTION", "OVERLAY", "MODAL"].includes(
          kind
        )
      )
  }
});

const projectClassifiedUiElements = (
  classification: Pick<UIClassificationResult, "status" | "elementClassifications">,
  capturedElements: CapturedUiElementSnapshot[]
): ClassifiedUiElementSnapshot[] => {
  const capturedElementById = new Map(
    capturedElements.map((element) => [element.id, element] as const)
  );

  return classification.elementClassifications.map((item, index) => {
    const linkedCapturedElementId =
      item.sourceElementIds.find((elementId) => capturedElementById.has(elementId)) ??
      item.sourceElementIds[0] ??
      item.elementId;
    const linkedCapturedElement = capturedElementById.get(linkedCapturedElementId);
    const reasoningSummary =
      sanitizeTextPreview(item.finalCandidate.positiveEvidence[0]?.detail) ??
      sanitizeTextPreview(item.negativeEvidence[0]?.detail) ??
      sanitizeTextPreview(item.unresolvedEvidence[0]?.detail);
    const boundedReasoningSummary = reasoningSummary
      ? normalizeBoundedText(reasoningSummary, MAX_REASONING_SUMMARY_LENGTH)
      : undefined;
    const evidence = [
      ...item.finalCandidate.positiveEvidence,
      ...item.negativeEvidence,
      ...item.unresolvedEvidence
    ]
      .map((entry) => sanitizeTextPreview(entry.detail))
      .filter((entry): entry is string => Boolean(entry));
    const semanticRole =
      linkedCapturedElement?.semanticRole ??
      item.finalCandidate.roleTags[0] ??
      undefined;
    const confidence =
      Number.isFinite(item.confidenceScore) && item.confidenceScore > 0
        ? item.confidenceScore
        : undefined;
    const alternativeTypes = Array.from(
      new Set(
        item.alternativeCandidates
          .map((candidate) =>
            getPrimaryClassificationType(
              {
                ...item,
                category: candidate.category
              },
              linkedCapturedElement
            )
          )
          .filter((value) => value.length > 0)
      )
    ).slice(0, MAX_CLASSIFICATION_ALTERNATIVES);

    return {
      id: item.id,
      capturedElementId: linkedCapturedElementId,
      primaryType: getPrimaryClassificationType(item, linkedCapturedElement),
      ...(semanticRole ? { semanticRole } : {}),
      ...(typeof confidence === "number" ? { confidence } : {}),
      confidenceLabel: getConfidenceLabel(item.confidenceLevel),
      classificationStatus: classification.status,
      reviewRequired: item.reviewRequired,
      ...(boundedReasoningSummary
        ? { reasoningSummary: boundedReasoningSummary }
        : {}),
      evidence: Array.from(new Set(evidence)).slice(
        0,
        MAX_CLASSIFICATION_EVIDENCE_ITEMS
      ),
      alternativeTypes,
      sourceOrder: linkedCapturedElement?.sourceOrder ?? index + 1
    };
  });
};

const projectComponentMatchResults = (
  match: Pick<ComponentMatch, "status" | "elementMatches" | "designSystemGaps">,
  capturedElements: CapturedUiElementSnapshot[],
  classifiedElements: ClassifiedUiElementSnapshot[]
): ComponentMatchResultSnapshot[] => {
  const capturedElementById = new Map(
    capturedElements.map((element) => [element.id, element] as const)
  );
  const classificationById = new Map(
    classifiedElements.map((classification) => [classification.id, classification] as const)
  );

  return match.elementMatches.map((item, index) => {
    const capturedElementId =
      item.sourceElementIds.find((elementId) => capturedElementById.has(elementId)) ??
      item.sourceElementIds[0] ??
      item.productionElementId;
    const linkedCapturedElement = capturedElementById.get(capturedElementId);
    const linkedClassification = classificationById.get(item.classificationElementId);
    const bestCandidate = item.bestCandidate;
    const suggestedComponentId = bestCandidate?.candidate.figmaComponentId;
    const suggestedComponentName = sanitizeSafeLabel(
      suggestedComponentId ? toTitleCase(suggestedComponentId) : undefined
    );
    const suggestedComponentSetName = sanitizeSafeLabel(
      bestCandidate?.candidate.figmaComponentSetId
        ? toTitleCase(bestCandidate.candidate.figmaComponentSetId)
        : undefined
    );
    const boundedReasoningSummary = sanitizeSafeLabel(
      bestCandidate?.positiveEvidence[0]?.detail ??
        bestCandidate?.negativeEvidence[0]?.detail ??
        bestCandidate?.contradictoryEvidence[0]?.detail,
      MAX_REASONING_SUMMARY_LENGTH
    );
    const matchedProperties = Array.from(
      new Set(
        (bestCandidate?.candidate.supportedProperties ?? [])
          .map((value) => sanitizeSafeLabel(value))
          .filter((value): value is string => Boolean(value))
      )
    ).slice(0, MAX_MATCH_PROPERTY_ITEMS);
    const mismatchedProperties = Array.from(
      new Set(
        [
          ...(bestCandidate?.candidate.missingProperties ?? []),
          ...(bestCandidate?.candidate.extraProperties ?? []),
          ...(bestCandidate?.differences.map((difference) => difference.field) ?? [])
        ]
          .map((value) => sanitizeSafeLabel(value))
          .filter((value): value is string => Boolean(value))
      )
    ).slice(0, MAX_MATCH_PROPERTY_ITEMS);
    const alternativeComponents = Array.from(
      new Set(
        item.alternativeCandidates
          .map((candidate) =>
            sanitizeSafeLabel(toTitleCase(candidate.candidate.figmaComponentId))
          )
          .filter((value): value is string => Boolean(value))
      )
    ).slice(0, MAX_ALTERNATIVE_COMPONENTS);
    const linkedGap = match.designSystemGaps.find((gap) =>
      gap.productionElementIds.includes(item.productionElementId)
    );
    const confidence =
      bestCandidate && Number.isFinite(bestCandidate.score.overall)
        ? bestCandidate.score.overall
        : undefined;
    const recommendedAction = getRecommendedActionLabel(
      item.adaptationRecommendations[0],
      Boolean(suggestedComponentId),
      item.reviewRequired
    );

    return {
      id: item.id,
      capturedElementId,
      classificationId: item.classificationElementId,
      productionElementType:
        linkedCapturedElement?.elementType ??
        linkedCapturedElement?.tagName ??
        "Unknown",
      classifiedType: linkedClassification?.primaryType ?? "Unknown",
      ...(suggestedComponentId ? { suggestedComponentId } : {}),
      ...(suggestedComponentName ? { suggestedComponentName } : {}),
      ...(suggestedComponentSetName ? { suggestedComponentSetName } : {}),
      matchType: getMatchType(item.status),
      ...(typeof confidence === "number" ? { confidence } : {}),
      confidenceLabel: getMatchConfidenceLabel(
        bestCandidate?.score.confidenceLevel ?? "UNKNOWN"
      ),
      reviewRequired: item.reviewRequired,
      matchStatus: item.status,
      ...(boundedReasoningSummary
        ? { reasoningSummary: boundedReasoningSummary }
        : {}),
      matchedProperties,
      mismatchedProperties,
      alternativeComponents,
      ...(recommendedAction ? { recommendedAction } : {}),
      ...(linkedGap ? { designSystemGapId: linkedGap.id } : {}),
      sourceOrder: linkedCapturedElement?.sourceOrder ?? index + 1
    };
  });
};

const projectComponentResolutionResults = (
  artifact: ComponentResolutionArtifact,
  pageStructure: PageStructureArtifact
): ComponentResolutionResultSnapshot[] => {
  const nodeById = new Map(
    pageStructure.flatNodes.map((node, index) => [node.id, { node, index }] as const)
  );
  const unresolvedByNodeId = new Map(
    artifact.unresolved.map((item) => [item.structureNodeId, item] as const)
  );

  return artifact.resolutions.map((resolution, index) => {
    const linked = nodeById.get(resolution.structureNodeId);
    const unresolved = unresolvedByNodeId.get(resolution.structureNodeId);
    const selectedCandidate = resolution.selectedCandidate;
    const layoutSummary = [
      linked?.node.layout.mode ? `Mode: ${linked.node.layout.mode}` : undefined,
      typeof linked?.node.layout.gap === "number" ? `Gap: ${linked.node.layout.gap}` : undefined,
      linked?.node.layout.padding
        ? `Padding: ${formatPaddingSummary(linked.node.layout.padding)}`
        : undefined,
      linked?.node.layout.sizing
        ? `Sizing: ${formatSizingSummary(linked.node.layout.sizing)}`
        : undefined
    ].filter((value): value is string => Boolean(value));

    const childSignature = linked
      ? linked.node.childIds.flatMap((childId) => {
          const kind = nodeById.get(childId)?.node.kind;
          return typeof kind === "string" && kind.length > 0 ? [kind] : [];
        })
      : [];

    return {
      id: resolution.id,
      structureNodeId: resolution.structureNodeId,
      structureKind: resolution.structureKind,
      structureName: sanitizeSafeLabel(resolution.structureName, 100) ?? resolution.structureName,
      sourceCapturedNodeIds: resolution.sourceCapturedNodeIds.slice(0, 12),
      status: resolution.status,
      ...(selectedCandidate?.discoveryComponentId
        ? { selectedComponentId: selectedCandidate.discoveryComponentId }
        : {}),
      ...(selectedCandidate?.componentName
        ? {
            selectedComponentName:
              sanitizeSafeLabel(selectedCandidate.componentName, 100) ??
              selectedCandidate.componentName
          }
        : {}),
      ...(selectedCandidate?.componentSetName
        ? {
            selectedComponentSetName:
              sanitizeSafeLabel(selectedCandidate.componentSetName, 100) ??
              selectedCandidate.componentSetName
          }
        : {}),
      ...(selectedCandidate?.publicationStatus
        ? { publicationStatus: selectedCandidate.publicationStatus }
        : {}),
      crossFileEligible: selectedCandidate?.crossFileInstanceEligible ?? false,
      confidence: resolution.confidence,
      confidenceLabel:
        resolution.status === "NOT_APPLICABLE"
          ? "Unknown"
          : toConfidenceLabel(resolution.confidence),
      selectedVariantSummary: selectedCandidate
        ? Object.entries(selectedCandidate.variantProperties)
            .map(([key, value]) =>
              sanitizeSafeLabel(`${key}: ${value}`, MAX_REASONING_SUMMARY_LENGTH)
            )
            .filter((value): value is string => Boolean(value))
            .slice(0, MAX_MATCH_PROPERTY_ITEMS)
        : [],
      componentPropertySummary: selectedCandidate
        ? selectedCandidate.componentProperties
            .map((property) =>
              sanitizeSafeLabel(
                `${property.propertyName}: ${String(property.value)}`,
                MAX_REASONING_SUMMARY_LENGTH
              )
            )
            .filter((value): value is string => Boolean(value))
            .slice(0, MAX_MATCH_PROPERTY_ITEMS)
        : [],
      textAssignmentSummary: selectedCandidate
        ? selectedCandidate.textAssignments
            .map((assignment) =>
              sanitizeSafeLabel(
                `${assignment.targetName}: ${assignment.text}`,
                MAX_REASONING_SUMMARY_LENGTH
              )
            )
            .filter((value): value is string => Boolean(value))
            .slice(0, MAX_MATCH_PROPERTY_ITEMS)
        : [],
      instanceSwapSummary: selectedCandidate
        ? selectedCandidate.instanceSwapAssignments
            .map((assignment) =>
              sanitizeSafeLabel(
                `${assignment.propertyName}: ${assignment.preferredComponentName ?? "Recommended"}`,
                MAX_REASONING_SUMMARY_LENGTH
              )
            )
            .filter((value): value is string => Boolean(value))
            .slice(0, MAX_MATCH_PROPERTY_ITEMS)
        : [],
      evidenceSummary: resolution.evidence
        .map((evidence) => sanitizeSafeLabel(evidence.description, MAX_REASONING_SUMMARY_LENGTH))
        .filter((value): value is string => Boolean(value))
        .slice(0, MAX_REVIEW_EVIDENCE_ITEMS + 2),
      contradictionSummary: resolution.contradictions.slice(0, MAX_REVIEW_EVIDENCE_ITEMS),
      warningSummary: resolution.warnings.slice(0, MAX_REVIEW_EVIDENCE_ITEMS),
      alternativeComponents: resolution.alternatives
        .map((candidate) => sanitizeSafeLabel(candidate.componentName, 80))
        .filter((value): value is string => Boolean(value))
        .slice(0, MAX_ALTERNATIVE_COMPONENTS + 2),
      ...(unresolved?.reason ? { unresolvedReason: unresolved.reason } : {}),
      ...(unresolved?.suggestedAction
        ? {
            unresolvedSuggestedAction:
              sanitizeSafeLabel(unresolved.suggestedAction, MAX_REASONING_SUMMARY_LENGTH) ??
              unresolved.suggestedAction
          }
        : {}),
      geometry: linked?.node.geometry ?? {
        x: 0,
        y: 0,
        width: 0,
        height: 0
      },
      layoutSummary,
      childSignature,
      coveredStructureNodeIds: resolution.coverage.coveredStructureNodeIds.slice(0, 24),
      unrepresentedStructureNodeIds: resolution.coverage.unrepresentedStructureNodeIds.slice(
        0,
        24
      ),
      componentKeyAvailable: Boolean(selectedCandidate?.componentKey),
      componentSetKeyAvailable: Boolean(selectedCandidate?.componentSetKey),
      availableVariantAxes:
        selectedCandidate?.availableVariantAxes.map((axis) => axis.name).slice(0, 8) ?? [],
      sourceOrder: linked ? linked.index + 1 : index + 1
    };
  });
};

const projectDesignSystemMatchReadiness = (input: {
  designSystem: DesignSystemSnapshot;
  componentResolutionResults: ComponentResolutionResultSnapshot[];
  destinationReadinessResults: DestinationReadinessResultSnapshot[] | undefined;
}): DesignSystemMatchReadinessSnapshot => {
  const eligibleComponents = input.componentResolutionResults.filter(
    (item) => item.publicationStatus === "PUBLISHED"
  ).length;
  const componentsWithUsableKeys = input.designSystem.components.filter(
    (component) => component.componentKeyAvailable
  ).length;
  const blockers = [
    ...input.designSystem.diagnostics.filter((item) => item.severity === "ERROR"),
    ...(input.destinationReadinessResults ?? [])
      .filter((item) => item.destinationStatus.startsWith("BLOCKED_"))
      .map((item) => ({
        code: `DESTINATION_${item.destinationStatus}`,
        severity: "ERROR" as const,
        stage: "DESTINATION_READINESS",
        message:
          item.blockingReasons[0] ??
          `${item.structureName} is blocked for destination component usage.`,
        retryable: false
      }))
  ];
  const warnings = [
    ...input.designSystem.diagnostics.filter((item) => item.severity !== "ERROR"),
    ...(input.destinationReadinessResults ?? [])
      .filter((item) => item.destinationStatus === "REVIEW_REQUIRED")
      .map((item) => ({
        code: "DESTINATION_REVIEW_REQUIRED",
        severity: "WARNING" as const,
        stage: "DESTINATION_READINESS",
        message:
          item.warnings[0] ??
          `${item.structureName} still needs review before using a linked component instance.`,
        retryable: false
      }))
  ];
  const hasOptionalStyleWarning = input.designSystem.diagnostics.some(
    (item) =>
      item.code === "FIGMA_CATALOG_PARTIAL_SUCCESS" ||
      item.code === "FIGMA_CATALOG_OPTIONAL_DATA_UNAVAILABLE" ||
      item.code === "FIGMA_STYLES_LOAD_FAILED"
  );
  const message =
    eligibleComponents === 0
      ? input.designSystem.library.status === "NO_REUSABLE_COMPONENTS"
        ? "No eligible published Design System components are currently available for matching."
        : "The Design System was read, but its components are not enabled for matching yet."
      : hasOptionalStyleWarning
        ? `${eligibleComponents} reusable Design System components are available. Some optional Design System style metadata could not be loaded.`
        : `${eligibleComponents} reusable Design System components are available.`;

  return {
    discoveredComponents: input.designSystem.summary.totalComponents,
    publishedComponents: input.designSystem.summary.publishedComponents,
    eligibleComponents,
    componentSets: input.designSystem.summary.totalComponentSets,
    componentsWithUsableKeys,
    libraryAvailability: input.designSystem.library.status,
    message,
    blockers,
    warnings
  };
};

const projectSemanticComponentMatchResults = (input: {
  componentResolutionResults: ComponentResolutionResultSnapshot[];
  capturedElements: CapturedUiElementSnapshot[];
  classifiedElements: ClassifiedUiElementSnapshot[];
  rawMatch: Pick<ComponentMatch, "elementMatches" | "designSystemGaps"> | undefined;
}): ComponentMatchResultSnapshot[] => {
  const classificationById = new Map(
    input.classifiedElements.map((classification) => [classification.id, classification] as const)
  );
  const mapped = input.componentResolutionResults
    .filter((resolution) => resolution.status !== "NOT_APPLICABLE")
    .map((resolution, index) => {
      const linkedCapturedElementId = getLinkedCapturedElementId({
        sourceCapturedNodeIds: resolution.sourceCapturedNodeIds,
        capturedElements: input.capturedElements,
        sourceOrder: resolution.sourceOrder
      });
      const linkedCapturedElement = input.capturedElements.find(
        (element) => element.id === linkedCapturedElementId
      );
      const classificationId = getLinkedClassificationId({
        linkedCapturedElementId,
        classifiedElements: input.classifiedElements,
        sourceOrder: resolution.sourceOrder,
        ...(linkedCapturedElement ? { linkedCapturedElement } : {}),
        ...(linkedCapturedElement?.semanticRole
          ? { preferredSemanticRole: linkedCapturedElement.semanticRole }
          : {})
      });
      const linkedClassification = classificationById.get(classificationId);
      const linkedRawMatch = input.rawMatch
        ? findLinkedRawMatch(resolution, input.rawMatch.elementMatches)
        : undefined;
      const linkedGap = linkedRawMatch
        ? input.rawMatch?.designSystemGaps.find((gap) =>
            gap.productionElementIds.includes(linkedRawMatch.productionElementId)
          )
        : undefined;
      const reasoningSummary = sanitizeSafeLabel(
        linkedRawMatch?.bestCandidate?.positiveEvidence[0]?.detail ??
          linkedRawMatch?.bestCandidate?.negativeEvidence[0]?.detail ??
          linkedRawMatch?.bestCandidate?.contradictoryEvidence[0]?.detail ??
          resolution.evidenceSummary[0] ??
          resolution.warningSummary[0] ??
          resolution.contradictionSummary[0] ??
          resolution.unresolvedReason,
        MAX_REASONING_SUMMARY_LENGTH
      );
      const mismatchedProperties = Array.from(
        new Set(
          [
            ...resolution.warningSummary,
            ...resolution.contradictionSummary,
            ...(linkedRawMatch?.bestCandidate?.candidate.missingProperties ?? []),
            ...(linkedRawMatch?.bestCandidate?.candidate.extraProperties ?? []),
            ...(linkedRawMatch?.bestCandidate?.differences.map((item) => item.field) ?? [])
          ]
            .map((item) => sanitizeSafeLabel(item))
            .filter((item): item is string => Boolean(item))
        )
      ).slice(0, MAX_MATCH_PROPERTY_ITEMS);
      const matchType = linkedRawMatch
        ? getMatchType(linkedRawMatch.status)
        : resolution.status === "RESOLVED"
          ? resolution.confidence >= 0.9
            ? "EXACT"
            : "STRUCTURAL"
          : resolution.status === "REVIEW_REQUIRED"
            ? resolution.selectedComponentName
              ? "PARTIAL"
              : "NEAR"
            : resolution.alternativeComponents.length > 0
              ? "NEAR"
              : "NO_MATCH";
      const reviewRequired =
        resolution.status === "REVIEW_REQUIRED" ||
        (resolution.status === "UNRESOLVED" &&
          ((isInteractiveSemanticKind(resolution.structureKind) &&
            !usesStructuralFrameFallback(resolution)) ||
            (resolution.structureKind === "FIELD_GROUP" &&
              Boolean(
                resolution.selectedComponentName ??
                  linkedRawMatch?.bestCandidate?.candidate.figmaComponentId
              ))));

      return {
        id: linkedRawMatch?.id ?? `semantic_match_${resolution.id}`,
        capturedElementId: linkedCapturedElementId,
        classificationId,
        productionElementType: getSemanticElementLabel({
          structureKind: resolution.structureKind,
          structureName: resolution.structureName,
          selectedComponentName: resolution.selectedComponentName
        }),
        classifiedType:
          linkedClassification?.primaryType ?? humanizeSemanticKind(resolution.structureKind),
        ...(resolution.selectedComponentId
          ? { suggestedComponentId: resolution.selectedComponentId }
          : {}),
        ...(resolution.selectedComponentName
          ? { suggestedComponentName: resolution.selectedComponentName }
          : {}),
        ...(resolution.selectedComponentSetName
          ? { suggestedComponentSetName: resolution.selectedComponentSetName }
          : {}),
        matchType,
        confidence: resolution.confidence,
        confidenceLabel: resolution.confidenceLabel,
        reviewRequired,
        matchStatus: resolution.status,
        ...(reasoningSummary ? { reasoningSummary } : {}),
        matchedProperties: Array.from(
          new Set(
            [
              ...resolution.selectedVariantSummary,
              ...resolution.componentPropertySummary,
              ...resolution.textAssignmentSummary,
              ...(linkedRawMatch?.bestCandidate?.candidate.supportedProperties ?? [])
            ]
              .map((item) => sanitizeSafeLabel(item))
              .filter((item): item is string => Boolean(item))
          )
        ).slice(0, MAX_MATCH_PROPERTY_ITEMS),
        mismatchedProperties,
        alternativeComponents: Array.from(
          new Set(
            [
              ...resolution.alternativeComponents,
              ...(linkedRawMatch?.alternativeCandidates.map((item) =>
                toTitleCase(item.candidate.figmaComponentId)
              ) ?? [])
            ]
              .map((item) => sanitizeSafeLabel(item))
              .filter((item): item is string => Boolean(item))
          )
        ).slice(0, MAX_ALTERNATIVE_COMPONENTS),
        recommendedAction:
          resolution.status === "RESOLVED"
            ? `Use ${resolution.selectedComponentName ?? "the recommended component"}.`
            : usesStructuralFrameFallback(resolution)
              ? "Create this area as an editable layout frame."
              : resolution.unresolvedSuggestedAction ?? "Review this semantic element.",
        ...(linkedGap ? { designSystemGapId: linkedGap.id } : {}),
        sourceOrder: linkedCapturedElement?.sourceOrder ?? resolution.sourceOrder ?? index + 1
      };
    });

  const deduped = new Map<string, ComponentMatchResultSnapshot>();

  for (const item of mapped) {
    const existing = deduped.get(item.capturedElementId);

    if (!existing) {
      deduped.set(item.capturedElementId, item);
      continue;
    }

    const currentScore =
      (item.reviewRequired ? 4 : 0) +
      (item.designSystemGapId ? 3 : 0) +
      (item.matchType === "NO_MATCH" ? 2 : 0) +
      item.confidence;
    const existingScore =
      (existing.reviewRequired ? 4 : 0) +
      (existing.designSystemGapId ? 3 : 0) +
      (existing.matchType === "NO_MATCH" ? 2 : 0) +
      (existing.confidence ?? 0);

    if (currentScore > existingScore) {
      deduped.set(item.capturedElementId, item);
    }
  }

  return Array.from(deduped.values()).sort(
    (left, right) => left.sourceOrder - right.sourceOrder
  );
};

const projectSemanticReviewQueueItems = (input: {
  componentResolutionResults: ComponentResolutionResultSnapshot[];
  componentMatchResults: ComponentMatchResultSnapshot[];
  capturedElements: CapturedUiElementSnapshot[];
  classifiedElements: ClassifiedUiElementSnapshot[];
  destinationReadinessResults: DestinationReadinessResultSnapshot[] | undefined;
  designSystemMatchReadiness: DesignSystemMatchReadinessSnapshot | undefined;
  rawMatch:
    | Pick<ComponentMatch, "reviewItems" | "elementMatches" | "designSystemGaps">
    | undefined;
}): ReviewQueueItemSnapshot[] => {
  const componentMatchById = new Map(
    input.componentMatchResults.map((item) => [item.id, item] as const)
  );
  const componentMatchByCapturedId = new Map(
    input.componentMatchResults.map((item) => [item.capturedElementId, item] as const)
  );
  const destinationByResolutionId = new Map(
    (input.destinationReadinessResults ?? []).map((item) => [item.resolutionId, item] as const)
  );
  const grouped = new Map<string, ReviewQueueItemSnapshot>();
  const firstCapturedElementId = input.capturedElements[0]?.id ?? "";
  const firstClassificationId = input.classifiedElements[0]?.id ?? "";

  if (input.designSystemMatchReadiness && input.designSystemMatchReadiness.eligibleComponents === 0) {
    const blocker = input.designSystemMatchReadiness.blockers[0];
    grouped.set("design-system-blocker", {
      id: "semantic_review_design_system_blocker",
      capturedElementId: firstCapturedElementId,
      classificationId: firstClassificationId,
      productionElementType: "Design System matching",
      classifiedType: "Design System blocker",
      reviewType: "Design System blocker",
      priority: "High",
      severity: "High",
      blocking: true,
      status: "PENDING",
      statusLabel: "Pending human review",
      reasonSummary:
        blocker?.message ??
        "No eligible published Design System components are currently available for matching.",
      impactSummary:
        "Wyndrom can continue with editable layout frames where safe, but reusable component matching is blocked.",
      evidenceSummary: [],
      candidateComponents: [],
      recommendedAction:
        "Review Design System setup or continue with editable layout frames where safe.",
      decisionOptions: ["Review Design System setup", "Continue with editable layout frames"],
      sourceOrder: 0
    });
  }

  for (const resolution of input.componentResolutionResults) {
    if (resolution.status === "NOT_APPLICABLE") {
      continue;
    }

    const linkedCapturedElementId = getLinkedCapturedElementId({
      sourceCapturedNodeIds: resolution.sourceCapturedNodeIds,
      capturedElements: input.capturedElements,
      sourceOrder: resolution.sourceOrder
    });
    const linkedCapturedElement = input.capturedElements.find(
      (element) => element.id === linkedCapturedElementId
    );
    const classificationId = getLinkedClassificationId({
      linkedCapturedElementId,
      classifiedElements: input.classifiedElements,
      sourceOrder: resolution.sourceOrder,
      ...(linkedCapturedElement ? { linkedCapturedElement } : {}),
      ...(linkedCapturedElement?.semanticRole
        ? { preferredSemanticRole: linkedCapturedElement.semanticRole }
        : {})
    });
    const destination = destinationByResolutionId.get(resolution.id);
    const componentMatch =
      componentMatchByCapturedId.get(linkedCapturedElementId) ??
      input.componentMatchResults.find(
        (item) =>
          item.classificationId === classificationId &&
          item.sourceOrder === resolution.sourceOrder
      );
    const linkedGap = componentMatch?.designSystemGapId
      ? input.rawMatch?.designSystemGaps.find(
          (gap) => gap.id === componentMatch.designSystemGapId
        )
      : undefined;
    const systemicDesignSystemIssue =
      Boolean(input.designSystemMatchReadiness) &&
      (input.designSystemMatchReadiness?.eligibleComponents ?? 0) === 0;
    const requiresDecision =
      isHardDestinationBlocker(destination) ||
      resolution.status === "REVIEW_REQUIRED" ||
      (resolution.status === "UNRESOLVED" &&
        ((isInteractiveSemanticKind(resolution.structureKind) &&
          !usesStructuralFrameFallback(resolution)) ||
          (resolution.structureKind === "FIELD_GROUP" &&
            Boolean(componentMatch?.suggestedComponentName ?? resolution.selectedComponentName))));

    if (!requiresDecision) {
      continue;
    }

    const reviewType = getSemanticReviewType({
      resolution,
      destination,
      systemicDesignSystemIssue
    });
    const priority = getSemanticReviewPriority({
      resolution,
      destination,
      systemicDesignSystemIssue
    });
    const severity = getSemanticReviewSeverity({
      reviewType,
      resolution,
      destination,
      systemicDesignSystemIssue
    });
    const effectivePriority =
      linkedGap?.type === "MISSING_COMPONENT" ? "High" : priority;
    const effectiveSeverity =
      linkedGap?.type === "MISSING_COMPONENT" ? "High" : severity;
    const selectedComponentName =
      componentMatch?.suggestedComponentName ?? resolution.selectedComponentName;
    const evidenceSummary = Array.from(
      new Set(
        [
          ...resolution.evidenceSummary,
          ...resolution.warningSummary,
          ...resolution.contradictionSummary,
          ...(destination?.blockingReasons ?? []),
          ...(destination?.warnings ?? [])
        ]
          .map((item) => sanitizeSafeLabel(item, MAX_REASONING_SUMMARY_LENGTH))
          .filter((item): item is string => Boolean(item))
      )
    ).slice(0, MAX_REVIEW_EVIDENCE_ITEMS);
    const candidateComponents = Array.from(
      new Set(
        [
          ...(selectedComponentName ? [selectedComponentName] : []),
          ...resolution.alternativeComponents
        ]
          .map((item) => sanitizeSafeLabel(item))
          .filter((item): item is string => Boolean(item))
      )
    ).slice(0, MAX_REVIEW_CANDIDATE_COMPONENTS);
    const rawReview = input.rawMatch && componentMatch
      ? input.rawMatch.reviewItems.find(
          (item) =>
            item.reviewId === componentMatch.id ||
            item.productionElementIds.some((elementId) =>
              resolution.sourceCapturedNodeIds.includes(elementId)
            )
        )
      : undefined;
    const dedupeKey = [
      reviewType,
      resolution.structureKind,
      selectedComponentName ?? "no-component",
      destination?.destinationStatus ?? "no-destination-status",
      resolution.unresolvedReason ?? "no-unresolved-reason"
    ].join("|");

    if (grouped.has(dedupeKey)) {
      continue;
    }

    grouped.set(dedupeKey, {
      id: rawReview?.reviewId ?? `semantic_review_${resolution.id}`,
      capturedElementId: linkedCapturedElementId,
      classificationId,
      ...(componentMatch && componentMatchById.has(componentMatch.id)
        ? { componentMatchId: componentMatch.id }
        : {}),
      ...(componentMatch?.designSystemGapId
        ? { designSystemGapId: componentMatch.designSystemGapId }
        : {}),
      productionElementType: getSemanticElementLabel({
        structureKind: resolution.structureKind,
        structureName: resolution.structureName,
        selectedComponentName
      }),
      classifiedType: humanizeSemanticKind(resolution.structureKind),
      ...(linkedCapturedElement?.textPreview
        ? { textPreview: linkedCapturedElement.textPreview }
        : {}),
      ...(selectedComponentName ? { suggestedComponentName: selectedComponentName } : {}),
      reviewType,
      priority: effectivePriority,
      severity: effectiveSeverity,
      blocking:
        systemicDesignSystemIssue ||
        isHardDestinationBlocker(destination) ||
        effectivePriority === "High",
      status: "PENDING",
      statusLabel: "Pending human review",
      reasonSummary: (() => {
        if (resolution.status === "REVIEW_REQUIRED" && selectedComponentName) {
          return `The ${getSemanticElementLabel({
            structureKind: resolution.structureKind,
            structureName: resolution.structureName,
            selectedComponentName
          }).toLowerCase()} recommendation needs human confirmation.`;
        }

        return (
          sanitizeSafeLabel(
            destination?.blockingReasons[0] ??
              destination?.warnings[0] ??
              resolution.unresolvedReason ??
              resolution.warningSummary[0] ??
              resolution.evidenceSummary[0],
            MAX_REASONING_SUMMARY_LENGTH
          ) ?? "Semantic review is required for this interface element."
        );
      })(),
      impactSummary:
        isInteractiveSemanticKind(resolution.structureKind)
          ? "This decision affects an interactive control in the generated design."
          : "This decision affects the semantic grouping used for generation.",
      evidenceSummary,
      candidateComponents,
      ...(selectedComponentName ? { recommendedComponentName: selectedComponentName } : {}),
      recommendedAction: getSemanticReviewRecommendedAction({
        resolution,
        destination,
        systemicDesignSystemIssue,
        selectedComponentName
      }),
      decisionOptions: getSemanticReviewDecisionOptions({
        resolution,
        destination,
        selectedComponentName,
        systemicDesignSystemIssue
      }),
      sourceOrder: linkedCapturedElement?.sourceOrder ?? resolution.sourceOrder
    });
  }

  return Array.from(grouped.values()).sort((left, right) => left.sourceOrder - right.sourceOrder);
};

const projectSemanticDesignSystemGapItems = (input: {
  rawMatch: Pick<ComponentMatch, "designSystemGaps" | "elementMatches"> | undefined;
  componentMatchResults: ComponentMatchResultSnapshot[];
  reviewQueueItems: ReviewQueueItemSnapshot[];
  capturedElements: CapturedUiElementSnapshot[];
  classifiedElements: ClassifiedUiElementSnapshot[];
}): DesignSystemGapItemSnapshot[] | undefined => {
  if (!input.rawMatch) {
    return undefined;
  }

  const capturedElementById = new Map(
    input.capturedElements.map((element) => [element.id, element] as const)
  );
  const classificationById = new Map(
    input.classifiedElements.map((classification) => [classification.id, classification] as const)
  );

  return input.rawMatch.designSystemGaps.map((gap, index) => {
    const linkedRawMatch = input.rawMatch?.elementMatches.find((item) =>
      gap.productionElementIds.includes(item.productionElementId)
    );
    const adaptationRecommendation = linkedRawMatch?.adaptationRecommendations[0];
    const linkedComponentMatch =
      input.componentMatchResults.find((item) => item.id === linkedRawMatch?.id) ??
      input.componentMatchResults.find((item) =>
        linkedRawMatch?.sourceElementIds.includes(item.capturedElementId)
      );
    const linkedReviewItem =
      input.reviewQueueItems.find((item) => item.designSystemGapId === gap.id) ??
      (gap.type === "MISSING_COMPONENT"
        ? input.reviewQueueItems.find(
            (item) => item.reviewType === "Recommendation confirmation"
          )
        : undefined);
    const capturedElementId =
      linkedComponentMatch?.capturedElementId ??
      linkedRawMatch?.sourceElementIds.find((elementId) => capturedElementById.has(elementId)) ??
      input.capturedElements[0]?.id ??
      "";
    const classificationId =
      linkedComponentMatch?.classificationId ??
      input.classifiedElements.find(
        (item) => item.id === linkedRawMatch?.classificationElementId
      )?.id ??
      input.classifiedElements[0]?.id ??
      "";
    const linkedClassification = classificationById.get(classificationId);
    const candidateComponentName = sanitizeSafeLabel(
      linkedReviewItem?.recommendedComponentName ??
        linkedComponentMatch?.suggestedComponentName ??
        (gap.relatedFigmaComponentIds[0]
          ? toTitleCase(gap.relatedFigmaComponentIds[0])
          : undefined)
    );
    const evidenceSummary = Array.from(
      new Set(
        gap.evidence
          .map((entry) => sanitizeSafeLabel(entry.detail, MAX_REASONING_SUMMARY_LENGTH))
          .filter((value): value is string => Boolean(value))
      )
    ).slice(0, MAX_REVIEW_EVIDENCE_ITEMS);
    const affectedProperties = Array.from(
      new Set(
        [
          ...(adaptationRecommendation?.requiredProperties ?? []),
          ...(linkedComponentMatch?.matchedProperties ?? []),
          ...(linkedComponentMatch?.mismatchedProperties ?? [])
        ]
          .map((value) => sanitizeSafeLabel(value))
          .filter((value): value is string => Boolean(value))
      )
    ).slice(0, MAX_MATCH_PROPERTY_ITEMS);
    const gapType = getDesignSystemGapTypeLabel(gap.type);
    const severity = toTitleCase(gap.severity) as DesignSystemGapItemSnapshot["severity"];

    return {
      id: gap.id,
      capturedElementId,
      classificationId,
      componentMatchId: linkedComponentMatch?.id ?? `semantic_gap_match_${index + 1}`,
      ...(linkedReviewItem ? { reviewItemId: linkedReviewItem.id } : {}),
      gapType,
      title: getDesignSystemGapTitle({
        gapType,
        classifiedType:
          linkedComponentMatch?.productionElementType ??
          linkedClassification?.primaryType ??
          "semantic element",
        ...(candidateComponentName ? { candidateComponentName } : {})
      }),
      description:
        sanitizeSafeLabel(gap.description, MAX_REASONING_SUMMARY_LENGTH) ??
        "A reusable Design System component decision is still required.",
      severity,
      priority:
        linkedReviewItem?.priority ??
        (gapType === "Missing component"
          ? "High"
          : undefined) ??
        (adaptationRecommendation?.priority
          ? (toTitleCase(adaptationRecommendation.priority) as DesignSystemGapItemSnapshot["priority"])
          : severity === "High"
            ? "High"
            : "Medium"),
      gapStatus: "Open",
      recommendedAction:
        linkedReviewItem?.recommendedAction ??
        "Review this gap and choose a reusable component or safe fallback.",
      ...(candidateComponentName ? { candidateComponentName } : {}),
      ...(affectedProperties.some((item) => item.toLowerCase().includes("state"))
        ? { candidateVariantName: "State variant" }
        : {}),
      ...(adaptationRecommendation?.type === "COMPOSE_FROM_EXISTING_COMPONENTS"
        ? { compositionSuggestion: "Compose existing components" }
        : {}),
      legacyPattern: false,
      impactSummary:
        linkedReviewItem?.impactSummary ??
        "This affects component reuse in the generated design.",
      evidenceSummary,
      affectedProperties,
      sourceOrder:
        capturedElementById.get(capturedElementId)?.sourceOrder ??
        linkedComponentMatch?.sourceOrder ??
        index + 1
    };
  });
};

const projectDestinationReadinessSummary = (
  artifact: DestinationReadinessArtifact
): DestinationReadinessSummarySnapshot => ({
  overallStatus: artifact.summary.overallStatus,
  ...(artifact.destination.fileName
    ? { destinationFileName: sanitizeSafeLabel(artifact.destination.fileName, 120) ?? artifact.destination.fileName }
    : {}),
  normalizedUrl: artifact.destination.normalizedUrl,
  readAccess: artifact.destination.accessStatus,
  writeReadiness: artifact.destination.writeReadiness,
  sameAsDesignSystem: artifact.destination.sameAsDesignSystem,
  sourceLibraryStatus: artifact.sourceLibrary.publicationStatus,
  destinationLibraryAvailability: artifact.libraryAvailability.status,
  destinationLibraryVerified: artifact.libraryAvailability.verified,
  destinationLibraryExplanation:
    sanitizeSafeLabel(artifact.libraryAvailability.explanation, 220) ??
    artifact.libraryAvailability.explanation,
  readyComponents: artifact.summary.readyComponents,
  readyWithUnverifiedLibraryAccess:
    artifact.summary.readyWithUnverifiedLibraryAccess,
  blockedLocalOnly: artifact.summary.blockedLocalOnly,
  blockedMissingComponentKey: artifact.summary.blockedMissingComponentKey,
  blockedLibraryUnavailable: artifact.summary.blockedLibraryUnavailable,
  reviewRequired: artifact.summary.reviewRequired,
  unresolved: artifact.summary.unresolved,
  notApplicable: artifact.summary.notApplicable,
  readableDestination: artifact.summary.readableDestination,
  crossFilePotential: artifact.summary.crossFilePotential,
  truncated: artifact.summary.truncated,
  diagnostics: artifact.diagnostics.map((diagnostic) => ({
    code: diagnostic.code,
    severity: diagnostic.severity,
    stage: diagnostic.stage,
    message: sanitizeSafeLabel(diagnostic.message, 220) ?? diagnostic.message,
    retryable: diagnostic.retryable
  }))
});

const projectDestinationReadinessResults = (
  artifact: DestinationReadinessArtifact,
  pageStructure?: PageStructureArtifact
): DestinationReadinessResultSnapshot[] => {
  const structureNames = new Map<string, string>(
    pageStructure?.flatNodes.map((node) => [node.id, node.name] as const) ?? []
  );

  return artifact.componentEligibility.map((item, index) => ({
    resolutionId: item.resolutionId,
    structureNodeId: item.structureNodeId,
    structureName:
      sanitizeSafeLabel(structureNames.get(item.structureNodeId) ?? item.structureNodeId, 100) ??
      structureNames.get(item.structureNodeId) ??
      item.structureNodeId,
    ...(item.componentName
      ? {
          componentName:
            sanitizeSafeLabel(item.componentName, 100) ?? item.componentName
        }
      : {}),
    ...(item.componentSetName
      ? {
          componentSetName:
            sanitizeSafeLabel(item.componentSetName, 100) ?? item.componentSetName
        }
      : {}),
    ...(item.componentKey
      ? { componentKey: sanitizeSafeLabel(item.componentKey, 120) ?? item.componentKey }
      : {}),
    ...(item.componentSetKey
      ? {
          componentSetKey:
            sanitizeSafeLabel(item.componentSetKey, 120) ?? item.componentSetKey
        }
      : {}),
    componentKeyAvailable: item.componentKeyAvailable,
    publicationStatus: item.publicationStatus,
    phase4CrossFileEligible: item.phase4CrossFileEligible,
    destinationAvailability: item.destinationAvailability,
    generationEligibility: item.generationEligibility,
    destinationStatus: item.destinationStatus,
    blockingReasons: item.blockingReasons.slice(0, 4),
    warnings: item.warnings.slice(0, 4),
    searchableText: [
      structureNames.get(item.structureNodeId) ?? "",
      item.componentName ?? "",
      item.componentSetName ?? "",
      item.destinationStatus
    ]
      .join(" ")
      .trim()
      .toLowerCase(),
    sourceOrder: index + 1
  }));
};

const projectReconstructionManifestSummary = (
  artifact: ReconstructionManifestArtifact
): ReconstructionManifestSummarySnapshot => ({
  status: artifact.summary.status,
  plannerVersion: artifact.plannerVersion,
  destinationReadiness: artifact.destinationPlan.destinationReadiness,
  generationAllowed: artifact.destinationPlan.generationAllowed,
  proposedPageName:
    sanitizeSafeLabel(artifact.destinationPlan.proposedPageName, 120) ??
    artifact.destinationPlan.proposedPageName,
  proposedSectionName:
    sanitizeSafeLabel(artifact.destinationPlan.proposedSectionName, 120) ??
    artifact.destinationPlan.proposedSectionName,
  proposedRootFrameName:
    sanitizeSafeLabel(artifact.destinationPlan.proposedRootFrameName, 120) ??
    artifact.destinationPlan.proposedRootFrameName,
  totalManifestNodes: artifact.summary.totalManifestNodes,
  totalOperations: artifact.summary.totalOperations,
  linkedComponentInstances: artifact.summary.linkedComponentInstances,
  primitiveNodes: artifact.summary.primitiveNodes,
  standaloneTextNodes: artifact.summary.standaloneTextNodes,
  imageNodes: artifact.summary.imageNodes,
  unresolvedPlaceholders: artifact.summary.unresolvedPlaceholders,
  reviewRequiredNodes: artifact.summary.reviewRequiredNodes,
  blockingNodes: artifact.summary.blockingNodes,
  uniqueComponentKeys: artifact.summary.uniqueComponentKeys,
  truncated: artifact.summary.truncated,
  warnings: artifact.diagnostics
    .filter((diagnostic) => diagnostic.severity !== "INFO")
    .map((diagnostic) => ({
      code: diagnostic.code,
      severity: diagnostic.severity,
      stage: diagnostic.stage,
      message: sanitizeSafeLabel(diagnostic.message, 220) ?? diagnostic.message,
      retryable: diagnostic.retryable
    }))
});

const projectReconstructionManifestNodes = (
  artifact: ReconstructionManifestArtifact
): ReconstructionManifestNodeSnapshot[] =>
  artifact.flatNodes.map((node, index) => {
    const componentName =
      sanitizeSafeLabel(node.component?.componentName, 100) ??
      node.component?.componentName;
    const searchableText = [
      node.id,
      node.name,
      node.kind,
      node.creationStrategy,
      componentName,
      node.component?.componentSetName,
      node.fallback?.decision,
      ...node.sourceStructureNodeIds,
      ...node.sourceResolutionIds,
      ...(node.warnings ?? [])
    ]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ")
      .toLowerCase()
      .slice(0, 320);

    return {
      id: node.id,
      parentId: node.parentId ?? null,
      kind: node.kind,
      name: sanitizeSafeLabel(node.name, 100) ?? node.name,
      creationStrategy: node.creationStrategy,
      ...(componentName ? { componentName } : {}),
      ...(node.component?.componentKey
        ? {
            componentKey:
              sanitizeSafeLabel(node.component.componentKey, 120) ??
              node.component.componentKey
          }
        : {}),
      sourceStructureNodeIds: node.sourceStructureNodeIds.slice(0, 12),
      sourceResolutionIds: node.sourceResolutionIds.slice(0, 12),
      childCount: node.childIds.length,
      warningCount: node.warnings.length,
      blocking:
        node.creationStrategy === "BLOCKED" ||
        node.fallback?.decision === "BLOCKING",
      ...(node.fallback?.decision ? { fallbackDecision: node.fallback.decision } : {}),
      geometry: {
        width: Math.round(node.geometry.width),
        height: Math.round(node.geometry.height)
      },
      searchableText,
      sourceOrder: index + 1
    };
  });

const projectGeneratedDesignSummary = (
  artifact: FigmaDesignGenerationArtifact
): GeneratedDesignSummarySnapshot => ({
  status: artifact.status,
  generatorVersion: artifact.generatorVersion,
  generatedAt: artifact.generatedAt,
  ...(artifact.destination.pageName
    ? { generatedPageName: artifact.destination.pageName }
    : {}),
  ...(artifact.destination.sectionName
    ? { generatedSectionName: artifact.destination.sectionName }
    : {}),
  ...(artifact.destination.rootFrameName
    ? { generatedRootFrameName: artifact.destination.rootFrameName }
    : {}),
  ...(artifact.destination.resultUrl
    ? { resultUrl: artifact.destination.resultUrl }
    : {}),
  dryRun: artifact.summary.dryRun,
  totalOperations: artifact.summary.totalOperations,
  completedOperations: artifact.summary.completedOperations,
  failedOperations: artifact.summary.failedOperations,
  skippedOperations: artifact.summary.skippedOperations,
  createdNodeCount: artifact.summary.createdNodeCount,
  linkedInstanceCount: artifact.summary.linkedInstanceCount,
  placeholderCount: artifact.summary.placeholderCount,
  diagnostics: artifact.diagnostics.map((diagnostic) => ({
    code: diagnostic.code,
    severity: diagnostic.severity,
    stage: diagnostic.stage,
    message: sanitizeSafeLabel(diagnostic.message, 220) ?? diagnostic.message,
    retryable: diagnostic.retryable
  }))
});

const projectGeneratedDesignOperations = (
  artifact: FigmaDesignGenerationArtifact
): GeneratedDesignOperationSnapshot[] =>
  artifact.operationResults.map((operation, index) => ({
    id: operation.id,
    operationId: operation.operationId,
    operationKind: operation.operationKind,
    ...(operation.manifestNodeId ? { manifestNodeId: operation.manifestNodeId } : {}),
    status: operation.status,
    ...(operation.createdNodeId ? { createdNodeId: operation.createdNodeId } : {}),
    ...(typeof operation.linkedComponentKeyVerified === "boolean"
      ? { linkedComponentKeyVerified: operation.linkedComponentKeyVerified }
      : {}),
    warnings: operation.warnings.slice(0, 4),
    diagnostics: operation.diagnostics.map((diagnostic) => diagnostic.code).slice(0, 4),
    sourceOrder: index + 1
  }));

const projectGenerationJobSnapshot = (
  state: FigmaGenerationClientState
): GenerationJobSnapshot => ({
  jobId: state.jobId,
  runId: state.runId,
  revision: state.revision,
  status: state.status,
  createdAt: state.createdAt,
  expiresAt: state.expiresAt,
  bridgeOrigin: state.bridgeOrigin,
  ...(state.pairingCode ? { pairingCode: state.pairingCode } : {}),
  pairingExpiresAt: state.pairingExpiresAt,
  connectedToPlugin: state.connectedToPlugin,
  ...(state.destinationFileName
    ? { destinationFileName: state.destinationFileName }
    : {}),
  ...(state.destinationFileUrl ? { destinationFileUrl: state.destinationFileUrl } : {}),
  ...(state.progress
    ? {
        progress: {
          sequence: state.progress.sequence,
          stage: state.progress.stage,
          completedOperations: state.progress.completedOperations,
          totalOperations: state.progress.totalOperations,
          createdNodes: state.progress.createdNodes,
          warningCount: state.progress.warningCount,
          errorCount: state.progress.errorCount,
          message: state.progress.message,
          timestamp: state.progress.timestamp,
          pluginConnected: state.progress.pluginConnected
        }
      }
    : {}),
  diagnostics: state.diagnostics.map((diagnostic) => ({
    code: diagnostic.code,
    severity: diagnostic.severity,
    stage: diagnostic.stage,
    message: sanitizeSafeLabel(diagnostic.message, 220) ?? diagnostic.message,
    retryable: diagnostic.retryable
  }))
});

export const mergeGeneratedDesignIntoSnapshot = (
  snapshot: DashboardSnapshot,
  artifact: FigmaDesignGenerationArtifact
): DashboardSnapshot => ({
  ...snapshot,
  generatedDesignSummary: projectGeneratedDesignSummary(artifact),
  generatedDesignOperationResults: projectGeneratedDesignOperations(artifact)
});

const runAnalysisWorkspace = async (input: {
  mode: "fixture" | "real";
  realInput?: RealAnalysisInput;
}) => {
  const [{ createFixtureAnalysisRunRequest, createFixtureAnalysisWorkspace, createRealAnalysisRunRequest, createRealAnalysisWorkspace }, { parseConfig }] =
    await Promise.all([
      import("../../../../dist/packages/analysis-workspace/src/index.js"),
      import("../../../../dist/packages/shared-types/src/index.js")
    ]);

  const config =
    input.mode === "fixture"
      ? parseConfig(createConfig())
      : parseConfig(getResolvedConfigEnv(input.realInput?.productionUrl ?? ""));
  const workspace =
    input.mode === "fixture"
      ? createFixtureAnalysisWorkspace(config)
      : createRealAnalysisWorkspace(config);
  const request =
    input.mode === "fixture"
      ? createFixtureAnalysisRunRequest(config)
      : createRealAnalysisRunRequest(config, {
          ...input.realInput!,
          sourceBinding: input.realInput!.sourceBinding,
          ...(input.realInput?.destinationLink && input.realInput.destinationFileKey
            ? {
                destinationFigma: {
                  normalizedUrl: input.realInput.destinationLink,
                  fileKey: input.realInput.destinationFileKey,
                  ...(input.realInput.sourceBinding.destination?.fileName
                    ? {
                        fileLabel: input.realInput.sourceBinding.destination.fileName
                      }
                    : {})
                }
              }
            : {})
        });
  const created = await workspace.createRun(request);

  if (!created.ok) {
    throw created.error;
  }

  const analyzed = await workspace.run(created.value.id);

  if (!analyzed.ok) {
    throw analyzed.error;
  }

  return {
    workspace,
    createdRunId: created.value.id,
    analyzed
  };
};

const projectReviewQueueItems = (
  match: Pick<ComponentMatch, "elementMatches" | "designSystemGaps" | "reviewItems">,
  capturedElements: CapturedUiElementSnapshot[],
  classifiedElements: ClassifiedUiElementSnapshot[],
  componentMatchResults: ComponentMatchResultSnapshot[]
): ReviewQueueItemSnapshot[] => {
  const capturedElementById = new Map(
    capturedElements.map((element) => [element.id, element] as const)
  );
  const classificationById = new Map(
    classifiedElements.map((classification) => [classification.id, classification] as const)
  );
  const rawMatchByProductionElementId = new Map(
    match.elementMatches.map((item) => [item.productionElementId, item] as const)
  );

  return match.reviewItems.map((item, index) => {
    const productionElementId = item.productionElementIds[0];
    const linkedRawMatch = productionElementId
      ? rawMatchByProductionElementId.get(productionElementId)
      : undefined;
    const capturedElementId =
      linkedRawMatch?.sourceElementIds.find((elementId) => capturedElementById.has(elementId)) ??
      linkedRawMatch?.sourceElementIds[0] ??
      "";
    const linkedCapturedElement = capturedElementById.get(capturedElementId);
    const classificationId = linkedRawMatch?.classificationElementId ?? "";
    const linkedClassification = classificationById.get(classificationId);
    const linkedComponentMatch = linkedRawMatch
      ? componentMatchResults.find(
          (result) =>
            result.classificationId === linkedRawMatch.classificationElementId &&
            result.capturedElementId === capturedElementId
        )
      : undefined;
    const suggestedComponentName = sanitizeSafeLabel(
      linkedComponentMatch?.suggestedComponentName ??
        (linkedRawMatch?.bestCandidate?.candidate.figmaComponentId
          ? toTitleCase(linkedRawMatch.bestCandidate.candidate.figmaComponentId)
          : undefined)
    );
    const recommendedComponentName = sanitizeSafeLabel(
      item.recommendedMatch ? toTitleCase(item.recommendedMatch) : undefined
    );
    const linkedGap = productionElementId
      ? match.designSystemGaps.find((gap) =>
          gap.productionElementIds.includes(productionElementId)
        )
      : undefined;
    const evidenceSummary = item.evidence
      .map((evidence) => sanitizeSafeLabel(evidence.detail, MAX_REASONING_SUMMARY_LENGTH))
      .filter((value): value is string => Boolean(value))
      .slice(0, MAX_REVIEW_EVIDENCE_ITEMS);
    const candidateComponents = Array.from(
      new Set(
        item.candidateMatches
          .map((candidate) => sanitizeSafeLabel(toTitleCase(candidate)))
          .filter((value): value is string => Boolean(value))
      )
    ).slice(0, MAX_REVIEW_CANDIDATE_COMPONENTS);
    const priority = getReviewPriorityLabel(
      toTitleCase(item.priority) as ReviewQueueItemSnapshot["priority"]
    );
    const reviewType = getReviewTypeLabel({
      reason: item.reason,
      candidateComponents,
      ...(linkedGap?.type ? { linkedGapType: linkedGap.type } : {})
    });
    const severity = getReviewSeverityLabel({
      priority,
      ...(linkedGap?.severity ? { linkedGapSeverity: linkedGap.severity } : {}),
      ...(linkedGap?.type ? { linkedGapType: linkedGap.type } : {})
    });
    const recommendedAction = getReviewRecommendedAction({
      reviewType,
      ...(linkedComponentMatch?.recommendedAction
        ? { linkedComponentMatchAction: linkedComponentMatch.recommendedAction }
        : {}),
      ...(linkedGap?.recommendedAction
        ? { linkedGapAction: linkedGap.recommendedAction }
        : {}),
      ...(suggestedComponentName ? { suggestedComponentName } : {}),
      ...(recommendedComponentName ? { recommendedComponentName } : {})
    });
    const decisionOptions = getReviewDecisionOptions({
      reviewType,
      ...(recommendedComponentName ? { recommendedComponentName } : {}),
      candidateComponents
    });

    return {
      id: item.reviewId,
      capturedElementId,
      classificationId,
      ...(linkedComponentMatch ? { componentMatchId: linkedComponentMatch.id } : {}),
      ...(linkedGap ? { designSystemGapId: linkedGap.id } : {}),
      productionElementType:
        linkedCapturedElement?.elementType ??
        linkedCapturedElement?.tagName ??
        "Unknown",
      classifiedType: linkedClassification?.primaryType ?? "Unknown",
      ...(linkedCapturedElement?.textPreview
        ? { textPreview: linkedCapturedElement.textPreview }
        : {}),
      ...(suggestedComponentName ? { suggestedComponentName } : {}),
      reviewType,
      priority,
      severity,
      blocking: isBlockingReviewItem({
        priority,
        status: item.status
      }),
      status: item.status,
      statusLabel: getReviewStatusLabel(item.status),
      reasonSummary:
        sanitizeSafeLabel(item.reason, MAX_REASONING_SUMMARY_LENGTH) ??
        "Reason not available",
      impactSummary:
        sanitizeSafeLabel(item.impact, MAX_REASONING_SUMMARY_LENGTH) ??
        "Impact not available",
      evidenceSummary,
      candidateComponents,
      ...(recommendedComponentName ? { recommendedComponentName } : {}),
      ...(recommendedAction ? { recommendedAction } : {}),
      decisionOptions,
      sourceOrder: linkedCapturedElement?.sourceOrder ?? index + 1
    };
  });
};

const isPrivateHost = (hostname: string): boolean =>
  hostname === "localhost" ||
  hostname === "127.0.0.1" ||
  hostname === "::1" ||
  hostname.startsWith("10.") ||
  hostname.startsWith("192.168.") ||
  /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname);

const parsePositiveInteger = (
  value: string | null | undefined,
  fallback: number
): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseWaitStrategy = (
  value: string | null | undefined
): "load" | "domcontentloaded" | "networkidle" | undefined => {
  if (
    value === "load" ||
    value === "domcontentloaded" ||
    value === "networkidle"
  ) {
    return value;
  }

  return undefined;
};

const tryParseUrl = (value: string): URL | null => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

const createMaskedFileKeyReference = (fileKey: string): string =>
  fileKey.length <= 8 ? fileKey : `${fileKey.slice(0, 4)}…${fileKey.slice(-4)}`;

const createAnalysisRunId = (seed: string): string =>
  `analysis_${createHash("sha256").update(seed).digest("hex").slice(0, 24)}`;

const resolveDesignSystemReference = (overrides: Partial<RealAnalysisInput>) => {
  const explicitLink = overrides.figmaLink?.trim();
  if (explicitLink) {
    const parsed = parseFigmaDesignLink(explicitLink, "Figma Design System");
    if (parsed.ok) {
      return {
        originalUrl: parsed.value.link,
        fileKey: parsed.value.fileKey,
        ...(parsed.value.fileLabel ? { fileName: parsed.value.fileLabel } : {}),
        source: "USER_SUBMITTED" as const,
        usedDefault: false
      };
    }
  }

  if (overrides.figmaFileKey?.trim()) {
    const validated = validateFigmaFileKey(overrides.figmaFileKey);
    if (validated.ok) {
      return {
        originalUrl: createNormalizedFigmaDesignLink(validated.value),
        fileKey: validated.value,
        source: "USER_SUBMITTED" as const,
        usedDefault: false
      };
    }
  }

  const envFileKey =
    process.env.WYNDROM_TEST_FIGMA_FILE_KEY ??
    process.env.ANALYSIS_FIGMA_FILE_KEY ??
    "";
  const validated = validateFigmaFileKey(envFileKey);
  if (!validated.ok) {
    return null;
  }

  return {
    originalUrl: createNormalizedFigmaDesignLink(validated.value),
    fileKey: validated.value,
    source: "DEVELOPMENT_DEFAULT" as const,
    usedDefault: true
  };
};

const resolveDestinationReference = (overrides: Partial<RealAnalysisInput>) => {
  const explicitLink = overrides.destinationLink?.trim();
  if (explicitLink) {
    const parsed = parseFigmaDesignLink(explicitLink, "Destination Figma File");
    if (parsed.ok) {
      return {
        originalUrl: parsed.value.link,
        fileKey: parsed.value.fileKey,
        ...(parsed.value.fileLabel ? { fileName: parsed.value.fileLabel } : {}),
        source: "USER_SUBMITTED" as const,
        usedDefault: false
      };
    }
  }

  if (overrides.destinationFileKey?.trim()) {
    const validated = validateFigmaFileKey(overrides.destinationFileKey);
    if (validated.ok) {
      return {
        originalUrl: createNormalizedFigmaDesignLink(validated.value),
        fileKey: validated.value,
        source: "USER_SUBMITTED" as const,
        usedDefault: false
      };
    }
  }

  const envLink =
    process.env.WYNDROM_TEST_DESTINATION_FIGMA_URL ??
    process.env.ANALYSIS_DESTINATION_FIGMA_URL;
  if (!envLink?.trim()) {
    return null;
  }

  const parsed = parseFigmaDesignLink(envLink, "Destination Figma File");
  if (!parsed.ok) {
    return null;
  }

  return {
    originalUrl: parsed.value.link,
    fileKey: parsed.value.fileKey,
    ...(parsed.value.fileLabel ? { fileName: parsed.value.fileLabel } : {}),
    source: "DEVELOPMENT_DEFAULT" as const,
    usedDefault: true
  };
};

const resolveRealAnalysisInput = (
  overrides: Partial<RealAnalysisInput> = {}
): RealAnalysisInput => {
  const designSystemReference = resolveDesignSystemReference(overrides);
  const destinationReference = resolveDestinationReference(overrides);
  const productionUrl =
    overrides.productionUrl ??
    process.env.WYNDROM_TEST_PRODUCTION_URL ??
    process.env.ANALYSIS_PRODUCTION_URL ??
    "";
  const authenticationReferenceId =
    overrides.authenticationReferenceId ??
    process.env.WYNDROM_TEST_AUTH_REFERENCE_ID ??
    process.env.ANALYSIS_AUTH_REFERENCE_ID;
  const captureWaitStrategy =
    overrides.captureWaitStrategy ??
    parseWaitStrategy(process.env.WYNDROM_TEST_CAPTURE_WAIT_STRATEGY) ??
    DEFAULT_REAL_CAPTURE_CONFIGURATION.waitStrategy;
  const captureTimeoutMs =
    overrides.captureTimeoutMs ??
    parsePositiveInteger(
      process.env.WYNDROM_TEST_CAPTURE_TIMEOUT_MS,
      DEFAULT_REAL_CAPTURE_CONFIGURATION.timeoutMs
    );
  const captureFixedDelayMs =
    overrides.captureFixedDelayMs ??
    parsePositiveInteger(
      process.env.WYNDROM_TEST_CAPTURE_FIXED_DELAY_MS,
      DEFAULT_REAL_CAPTURE_CONFIGURATION.fixedDelayMs
    );
  const captureReadySelector =
    overrides.captureReadySelector ??
    process.env.WYNDROM_TEST_CAPTURE_READY_SELECTOR?.trim() ??
    undefined;
  const runId =
    overrides.sourceBinding?.runId ??
    createAnalysisRunId(
      JSON.stringify({
        productionUrl,
        figmaLink:
          overrides.figmaLink ??
          designSystemReference?.originalUrl ??
          overrides.figmaFileKey ??
          "",
        destinationLink:
          overrides.destinationLink ??
          destinationReference?.originalUrl ??
          overrides.destinationFileKey ??
          ""
      })
    );
  const sourceOrigin =
    overrides.sourceBinding?.source ??
    designSystemReference?.source ??
    "DEVELOPMENT_DEFAULT";
  const sourceDefaultUsed =
    sourceOrigin === "DEVELOPMENT_DEFAULT" ||
    Boolean(destinationReference?.usedDefault);
  const figmaLink =
    overrides.figmaLink ??
    overrides.sourceBinding?.designSystem.originalUrl ??
    designSystemReference?.originalUrl ??
    "";
  const figmaFileKey =
    overrides.figmaFileKey ??
    overrides.sourceBinding?.designSystem.fileKey ??
    designSystemReference?.fileKey ??
    "";
  const destinationLink =
    overrides.destinationLink ??
    overrides.sourceBinding?.destination?.originalUrl ??
    destinationReference?.originalUrl ??
    undefined;
  const destinationFileKey =
    overrides.destinationFileKey ??
    overrides.sourceBinding?.destination?.fileKey ??
    destinationReference?.fileKey ??
    undefined;
  const sourceBinding =
    overrides.sourceBinding ??
    ({
      version: "1" as const,
      runId,
      productionUrl,
      designSystem: {
        originalUrl: figmaLink,
        fileKey: figmaFileKey,
        ...(designSystemReference && "fileName" in designSystemReference && designSystemReference.fileName
          ? { fileName: designSystemReference.fileName }
          : {})
      },
      ...(destinationLink && destinationFileKey
        ? {
            destination: {
              originalUrl: destinationLink,
              fileKey: destinationFileKey,
              ...(destinationReference &&
              "fileName" in destinationReference &&
              destinationReference.fileName
                ? { fileName: destinationReference.fileName }
                : {})
            }
          }
        : {}),
      source: sourceOrigin
    });

  return {
    projectId:
      overrides.projectId ??
      process.env.WYNDROM_TEST_PROJECT_ID ??
      process.env.ANALYSIS_PROJECT_ID ??
      "",
    productId:
      overrides.productId ??
      process.env.WYNDROM_TEST_PRODUCT_ID ??
      process.env.ANALYSIS_PRODUCT_ID ??
      "",
    productionUrl,
    figmaLink,
    figmaFileKey,
    ...(destinationLink ? { destinationLink } : {}),
    ...(destinationFileKey ? { destinationFileKey } : {}),
    sourceBinding,
    sourceDefaultUsed,
    viewportWidth:
      overrides.viewportWidth ??
      parsePositiveInteger(
        process.env.WYNDROM_TEST_VIEWPORT_WIDTH,
        DEFAULT_REAL_VIEWPORT.width
      ),
    viewportHeight:
      overrides.viewportHeight ??
      parsePositiveInteger(
        process.env.WYNDROM_TEST_VIEWPORT_HEIGHT,
        DEFAULT_REAL_VIEWPORT.height
      ),
    captureWaitStrategy,
    captureTimeoutMs,
    captureFixedDelayMs,
    ...(captureReadySelector ? { captureReadySelector } : {}),
    ...(authenticationReferenceId ? { authenticationReferenceId } : {})
  };
};

const getResolvedConfigEnv = (productionUrl: string) => {
  const hostname = tryParseUrl(productionUrl)?.hostname ?? "";
  return {
    ...createConfig(),
    ANALYSIS_ALLOW_REAL_MODE:
      process.env.ANALYSIS_ALLOW_REAL_MODE ?? "true",
    CAPTURE_ALLOW_PRIVATE_NETWORKS:
      process.env.CAPTURE_ALLOW_PRIVATE_NETWORKS ??
      (isPrivateHost(hostname) ? "true" : "false")
  };
};

type FigmaSourceAccessCheckInput =
  | {
      ok: true;
      httpStatus: number;
    }
  | {
      ok: false;
      code: string;
      message: string;
      retryable: boolean;
      httpStatus?: number | undefined;
      category?: string | undefined;
    };

function createFigmaSourceAccessCheck(
  input: FigmaSourceAccessCheckInput
): PreflightCheck {
  if (input.ok) {
    return {
      name: "Figma source access",
      status: "pass",
      detail: `The configured Figma source is reachable with the current credential (HTTP ${input.httpStatus}).`
    };
  }

  const parts = [];

  if (typeof input.httpStatus === "number") {
    parts.push(`HTTP ${input.httpStatus}`);
  }

  if (input.category) {
    parts.push(`category: ${input.category}`);
  }

  parts.push(`retryable: ${input.retryable ? "yes" : "no"}`);

  return {
    name: "Figma source access",
    status: "fail",
    detail: `${input.message} (${parts.join(", ")})`
  };
}

export const validateFigmaSourceAccess = async (input: {
  apiBaseUrl: string;
  fileKey: string;
  accessToken: string;
}): Promise<PreflightCheck> => {
  const [{ HttpFigmaApiClient }] = await Promise.all([
    import("../../../../dist/packages/figma-catalog/src/index.js")
  ]);

  const client = new HttpFigmaApiClient({
    apiBaseUrl: input.apiBaseUrl,
    accessToken: input.accessToken,
    requestTimeoutMs: 5_000,
    maxRetries: 0
  });
  const result = await client.validateFileAccess(input.fileKey);

  if (result.ok) {
    return createFigmaSourceAccessCheck({
      ok: true,
      httpStatus: result.value.httpStatus
    });
  }

  const httpStatus =
    typeof result.error.details?.httpStatus === "number"
      ? result.error.details.httpStatus
      : undefined;
  const category =
    typeof result.error.details?.category === "string"
      ? result.error.details.category
      : undefined;

  return createFigmaSourceAccessCheck({
    ok: false,
    code: result.error.code,
    message: result.error.message,
    retryable: result.error.retryable,
    ...(typeof httpStatus === "number" ? { httpStatus } : {}),
    ...(typeof category === "string" ? { category } : {})
  });
};

const projectDesignSystemSnapshot = (
  artifact: DesignSystemDiscoveryArtifact
): DesignSystemSnapshot => ({
  source: {
    fileName: artifact.source.fileName,
    normalizedUrl: artifact.source.normalizedUrl,
    ...(artifact.source.version ? { version: artifact.source.version } : {})
  },
  library: {
    status: artifact.library.status,
    crossFileInstanceReady: artifact.library.crossFileInstanceReady,
    explanation: artifact.library.explanation,
    publishedComponents: artifact.library.publishedComponents,
    publishedComponentSets: artifact.library.publishedComponentSets,
    localOnlyComponents: artifact.library.localOnlyComponents
  },
  summary: {
    pages: artifact.summary.pages,
    totalComponents: artifact.summary.totalComponents,
    publishedComponents: artifact.summary.publishedComponents,
    localOnlyComponents: artifact.summary.localOnlyComponents,
    totalComponentSets: artifact.summary.totalComponentSets,
    publishedComponentSets: artifact.summary.publishedComponentSets,
    totalVariantAxes: artifact.summary.totalVariantAxes,
    totalComponentProperties: artifact.summary.totalComponentProperties,
    totalVariables: artifact.summary.totalVariables,
    totalStyles: artifact.summary.totalStyles,
    ...(typeof artifact.summary.indexedComponents === "number"
      ? { indexedComponents: artifact.summary.indexedComponents }
      : {}),
    ...(typeof artifact.summary.rawIndexRecords === "number"
      ? { rawIndexRecords: artifact.summary.rawIndexRecords }
      : {}),
    ...(typeof artifact.summary.normalizedRecords === "number"
      ? { normalizedRecords: artifact.summary.normalizedRecords }
      : {}),
    ...(typeof artifact.summary.partiallyNormalizedRecords === "number"
      ? { partiallyNormalizedRecords: artifact.summary.partiallyNormalizedRecords }
      : {}),
    ...(typeof artifact.summary.demandedSemanticRoles === "number"
      ? { demandedSemanticRoles: artifact.summary.demandedSemanticRoles }
      : {}),
    ...(typeof artifact.summary.prefilteredCandidates === "number"
      ? { prefilteredCandidates: artifact.summary.prefilteredCandidates }
      : {}),
    ...(typeof artifact.summary.hydratedCandidates === "number"
      ? { hydratedCandidates: artifact.summary.hydratedCandidates }
      : {}),
    ...(typeof artifact.summary.eligibleCandidates === "number"
      ? { eligibleCandidates: artifact.summary.eligibleCandidates }
      : {}),
    ...(typeof artifact.summary.componentSetsHydrated === "number"
      ? { componentSetsHydrated: artifact.summary.componentSetsHydrated }
      : {}),
    ...(typeof artifact.summary.skippedUnrelatedComponents === "number"
      ? { skippedUnrelatedComponents: artifact.summary.skippedUnrelatedComponents }
      : {}),
    ...(typeof artifact.summary.malformedRecordsSkipped === "number"
      ? { malformedRecordsSkipped: artifact.summary.malformedRecordsSkipped }
      : {}),
    ...(typeof artifact.summary.normalizationWarnings === "number"
      ? { normalizationWarnings: artifact.summary.normalizationWarnings }
      : {}),
    ...(typeof artifact.summary.publicationEvidenceRetained === "number"
      ? { publicationEvidenceRetained: artifact.summary.publicationEvidenceRetained }
      : {}),
    ...(typeof artifact.summary.hydrationMergeFallbacks === "number"
      ? { hydrationMergeFallbacks: artifact.summary.hydrationMergeFallbacks }
      : {}),
    ...(typeof artifact.summary.hydrationRequests === "number"
      ? { hydrationRequests: artifact.summary.hydrationRequests }
      : {}),
    ...(typeof artifact.summary.largestHydrationBatch === "number"
      ? { largestHydrationBatch: artifact.summary.largestHydrationBatch }
      : {}),
    ...(typeof artifact.summary.largestResponseBytes === "number"
      ? { largestResponseBytes: artifact.summary.largestResponseBytes }
      : {}),
    ...(typeof artifact.summary.sizeGuardTriggers === "number"
      ? { sizeGuardTriggers: artifact.summary.sizeGuardTriggers }
      : {}),
    ...(typeof artifact.summary.candidateBudgetReached === "boolean"
      ? { candidateBudgetReached: artifact.summary.candidateBudgetReached }
      : {}),
    ...(typeof artifact.summary.cacheHits === "number"
      ? { cacheHits: artifact.summary.cacheHits }
      : {}),
    ...(typeof artifact.summary.cacheMisses === "number"
      ? { cacheMisses: artifact.summary.cacheMisses }
      : {}),
    truncated: artifact.summary.truncated
  },
  pages: artifact.pages.map((page) => ({
    id: page.id,
    name: page.name,
    componentCount: page.componentCount,
    componentSetCount: page.componentSetCount,
    includedInDiscovery: page.includedInDiscovery
  })),
  components: artifact.components.map((component) => ({
    id: component.id,
    nodeId: component.nodeId,
    componentKeyAvailable: Boolean(component.componentKey),
    ...(component.componentKey ? { componentKey: component.componentKey } : {}),
    name: component.name,
    ...(component.description ? { description: component.description } : {}),
    ...(component.pageName ? { pageName: component.pageName } : {}),
    ...(component.componentSetName ? { componentSetName: component.componentSetName } : {}),
    publicationStatus: component.publicationStatus,
    variantProperties: component.variantProperties,
    propertyDefinitions: component.propertyDefinitions.map((property) => ({
      name: property.name,
      type: property.type,
      options: property.options
    })),
    textSlots: component.textSlots.map((slot) => ({
      nodeId: slot.nodeId,
      name: slot.name,
      ...(slot.defaultText ? { defaultText: slot.defaultText } : {}),
      ...(slot.propertyReference ? { propertyReference: slot.propertyReference } : {})
    })),
    nestedInstances: component.nestedInstances.map((instance) => ({
      nodeId: instance.nodeId,
      name: instance.name,
      ...(instance.componentKey ? { componentKey: instance.componentKey } : {})
    })),
    ...(component.layout
      ? {
          layout: {
            ...(component.layout.mode ? { mode: component.layout.mode } : {}),
            ...(typeof component.layout.itemSpacing === "number"
              ? { itemSpacing: component.layout.itemSpacing }
              : {}),
            ...(typeof component.layout.paddingTop === "number"
              ? { paddingTop: component.layout.paddingTop }
              : {}),
            ...(typeof component.layout.paddingRight === "number"
              ? { paddingRight: component.layout.paddingRight }
              : {}),
            ...(typeof component.layout.paddingBottom === "number"
              ? { paddingBottom: component.layout.paddingBottom }
              : {}),
            ...(typeof component.layout.paddingLeft === "number"
              ? { paddingLeft: component.layout.paddingLeft }
              : {})
          }
        }
      : {}),
    ...(component.geometry ? { geometry: component.geometry } : {}),
    variableReferences: component.variableReferences,
    styleReferences: component.styleReferences,
    warnings: component.warnings,
    searchableText: component.searchableText
  })),
  componentSets: artifact.componentSets.map((componentSet) => ({
    id: componentSet.id,
    nodeId: componentSet.nodeId,
    ...(componentSet.componentSetKey
      ? { componentSetKey: componentSet.componentSetKey }
      : {}),
    name: componentSet.name,
    publicationStatus: componentSet.publicationStatus,
    variantAxes: componentSet.variantAxes.map((axis) => ({
      name: axis.name,
      options: axis.options
    })),
    propertyDefinitions: componentSet.propertyDefinitions.map((property) => ({
      name: property.name,
      type: property.type
    })),
    componentIds: componentSet.componentIds,
    ...(componentSet.defaultVariantId ? { defaultVariantId: componentSet.defaultVariantId } : {}),
    ...(componentSet.defaultVariantKey ? { defaultVariantKey: componentSet.defaultVariantKey } : {}),
    warnings: componentSet.warnings
  })),
  variables: artifact.variables.map((variable) => ({
    id: variable.id,
    name: variable.name,
    collectionId: variable.collectionId,
    resolvedType: variable.resolvedType,
    scopes: variable.scopes
  })),
  styles: artifact.styles.map((style) => ({
    id: style.id,
    name: style.name,
    styleType: style.styleType,
    publicationStatus: style.publicationStatus
  })),
  diagnostics: artifact.diagnostics.map((diagnostic) => ({
    code: diagnostic.code,
    severity: diagnostic.severity,
    stage: diagnostic.stage,
    message: diagnostic.message,
    retryable: diagnostic.retryable
  }))
});

export const projectDashboardSnapshot = async (
  result: AnalysisWorkspaceRunResult
): Promise<DashboardSnapshot> => {
  const capturedUiElements = result.capture
    ? projectCapturedUiElements(result.capture)
    : undefined;
  const captureOverview = result.capture
    ? await createCaptureOverview(result.capture)
    : undefined;
  const pageStructure = result.pageStructure
    ? createPageStructureSnapshot(result.pageStructure)
    : undefined;
  const designSystem = result.designSystem
    ? projectDesignSystemSnapshot(result.designSystem)
    : undefined;
  const componentResolutionSummary = result.componentResolution
    ? {
        eligibleStructureNodes:
          result.componentResolution.summary.eligibleStructureNodes,
        resolved: result.componentResolution.summary.resolved,
        reviewRequired: result.componentResolution.summary.reviewRequired,
        unresolved: result.componentResolution.summary.unresolved,
        notApplicable:
          result.componentResolution.summary.notApplicableStructureNodes,
        crossFileEligible: result.componentResolution.summary.crossFileEligible,
        localOnlyMatches: result.componentResolution.summary.localOnlyMatches,
        averageConfidence: result.componentResolution.summary.averageConfidence,
        variantAssignments: result.componentResolution.summary.variantAssignments,
        textAssignments: result.componentResolution.summary.textAssignments,
        booleanAssignments: result.componentResolution.summary.booleanAssignments,
        instanceSwapAssignments:
          result.componentResolution.summary.instanceSwapAssignments,
        compositeResolutions:
          result.componentResolution.summary.compositeResolutions,
        truncated: result.componentResolution.summary.truncated
      }
    : undefined;
  const destinationReadinessSummary = result.destinationReadiness
    ? projectDestinationReadinessSummary(result.destinationReadiness)
    : undefined;
  const reconstructionManifestSummary = result.reconstructionManifest
    ? projectReconstructionManifestSummary(result.reconstructionManifest)
    : undefined;
  const generatedDesignSummary = result.figmaDesignGeneration
    ? projectGeneratedDesignSummary(result.figmaDesignGeneration)
    : undefined;
  const blockingIssueItems = result.run.stages.flatMap((stage) =>
    stage.failures.map((failure, index) =>
      toBlockingIssue(stage.stageType, failure, index)
    )
  );
  const classifiedUiElements =
    result.classification && capturedUiElements
      ? projectClassifiedUiElements(result.classification, capturedUiElements)
      : undefined;
  const componentResolutionResults =
    result.componentResolution && result.pageStructure
      ? projectComponentResolutionResults(
          result.componentResolution,
          result.pageStructure
        )
      : undefined;
  const destinationReadinessResults = result.destinationReadiness
      ? projectDestinationReadinessResults(
        result.destinationReadiness,
        result.pageStructure
      )
    : undefined;
  const designSystemMatchReadiness =
    designSystem && componentResolutionResults
      ? projectDesignSystemMatchReadiness({
          designSystem,
          componentResolutionResults,
          destinationReadinessResults
        })
      : undefined;
  const componentMatchResults =
    capturedUiElements && classifiedUiElements
      ? componentResolutionResults
        ? projectSemanticComponentMatchResults({
            componentResolutionResults,
            capturedElements: capturedUiElements,
            classifiedElements: classifiedUiElements,
            rawMatch: result.match
          })
        : result.match
          ? projectComponentMatchResults(
              result.match,
              capturedUiElements,
              classifiedUiElements
            )
          : undefined
      : undefined;
  const reconstructionManifestNodes = result.reconstructionManifest
    ? projectReconstructionManifestNodes(result.reconstructionManifest)
    : undefined;
  const generatedDesignOperationResults = result.figmaDesignGeneration
    ? projectGeneratedDesignOperations(result.figmaDesignGeneration)
    : undefined;
  const reviewQueueItems =
    capturedUiElements && classifiedUiElements && componentMatchResults
      ? componentResolutionResults
        ? projectSemanticReviewQueueItems({
            componentResolutionResults,
            componentMatchResults,
            capturedElements: capturedUiElements,
            classifiedElements: classifiedUiElements,
            destinationReadinessResults,
            designSystemMatchReadiness,
            rawMatch: result.match
          })
        : result.match
          ? projectReviewQueueItems(
              result.match,
              capturedUiElements,
              classifiedUiElements,
              componentMatchResults
            )
          : undefined
      : undefined;
  const designSystemGapItems =
    capturedUiElements &&
    classifiedUiElements &&
    componentMatchResults &&
    reviewQueueItems
      ? componentResolutionResults
        ? projectSemanticDesignSystemGapItems({
            rawMatch: result.match,
            componentMatchResults,
            reviewQueueItems,
            capturedElements: capturedUiElements,
            classifiedElements: classifiedUiElements
          })
        : result.match
          ? projectDesignSystemGapItems(
              result.match,
              capturedUiElements,
              classifiedUiElements,
              componentMatchResults,
              reviewQueueItems
            )
          : undefined
      : undefined;

  return {
    runId: result.run.id,
    status: result.run.status,
    projectId: result.run.projectId,
    productId: result.run.productId,
    productionUrl: result.run.productionUrl,
    ...(result.run.realSourceBinding
      ? {
          sourceBinding: {
            runId: result.run.realSourceBinding.runId,
            source: result.run.realSourceBinding.source,
            productionUrl: result.run.realSourceBinding.productionUrl,
            designSystem: {
              originalUrl: result.run.realSourceBinding.designSystem.originalUrl,
              fileKeyReference: createMaskedFileKeyReference(
                result.run.realSourceBinding.designSystem.fileKey
              ),
              ...(result.designSystem?.source.fileName
                ? { fileName: result.designSystem.source.fileName }
                : result.run.realSourceBinding.designSystem.fileName
                  ? { fileName: result.run.realSourceBinding.designSystem.fileName }
                  : {})
            },
            ...(result.run.realSourceBinding.destination
              ? {
                  destination: {
                    originalUrl: result.run.realSourceBinding.destination.originalUrl,
                    fileKeyReference: createMaskedFileKeyReference(
                      result.run.realSourceBinding.destination.fileKey
                    ),
                    ...(result.destinationReadiness?.destination.fileName
                      ? { fileName: result.destinationReadiness.destination.fileName }
                      : result.run.realSourceBinding.destination.fileName
                        ? { fileName: result.run.realSourceBinding.destination.fileName }
                        : {})
                  }
                }
              : {})
          }
        }
      : {}),
    ...(captureOverview ? { captureOverview } : {}),
    ...(pageStructure ? { pageStructure } : {}),
    ...(designSystem ? { designSystem } : {}),
    ...(designSystemMatchReadiness ? { designSystemMatchReadiness } : {}),
    ...(componentResolutionSummary ? { componentResolutionSummary } : {}),
    ...(destinationReadinessSummary ? { destinationReadinessSummary } : {}),
    ...(reconstructionManifestSummary ? { reconstructionManifestSummary } : {}),
    ...(generatedDesignSummary ? { generatedDesignSummary } : {}),
    stageStatuses: result.run.stages.map((stage) => ({
      stage: stage.stageType,
      status: stage.status,
      attempts: stage.attemptCount,
      ...(stage.failures.length > 0
        ? { failure: toSafeStageFailure(stage.failures[stage.failures.length - 1]!) }
        : {})
    })),
    exports: result.exports.map((item) => ({
      format: item.format,
      path: item.path
    })),
    ...(capturedUiElements ? { capturedUiElements } : {}),
    ...(classifiedUiElements ? { classifiedUiElements } : {}),
    ...(componentResolutionResults ? { componentResolutionResults } : {}),
    ...(destinationReadinessResults ? { destinationReadinessResults } : {}),
    ...(reconstructionManifestNodes ? { reconstructionManifestNodes } : {}),
    ...(generatedDesignOperationResults ? { generatedDesignOperationResults } : {}),
    ...(componentMatchResults ? { componentMatchResults } : {}),
    ...(reviewQueueItems ? { reviewQueueItems } : {}),
    ...(designSystemGapItems ? { designSystemGapItems } : {}),
    ...(blockingIssueItems.length > 0 ? { blockingIssueItems } : {}),
    summary: {
      capturedElements: result.report.summary.captureCoverage.capturedElementCount,
      classifiedElements:
        result.report.summary.classificationCoverage.classifiedElementCount,
      reviewItems: reviewQueueItems?.length ?? result.report.summary.reviewItemCount,
      blockingIssues: result.report.summary.blockingIssueCount,
      exactMatchRate:
        componentMatchResults && componentMatchResults.length > 0
          ? componentMatchResults.filter((item) => item.matchType === "EXACT").length /
            componentMatchResults.length
          : result.report.summary.matchingCoverage.exactMatchRate,
      structuralMatchRate:
        componentMatchResults && componentMatchResults.length > 0
          ? componentMatchResults.filter(
              (item) => item.matchType === "EXACT" || item.matchType === "STRUCTURAL"
            ).length / componentMatchResults.length
          : result.report.summary.matchingCoverage.structuralMatchRate,
      designSystemGapCount:
        designSystemGapItems?.length ??
        result.report.summary.designSystemMetrics.designSystemGapCount,
      durationMs: result.report.summary.durationMs
    }
  };
};

export const getFixtureDashboardSnapshot = async (): Promise<DashboardSnapshot> => {
  const { analyzed } = await runAnalysisWorkspace({ mode: "fixture" });
  return projectDashboardSnapshot(analyzed.value);
};

export const getRealDashboardSnapshot = async (
  input: RealAnalysisInput
): Promise<DashboardSnapshot> => {
  const { analyzed } = await runAnalysisWorkspace({
    mode: "real",
    realInput: input
  });
  const snapshot = await projectDashboardSnapshot(analyzed.value);
  rememberCompletedRealAnalysisSession(input, analyzed.value, snapshot);
  return snapshot;
};

const runGenerationSnapshot = async (input: {
  mode: "fixture" | "real";
  realInput?: RealAnalysisInput;
  dryRun?: boolean;
}): Promise<DashboardSnapshot> => {
  const { analyzed, workspace, createdRunId } = await runAnalysisWorkspace(input);
  const generated = await workspace.generateDesign(createdRunId, {
    dryRun: Boolean(input.dryRun)
  });

  if (!generated.ok) {
    throw generated.error;
  }

  const finalRun = await workspace.getRun(createdRunId);
  const report = analyzed.value.report;

  return projectDashboardSnapshot({
    ...analyzed.value,
    run: finalRun ?? analyzed.value.run,
    report,
    figmaDesignGeneration: generated.value
  });
};

export const createRealGenerationSessionSnapshot = async (
  input: RealAnalysisInput,
  options?: {
    dryRun?: boolean;
    bridgeOrigin?: string;
    analysisRunId?: string;
  }
): Promise<RealGenerationSessionSnapshot> => {
  const [{ FigmaDesignGenerationOptionsSchema }] = await Promise.all([
    import("../../../../dist/packages/shared-types/src/index.js")
  ]);
  const cachedSession = getCachedRealAnalysisSession({
    ...(options?.analysisRunId ? { analysisRunId: options.analysisRunId } : {}),
    realInput: input
  });

  if (!cachedSession) {
    throw new Error(
      "The completed analysis is not available in this server session. Re-run analysis before connecting Figma."
    );
  }

  const { analyzed, snapshot } = cachedSession;

  if (!analyzed.destinationReadiness || !analyzed.reconstructionManifest) {
    throw new Error(
      "The completed analysis is missing destination readiness or reconstruction manifest artifacts."
    );
  }

  const service = getFigmaGenerationJobService();
  const parsedOptions = FigmaDesignGenerationOptionsSchema.parse({
    dryRun: Boolean(options?.dryRun)
  });
  const created = await service.createJob({
    runId: analyzed.run.id,
    bridgeOrigin: options?.bridgeOrigin ?? "http://localhost:3000",
    baseSnapshot: snapshot as unknown as { runId: string; [key: string]: unknown },
    reconstructionManifest: analyzed.reconstructionManifest,
    destinationReadiness: analyzed.destinationReadiness,
    options: parsedOptions
  });

  return {
    snapshot,
    job: projectGenerationJobSnapshot(created.clientState)
  };
};

export const getRealGenerationSessionSnapshot = async (
  jobId: string
): Promise<RealGenerationSessionSnapshot | null> => {
  const service = getFigmaGenerationJobService();
  const context = await service.getJobContext(jobId);

  if (!context) {
    return null;
  }

  const state = await service.getClientState(jobId);

  if (!state) {
    return null;
  }

  const baseSnapshot = context.assets.baseSnapshot as unknown as DashboardSnapshot;
  const snapshot = context.job.result
    ? mergeGeneratedDesignIntoSnapshot(baseSnapshot, context.job.result)
    : baseSnapshot;

  return {
    snapshot,
    job: projectGenerationJobSnapshot(state)
  };
};

const createGenerationStorageCheck = (
  health: GenerationStorageHealth
): PreflightCheck[] => {
  if (health.durable && health.readable && health.writable) {
    return [
      {
        name: "Generation job storage",
        status: "pass",
        detail: "Figma generation connection is ready."
      },
      {
        name: "Generation artifact persistence",
        status: "pass",
        detail:
          "Generation session assets and completion results will persist across serverless requests."
      }
    ];
  }

  if (health.provider === "MEMORY") {
    return [
      {
        name: "Generation job storage",
        status: "warning",
        detail:
          "Local memory storage is active. Generation jobs disappear when the local server restarts."
      },
      {
        name: "Generation artifact persistence",
        status: "warning",
        detail:
          "Generation session assets are stored only in local memory for this development session."
      }
    ];
  }

  return [
    {
      name: "Generation job storage",
      status: "fail",
      detail: "Figma generation storage is not configured for this deployment."
    },
    {
      name: "Generation artifact persistence",
      status: "fail",
      detail:
        "Real Figma generation cannot persist pairing, progress, or completion results for this deployment."
    }
  ];
};

const createAnalysisGenerationStorageChecks = (
  health: GenerationStorageHealth
): PreflightCheck[] =>
  createGenerationStorageCheck(health).map((check) => ({
    ...check,
    status:
      check.status === "fail"
        ? "warning"
        : check.status
  }));

const buildGenerationConnectionReadinessReport = async (input: {
  realInput: RealAnalysisInput;
  analysisRunId?: string;
}): Promise<GenerationConnectionReadinessReport> => {
  const checks: PreflightCheck[] = [];
  const cachedSession = getCachedRealAnalysisSession(input);
  const storageHealth = await getGenerationStorageHealth();
  const localLikeEnvironment =
    storageHealth.environment === "LOCAL" || storageHealth.environment === "TEST";

  checks.push({
    name: "Completed analysis session",
    status: cachedSession ? "pass" : "fail",
    detail: cachedSession
      ? "The completed analysis session is available for Figma connection."
      : "The completed analysis session is not available in this server session yet."
  });

  const snapshot = cachedSession?.snapshot ?? null;
  const destinationReadiness = cachedSession?.analyzed.destinationReadiness;
  const reconstructionManifest = cachedSession?.analyzed.reconstructionManifest;
  const destinationBlocked =
    snapshot?.destinationReadinessSummary?.overallStatus === "BLOCKED";
  const manifestBlocked =
    reconstructionManifest?.summary.status === "BLOCKED";

  checks.push({
    name: "Destination readiness",
    status:
      destinationReadiness && !destinationBlocked
        ? "pass"
        : destinationReadiness
          ? "fail"
          : "fail",
    detail:
      destinationReadiness && !destinationBlocked
        ? "Destination readiness is available for Figma generation."
        : destinationReadiness
          ? "Destination readiness contains blocking conditions that must be resolved before generation."
          : "Destination readiness has not been produced yet."
  });

  checks.push({
    name: "Reconstruction manifest",
    status:
      reconstructionManifest && !manifestBlocked
        ? "pass"
        : reconstructionManifest
          ? "fail"
          : "fail",
    detail:
      reconstructionManifest && !manifestBlocked
        ? "The reconstruction manifest is ready to attach to a generation session."
        : reconstructionManifest
          ? "The reconstruction manifest contains blocking conditions that must be resolved before generation."
          : "The reconstruction manifest has not been produced yet."
  });

  checks.push(...createGenerationStorageCheck(storageHealth));

  checks.push({
    name: "Companion transport",
    status:
      storageHealth.readable &&
      storageHealth.writable &&
      (storageHealth.durable || localLikeEnvironment)
        ? "pass"
        : "warning",
    detail:
      storageHealth.readable &&
      storageHealth.writable &&
      (storageHealth.durable || localLikeEnvironment)
        ? "Companion-plugin job transport can be prepared."
        : "Companion-plugin connection is not fully configured for this deployment."
  });

  return {
    ready: checks.every((check) => check.status !== "fail"),
    checks
  };
};

export const getFixtureGenerationDashboardSnapshot = async (options?: {
  dryRun?: boolean;
}): Promise<DashboardSnapshot> =>
  runGenerationSnapshot({
    mode: "fixture",
    ...(typeof options?.dryRun === "boolean" ? { dryRun: options.dryRun } : {})
  });

export const getRealGenerationDashboardSnapshot = async (
  input: RealAnalysisInput,
  options?: {
    dryRun?: boolean;
  }
): Promise<DashboardSnapshot> =>
  runGenerationSnapshot({
    mode: "real",
    realInput: input,
    ...(typeof options?.dryRun === "boolean" ? { dryRun: options.dryRun } : {})
  });

const buildRealModePreflightReport = async (
  input: RealAnalysisInput
): Promise<RealModePreflightReport> => {
  const [{ parseConfig }] = await Promise.all([
    import("../../../../dist/packages/shared-types/src/index.js")
  ]);
  const resolvedEnv = getResolvedConfigEnv(input.productionUrl);
  const config = parseConfig(resolvedEnv);
  const checks: PreflightCheck[] = [];
  const validatedProductionUrl = validateProductionUrl(input.productionUrl);
  const validatedFigmaFileKey = validateFigmaFileKey(input.figmaFileKey);
  const parsedDestinationLink = input.destinationLink
    ? parseFigmaDesignLink(input.destinationLink, "Destination Figma File")
    : null;
  const parsedProductionUrl = validatedProductionUrl.ok
    ? tryParseUrl(validatedProductionUrl.value.url)
    : null;

  checks.push({
    name: "Real mode enabled",
    status: config.analysis.allowRealMode ? "pass" : "fail",
    detail: config.analysis.allowRealMode
      ? "Real-mode execution is enabled."
      : "ANALYSIS_ALLOW_REAL_MODE must be true before running the real pipeline."
  });

  try {
    if (!validatedProductionUrl.ok || !parsedProductionUrl) {
      throw new Error("invalid-url");
    }

    checks.push({
      name: "Production URL",
      status: "pass",
      detail: "The configured production URL is syntactically valid."
    });
  } catch {
    checks.push({
      name: "Production URL",
      status: "fail",
      detail: input.productionUrl
        ? validatedProductionUrl.ok
          ? "The configured production URL is invalid."
          : validatedProductionUrl.error
        : "WYNDROM_TEST_PRODUCTION_URL is missing from the local environment."
    });
  }

  checks.push({
    name: "Project ID",
    status: input.projectId ? "pass" : "fail",
    detail: input.projectId
      ? "A real-mode project ID is configured."
      : "WYNDROM_TEST_PROJECT_ID is missing from the local environment."
  });

  checks.push({
    name: "Product ID",
    status: input.productId ? "pass" : "fail",
    detail: input.productId
      ? "A real-mode product ID is configured."
      : "WYNDROM_TEST_PRODUCT_ID is missing from the local environment."
  });

  if (parsedProductionUrl) {
    try {
      const response = await fetch(input.productionUrl, {
        method: "HEAD",
        redirect: "follow"
      });
      checks.push({
        name: "Production URL reachability",
        status: response.ok ? "pass" : "fail",
        detail: response.ok
          ? `Production URL responded with status ${response.status}.`
          : `Production URL responded with status ${response.status}.`
      });
    } catch {
      checks.push({
        name: "Production URL reachability",
        status: "fail",
        detail: "The configured production URL could not be reached."
      });
    }
  }

  checks.push({
    name: "Network policy",
    status:
      !parsedProductionUrl ||
      !isPrivateHost(parsedProductionUrl.hostname) ||
      config.browserCapture.allowPrivateNetworks
        ? "pass"
        : "fail",
    detail:
      !parsedProductionUrl ||
      !isPrivateHost(parsedProductionUrl.hostname) ||
      config.browserCapture.allowPrivateNetworks
        ? "Network policy permits the configured target."
        : "The current capture policy blocks private or loopback hosts."
  });

  checks.push({
    name: "Production authentication reference",
    status: input.authenticationReferenceId ? "pass" : "warning",
    detail: input.authenticationReferenceId
      ? "A stored production authentication reference is configured."
      : "No stored production authentication reference is configured."
  });

  checks.push({
    name: "Figma credential configured",
    status: config.figma.accessToken ? "pass" : "fail",
    detail: config.figma.accessToken
      ? "A Figma credential is configured locally."
      : "FIGMA_ACCESS_TOKEN is missing from the local environment."
  });

  checks.push({
    name: "Figma file key configured",
    status: validatedFigmaFileKey.ok ? "pass" : "fail",
    detail: validatedFigmaFileKey.ok
      ? "A Figma file key is configured."
      : input.figmaFileKey
        ? validatedFigmaFileKey.error
      : "WYNDROM_TEST_FIGMA_FILE_KEY is missing from the local environment."
  });

  if (input.sourceDefaultUsed) {
    checks.push({
      name: "REAL_ANALYSIS_SOURCE_DEFAULT_USED",
      status: "warning",
      detail:
        "Real analysis is using development default source values because no user-submitted source binding was provided."
    });
  }

  if (config.figma.accessToken && validatedFigmaFileKey.ok) {
    checks.push(
      await validateFigmaSourceAccess({
        apiBaseUrl: config.figma.apiBaseUrl,
        fileKey: validatedFigmaFileKey.value,
        accessToken: config.figma.accessToken
      })
    );
  }

  checks.push({
    name: "Destination Figma URL",
    status: !input.destinationLink
      ? "warning"
      : parsedDestinationLink?.ok
        ? "pass"
        : "fail",
    detail: !input.destinationLink
      ? "Destination Figma File is not configured yet."
      : parsedDestinationLink?.ok
        ? "A destination Figma Design file URL is configured."
        : parsedDestinationLink?.error ?? "Destination Figma File is invalid."
  });

  if (parsedDestinationLink?.ok && validatedFigmaFileKey.ok) {
    const distinct = validateDistinctFigmaFiles(
      validatedFigmaFileKey.value,
      parsedDestinationLink.value.fileKey
    );

    checks.push({
      name: "Destination differs from Design System",
      status: distinct.ok ? "pass" : "fail",
      detail: distinct.ok
        ? "Destination file is different from the Design System source."
        : distinct.error
    });
  }

  if (config.figma.accessToken && parsedDestinationLink?.ok) {
    checks.push(
      await validateFigmaSourceAccess({
        apiBaseUrl: config.figma.apiBaseUrl,
        fileKey: parsedDestinationLink.value.fileKey,
        accessToken: config.figma.accessToken
      }).then((check) => ({
        ...check,
        name: "Destination file access"
      }))
    );
  } else if (input.destinationLink) {
    checks.push({
      name: "Destination file access",
      status: "warning",
      detail:
        "Destination file access could not be verified because a valid destination file reference is not fully configured."
    });
  }

  checks.push({
    name: "Destination write readiness",
    status: "warning",
    detail: parsedDestinationLink?.ok
      ? "Destination file readability can be checked now, but write capability remains intentionally unverified because this phase performs no Figma write operations."
      : "Configure a destination file before write-readiness can be discussed."
  });

  checks.push({
    name: "Figma access mode",
    status: "pass",
    detail:
      "The current integration uses read-only Figma file and variable fetches; no write operations are performed."
  });

  checks.push(
    ...createAnalysisGenerationStorageChecks(await getGenerationStorageHealth())
  );

  checks.push({
    name: "Pipeline modules",
    status: "pass",
    detail:
      "Production Capture, UI Normalization, UI Classification, Figma Catalog Loading, Component Matching, and Report Generation are available."
  });

  try {
    await mkdir(config.analysis.outputDirectory, { recursive: true });
    await access(config.analysis.outputDirectory);
    checks.push({
      name: "Artifact output",
      status: "pass",
      detail: `Artifact output directory is writable at ${config.analysis.outputDirectory}.`
    });
  } catch {
    checks.push({
      name: "Artifact output",
      status: "fail",
      detail: `Artifact output directory is not writable at ${config.analysis.outputDirectory}.`
    });
  }

  return {
    ready: checks.every((check) => check.status !== "fail"),
    checks,
    resolvedInput: {
      projectId: input.projectId,
      productId: input.productId,
      productionUrl: input.productionUrl,
      figmaFileKey: input.figmaFileKey,
      ...(input.destinationLink ? { destinationLink: input.destinationLink } : {}),
      ...(input.destinationFileKey
        ? { destinationFileKey: input.destinationFileKey }
        : {}),
      viewportWidth: input.viewportWidth,
      viewportHeight: input.viewportHeight,
      captureWaitStrategy: input.captureWaitStrategy,
      captureTimeoutMs: input.captureTimeoutMs,
      captureFixedDelayMs: input.captureFixedDelayMs,
      ...(input.captureReadySelector
        ? { captureReadySelector: input.captureReadySelector }
        : {}),
      authenticationReferenceConfigured: Boolean(input.authenticationReferenceId)
    }
  };
};

export const prepareRealModeExecution = async (
  overrides: Partial<RealAnalysisInput> = {}
): Promise<RealModeExecutionPreparation> => {
  const input = resolveRealAnalysisInput(overrides);

  return {
    input,
    preflight: await buildRealModePreflightReport(input)
  };
};

export const getRealModePreflightReport = async (
  overrides: Partial<RealAnalysisInput> = {}
): Promise<RealModePreflightReport> =>
  (await prepareRealModeExecution(overrides)).preflight;

export const getGenerationConnectionReadinessReport = async (input: {
  realInput: RealAnalysisInput;
  analysisRunId?: string;
}): Promise<GenerationConnectionReadinessReport> =>
  buildGenerationConnectionReadinessReport(input);

export const resolveRealInputFromEnvironment = (
  overrides: Partial<RealAnalysisInput> = {}
): RealAnalysisInput => resolveRealAnalysisInput(overrides);
