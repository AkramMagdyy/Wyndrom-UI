import type {
  ComponentMatchResultSnapshot,
  ComponentResolutionResultSnapshot,
  ClassifiedUiElementSnapshot,
  CapturedUiElementSnapshot,
  DashboardSnapshot,
  GenerationJobSnapshot,
  DestinationReadinessResultSnapshot,
  DestinationReadinessSummarySnapshot,
  DesignSystemComponentSetSnapshot,
  DesignSystemComponentSnapshot,
  DesignSystemGapItemSnapshot,
  DesignSystemSnapshot,
  GeneratedDesignOperationSnapshot,
  GeneratedDesignSummarySnapshot,
  PreflightCheck,
  RealGenerationSessionSnapshot,
  ReconstructionManifestNodeSnapshot,
  ReconstructionManifestSummarySnapshot,
  ReviewQueueItemSnapshot,
  RealModePreflightReport
} from "./analysis-dashboard";
import type { RunSetupDraft } from "./run-setup";

export type WorkspaceMode = "fixture" | "real";

export type StageVisualStatus =
  | "PENDING"
  | "RUNNING"
  | "COMPLETED"
  | "PARTIALLY_COMPLETED"
  | "FAILED";

export interface StageViewModel {
  stage: string;
  label: string;
  description: string;
  status: StageVisualStatus;
  attempts: number;
  durationLabel?: string;
  estimated: boolean;
}

export interface AnalysisUiError {
  title: string;
  message: string;
  code?: string;
  details?: string[];
}

export type CapturedUiVisibilityFilter = "all" | "visible" | "hidden";
export type ClassificationConfidenceFilter =
  | "all"
  | "high"
  | "medium"
  | "low"
  | "unknown";
export type ComponentMatchTypeFilter =
  | "all"
  | "exact"
  | "structural"
  | "partial"
  | "near"
  | "no_match";
export type ComponentResolutionStatusFilter =
  | "all"
  | "resolved"
  | "review_required"
  | "unresolved"
  | "not_applicable";
export type ComponentResolutionPublicationFilter =
  | "all"
  | "published"
  | "local_only"
  | "unknown";
export type DestinationReadinessStatusFilter =
  | "all"
  | "ready"
  | "ready_with_unverified_library_access"
  | "review_required"
  | "blocked"
  | "not_applicable";
export type DestinationReadinessPublicationFilter =
  | "all"
  | "published"
  | "local_only"
  | "unknown";
export type ReconstructionManifestStatusFilter =
  | "all"
  | "ready"
  | "ready_with_warnings"
  | "review_required"
  | "blocked"
  | "not_configured";
export type ReconstructionManifestStrategyFilter =
  | "all"
  | "create_linked_component_instance"
  | "create_primitive"
  | "create_text_node"
  | "create_image_node"
  | "create_placeholder"
  | "skip_covered_by_parent"
  | "blocked";
export type ReviewQueuePriorityFilter = "all" | "low" | "medium" | "high" | "critical";
export type ReviewQueueTypeFilter =
  | "all"
  | "missing_component"
  | "candidate_gap_review"
  | "recommendation_confirmation"
  | "candidate_selection"
  | "property_alignment"
  | "design_review";
export type ReviewQueueStatusFilter =
  | "all"
  | "pending"
  | "approved"
  | "changed"
  | "rejected"
  | "deferred";
export type ReviewQueueSeverityFilter =
  | "all"
  | "low"
  | "medium"
  | "high"
  | "critical";
export type DesignSystemGapTypeFilter =
  | "all"
  | "missing_component"
  | "missing_property"
  | "missing_variant"
  | "candidate_component_decision"
  | "missing_token"
  | "unsupported_interaction_pattern"
  | "legacy_production_pattern"
  | "accessibility_gap";
export type DesignSystemGapStatusFilter =
  | "all"
  | "open"
  | "approved"
  | "needs_changes"
  | "rejected"
  | "deferred"
  | "resolved";
export type DesignSystemDiscoveryPublicationFilter =
  | "all"
  | "published"
  | "local_only";
export type DesignSystemDiscoveryItemTypeFilter =
  | "all"
  | "component"
  | "component_set";

export interface CapturedUiExplorerFilters {
  searchQuery: string;
  elementType: string;
  visibility: CapturedUiVisibilityFilter;
  interactiveOnly: boolean;
}

export interface ClassificationExplorerFilters {
  searchQuery: string;
  primaryType: string;
  confidence: ClassificationConfidenceFilter;
  reviewRequiredOnly: boolean;
}

export interface ComponentMatchExplorerFilters {
  searchQuery: string;
  matchType: ComponentMatchTypeFilter;
  confidence: ClassificationConfidenceFilter;
  reviewRequiredOnly: boolean;
  hasSuggestionOnly: boolean;
}

export interface ComponentResolutionExplorerFilters {
  searchQuery: string;
  status: ComponentResolutionStatusFilter;
  publication: ComponentResolutionPublicationFilter;
  structureKind: string;
  componentFamily: string;
  crossFileEligibleOnly: boolean;
}

export interface DestinationReadinessExplorerFilters {
  searchQuery: string;
  status: DestinationReadinessStatusFilter;
  publication: DestinationReadinessPublicationFilter;
  blockingOnly: boolean;
}

export interface ReconstructionManifestExplorerFilters {
  searchQuery: string;
  status: ReconstructionManifestStatusFilter;
  creationStrategy: ReconstructionManifestStrategyFilter;
  blockingOnly: boolean;
}

export interface ReviewQueueExplorerFilters {
  searchQuery: string;
  reviewType: ReviewQueueTypeFilter;
  priority: ReviewQueuePriorityFilter;
  severity: ReviewQueueSeverityFilter;
  status: ReviewQueueStatusFilter;
  blockingOnly: boolean;
  linkedGapOnly: boolean;
}

export interface DesignSystemGapExplorerFilters {
  searchQuery: string;
  gapType: DesignSystemGapTypeFilter;
  severity: ReviewQueueSeverityFilter;
  priority: ReviewQueuePriorityFilter;
  status: DesignSystemGapStatusFilter;
  legacyOnly: boolean;
  hasCandidateOnly: boolean;
}

export interface DesignSystemExplorerFilters {
  searchQuery: string;
  itemType: DesignSystemDiscoveryItemTypeFilter;
  publication: DesignSystemDiscoveryPublicationFilter;
  hasVariantsOnly: boolean;
  hasTextPropertiesOnly: boolean;
  hasNestedInstancesOnly: boolean;
}

type CapturedUiElement = CapturedUiElementSnapshot;
type ClassifiedUiElement = ClassifiedUiElementSnapshot;
type ComponentResolutionResult = ComponentResolutionResultSnapshot;
type DestinationReadinessResult = DestinationReadinessResultSnapshot;
type DestinationReadinessSummary = DestinationReadinessSummarySnapshot;
type ReconstructionManifestSummary = ReconstructionManifestSummarySnapshot;
type ReconstructionManifestNode = ReconstructionManifestNodeSnapshot;
type GeneratedDesignSummary = GeneratedDesignSummarySnapshot;
type GeneratedDesignOperation = GeneratedDesignOperationSnapshot;
type ComponentMatchResult = ComponentMatchResultSnapshot;
type ReviewQueueItem = ReviewQueueItemSnapshot;
type DesignSystemGapItem = DesignSystemGapItemSnapshot;
type DesignSystemComponent = DesignSystemComponentSnapshot;
type DesignSystemComponentSet = DesignSystemComponentSetSnapshot;

export interface AnalysisRunSuccess {
  ok: true;
  snapshot: DashboardSnapshot;
  rawResponse: string;
  durationMs: number;
}

export interface AnalysisRunFailure {
  ok: false;
  error: AnalysisUiError;
  rawResponse?: string;
  durationMs: number;
}

export interface RealGenerationSessionSuccess {
  ok: true;
  session: RealGenerationSessionSnapshot;
  rawResponse: string;
  durationMs: number;
}

export interface RealGenerationSessionFailure {
  ok: false;
  error: AnalysisUiError;
  rawResponse?: string;
  durationMs: number;
}

export interface RealModeRuntimeOverrides {
  productionUrl: string;
  figmaLink: string;
  figmaFileKey: string;
  destinationLink?: string;
  destinationFileKey?: string;
}

export type AnalysisRunResult = AnalysisRunSuccess | AnalysisRunFailure;
export type RealGenerationSessionResult =
  | RealGenerationSessionSuccess
  | RealGenerationSessionFailure;

export const ANALYSIS_STAGE_ORDER = [
  "INPUT_VALIDATION",
  "PRODUCTION_CAPTURE",
  "PAGE_STRUCTURE_UNDERSTANDING",
  "DESIGN_SYSTEM_DISCOVERY",
  "COMPONENT_INSTANCE_RESOLUTION",
  "DESTINATION_FIGMA_READINESS",
  "RECONSTRUCTION_MANIFEST",
  "FIGMA_DESIGN_GENERATION",
  "UI_NORMALIZATION",
  "UI_CLASSIFICATION",
  "FIGMA_CATALOG_LOADING",
  "COMPONENT_MATCHING",
  "REPORT_GENERATION"
] as const;

const STAGE_DESCRIPTIONS: Record<(typeof ANALYSIS_STAGE_ORDER)[number], string> = {
  INPUT_VALIDATION: "Checks the request inputs and environment readiness.",
  PRODUCTION_CAPTURE: "Captures the configured production interface safely.",
  PAGE_STRUCTURE_UNDERSTANDING:
    "Builds a deterministic page structure artifact from the capture.",
  DESIGN_SYSTEM_DISCOVERY:
    "Discovers reusable Figma assets and builds the Design System artifact.",
  COMPONENT_INSTANCE_RESOLUTION:
    "Resolves structure nodes against design-system component instances.",
  DESTINATION_FIGMA_READINESS:
    "Validates destination Figma readiness for safe cross-file generation.",
  RECONSTRUCTION_MANIFEST:
    "Builds the deterministic reconstruction manifest for later design generation.",
  FIGMA_DESIGN_GENERATION:
    "Generates the editable destination Figma design when explicitly requested.",
  UI_NORMALIZATION: "Converts captured structure into normalized UI evidence.",
  UI_CLASSIFICATION: "Classifies interface elements into known UI types.",
  FIGMA_CATALOG_LOADING: "Loads the design-system catalog from the configured source.",
  COMPONENT_MATCHING: "Matches production elements to design-system components.",
  REPORT_GENERATION: "Builds the final analysis summary and exports."
};

const STATUS_LABELS: Record<StageVisualStatus, string> = {
  PENDING: "Pending",
  RUNNING: "Running",
  COMPLETED: "Completed",
  PARTIALLY_COMPLETED: "Partially Completed",
  FAILED: "Failed"
};

const ESTIMATED_STAGE_STEP_MS: Record<WorkspaceMode, number> = {
  fixture: 1200,
  real: 5000
};

const normalizeSearchText = (value: string): string =>
  value.trim().toLowerCase();

const getReviewTypeFilterValue = (value: string): ReviewQueueTypeFilter => {
  switch (normalizeSearchText(value).replace(/\s+/g, "_")) {
    case "missing_component":
      return "missing_component";
    case "candidate_gap_review":
      return "candidate_gap_review";
    case "recommendation_confirmation":
      return "recommendation_confirmation";
    case "candidate_selection":
      return "candidate_selection";
    case "property_alignment":
      return "property_alignment";
    default:
      return "design_review";
  }
};

const getDesignSystemGapTypeFilterValue = (
  value: string
): DesignSystemGapTypeFilter => {
  switch (normalizeSearchText(value).replace(/\s+/g, "_")) {
    case "missing_component":
      return "missing_component";
    case "missing_property":
      return "missing_property";
    case "missing_variant":
      return "missing_variant";
    case "candidate_component_decision":
      return "candidate_component_decision";
    case "missing_token":
      return "missing_token";
    case "unsupported_interaction_pattern":
      return "unsupported_interaction_pattern";
    case "legacy_production_pattern":
      return "legacy_production_pattern";
    case "accessibility_gap":
      return "accessibility_gap";
    default:
      return "missing_component";
  }
};

const getDesignSystemGapStatusFilterValue = (
  value: string
): DesignSystemGapStatusFilter => {
  switch (normalizeSearchText(value).replace(/\s+/g, "_")) {
    case "approved":
      return "approved";
    case "needs_changes":
      return "needs_changes";
    case "rejected":
      return "rejected";
    case "deferred":
      return "deferred";
    case "resolved":
      return "resolved";
    case "open":
    default:
      return "open";
  }
};

export const getEnvironmentLabel = (nodeEnv: string | undefined): string => {
  if (nodeEnv === "production") {
    return "Production";
  }

  if (nodeEnv === "test") {
    return "Test";
  }

  return "Local";
};

export const getPreflightStatusLabel = (
  preflight: RealModePreflightReport | null
): string => {
  if (!preflight) {
    return "Not checked";
  }

  if (preflight.ready) {
    return "Ready";
  }

  if (getBlockingChecks(preflight).length > 0) {
    return "Blocked";
  }

  return "Warnings";
};

export const getBlockingChecks = (
  preflight: RealModePreflightReport | null
): PreflightCheck[] => preflight?.checks.filter((check) => check.status === "fail") ?? [];

export const canRunAnalysis = (input: {
  mode: WorkspaceMode;
  isRunning: boolean;
  preflight: RealModePreflightReport | null;
}): boolean => {
  if (input.isRunning) {
    return false;
  }

  if (input.mode === "fixture") {
    return true;
  }

  return Boolean(input.preflight?.ready);
};

export const formatPercentage = (value: number): string => {
  if (!Number.isFinite(value) || value <= 0) {
    return "—";
  }

  return `${Math.round(value * 100)}%`;
};

export const formatDuration = (durationMs: number | undefined): string => {
  if (!durationMs || durationMs <= 0 || !Number.isFinite(durationMs)) {
    return "—";
  }

  if (durationMs < 1000) {
    return `${durationMs} ms`;
  }

  const seconds = durationMs / 1000;

  if (seconds < 60) {
    return `${seconds.toFixed(seconds < 10 ? 1 : 0)} s`;
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return `${minutes}m ${remainingSeconds}s`;
};

export const getSummaryMetricValue = (
  value: number | undefined,
  formatter?: (input: number) => string
): string => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }

  return formatter ? formatter(value) : String(value);
};

export const getStatusLabel = (status: StageVisualStatus): string =>
  STATUS_LABELS[status];

export const getStageViewModels = (input: {
  mode: WorkspaceMode;
  elapsedMs: number;
  snapshot: DashboardSnapshot | null;
  running: boolean;
}): StageViewModel[] => {
  if (input.snapshot) {
    return ANALYSIS_STAGE_ORDER.map((stage) => {
      const confirmed =
        input.snapshot?.stageStatuses.find((item) => item.stage === stage) ?? null;
      return {
        stage,
        label: stage.replaceAll("_", " "),
        description: STAGE_DESCRIPTIONS[stage],
        status: (confirmed?.status as StageVisualStatus | undefined) ?? "PENDING",
        attempts: confirmed?.attempts ?? 0,
        estimated: false
      };
    });
  }

  if (!input.running) {
    return ANALYSIS_STAGE_ORDER.map((stage) => ({
      stage,
      label: stage.replaceAll("_", " "),
      description: STAGE_DESCRIPTIONS[stage],
      status: "PENDING",
      attempts: 0,
      estimated: false
    }));
  }

  const activeIndex = Math.min(
    ANALYSIS_STAGE_ORDER.length - 1,
    Math.floor(input.elapsedMs / ESTIMATED_STAGE_STEP_MS[input.mode])
  );

  return ANALYSIS_STAGE_ORDER.map((stage, index) => ({
    stage,
    label: stage.replaceAll("_", " "),
    description:
      index === activeIndex
        ? `${STAGE_DESCRIPTIONS[stage]} Waiting for server confirmation.`
        : STAGE_DESCRIPTIONS[stage],
    status: index === activeIndex ? "RUNNING" : "PENDING",
    attempts: index === activeIndex ? 1 : 0,
    estimated: true
  }));
};

export const getResultHeadline = (
  snapshot: DashboardSnapshot | null,
  error: AnalysisUiError | null
): {
  title: string;
  tone: "neutral" | "success" | "warning" | "danger";
} => {
  if (error) {
    return {
      title: error.title,
      tone: "danger"
    };
  }

  if (!snapshot) {
    return {
      title: "No analysis has been run yet.",
      tone: "neutral"
    };
  }

  if (snapshot.status === "FAILED") {
    return {
      title: "Analysis failed safely.",
      tone: "danger"
    };
  }

  if (snapshot.status === "PARTIALLY_COMPLETED" || snapshot.summary.reviewItems > 0) {
    return {
      title: "Analysis completed with follow-up required.",
      tone: "warning"
    };
  }

  return {
    title: "Analysis completed successfully.",
    tone: "success"
  };
};

export const getCapturedUiElements = (
  snapshot: DashboardSnapshot | null
): CapturedUiElement[] =>
  snapshot?.capturedUiElements ?? [];

export const getCapturedUiElementTypeOptions = (
  elements: CapturedUiElement[]
): string[] =>
  Array.from(new Set(elements.map((element) => element.elementType))).sort((left, right) =>
    left.localeCompare(right)
  );

export const filterCapturedUiElements = (
  elements: CapturedUiElement[],
  filters: CapturedUiExplorerFilters
): CapturedUiElement[] => {
  const normalizedQuery = normalizeSearchText(filters.searchQuery);

  return elements.filter((element) => {
    if (filters.elementType && element.elementType !== filters.elementType) {
      return false;
    }

    if (filters.visibility === "visible" && !element.visible) {
      return false;
    }

    if (filters.visibility === "hidden" && element.visible) {
      return false;
    }

    if (filters.interactiveOnly && !element.interactive) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const searchableText = [
      element.id,
      element.tagName,
      element.semanticRole,
      element.elementType,
      element.textPreview,
      element.selector,
      ...element.attributesSummary
    ]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedQuery);
  });
};

export const getSelectedCapturedUiElement = (
  elements: CapturedUiElement[],
  selectedElementId: string | null
): CapturedUiElement | null => {
  if (elements.length === 0) {
    return null;
  }

  if (selectedElementId) {
    const matched = elements.find((element) => element.id === selectedElementId);
    if (matched) {
      return matched;
    }
  }

  return elements[0] ?? null;
};

export const getCapturedUiElementById = (
  elements: CapturedUiElement[],
  capturedElementId: string | null
): CapturedUiElement | null => {
  if (!capturedElementId) {
    return null;
  }

  return elements.find((element) => element.id === capturedElementId) ?? null;
};

export const getDesignSystemSnapshot = (
  snapshot: DashboardSnapshot | null
): DesignSystemSnapshot | null => snapshot?.designSystem ?? null;

export const getDesignSystemPublicationStatusLabel = (
  value: string
): string => {
  switch (value) {
    case "PUBLISHED":
      return "Published";
    case "LOCAL_ONLY":
      return "Local only";
    case "UNVERIFIED":
      return "Published, destination unverified";
    case "INVALID":
      return "Published metadata invalid";
    case "UNKNOWN":
      return "Unknown";
    case "PUBLISHED_READY":
      return "Published ready";
    case "PARTIALLY_PUBLISHED":
      return "Partially published";
    case "NO_REUSABLE_COMPONENTS":
      return "No reusable components";
    case "ACCESS_UNKNOWN":
      return "Access unknown";
    default:
      return value
        .split(/[_\s-]+/g)
        .filter((part) => part.length > 0)
        .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1).toLowerCase()}`)
        .join(" ");
  }
};

export const getDesignSystemComponents = (
  snapshot: DashboardSnapshot | null
): DesignSystemComponent[] => snapshot?.designSystem?.components ?? [];

export const getDesignSystemComponentSets = (
  snapshot: DashboardSnapshot | null
): DesignSystemComponentSet[] => snapshot?.designSystem?.componentSets ?? [];

export const filterDesignSystemComponents = (
  components: DesignSystemComponent[],
  filters: DesignSystemExplorerFilters
): DesignSystemComponent[] => {
  const normalizedQuery = normalizeSearchText(filters.searchQuery);

  return components.filter((component) => {
    if (filters.itemType === "component_set") {
      return false;
    }

    if (
      filters.publication === "published" &&
      component.publicationStatus !== "PUBLISHED"
    ) {
      return false;
    }

    if (
      filters.publication === "local_only" &&
      component.publicationStatus !== "LOCAL_ONLY"
    ) {
      return false;
    }

    if (filters.hasVariantsOnly && Object.keys(component.variantProperties).length === 0) {
      return false;
    }

    if (
      filters.hasTextPropertiesOnly &&
      !component.propertyDefinitions.some((property) => property.type === "TEXT")
    ) {
      return false;
    }

    if (filters.hasNestedInstancesOnly && component.nestedInstances.length === 0) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    return component.searchableText.toLowerCase().includes(normalizedQuery);
  });
};

export const filterDesignSystemComponentSets = (
  componentSets: DesignSystemComponentSet[],
  filters: DesignSystemExplorerFilters
): DesignSystemComponentSet[] => {
  const normalizedQuery = normalizeSearchText(filters.searchQuery);

  return componentSets.filter((componentSet) => {
    if (filters.itemType === "component") {
      return false;
    }

    if (
      filters.publication === "published" &&
      componentSet.publicationStatus !== "PUBLISHED"
    ) {
      return false;
    }

    if (
      filters.publication === "local_only" &&
      componentSet.publicationStatus !== "LOCAL_ONLY"
    ) {
      return false;
    }

    if (filters.hasVariantsOnly && componentSet.variantAxes.length === 0) {
      return false;
    }

    if (
      filters.hasTextPropertiesOnly &&
      !componentSet.propertyDefinitions.some((property) => property.type === "TEXT")
    ) {
      return false;
    }

    if (filters.hasNestedInstancesOnly) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    return [
      componentSet.id,
      componentSet.name,
      componentSet.componentSetKey,
      ...componentSet.variantAxes.flatMap((axis) => [axis.name, ...axis.options])
    ]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery);
  });
};

export const getSelectedDesignSystemComponent = (
  components: DesignSystemComponent[],
  selectedComponentId: string | null
): DesignSystemComponent | null => {
  if (components.length === 0) {
    return null;
  }

  if (selectedComponentId) {
    const matched = components.find((component) => component.id === selectedComponentId);
    if (matched) {
      return matched;
    }
  }

  return components[0] ?? null;
};

export const getSelectedDesignSystemComponentSet = (
  componentSets: DesignSystemComponentSet[],
  selectedComponentSetId: string | null
): DesignSystemComponentSet | null => {
  if (componentSets.length === 0) {
    return null;
  }

  if (selectedComponentSetId) {
    const matched = componentSets.find((componentSet) => componentSet.id === selectedComponentSetId);
    if (matched) {
      return matched;
    }
  }

  return componentSets[0] ?? null;
};

export const getClassifiedUiElements = (
  snapshot: DashboardSnapshot | null
): ClassifiedUiElement[] => snapshot?.classifiedUiElements ?? [];

export const getClassificationPrimaryTypeOptions = (
  elements: ClassifiedUiElement[]
): string[] =>
  Array.from(new Set(elements.map((element) => element.primaryType))).sort(
    (left, right) => left.localeCompare(right)
  );

export const filterClassifiedUiElements = (
  elements: ClassifiedUiElement[],
  capturedElements: CapturedUiElement[],
  filters: ClassificationExplorerFilters
): ClassifiedUiElement[] => {
  const normalizedQuery = normalizeSearchText(filters.searchQuery);
  const capturedElementById = new Map(
    capturedElements.map((element) => [element.id, element] as const)
  );

  return elements.filter((element) => {
    if (filters.primaryType && element.primaryType !== filters.primaryType) {
      return false;
    }

    if (
      filters.confidence !== "all" &&
      element.confidenceLabel.toLowerCase() !== filters.confidence
    ) {
      return false;
    }

    if (filters.reviewRequiredOnly && !element.reviewRequired) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const linkedCapturedElement = capturedElementById.get(element.capturedElementId);
    const searchableText = [
      element.id,
      element.capturedElementId,
      element.primaryType,
      element.semanticRole,
      element.confidenceLabel,
      element.reasoningSummary,
      ...element.evidence,
      ...element.alternativeTypes,
      linkedCapturedElement?.textPreview,
      linkedCapturedElement?.tagName,
      linkedCapturedElement?.selector
    ]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedQuery);
  });
};

export const getSelectedClassifiedUiElement = (
  elements: ClassifiedUiElement[],
  selectedClassificationId: string | null
): ClassifiedUiElement | null => {
  if (elements.length === 0) {
    return null;
  }

  if (selectedClassificationId) {
    const matched = elements.find((element) => element.id === selectedClassificationId);
    if (matched) {
      return matched;
    }
  }

  return elements[0] ?? null;
};

export const getClassificationForCapturedElement = (
  elements: ClassifiedUiElement[],
  capturedElementId: string | null
): ClassifiedUiElement | null => {
  if (!capturedElementId) {
    return null;
  }

  return (
    elements.find((element) => element.capturedElementId === capturedElementId) ??
    null
  );
};

export const getComponentMatchResults = (
  snapshot: DashboardSnapshot | null
): ComponentMatchResult[] => snapshot?.componentMatchResults ?? [];

export const getComponentResolutionResults = (
  snapshot: DashboardSnapshot | null
): ComponentResolutionResult[] => snapshot?.componentResolutionResults ?? [];

export const getDestinationReadinessSummary = (
  snapshot: DashboardSnapshot | null
): DestinationReadinessSummary | null =>
  snapshot?.destinationReadinessSummary ?? null;

export const getDestinationReadinessResults = (
  snapshot: DashboardSnapshot | null
): DestinationReadinessResult[] => snapshot?.destinationReadinessResults ?? [];

export const getReconstructionManifestSummary = (
  snapshot: DashboardSnapshot | null
): ReconstructionManifestSummary | null =>
  snapshot?.reconstructionManifestSummary ?? null;

export const getReconstructionManifestNodes = (
  snapshot: DashboardSnapshot | null
): ReconstructionManifestNode[] => snapshot?.reconstructionManifestNodes ?? [];

export const getGeneratedDesignSummary = (
  snapshot: DashboardSnapshot | null
): GeneratedDesignSummary | null => snapshot?.generatedDesignSummary ?? null;

export const getGeneratedDesignOperations = (
  snapshot: DashboardSnapshot | null
): GeneratedDesignOperation[] =>
  snapshot?.generatedDesignOperationResults ?? [];

export const filterDestinationReadinessResults = (
  items: DestinationReadinessResult[],
  filters: DestinationReadinessExplorerFilters
): DestinationReadinessResult[] => {
  const normalizedQuery = normalizeSearchText(filters.searchQuery);

  return items.filter((item) => {
    const normalizedStatus = item.destinationStatus.toLowerCase();

    if (filters.status !== "all") {
      if (filters.status === "blocked" && !normalizedStatus.startsWith("blocked")) {
        return false;
      }

      if (
        filters.status !== "blocked" &&
        normalizedStatus !== filters.status
      ) {
        return false;
      }
    }

    if (filters.publication !== "all") {
      if (
        filters.publication === "published" &&
        item.publicationStatus !== "PUBLISHED"
      ) {
        return false;
      }

      if (
        filters.publication === "local_only" &&
        item.publicationStatus !== "LOCAL_ONLY"
      ) {
        return false;
      }

      if (
        filters.publication === "unknown" &&
        !["UNKNOWN", "UNVERIFIED", "INVALID"].includes(item.publicationStatus)
      ) {
        return false;
      }
    }

    if (filters.blockingOnly && !normalizedStatus.startsWith("blocked")) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    return item.searchableText.includes(normalizedQuery);
  });
};

export const getSelectedDestinationReadinessResult = (
  items: DestinationReadinessResult[],
  selectedResolutionId: string | null
): DestinationReadinessResult | null => {
  if (items.length === 0) {
    return null;
  }

  if (selectedResolutionId) {
    const matched = items.find((item) => item.resolutionId === selectedResolutionId);
    if (matched) {
      return matched;
    }
  }

  return items[0] ?? null;
};

export const filterReconstructionManifestNodes = (
  items: ReconstructionManifestNode[],
  summary: ReconstructionManifestSummary | null,
  filters: ReconstructionManifestExplorerFilters
): ReconstructionManifestNode[] => {
  const normalizedQuery = normalizeSearchText(filters.searchQuery);

  return items.filter((item) => {
    if (
      filters.creationStrategy !== "all" &&
      item.creationStrategy.toLowerCase() !== filters.creationStrategy
    ) {
      return false;
    }

    if (filters.blockingOnly && !item.blocking) {
      return false;
    }

    if (filters.status !== "all") {
      const normalizedStatus = summary?.status.toLowerCase() ?? "not_configured";
      if (normalizedStatus !== filters.status) {
        return false;
      }
    }

    if (!normalizedQuery) {
      return true;
    }

    return item.searchableText.includes(normalizedQuery);
  });
};

export const getSelectedReconstructionManifestNode = (
  items: ReconstructionManifestNode[],
  selectedNodeId: string | null
): ReconstructionManifestNode | null => {
  if (items.length === 0) {
    return null;
  }

  if (selectedNodeId) {
    const matched = items.find((item) => item.id === selectedNodeId);
    if (matched) {
      return matched;
    }
  }

  return items[0] ?? null;
};

export const getComponentResolutionStructureKindOptions = (
  elements: ComponentResolutionResult[]
): string[] =>
  Array.from(new Set(elements.map((element) => element.structureKind))).sort();

export const getComponentResolutionComponentFamilyOptions = (
  elements: ComponentResolutionResult[]
): string[] =>
  Array.from(
    new Set(
      elements
        .map((element) => element.selectedComponentName)
        .filter((value): value is string => typeof value === "string" && value.length > 0)
    )
  ).sort();

export const filterComponentResolutionResults = (
  elements: ComponentResolutionResult[],
  filters: ComponentResolutionExplorerFilters
): ComponentResolutionResult[] => {
  const normalizedQuery = normalizeSearchText(filters.searchQuery);

  return elements.filter((element) => {
    if (filters.status !== "all" && element.status.toLowerCase() !== filters.status) {
      return false;
    }

    if (
      filters.publication !== "all" &&
      (element.publicationStatus?.toLowerCase() ?? "unknown") !== filters.publication
    ) {
      return false;
    }

    if (filters.structureKind !== "all" && element.structureKind !== filters.structureKind) {
      return false;
    }

    if (
      filters.componentFamily !== "all" &&
      element.selectedComponentName !== filters.componentFamily
    ) {
      return false;
    }

    if (filters.crossFileEligibleOnly && !element.crossFileEligible) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const searchableText = [
      element.id,
      element.structureNodeId,
      element.structureKind,
      element.structureName,
      element.selectedComponentName,
      element.selectedComponentSetName,
      element.publicationStatus,
      element.status,
      element.unresolvedReason,
      element.unresolvedSuggestedAction,
      ...element.selectedVariantSummary,
      ...element.componentPropertySummary,
      ...element.textAssignmentSummary,
      ...element.instanceSwapSummary,
      ...element.evidenceSummary,
      ...element.alternativeComponents,
      ...element.childSignature,
      ...element.layoutSummary
    ]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedQuery);
  });
};

export const getSelectedComponentResolutionResult = (
  elements: ComponentResolutionResult[],
  selectedResolutionId: string | null
): ComponentResolutionResult | null => {
  if (elements.length === 0) {
    return null;
  }

  if (selectedResolutionId) {
    const matched = elements.find((element) => element.id === selectedResolutionId);
    if (matched) {
      return matched;
    }
  }

  return elements[0] ?? null;
};

export const getComponentMatchTypeOptions = (
  elements: ComponentMatchResult[]
): ComponentMatchResult["matchType"][] =>
  Array.from(new Set(elements.map((element) => element.matchType))).sort();

export const filterComponentMatchResults = (
  elements: ComponentMatchResult[],
  capturedElements: CapturedUiElement[],
  classifiedElements: ClassifiedUiElement[],
  filters: ComponentMatchExplorerFilters
): ComponentMatchResult[] => {
  const normalizedQuery = normalizeSearchText(filters.searchQuery);
  const capturedElementById = new Map(
    capturedElements.map((element) => [element.id, element] as const)
  );
  const classificationById = new Map(
    classifiedElements.map((element) => [element.id, element] as const)
  );

  return elements.filter((element) => {
    if (
      filters.matchType !== "all" &&
      element.matchType.toLowerCase() !== filters.matchType
    ) {
      return false;
    }

    if (
      filters.confidence !== "all" &&
      element.confidenceLabel.toLowerCase() !== filters.confidence
    ) {
      return false;
    }

    if (filters.reviewRequiredOnly && !element.reviewRequired) {
      return false;
    }

    if (filters.hasSuggestionOnly && !element.suggestedComponentId) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const linkedCapturedElement = capturedElementById.get(element.capturedElementId);
    const linkedClassification = classificationById.get(element.classificationId);
    const searchableText = [
      element.id,
      element.productionElementType,
      element.classifiedType,
      element.suggestedComponentName,
      element.suggestedComponentSetName,
      element.matchType,
      element.confidenceLabel,
      element.reasoningSummary,
      element.recommendedAction,
      element.designSystemGapId,
      ...element.matchedProperties,
      ...element.mismatchedProperties,
      ...element.alternativeComponents,
      linkedCapturedElement?.textPreview,
      linkedCapturedElement?.selector,
      linkedClassification?.primaryType
    ]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedQuery);
  });
};

export const getSelectedComponentMatchResult = (
  elements: ComponentMatchResult[],
  selectedMatchId: string | null
): ComponentMatchResult | null => {
  if (elements.length === 0) {
    return null;
  }

  if (selectedMatchId) {
    const matched = elements.find((element) => element.id === selectedMatchId);
    if (matched) {
      return matched;
    }
  }

  return elements[0] ?? null;
};

export const getComponentMatchForCapturedElement = (
  elements: ComponentMatchResult[],
  capturedElementId: string | null
): ComponentMatchResult | null => {
  if (!capturedElementId) {
    return null;
  }

  return (
    elements.find((element) => element.capturedElementId === capturedElementId) ??
    null
  );
};

export const getComponentMatchForClassification = (
  elements: ComponentMatchResult[],
  classificationId: string | null
): ComponentMatchResult | null => {
  if (!classificationId) {
    return null;
  }

  return (
    elements.find((element) => element.classificationId === classificationId) ??
    null
  );
};

export const getReviewQueueItems = (
  snapshot: DashboardSnapshot | null
): ReviewQueueItem[] => snapshot?.reviewQueueItems ?? [];

export const getDesignSystemGapItems = (
  snapshot: DashboardSnapshot | null
): DesignSystemGapItem[] => snapshot?.designSystemGapItems ?? [];

export const filterReviewQueueItems = (
  items: ReviewQueueItem[],
  capturedElements: CapturedUiElement[],
  classifiedElements: ClassifiedUiElement[],
  componentMatchResults: ComponentMatchResult[],
  filters: ReviewQueueExplorerFilters
): ReviewQueueItem[] => {
  const normalizedQuery = normalizeSearchText(filters.searchQuery);
  const capturedElementById = new Map(
    capturedElements.map((element) => [element.id, element] as const)
  );
  const classificationById = new Map(
    classifiedElements.map((element) => [element.id, element] as const)
  );

  return items.filter((item) => {
    if (
      filters.reviewType !== "all" &&
      getReviewTypeFilterValue(item.reviewType) !== filters.reviewType
    ) {
      return false;
    }

    if (
      filters.priority !== "all" &&
      item.priority.toLowerCase() !== filters.priority
    ) {
      return false;
    }

    if (
      filters.severity !== "all" &&
      item.severity.toLowerCase() !== filters.severity
    ) {
      return false;
    }

    if (filters.status !== "all" && item.status.toLowerCase() !== filters.status) {
      return false;
    }

    if (filters.blockingOnly && !item.blocking) {
      return false;
    }

    if (filters.linkedGapOnly && !item.designSystemGapId) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const linkedCapturedElement = capturedElementById.get(item.capturedElementId);
    const linkedClassification = classificationById.get(item.classificationId);
    const linkedComponentMatch = item.componentMatchId
      ? componentMatchResults.find((element) => element.id === item.componentMatchId)
      : undefined;
    const searchableText = [
      item.id,
      item.productionElementType,
      item.classifiedType,
      item.textPreview,
      item.reviewType,
      item.suggestedComponentName,
      item.priority,
      item.severity,
      item.status,
      item.statusLabel,
      item.blocking ? "blocking" : "non-blocking",
      item.reasonSummary,
      item.impactSummary,
      item.recommendedComponentName,
      item.recommendedAction,
      item.designSystemGapId,
      ...item.evidenceSummary,
      ...item.candidateComponents,
      ...item.decisionOptions,
      linkedCapturedElement?.selector,
      linkedClassification?.primaryType,
      linkedComponentMatch?.suggestedComponentName
    ]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedQuery);
  });
};

export const getSelectedReviewQueueItem = (
  items: ReviewQueueItem[],
  selectedReviewId: string | null
): ReviewQueueItem | null => {
  if (items.length === 0) {
    return null;
  }

  if (selectedReviewId) {
    const matched = items.find((item) => item.id === selectedReviewId);
    if (matched) {
      return matched;
    }
  }

  return items[0] ?? null;
};

export const filterDesignSystemGapItems = (
  items: DesignSystemGapItem[],
  capturedElements: CapturedUiElement[],
  classifiedElements: ClassifiedUiElement[],
  componentMatchResults: ComponentMatchResult[],
  reviewQueueItems: ReviewQueueItem[],
  filters: DesignSystemGapExplorerFilters
): DesignSystemGapItem[] => {
  const normalizedQuery = normalizeSearchText(filters.searchQuery);
  const capturedElementById = new Map(
    capturedElements.map((element) => [element.id, element] as const)
  );
  const classificationById = new Map(
    classifiedElements.map((element) => [element.id, element] as const)
  );
  const componentMatchById = new Map(
    componentMatchResults.map((item) => [item.id, item] as const)
  );
  const reviewItemById = new Map(
    reviewQueueItems.map((item) => [item.id, item] as const)
  );

  return items.filter((item) => {
    if (
      filters.gapType !== "all" &&
      getDesignSystemGapTypeFilterValue(item.gapType) !== filters.gapType
    ) {
      return false;
    }

    if (
      filters.severity !== "all" &&
      item.severity.toLowerCase() !== filters.severity
    ) {
      return false;
    }

    if (
      filters.priority !== "all" &&
      item.priority.toLowerCase() !== filters.priority
    ) {
      return false;
    }

    if (
      filters.status !== "all" &&
      getDesignSystemGapStatusFilterValue(item.gapStatus) !== filters.status
    ) {
      return false;
    }

    if (filters.legacyOnly && !item.legacyPattern) {
      return false;
    }

    if (filters.hasCandidateOnly && !item.candidateComponentName) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const linkedCapturedElement = capturedElementById.get(item.capturedElementId);
    const linkedClassification = classificationById.get(item.classificationId);
    const linkedComponentMatch = componentMatchById.get(item.componentMatchId);
    const linkedReviewItem = item.reviewItemId
      ? reviewItemById.get(item.reviewItemId)
      : undefined;
    const searchableText = [
      item.id,
      item.gapType,
      item.title,
      item.description,
      item.severity,
      item.priority,
      item.gapStatus,
      item.recommendedAction,
      item.candidateComponentName,
      item.candidateVariantName,
      item.compositionSuggestion,
      item.legacyPattern ? "legacy" : "modern",
      item.impactSummary,
      ...item.evidenceSummary,
      ...item.affectedProperties,
      linkedCapturedElement?.textPreview,
      linkedCapturedElement?.selector,
      linkedClassification?.primaryType,
      linkedComponentMatch?.suggestedComponentName,
      linkedReviewItem?.reasonSummary
    ]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedQuery);
  });
};

export const getSelectedDesignSystemGapItem = (
  items: DesignSystemGapItem[],
  selectedGapId: string | null
): DesignSystemGapItem | null => {
  if (items.length === 0) {
    return null;
  }

  if (selectedGapId) {
    const matched = items.find((item) => item.id === selectedGapId);
    if (matched) {
      return matched;
    }
  }

  return items[0] ?? null;
};

export const getDesignSystemGapForCapturedElement = (
  items: DesignSystemGapItem[],
  capturedElementId: string | null
): DesignSystemGapItem | null => {
  if (!capturedElementId) {
    return null;
  }

  return items.find((item) => item.capturedElementId === capturedElementId) ?? null;
};

export const getDesignSystemGapForClassification = (
  items: DesignSystemGapItem[],
  classificationId: string | null
): DesignSystemGapItem | null => {
  if (!classificationId) {
    return null;
  }

  return items.find((item) => item.classificationId === classificationId) ?? null;
};

export const isDashboardSnapshot = (value: unknown): value is DashboardSnapshot => {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<DashboardSnapshot>;
  return (
    typeof candidate.runId === "string" &&
    typeof candidate.status === "string" &&
    Array.isArray(candidate.stageStatuses) &&
    typeof candidate.projectId === "string" &&
    typeof candidate.productId === "string" &&
    typeof candidate.productionUrl === "string" &&
    typeof candidate.summary === "object" &&
    candidate.summary !== null
  );
};

export const stringifyRawResponse = (value: unknown): string =>
  JSON.stringify(value, null, 2);

export const buildRealModeRequestPath = (
  basePath: "/api/analysis/preflight" | "/api/analysis/real",
  runtimeOverrides?: RealModeRuntimeOverrides | null
): string => {
  if (!runtimeOverrides) {
    return basePath;
  }

  const params = new URLSearchParams({
    productionUrl: runtimeOverrides.productionUrl,
    figmaLink: runtimeOverrides.figmaLink,
    figmaFileKey: runtimeOverrides.figmaFileKey
  });

  if (runtimeOverrides.destinationLink) {
    params.set("destinationLink", runtimeOverrides.destinationLink);
  }

  if (runtimeOverrides.destinationFileKey) {
    params.set("destinationFileKey", runtimeOverrides.destinationFileKey);
  }

  return `${basePath}?${params.toString()}`;
};

const buildGenerationRequestPath = (
  mode: WorkspaceMode,
  runtimeOverrides?: RealModeRuntimeOverrides | null
): string =>
  mode === "fixture"
    ? "/api/generation/fixture"
    : buildRealModeRequestPath("/api/analysis/real", runtimeOverrides).replace(
        "/api/analysis/real",
        "/api/generation/real"
      );

const buildGenerationJobsPath = (
  runtimeOverrides?: RealModeRuntimeOverrides | null
): string =>
  buildRealModeRequestPath("/api/analysis/real", runtimeOverrides).replace(
    "/api/analysis/real",
    "/api/generation/jobs"
  );

const buildGenerationJobStatusPath = (jobId: string): string =>
  `/api/generation/jobs/${encodeURIComponent(jobId)}`;

const isRealGenerationSessionSnapshot = (
  value: unknown
): value is RealGenerationSessionSnapshot =>
  Boolean(
    value &&
      typeof value === "object" &&
      "snapshot" in value &&
      "job" in value &&
      isDashboardSnapshot((value as { snapshot?: unknown }).snapshot) &&
      typeof (value as { job?: GenerationJobSnapshot }).job?.jobId === "string"
  );

export const getAnalysisSourceSummary = (
  draft: RunSetupDraft | null
): {
  actionLabel: string;
  productionUrlLabel: string;
  figmaSourceLabel: string;
  destinationLabel?: string;
  configurationSourceLabel: string;
} | null => {
  if (!draft) {
    return null;
  }

  const destinationLabel = draft.destinationFileLabel ?? draft.destinationLink;

  return {
    actionLabel: "Analyze & Audit",
    productionUrlLabel: draft.productionUrl,
    figmaSourceLabel: draft.figmaFileLabel ?? draft.figmaLink,
    ...(destinationLabel ? { destinationLabel } : {}),
    configurationSourceLabel: "Run setup"
  };
};

export const createSafeErrorFromHttp = (
  status: number,
  payload: unknown
): AnalysisUiError => {
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    typeof (payload as { error?: unknown }).error === "string"
  ) {
    const details =
      "checks" in payload && Array.isArray((payload as { checks?: unknown }).checks)
        ? ((payload as { checks: Array<{ name?: unknown; detail?: unknown }> }).checks
            .map((check) =>
              typeof check.name === "string" && typeof check.detail === "string"
                ? `${check.name}: ${check.detail}`
                : null
            )
            .filter((value): value is string => Boolean(value)))
        : undefined;

    return {
      title: status === 412 ? "Real mode is blocked." : "Analysis request failed.",
      message: (payload as { error: string }).error,
      ...(details && details.length > 0 ? { details } : {})
    };
  }

  return {
    title: "Analysis request failed.",
    message: `The server returned HTTP ${status}.`
  };
};

export const createSafeErrorFromThrownValue = (
  error: unknown
): AnalysisUiError => {
  if (error instanceof DOMException && error.name === "AbortError") {
    return {
      title: "Analysis request cancelled.",
      message: "The analysis request was cancelled before a complete response was received."
    };
  }

  if (error instanceof Error && error.message === "CLIENT_TIMEOUT") {
    return {
      title: "Analysis timed out in the browser.",
      message:
        "The analysis exceeded the browser-side timeout before a complete response was received."
    };
  }

  if (error instanceof Error && error.message === "EMPTY_RESPONSE") {
    return {
      title: "Analysis connection ended early.",
      message:
        "The analysis connection ended before a complete response was received. Your Production Capture may still have completed. Review server diagnostics before retrying."
    };
  }

  if (error instanceof Error && error.message === "INVALID_JSON") {
    return {
      title: "Analysis response was invalid.",
      message: "The server response could not be parsed as valid JSON."
    };
  }

  return {
    title: "Analysis request failed.",
    message:
      "The browser could not complete the analysis request. Check connectivity or server diagnostics and try again."
  };
};

export class AnalysisRequestManager {
  private activeController: AbortController | null = null;
  private inFlight = false;

  public constructor(
    private readonly fetchImpl: typeof fetch,
    private readonly createTimer: (
      callback: () => void,
      delay: number
    ) => ReturnType<typeof setTimeout> = (callback, delay) => globalThis.setTimeout(callback, delay),
    private readonly clearTimer: (
      timeoutId: ReturnType<typeof setTimeout>
    ) => void = (timeoutId) => globalThis.clearTimeout(timeoutId)
  ) {}

  public isRunning(): boolean {
    return this.inFlight;
  }

  public cancel(): boolean {
    if (!this.activeController) {
      return false;
    }

    this.activeController.abort();
    this.activeController = null;
    this.inFlight = false;
    return true;
  }

  public async run(input: {
    mode: WorkspaceMode;
    timeoutMs: number;
    runtimeOverrides?: RealModeRuntimeOverrides | null;
  }): Promise<AnalysisRunResult> {
    return this.executeRequest({
      path:
        input.mode === "fixture"
          ? "/api/analysis/fixture"
          : buildRealModeRequestPath("/api/analysis/real", input.runtimeOverrides),
      method: "GET",
      timeoutMs: input.timeoutMs
    });
  }

  public async generate(input: {
    mode: WorkspaceMode;
    timeoutMs: number;
    runtimeOverrides?: RealModeRuntimeOverrides | null;
    dryRun?: boolean;
  }): Promise<AnalysisRunResult> {
    return this.executeRequest({
      path: buildGenerationRequestPath(input.mode, input.runtimeOverrides),
      method: "POST",
      timeoutMs: input.timeoutMs,
      body: JSON.stringify({
        dryRun: Boolean(input.dryRun)
      })
    });
  }

  public async startRealGenerationJob(input: {
    timeoutMs: number;
    runtimeOverrides?: RealModeRuntimeOverrides | null;
    dryRun?: boolean;
    analysisRunId?: string | null;
  }): Promise<RealGenerationSessionResult> {
    return this.executeSessionRequest({
      path: buildGenerationJobsPath(input.runtimeOverrides),
      method: "POST",
      timeoutMs: input.timeoutMs,
      body: JSON.stringify({
        dryRun: Boolean(input.dryRun),
        ...(input.analysisRunId ? { analysisRunId: input.analysisRunId } : {})
      })
    });
  }

  public async getRealGenerationJob(input: {
    jobId: string;
    timeoutMs: number;
  }): Promise<RealGenerationSessionResult> {
    return this.executeSessionRequest({
      path: buildGenerationJobStatusPath(input.jobId),
      method: "GET",
      timeoutMs: input.timeoutMs
    });
  }

  private async executeRequest(input: {
    path: string;
    method: "GET" | "POST";
    timeoutMs: number;
    body?: string;
  }): Promise<AnalysisRunResult> {
    if (this.inFlight) {
      return {
        ok: false,
        durationMs: 0,
        error: {
          title: "Analysis already running.",
          message: "Wait for the active analysis request to finish before starting another one."
        }
      };
    }

    const controller = new AbortController();
    this.activeController = controller;
    this.inFlight = true;
    const startedAt = Date.now();
    const timeout = this.createTimer(() => {
      controller.abort();
    }, input.timeoutMs);
    let settledResult: AnalysisRunResult | null = null;

    try {
      const response = await this.fetchImpl(input.path, {
        method: input.method,
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          ...(input.method === "POST"
            ? { "Content-Type": "application/json" }
            : {})
        },
        ...(input.body ? { body: input.body } : {})
      });

      const rawResponse = await response.text();

      if (!rawResponse.trim()) {
        throw new Error("EMPTY_RESPONSE");
      }

      let parsed: unknown;

      try {
        parsed = JSON.parse(rawResponse);
      } catch {
        throw new Error("INVALID_JSON");
      }

      if (!response.ok) {
        settledResult = {
          ok: false,
          rawResponse,
          durationMs: Date.now() - startedAt,
          error: createSafeErrorFromHttp(response.status, parsed)
        };
        return settledResult;
      }

      if (!isDashboardSnapshot(parsed)) {
        throw new Error("INVALID_JSON");
      }

      settledResult = {
        ok: true,
        snapshot: parsed,
        rawResponse,
        durationMs: Date.now() - startedAt
      };
      return settledResult;
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      const abortedByTimeout = durationMs >= input.timeoutMs;
      const normalizedError =
        abortedByTimeout && error instanceof DOMException && error.name === "AbortError"
          ? createSafeErrorFromThrownValue(new Error("CLIENT_TIMEOUT"))
          : createSafeErrorFromThrownValue(error);

      settledResult = {
        ok: false,
        durationMs,
        error: normalizedError
      };
      return settledResult;
    } finally {
      try {
        this.clearTimer(timeout);
      } catch {
        if (!settledResult) {
          settledResult = {
            ok: false,
            durationMs: Date.now() - startedAt,
            error: {
              title: "Analysis request failed.",
              message:
                "The browser could not complete the analysis request. Check connectivity or server diagnostics and try again."
            }
          };
        }
      }
      if (this.activeController === controller) {
        this.activeController = null;
      }
      this.inFlight = false;
    }
  }

  private async executeSessionRequest(input: {
    path: string;
    method: "GET" | "POST";
    timeoutMs: number;
    body?: string;
  }): Promise<RealGenerationSessionResult> {
    if (this.inFlight) {
      return {
        ok: false,
        durationMs: 0,
        error: {
          title: "Analysis already running.",
          message: "Wait for the active analysis request to finish before starting another one."
        }
      };
    }

    const controller = new AbortController();
    this.activeController = controller;
    this.inFlight = true;
    const startedAt = Date.now();
    const timeout = this.createTimer(() => {
      controller.abort();
    }, input.timeoutMs);

    try {
      const response = await this.fetchImpl(input.path, {
        method: input.method,
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          ...(input.method === "POST"
            ? { "Content-Type": "application/json" }
            : {})
        },
        ...(input.body ? { body: input.body } : {})
      });

      const rawResponse = await response.text();

      if (!rawResponse.trim()) {
        throw new Error("EMPTY_RESPONSE");
      }

      let parsed: unknown;

      try {
        parsed = JSON.parse(rawResponse);
      } catch {
        throw new Error("INVALID_JSON");
      }

      if (!response.ok) {
        return {
          ok: false,
          rawResponse,
          durationMs: Date.now() - startedAt,
          error: createSafeErrorFromHttp(response.status, parsed)
        };
      }

      if (!isRealGenerationSessionSnapshot(parsed)) {
        throw new Error("INVALID_JSON");
      }

      return {
        ok: true,
        session: parsed,
        rawResponse,
        durationMs: Date.now() - startedAt
      };
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      const abortedByTimeout = durationMs >= input.timeoutMs;
      const normalizedError =
        abortedByTimeout && error instanceof DOMException && error.name === "AbortError"
          ? createSafeErrorFromThrownValue(new Error("CLIENT_TIMEOUT"))
          : createSafeErrorFromThrownValue(error);

      return {
        ok: false,
        durationMs,
        error: normalizedError
      };
    } finally {
      this.clearTimer(timeout);
      if (this.activeController === controller) {
        this.activeController = null;
      }
      this.inFlight = false;
    }
  }
}
