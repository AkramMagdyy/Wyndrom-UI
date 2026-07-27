import {
  CURRENT_SCHEMA_VERSION,
  ComponentMatchReportSchema,
  ComponentMatchRequestSchema,
  ComponentMatchSchema,
  DomainError,
  assertSupportedSchemaVersion,
  createStableId,
  err,
  ok,
  type AdaptationRecommendation,
  type ClassifiedElementResult,
  type CompoundClassification,
  type ComponentMatch,
  type ComponentMatchReport,
  type ComponentMatchRequest,
  type DesignSystemGap,
  type DomainError as DomainErrorType,
  type ElementMatchResult,
  type FigmaComponentCategory,
  type FigmaDesignSystemCatalog,
  type LegacyFinding,
  type MatchEvidence,
  type MatchCandidateEvaluation,
  type MatchOverride,
  type MatchReviewItem,
  type MatchingCandidate,
  type PatternClassification,
  type PatternMatchResult,
  type Result,
  type UIClassificationResult
} from "@wyndrom/shared-types";

const MATCHING_RULE_SET_VERSION = "1.0.0";
const MATCHING_ENGINE_VERSION = "1.0.0";

type MatchStatus = ElementMatchResult["status"];
type ComponentScope = ComponentMatchRequest["matchingOptions"]["allowedComponentScopes"][number];
type ClassificationConfidenceLevel = MatchCandidateEvaluation["score"]["confidenceLevel"];
type FigmaComponentDefinition = FigmaDesignSystemCatalog["components"][number];
type MatchDimensionScoreBreakdown = MatchCandidateEvaluation["score"]["breakdown"];
type MatchDimensionWeight = MatchCandidateEvaluation["score"]["weights"];
type VisualDifferenceSeverity = MatchCandidateEvaluation["differences"][number]["severity"];

const DEFAULT_WEIGHTS: MatchDimensionWeight = {
  semanticCompatibility: 0.25,
  structuralCompatibility: 0.25,
  behavioralCompatibility: 0.15,
  propertyCompatibility: 0.15,
  variantCompatibility: 0.05,
  visualCompatibility: 0.1,
  contextCompatibility: 0.03,
  governanceCompatibility: 0.02
};

const categoryCandidateMap: Record<
  ClassifiedElementResult["category"],
  FigmaComponentCategory[]
> = {
  BUTTON: ["BUTTON"],
  PRIMARY_BUTTON: ["BUTTON"],
  SECONDARY_BUTTON: ["BUTTON"],
  TERTIARY_BUTTON: ["BUTTON"],
  GHOST_BUTTON: ["BUTTON"],
  DANGER_BUTTON: ["BUTTON"],
  ICON_BUTTON: ["ICON_BUTTON", "BUTTON"],
  SPLIT_BUTTON: ["BUTTON"],
  TOGGLE_BUTTON: ["BUTTON", "TAB"],
  FLOATING_ACTION_BUTTON: ["BUTTON", "ICON_BUTTON"],
  LINK: ["BUTTON", "NAVIGATION"],
  ACTION_LINK: ["BUTTON", "NAVIGATION"],
  INPUT: ["INPUT", "TEXT_AREA"],
  TEXT_INPUT: ["INPUT"],
  PASSWORD_INPUT: ["INPUT"],
  NUMBER_INPUT: ["INPUT"],
  SEARCH_INPUT: ["SEARCH", "INPUT"],
  DATE_INPUT: ["INPUT"],
  TIME_INPUT: ["INPUT"],
  DATE_TIME_INPUT: ["INPUT"],
  FILE_INPUT: ["INPUT"],
  TEXT_AREA: ["TEXT_AREA", "INPUT"],
  SELECT: ["SELECT"],
  COMBOBOX: ["SELECT", "INPUT"],
  AUTOCOMPLETE: ["SEARCH", "INPUT", "SELECT"],
  CHECKBOX: ["CHECKBOX"],
  RADIO: ["RADIO"],
  SWITCH: ["SWITCH"],
  SLIDER: ["FOUNDATION", "INPUT"],
  RANGE_CONTROL: ["FOUNDATION", "INPUT"],
  FORM_FIELD: ["INPUT", "TEXT_AREA", "SELECT"],
  FIELD_LABEL: ["FOUNDATION"],
  HELPER_TEXT: ["FOUNDATION"],
  VALIDATION_MESSAGE: ["FOUNDATION", "STATUS_INDICATOR"],
  ERROR_MESSAGE: ["STATUS_INDICATOR", "FOUNDATION"],
  NAVIGATION: ["NAVIGATION", "SIDEBAR"],
  NAVIGATION_ITEM: ["NAVIGATION", "SIDEBAR"],
  SIDEBAR: ["SIDEBAR", "NAVIGATION"],
  SIDEBAR_ITEM: ["SIDEBAR", "NAVIGATION"],
  TOP_NAVIGATION: ["HEADER", "NAVIGATION"],
  BREADCRUMB: ["NAVIGATION"],
  BREADCRUMB_ITEM: ["NAVIGATION"],
  TAB_LIST: ["TAB"],
  TAB: ["TAB"],
  MENU: ["NAVIGATION"],
  MENU_ITEM: ["NAVIGATION"],
  DROPDOWN_MENU: ["NAVIGATION", "SELECT"],
  PAGINATION: ["PAGINATION"],
  PAGINATION_ITEM: ["PAGINATION", "BUTTON"],
  STEP_INDICATOR: ["FOUNDATION", "STATUS_INDICATOR"],
  TEXT: ["FOUNDATION"],
  HEADING: ["FOUNDATION"],
  PARAGRAPH: ["FOUNDATION"],
  LABEL: ["FOUNDATION"],
  CAPTION: ["FOUNDATION"],
  ICON: ["ICON"],
  IMAGE: ["FOUNDATION"],
  AVATAR: ["FOUNDATION"],
  BADGE: ["BADGE", "STATUS_INDICATOR"],
  STATUS_BADGE: ["STATUS_INDICATOR", "BADGE"],
  TAG: ["BADGE"],
  CHIP: ["BADGE"],
  TOOLTIP: ["TOOLTIP"],
  KEY_VALUE: ["FOUNDATION"],
  STATISTIC: ["FOUNDATION"],
  PROGRESS_BAR: ["FOUNDATION"],
  PROGRESS_INDICATOR: ["FOUNDATION", "STATUS_INDICATOR"],
  DIVIDER: ["FOUNDATION"],
  CARD: ["CARD"],
  PANEL: ["CARD"],
  SECTION: ["CARD", "FOUNDATION"],
  TOOLBAR: ["HEADER", "NAVIGATION"],
  FILTER_BAR: ["FILTER"],
  ACTION_GROUP: ["BUTTON", "FOUNDATION"],
  FORM_GROUP: ["INPUT", "FOUNDATION"],
  FIELD_GROUP: ["INPUT", "FOUNDATION"],
  LIST: ["FOUNDATION", "NAVIGATION"],
  LIST_ITEM: ["FOUNDATION", "NAVIGATION"],
  ACCORDION: ["FOUNDATION"],
  ACCORDION_ITEM: ["FOUNDATION"],
  TABLE: ["TABLE"],
  TABLE_HEADER: ["TABLE_HEADER", "TABLE"],
  TABLE_BODY: ["TABLE"],
  TABLE_ROW: ["TABLE_ROW", "TABLE"],
  TABLE_HEADER_ROW: ["TABLE_HEADER", "TABLE_ROW", "TABLE"],
  TABLE_CELL: ["TABLE_CELL", "TABLE"],
  TABLE_HEADER_CELL: ["TABLE_HEADER", "TABLE_CELL", "TABLE"],
  TABLE_SELECTION_CELL: ["TABLE_CELL", "TABLE"],
  TABLE_STATUS_CELL: ["TABLE_CELL", "STATUS_INDICATOR", "BADGE"],
  TABLE_ACTION_CELL: ["TABLE_CELL", "BUTTON"],
  DATA_GRID: ["TABLE"],
  DATA_GRID_ROW: ["TABLE_ROW", "TABLE"],
  DATA_GRID_CELL: ["TABLE_CELL", "TABLE"],
  ALERT: ["STATUS_INDICATOR"],
  NOTIFICATION: ["STATUS_INDICATOR"],
  TOAST: ["STATUS_INDICATOR"],
  EMPTY_STATE: ["EMPTY_STATE"],
  LOADING_STATE: ["FOUNDATION"],
  SKELETON: ["FOUNDATION"],
  ERROR_STATE: ["STATUS_INDICATOR"],
  SUCCESS_STATE: ["STATUS_INDICATOR"],
  WARNING_STATE: ["STATUS_INDICATOR"],
  INFO_STATE: ["STATUS_INDICATOR"],
  MODAL: ["MODAL"],
  DIALOG: ["MODAL"],
  DRAWER: ["DRAWER"],
  POPOVER: ["TOOLTIP"],
  DROPDOWN: ["SELECT", "NAVIGATION"],
  CONTEXT_MENU: ["NAVIGATION"],
  OVERLAY: ["MODAL", "DRAWER", "TOOLTIP"],
  BACKDROP: ["FOUNDATION"],
  PRODUCT_SPECIFIC_COMPONENT: ["PRODUCT_SPECIFIC"],
  COMPOUND_COMPONENT: ["PRODUCT_SPECIFIC", "FOUNDATION"],
  DECORATIVE_ELEMENT: ["FOUNDATION", "ICON"],
  UNKNOWN: ["UNKNOWN", "FOUNDATION"],
  UNCLASSIFIED: ["UNKNOWN", "FOUNDATION"]
};

export interface MatchRequestStore {
  saveRequest(request: ComponentMatchRequest): Promise<void>;
}

export interface MatchResultStore {
  save(match: ComponentMatch): Promise<void>;
  getById(id: string): Promise<ComponentMatch | undefined>;
  getByClassificationId?(classificationId: string): Promise<ComponentMatch | undefined>;
  list?(): Promise<ComponentMatch[]>;
}

export interface MatchOverrideStore {
  save(override: MatchOverride): Promise<void>;
  getById(id: string): Promise<MatchOverride | undefined>;
  listByMatchingId?(matchingId: string): Promise<MatchOverride[]>;
}

export interface MatchingPersistence {
  requests?: MatchRequestStore;
  results?: MatchResultStore;
  overrides?: MatchOverrideStore;
}

export interface ComponentMatchingService {
  match(
    request: ComponentMatchRequest,
    classification: UIClassificationResult,
    catalog: FigmaDesignSystemCatalog
  ): Promise<Result<ComponentMatch, DomainErrorType>>;
}

interface MatchingStageDuration {
  stage: string;
  durationMs: number;
}

interface MatchingContext {
  request: ComponentMatchRequest;
  classification: UIClassificationResult;
  catalog: FigmaDesignSystemCatalog;
  componentsById: Map<string, FigmaComponentDefinition>;
  stageDurations: MatchingStageDuration[];
  report?: ComponentMatchReport;
}

const round = (value: number, precision = 4): number =>
  Number(value.toFixed(precision));

const clamp = (value: number, min = 0, max = 1): number =>
  Math.max(min, Math.min(max, value));

const normalizeText = (value?: string): string =>
  value?.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() ?? "";

const stableSeed = (value: string): string => value.replace(/[^a-zA-Z0-9]/g, "");

const stage = <T>(
  context: MatchingContext,
  label: string,
  run: () => T
): T => {
  const startedAt = Date.now();
  const result = run();
  context.stageDurations.push({
    stage: label,
    durationMs: Date.now() - startedAt
  });
  return result;
};

const levelFromScore = (score: number): ClassificationConfidenceLevel =>
  score >= 0.85 ? "HIGH" : score >= 0.65 ? "MEDIUM" : score > 0 ? "LOW" : "UNKNOWN";

const scopeFromComponent = (component: FigmaComponentDefinition): ComponentScope => {
  if (component.deprecated) {
    return "deprecated";
  }

  if (
    component.inferredCategory.category === "PRODUCT_SPECIFIC" ||
    component.parentPath.some((part: string) => normalizeText(part).includes("product"))
  ) {
    return "product";
  }

  if (component.source === "local") {
    return "local";
  }

  return "core";
};

const makeEvidence = (
  source: MatchEvidence["source"],
  detail: string,
  productionElementIds: string[],
  relatedFigmaComponentIds: string[] = [],
  ruleId?: string
): MatchEvidence => ({
  source,
  detail,
  relatedProductionElementIds: productionElementIds,
  relatedFigmaComponentIds,
  ...(ruleId ? { ruleId } : {})
});

const categoryMatchScore = (
  productionCategory: ClassifiedElementResult["category"],
  candidateCategory: FigmaComponentCategory
): number => {
  const allowed = categoryCandidateMap[productionCategory] ?? ["UNKNOWN"];

  if (allowed[0] === candidateCategory) {
    return 1;
  }

  if (allowed.includes(candidateCategory)) {
    return 0.88;
  }

  if (candidateCategory === "FOUNDATION") {
    return 0.5;
  }

  if (candidateCategory === "UNKNOWN") {
    return 0.35;
  }

  return 0.1;
};

const scoreStructuralCompatibility = (
  element: ClassifiedElementResult,
  component: FigmaComponentDefinition
): number => {
  let score = 0.45;
  const roleTags = element.roleTags.map(normalizeText);
  const supportsButton = component.supportedElementTypes.includes("button");
  const supportsInput = component.supportedElementTypes.includes("input");
  const supportsTable = component.supportedElementTypes.includes("table");
  const supportsText = component.supportedElementTypes.includes("text");

  if (element.categoryGroup === "ACTIONS" && supportsButton) {
    score += 0.32;
  }

  if (element.categoryGroup === "FORM_CONTROLS" && supportsInput) {
    score += 0.32;
  }

  if (element.categoryGroup === "TABLES" && supportsTable) {
    score += 0.32;
  }

  if (element.categoryGroup === "DATA_DISPLAY" && supportsText) {
    score += 0.2;
  }

  if (roleTags.includes("icon-only") && component.visualSignature.hasIcon) {
    score += 0.08;
  }

  if (component.nestedComponents.length > 0 && element.categoryGroup === "TABLES") {
    score += 0.08;
  }

  if (component.structuralFingerprint.includes(normalizeText(element.category).split(" ")[0] ?? "")) {
    score += 0.07;
  }

  return clamp(score);
};

const scoreBehavioralCompatibility = (
  element: ClassifiedElementResult,
  component: FigmaComponentDefinition
): number => {
  let score = 0.55;
  const behaviorText = [
    ...element.positiveEvidence.map((item: ClassifiedElementResult["positiveEvidence"][number]) =>
      normalizeText(item.detail)
    ),
    ...element.negativeEvidence.map((item: ClassifiedElementResult["negativeEvidence"][number]) =>
      normalizeText(item.detail)
    )
  ].join(" ");
  const propertyNames = component.properties.map((item) => normalizeText(item.name));
  const variantAxes = component.variantAxes.map((item) => normalizeText(item.name));

  if (element.categoryGroup === "ACTIONS") {
    score += 0.18;
  }

  if (element.categoryGroup === "FORM_CONTROLS") {
    score += 0.12;
  }

  if (behaviorText.includes("disabled") && propertyNames.some((item) => item.includes("disabled"))) {
    score += 0.12;
  }

  if (behaviorText.includes("loading") && variantAxes.some((item) => item.includes("state"))) {
    score += 0.08;
  }

  if (component.inferredCategory.category === "STATUS_INDICATOR" && element.category === "STATUS_BADGE") {
    score += 0.12;
  }

  return clamp(score);
};

const deriveRequiredProperties = (element: ClassifiedElementResult): string[] => {
  const required = new Set<string>();

  if (
    element.category === "PRIMARY_BUTTON" ||
    element.category === "SECONDARY_BUTTON" ||
    element.category === "DANGER_BUTTON"
  ) {
    required.add("state");
  }

  if (element.category === "SEARCH_INPUT" || element.category === "TEXT_INPUT") {
    required.add("value");
  }

  if (element.reviewRequired) {
    required.add("review");
  }

  return Array.from(required);
};

const deriveRequiredVariants = (element: ClassifiedElementResult): string[] => {
  const variants: string[] = [];

  if (element.category === "STATUS_BADGE") {
    variants.push("State=Default");
  }

  return variants;
};

const scorePropertyCompatibility = (
  requiredProperties: string[],
  component: FigmaComponentDefinition
): { score: number; supported: string[]; missing: string[]; extra: string[] } => {
  const propertyNames = component.properties.map((item) => item.name);
  const supported = requiredProperties.filter((property) =>
    propertyNames.some((name: string) => normalizeText(name).includes(normalizeText(property)))
  );
  const missing = requiredProperties.filter((property: string) => !supported.includes(property));
  const extra = propertyNames.filter(
    (property: string) =>
      !requiredProperties.some((required: string) =>
        normalizeText(property).includes(normalizeText(required))
      )
  );
  const baseline = requiredProperties.length === 0 ? 0.8 : supported.length / requiredProperties.length;
  return {
    score: clamp(baseline + (requiredProperties.length === 0 ? 0.1 : 0)),
    supported,
    missing,
    extra
  };
};

const scoreVariantCompatibility = (
  requiredVariants: string[],
  component: FigmaComponentDefinition
): { score: number; missing: string[] } => {
  if (requiredVariants.length === 0) {
    return {
      score: component.variantAxes.length > 0 ? 0.85 : 0.7,
      missing: []
    };
  }

  const allOptions = [
    ...component.variants.map((variant) => `${variant.property}=${variant.value}`),
    ...component.variantAxes.flatMap((axis) =>
      axis.values.map((value) => `${axis.name}=${value}`)
    )
  ];
  const missing = requiredVariants.filter((variant) => !allOptions.includes(variant));
  const matched = requiredVariants.length - missing.length;

  return {
    score: clamp(matched / requiredVariants.length),
    missing
  };
};

const scoreVisualCompatibility = (
  element: ClassifiedElementResult,
  component: FigmaComponentDefinition
): { score: number; differences: MatchCandidateEvaluation["differences"] } => {
  let score = 0.68;
  const differences: MatchCandidateEvaluation["differences"] = [];
  const categoryLabel = normalizeText(element.category);
  const componentLabel = normalizeText(component.name);

  if (component.visualSignature.paddingDensity === "compact") {
    score += 0.1;
  }

  if (component.visualSignature.radius !== null) {
    score += component.visualSignature.radius <= 8 ? 0.08 : 0.04;
  }

  if (categoryLabel.includes("button") && componentLabel.includes("primary")) {
    differences.push({
      field: "height",
      productionValue: "36px",
      designSystemValue: component.dimensions ? `${component.dimensions.height}px` : undefined,
      severity: "CONFIGURABLE",
      note: "Existing density or sizing controls can align the button height."
    });
    score += 0.12;
  }

  if (component.visualSignature.hasIcon && element.roleTags.includes("icon-only")) {
    score += 0.08;
  }

  if (component.effects.length > 0) {
    score -= 0.03;
  }

  return {
    score: clamp(score),
    differences
  };
};

const scoreContextCompatibility = (
  element: ClassifiedElementResult,
  component: FigmaComponentDefinition
): number => {
  const contextText = [
    ...element.positiveEvidence.map((item) => normalizeText(item.detail)),
    ...element.traceability.contributingSources.map((item) => normalizeText(item.role))
  ].join(" ");
  const componentLabel = `${normalizeText(component.pageName)} ${normalizeText(component.name)}`;
  let score = 0.7;

  if (contextText.includes("table") && componentLabel.includes("table")) {
    score += 0.18;
  }

  if (contextText.includes("navigation") && componentLabel.includes("nav")) {
    score += 0.12;
  }

  if (contextText.includes("form") && component.inferredCategory.category === "INPUT") {
    score += 0.12;
  }

  return clamp(score);
};

const scoreGovernanceCompatibility = (
  component: FigmaComponentDefinition,
  scope: ComponentScope
): number => {
  let score = 0.9;

  if (component.deprecated) {
    score = 0.25;
  } else if (scope === "product") {
    score = 0.72;
  } else if (scope === "local") {
    score = 0.76;
  }

  if (component.warnings.length > 0) {
    score -= 0.06;
  }

  return clamp(score);
};

const computeOverallScore = (
  breakdown: MatchDimensionScoreBreakdown,
  weights: MatchDimensionWeight
): number =>
  round(
    breakdown.semanticCompatibility * weights.semanticCompatibility +
      breakdown.structuralCompatibility * weights.structuralCompatibility +
      breakdown.behavioralCompatibility * weights.behavioralCompatibility +
      breakdown.propertyCompatibility * weights.propertyCompatibility +
      breakdown.variantCompatibility * weights.variantCompatibility +
      breakdown.visualCompatibility * weights.visualCompatibility +
      breakdown.contextCompatibility * weights.contextCompatibility +
      breakdown.governanceCompatibility * weights.governanceCompatibility
  );

const resolveMatchStatus = (
  overall: number,
  breakdown: MatchDimensionScoreBreakdown,
  reviewRequired: boolean,
  legacyCandidate: boolean,
  hasPartialCompositionSignal: boolean
): MatchStatus => {
  if (legacyCandidate) {
    return "LEGACY_PRODUCTION_PATTERN";
  }

  if (
    breakdown.semanticCompatibility >= 0.92 &&
    breakdown.structuralCompatibility >= 0.88 &&
    breakdown.behavioralCompatibility >= 0.8 &&
    breakdown.propertyCompatibility >= 0.8 &&
    breakdown.visualCompatibility >= 0.75 &&
    breakdown.governanceCompatibility >= 0.8
  ) {
    return reviewRequired ? "REQUIRES_HUMAN_REVIEW" : "EXACT_MATCH";
  }

  if (
    overall >= 0.72 &&
    breakdown.semanticCompatibility >= 0.78 &&
    breakdown.structuralCompatibility >= 0.72
  ) {
    return reviewRequired ? "REQUIRES_HUMAN_REVIEW" : "STRUCTURAL_MATCH";
  }

  if (overall >= 0.58 && (hasPartialCompositionSignal || breakdown.structuralCompatibility >= 0.55)) {
    return reviewRequired ? "REQUIRES_HUMAN_REVIEW" : "PARTIAL_MATCH";
  }

  if (overall >= 0.45) {
    return "NEAR_MATCH";
  }

  return "NO_MATCH";
};

const createAdaptationRecommendations = (
  element: ClassifiedElementResult,
  evaluation: MatchCandidateEvaluation | undefined,
  reviewRequired: boolean
): AdaptationRecommendation[] => {
  if (!evaluation) {
    return [
      {
        adaptationId: createStableId("match", stableSeed(`candidate-${element.elementId}`)),
        type:
          element.category === "PRODUCT_SPECIFIC_COMPONENT"
            ? "CREATE_PRODUCT_EXTENSION"
            : "CREATE_CANDIDATE_COMPONENT",
        reason: "No reusable catalog component exceeded the configured acceptance threshold.",
        affectedProductionElements: [element.elementId],
        targetFigmaComponents: [],
        requiredProperties: [],
        requiredVariables: [],
        requiredVariants: [],
        expectedVisualImpact: "MAJOR",
        governanceImpact: "HIGH",
        reviewRequired: true,
        priority: "HIGH"
      }
    ];
  }

  const targetFigmaComponents = [evaluation.candidate.figmaComponentId];
  const missingProperties = evaluation.candidate.missingProperties;
  const variantGaps = evaluation.differences.filter((item) => item.field === "variant");

  switch (evaluation.status) {
    case "EXACT_MATCH":
      return [
        {
          adaptationId: createStableId("match", stableSeed(`reuse-${element.elementId}`)),
          type: "USE_EXISTING_VARIANT",
          reason: "The existing component can be reused directly within current governance rules.",
          affectedProductionElements: [element.elementId],
          targetFigmaComponents,
          requiredProperties: [],
          requiredVariables: [],
          requiredVariants: [],
          expectedVisualImpact: "NEGLIGIBLE",
          governanceImpact: "LOW",
          reviewRequired: false,
          priority: "LOW"
        }
      ];
    case "STRUCTURAL_MATCH":
      return [
        {
          adaptationId: createStableId("match", stableSeed(`adapt-${element.elementId}`)),
          type: missingProperties.length > 0 ? "CHANGE_COMPONENT_PROPERTIES" : "APPLY_EXISTING_VARIABLE_MODE",
          reason: "The component structure is reusable, but controlled configuration is still required.",
          affectedProductionElements: [element.elementId],
          targetFigmaComponents,
          requiredProperties: missingProperties,
          requiredVariables:
            evaluation.differences.some((item) => item.field === "height") ? ["density-mode"] : [],
          requiredVariants: [],
          expectedVisualImpact: "CONFIGURABLE",
          governanceImpact: "LOW",
          reviewRequired,
          priority: reviewRequired ? "HIGH" : "MEDIUM"
        }
      ];
    case "PARTIAL_MATCH":
      return [
        {
          adaptationId: createStableId("match", stableSeed(`compose-${element.elementId}`)),
          type: "COMPOSE_FROM_EXISTING_COMPONENTS",
          reason: "The closest candidate provides only part of the required structure or behavior.",
          affectedProductionElements: [element.elementId],
          targetFigmaComponents,
          requiredProperties: missingProperties,
          requiredVariables: [],
          requiredVariants: variantGaps.map((item) => item.designSystemValue ?? item.field),
          expectedVisualImpact: "MODERATE",
          governanceImpact: "MEDIUM",
          reviewRequired: true,
          priority: "HIGH"
        }
      ];
    case "LEGACY_PRODUCTION_PATTERN":
      return [
        {
          adaptationId: createStableId("match", stableSeed(`legacy-${element.elementId}`)),
          type: "NORMALIZE_TO_EXISTING_DESIGN_SYSTEM",
          reason: "Production appears to drift from the governed pattern and should not define a new standard automatically.",
          affectedProductionElements: [element.elementId],
          targetFigmaComponents,
          requiredProperties: [],
          requiredVariables: [],
          requiredVariants: [],
          expectedVisualImpact: "MODERATE",
          governanceImpact: "MEDIUM",
          reviewRequired: true,
          priority: "HIGH"
        }
      ];
    default:
      return [
        {
          adaptationId: createStableId("match", stableSeed(`review-${element.elementId}`)),
          type: "REQUIRES_DESIGN_REVIEW",
          reason: "Deterministic evidence is not strong enough to approve reuse without a human decision.",
          affectedProductionElements: [element.elementId],
          targetFigmaComponents,
          requiredProperties: missingProperties,
          requiredVariables: [],
          requiredVariants: [],
          expectedVisualImpact: "UNKNOWN",
          governanceImpact: "MEDIUM",
          reviewRequired: true,
          priority: "HIGH"
        }
      ];
  }
};

const createGap = (
  context: MatchingContext,
  element: ClassifiedElementResult,
  type: DesignSystemGap["type"],
  description: string,
  recommendedAction: string,
  severity: DesignSystemGap["severity"],
  relatedFigmaComponentIds: string[] = [],
  reviewRequired = true
): DesignSystemGap => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  id: createStableId("gap", stableSeed(`${type}-${element.elementId}`)),
  type,
  productionElementIds: [element.elementId],
  relatedFigmaComponentIds,
  description,
  evidence: [
    makeEvidence(
      "GOVERNANCE",
      description,
      [element.elementId],
      relatedFigmaComponentIds,
      "gap-detection"
    )
  ],
  severity,
  recommendedAction,
  governanceImpact: severity === "CRITICAL" || severity === "HIGH" ? "HIGH" : "MEDIUM",
  reviewRequired
});

const createLegacyFinding = (
  element: ClassifiedElementResult,
  evaluation: MatchCandidateEvaluation
): LegacyFinding => ({
  id: createStableId("legacy", stableSeed(element.elementId)),
  legacyFindingId: createStableId("legacy", stableSeed(`finding-${element.elementId}`)),
  productionElementIds: [element.elementId],
  recommendedFigmaComponent: evaluation.candidate.figmaComponentId,
  observedDifferences: evaluation.differences,
  evidence: [
    ...evaluation.positiveEvidence,
    ...evaluation.negativeEvidence
  ],
  confidence: evaluation.score.confidenceLevel,
  normalizationRecommendation:
    "Prefer the governed component and review whether production drift should be normalized.",
  visualFidelityImpact: evaluation.differences[0]?.severity ?? "MODERATE",
  reviewRequired: true
});

const createReviewItem = (
  element: ClassifiedElementResult,
  candidates: MatchCandidateEvaluation[],
  reason: string,
  impact: string,
  priority: MatchReviewItem["priority"] = "MEDIUM"
): MatchReviewItem => ({
  reviewId: createStableId("review", stableSeed(element.elementId)),
  productionElementIds: [element.elementId],
  candidateMatches: candidates.map((candidate) => candidate.candidate.figmaComponentId),
  recommendedMatch: candidates[0]?.candidate.figmaComponentId,
  reason,
  evidence: candidates.flatMap((candidate) => candidate.positiveEvidence.slice(0, 1)),
  impact,
  priority,
  status: "PENDING"
});

const createCandidate = (
  element: ClassifiedElementResult,
  component: FigmaComponentDefinition,
  reason: string,
  retrievalStage: MatchingCandidate["retrievalStage"],
  preliminaryScore: number,
  missingProperties: string[] = []
): MatchingCandidate => ({
  candidateId: createStableId(
    "match",
    stableSeed(`candidate-${element.elementId}-${component.id}`)
  ),
  productionElementId: element.elementId,
  figmaComponentId: component.id,
  ...(component.key ? { figmaComponentKey: component.key } : {}),
  ...(component.componentSetId ? { figmaComponentSetId: component.componentSetId } : {}),
  candidateCategory: component.inferredCategory.category,
  retrievalReasons: [reason],
  retrievalStage,
  preliminaryScore: round(preliminaryScore),
  sourceCatalogVersion: component.key ?? component.nodeReference.nodeId,
  supportedProperties: component.properties.map((item) => item.name),
  missingProperties,
  extraProperties: [],
  compatibleOverrides: component.variableBindings.length > 0 ? ["variable-mode"] : [],
  unsupportedRequirements: []
});

const hasProductSpecificSignal = (element: ClassifiedElementResult): boolean =>
  element.category === "PRODUCT_SPECIFIC_COMPONENT" ||
  element.domainTags.some((tag) => normalizeText(tag).includes("product"));

const createPatternMatch = (
  pattern: PatternClassification,
  elementMatches: ElementMatchResult[]
): PatternMatchResult => {
  const memberMatches = elementMatches.filter((match) =>
    pattern.memberElementIds.includes(match.productionElementId)
  );
  const matchedComponentIds = memberMatches
    .map((match) => match.bestCandidate?.candidate.figmaComponentId)
    .filter((value): value is string => Boolean(value));
  const consistent = new Set(matchedComponentIds).size <= 1;

  return {
    id: createStableId("match", stableSeed(`pattern-${pattern.patternId}`)),
    patternId: pattern.patternId,
    status: consistent ? "STRUCTURAL_MATCH" : "REQUIRES_HUMAN_REVIEW",
    matchedComponentIds,
    consistencyNotes: consistent
      ? ["Repeated pattern members resolved to a consistent component family."]
      : ["Repeated pattern members diverged and need review before reconstruction."],
    evidence: [
      makeEvidence(
        "STRUCTURAL",
        consistent
          ? "Repeated members share a compatible component family."
          : "Repeated members mapped to different component families.",
        pattern.memberElementIds,
        matchedComponentIds,
        "pattern-consistency"
      )
    ],
    reviewRequired: !consistent
  };
};

export class ProductionComponentMatchingService implements ComponentMatchingService {
  public constructor(private readonly persistence: MatchingPersistence = {}) {}

  public async match(
    requestInput: ComponentMatchRequest,
    classificationInput: UIClassificationResult,
    catalogInput: FigmaDesignSystemCatalog
  ): Promise<Result<ComponentMatch, DomainErrorType>> {
    try {
      const request = ComponentMatchRequestSchema.parse(requestInput);
      const classification = classificationInput;
      const catalog = catalogInput;

      assertSupportedSchemaVersion(request);
      assertSupportedSchemaVersion(classification);
      assertSupportedSchemaVersion(catalog);

      if (request.classificationId !== classification.id) {
        return err(
          new DomainError({
            code: "VALIDATION_ERROR",
            message: "Matching request classificationId does not match the provided classification result.",
            details: {
              requestClassificationId: request.classificationId,
              resultClassificationId: classification.id
            }
          })
        );
      }

      if (request.figmaCatalogId !== catalog.id) {
        return err(
          new DomainError({
            code: "VALIDATION_ERROR",
            message: "Matching request figmaCatalogId does not match the provided Figma catalog.",
            details: {
              requestCatalogId: request.figmaCatalogId,
              resultCatalogId: catalog.id
            }
          })
        );
      }

      if (request.figmaCatalogVersion !== catalog.catalogVersion.fileVersion) {
        return err(
          new DomainError({
            code: "VALIDATION_ERROR",
            message:
              "Matching request figmaCatalogVersion does not match the provided Figma catalog version.",
            details: {
              requestCatalogVersion: request.figmaCatalogVersion,
              resultCatalogVersion: catalog.catalogVersion.fileVersion ?? "unknown"
            }
          })
        );
      }

      if (this.persistence.requests) {
        await this.persistence.requests.saveRequest(request);
      }

      const context: MatchingContext = {
        request,
        classification,
        catalog,
        componentsById: new Map(catalog.components.map((component) => [component.id, component])),
        stageDurations: []
      };

      const { elementMatches, designSystemGaps, legacyFindings, reviewItems } = stage(
        context,
        "element-matching",
        () => this.matchElements(context)
      );
      const compoundMatches = stage(context, "compound-matching", () =>
        this.matchCompounds(context, elementMatches)
      );
      const patternMatches = stage(context, "pattern-matching", () =>
        classification.patternClassifications.map((pattern) =>
          createPatternMatch(pattern, elementMatches)
        )
      );
      const warnings = stage(context, "consistency-validation", () =>
        this.validateConsistency(context, elementMatches, compoundMatches, reviewItems)
      );
      const statistics = stage(context, "statistics", () =>
        this.buildStatistics(elementMatches)
      );

      const result = ComponentMatchSchema.parse({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: request.matchingId,
        matchingId: request.matchingId,
        classificationId: classification.id,
        normalizationId: request.normalizationId,
        captureId: request.captureId,
        figmaCatalogId: catalog.id,
        figmaCatalogVersion: catalog.catalogVersion.fileVersion,
        projectId: request.projectId,
        productId: request.productId,
        elementMatches,
        compoundMatches,
        patternMatches,
        designSystemGaps,
        legacyFindings,
        reviewItems,
        overrides: [],
        statistics,
        warnings,
        matchingRuleSetVersion: request.matchingRuleSetVersion ?? MATCHING_RULE_SET_VERSION,
        matchingRulesUsed: [
          "category-filter@1.0.0",
          "dimension-score@1.0.0",
          "status-resolution@1.0.0",
          "gap-detection@1.0.0"
        ],
        matchingEngineVersion: MATCHING_ENGINE_VERSION,
        classificationRuleSetVersion: classification.ruleSetVersion,
        reportId: createStableId("report", stableSeed(`match-${request.matchingId}`)),
        createdAt: new Date().toISOString(),
        status: warnings.some((warning) => warning.includes("inconsistency"))
          ? "PARTIALLY_COMPLETED"
          : "COMPLETED"
      });

      context.report = this.generateReport(result, context.stageDurations);

      if (this.persistence.results) {
        await this.persistence.results.save(result);
      }

      return ok(result);
    } catch (error: unknown) {
      return err(
        error instanceof DomainError
          ? error
          : new DomainError({
              code: "MATCHING_ERROR",
              message: "Failed to match the classified production UI against the Figma catalog.",
              ...(error instanceof Error ? { cause: error } : {})
            })
      );
    }
  }

  public async getResult(matchingId: string): Promise<ComponentMatch | undefined> {
    return this.persistence.results?.getById(matchingId);
  }

  public async queryByStatus(
    matchingId: string,
    status: MatchStatus
  ): Promise<ElementMatchResult[]> {
    const result = await this.getResult(matchingId);
    return result?.elementMatches.filter((item) => item.status === status) ?? [];
  }

  public async queryExactMatches(matchingId: string): Promise<ElementMatchResult[]> {
    return this.queryByStatus(matchingId, "EXACT_MATCH");
  }

  public async queryStructuralMatches(matchingId: string): Promise<ElementMatchResult[]> {
    return this.queryByStatus(matchingId, "STRUCTURAL_MATCH");
  }

  public async queryPartialMatches(matchingId: string): Promise<ElementMatchResult[]> {
    return this.queryByStatus(matchingId, "PARTIAL_MATCH");
  }

  public async queryNearMatches(matchingId: string): Promise<ElementMatchResult[]> {
    return this.queryByStatus(matchingId, "NEAR_MATCH");
  }

  public async queryNoMatches(matchingId: string): Promise<ElementMatchResult[]> {
    return this.queryByStatus(matchingId, "NO_MATCH");
  }

  public async queryReviewRequired(matchingId: string): Promise<ElementMatchResult[]> {
    const result = await this.getResult(matchingId);
    return result?.elementMatches.filter((item) => item.reviewRequired) ?? [];
  }

  public async queryLegacyFindings(matchingId: string): Promise<LegacyFinding[]> {
    const result = await this.getResult(matchingId);
    return result?.legacyFindings ?? [];
  }

  public async queryDesignSystemGaps(matchingId: string): Promise<DesignSystemGap[]> {
    const result = await this.getResult(matchingId);
    return result?.designSystemGaps ?? [];
  }

  public async queryByFigmaComponent(
    matchingId: string,
    figmaComponentId: string
  ): Promise<ElementMatchResult[]> {
    const result = await this.getResult(matchingId);
    return (
      result?.elementMatches.filter(
        (item) => item.bestCandidate?.candidate.figmaComponentId === figmaComponentId
      ) ?? []
    );
  }

  public async queryRequiringVariant(matchingId: string): Promise<ElementMatchResult[]> {
    const result = await this.getResult(matchingId);
    return (
      result?.elementMatches.filter((item) =>
        item.adaptationRecommendations.some((recommendation) =>
          [
            "ADD_COMPONENT_VARIANT",
            "USE_EXISTING_VARIANT"
          ].includes(recommendation.type)
        )
      ) ?? []
    );
  }

  public async queryRequiringVariableMode(matchingId: string): Promise<ElementMatchResult[]> {
    const result = await this.getResult(matchingId);
    return (
      result?.elementMatches.filter((item) =>
        item.adaptationRecommendations.some((recommendation) =>
          ["APPLY_EXISTING_VARIABLE_MODE", "ADD_VARIABLE_MODE"].includes(recommendation.type)
        )
      ) ?? []
    );
  }

  public async queryProductSpecific(matchingId: string): Promise<ElementMatchResult[]> {
    const result = await this.getResult(matchingId);
    return (
      result?.elementMatches.filter((item) =>
        item.bestCandidate?.candidate.candidateCategory === "PRODUCT_SPECIFIC" ||
        item.adaptationRecommendations.some((recommendation) =>
          recommendation.type === "CREATE_PRODUCT_EXTENSION"
        )
      ) ?? []
    );
  }

  public async queryLowConfidence(matchingId: string): Promise<ElementMatchResult[]> {
    const result = await this.getResult(matchingId);
    return (
      result?.elementMatches.filter(
        (item) =>
          item.bestCandidate?.score.confidenceLevel === "LOW" ||
          item.bestCandidate?.score.confidenceLevel === "UNKNOWN"
      ) ?? []
    );
  }

  public async queryCompoundMatches(matchingId: string): Promise<ComponentMatch["compoundMatches"]> {
    const result = await this.getResult(matchingId);
    return result?.compoundMatches ?? [];
  }

  public async queryOverriddenMatches(matchingId: string): Promise<MatchOverride[]> {
    const result = await this.getResult(matchingId);
    return result?.overrides ?? [];
  }

  public async getReport(matchingId: string): Promise<ComponentMatchReport | undefined> {
    const result = await this.getResult(matchingId);
    if (!result) {
      return undefined;
    }

    return this.generateReport(result);
  }

  private matchElements(context: MatchingContext): {
    elementMatches: ElementMatchResult[];
    designSystemGaps: DesignSystemGap[];
    legacyFindings: LegacyFinding[];
    reviewItems: MatchReviewItem[];
  } {
    const elementMatches: ElementMatchResult[] = [];
    const designSystemGaps: DesignSystemGap[] = [];
    const legacyFindings: LegacyFinding[] = [];
    const reviewItems: MatchReviewItem[] = [];

    for (const element of context.classification.elementClassifications) {
      const candidates = this.retrieveCandidates(context, element);
      const evaluations = candidates.map((candidate) =>
        this.evaluateCandidate(context, element, candidate)
      );
      evaluations.sort((left, right) => {
        if (right.score.overall !== left.score.overall) {
          return right.score.overall - left.score.overall;
        }
        return left.candidate.figmaComponentId.localeCompare(right.candidate.figmaComponentId);
      });

      const best = evaluations[0];
      const runnerUp = evaluations[1];
      const reviewRequired =
        element.reviewRequired ||
        !best ||
        best.score.overall < context.request.matchingOptions.minimumCandidateScore ||
        best.status === "REQUIRES_HUMAN_REVIEW" ||
        (runnerUp ? best.score.overall - runnerUp.score.overall <= 0.05 : false) ||
        best.candidate.unsupportedRequirements.length > 0;

      const finalBest =
        best && best.score.overall >= context.request.matchingOptions.minimumCandidateScore
          ? {
              ...best,
              status:
                best.status === "EXACT_MATCH" && reviewRequired
                  ? "REQUIRES_HUMAN_REVIEW"
                  : best.status,
              reviewRequired
            }
          : undefined;

      if (!finalBest) {
        designSystemGaps.push(
          createGap(
            context,
            element,
            hasProductSpecificSignal(element) ? "MISSING_PRODUCT_EXTENSION" : "MISSING_COMPONENT",
            "No catalog component exceeded the configured candidate threshold.",
            hasProductSpecificSignal(element)
              ? "Review whether an existing product extension should be created or scanned into the catalog."
              : "Review whether a new candidate component or composition is required.",
            hasProductSpecificSignal(element) ? "HIGH" : "MEDIUM"
          )
        );
      }

      if (finalBest && finalBest.candidate.missingProperties.length > 0) {
        designSystemGaps.push(
          createGap(
            context,
            element,
            "MISSING_PROPERTY",
            "The closest reusable candidate is missing required production properties.",
            "Review whether properties can be added safely or the match should become a composed solution.",
            "MEDIUM",
            [finalBest.candidate.figmaComponentId]
          )
        );
      }

      if (finalBest && finalBest.score.breakdown.variantCompatibility < 0.6) {
        designSystemGaps.push(
          createGap(
            context,
            element,
            "MISSING_VARIANT",
            "The closest candidate lacks the required variant coverage for this production element.",
            "Review whether an existing variable mode is sufficient before adding a new variant.",
            "MEDIUM",
            [finalBest.candidate.figmaComponentId]
          )
        );
      }

      if (finalBest && finalBest.score.breakdown.governanceCompatibility <= 0.3) {
        designSystemGaps.push(
          createGap(
            context,
            element,
            "DEPRECATED_ONLY_MATCH",
            "Only deprecated or governance-risky catalog candidates align with this production pattern.",
            "Prefer a governed alternative or create a reviewed replacement path.",
            "HIGH",
            [finalBest.candidate.figmaComponentId]
          )
        );
      }

      if (finalBest?.status === "LEGACY_PRODUCTION_PATTERN") {
        legacyFindings.push(createLegacyFinding(element, finalBest));
      }

      if (reviewRequired || !finalBest || finalBest.status === "NEAR_MATCH") {
        reviewItems.push(
          createReviewItem(
            element,
            finalBest ? [finalBest, ...(runnerUp ? [runnerUp] : [])] : evaluations.slice(0, 2),
            !finalBest
              ? "No component exceeded the minimum matching threshold."
              : runnerUp && finalBest.score.overall - runnerUp.score.overall <= 0.05
                ? "Top candidates are too close to select without a human decision."
                : "The recommended match still requires human confirmation.",
            finalBest
              ? "This decision could affect reusable design-system structure or product-specific governance."
              : "A new variant, extension, or candidate component may be required.",
            !finalBest ? "HIGH" : "MEDIUM"
          )
        );
      }

      elementMatches.push({
        id: createStableId("match", stableSeed(`element-${element.elementId}`)),
        productionElementId: element.elementId,
        classificationElementId: element.id,
        sourceElementIds: element.sourceElementIds,
        status: finalBest?.status ?? (reviewRequired ? "REQUIRES_HUMAN_REVIEW" : "NO_MATCH"),
        ...(finalBest ? { bestCandidate: finalBest } : {}),
        alternativeCandidates:
          context.request.matchingOptions.includeAlternativeCandidates && evaluations.length > 1
            ? evaluations.slice(1, context.request.matchingOptions.maximumCandidatesPerElement)
            : [],
        adaptationRecommendations: createAdaptationRecommendations(element, finalBest, reviewRequired),
        traceability: element.traceability,
        reviewRequired
      });
    }

    return {
      elementMatches,
      designSystemGaps,
      legacyFindings,
      reviewItems
    };
  }

  private matchCompounds(
    context: MatchingContext,
    elementMatches: ElementMatchResult[]
  ): ComponentMatch["compoundMatches"] {
    return context.classification.compoundClassifications.map((compound) => {
      const directCandidates = this.retrieveCompoundCandidates(context, compound);
      const directEvaluation = directCandidates[0]
        ? this.evaluateCompoundCandidate(context, compound, directCandidates[0])
        : undefined;
      const memberMatches = elementMatches.filter((match) =>
        compound.memberElementIds.includes(match.productionElementId)
      );
      const matchedComponentIds = [
        ...(directEvaluation ? [directEvaluation.candidate.figmaComponentId] : []),
        ...memberMatches
          .map((match) => match.bestCandidate?.candidate.figmaComponentId)
          .filter((value): value is string => Boolean(value))
      ];
      const reviewRequired =
        compound.reviewRequired ||
        memberMatches.some((match) => match.reviewRequired) ||
        !directEvaluation;

      return {
        id: createStableId("match", stableSeed(`compound-${compound.compoundId}`)),
        compoundId: compound.compoundId,
        rootElementId: compound.rootElementId,
        memberElementIds: compound.memberElementIds,
        status: directEvaluation
          ? directEvaluation.status === "EXACT_MATCH"
            ? "STRUCTURAL_MATCH"
            : directEvaluation.status
          : matchedComponentIds.length > 0
            ? "PARTIAL_MATCH"
            : "NO_MATCH",
        matchedComponentIds,
        evidence: [
          makeEvidence(
            "STRUCTURAL",
            directEvaluation
              ? "Compound structure was compared against direct reusable catalog components."
              : "Compound structure was resolved from member-level reusable components.",
            compound.memberElementIds,
            matchedComponentIds,
            "compound-match"
          )
        ],
        adaptationRecommendations: directEvaluation
          ? createAdaptationRecommendations(
              {
                ...context.classification.elementClassifications[0]!,
                id: compound.id,
                elementId: compound.rootElementId,
                sourceElementIds: compound.memberElementIds,
                categoryGroup: compound.categoryGroup,
                category: compound.category,
                subcategory: compound.subcategory,
                confidenceScore: compound.confidenceScore,
                confidenceLevel: compound.confidenceLevel,
                finalCandidate: context.classification.elementClassifications[0]!.finalCandidate,
                alternativeCandidates: [],
                positiveEvidence: compound.evidence,
                negativeEvidence: [],
                unresolvedEvidence: [],
                supportingRuleIds: [],
                reviewRequired: compound.reviewRequired,
                traceability: context.classification.elementClassifications[0]!.traceability
              },
              directEvaluation,
              reviewRequired
            )
          : [
              {
                adaptationId: createStableId("match", stableSeed(`compound-compose-${compound.compoundId}`)),
                type: "COMPOSE_FROM_EXISTING_COMPONENTS",
                reason: "No direct catalog compound matched, but member-level reusable pieces are available.",
                affectedProductionElements: [compound.rootElementId, ...compound.memberElementIds],
                targetFigmaComponents: matchedComponentIds,
                requiredProperties: [],
                requiredVariables: [],
                requiredVariants: [],
                expectedVisualImpact: "MODERATE",
                governanceImpact: "MEDIUM",
                reviewRequired,
                priority: "HIGH"
              }
            ],
        reviewRequired
      };
    });
  }

  private retrieveCandidates(
    context: MatchingContext,
    element: ClassifiedElementResult
  ): MatchingCandidate[] {
    const searchText = normalizeText(
      [
        element.category,
        element.subcategory,
        ...element.roleTags,
        ...element.domainTags
      ]
        .filter(Boolean)
        .join(" ")
    );

    return context.catalog.components
      .map((component) => {
        const scope = scopeFromComponent(component);

        if (!context.request.matchingOptions.allowedComponentScopes.includes(scope)) {
          return undefined;
        }

        if (context.request.matchingOptions.excludedComponentScopes.includes(scope)) {
          return undefined;
        }

        const directCategoryScore = categoryMatchScore(element.category, component.inferredCategory.category);
        const textCorpus = normalizeText(
          [
            component.name,
            component.originalName,
            component.description,
            component.pageName,
            ...component.properties.map((property) => property.name),
            ...component.variantAxes.map((axis) => `${axis.name} ${axis.values.join(" ")}`)
          ]
            .filter(Boolean)
            .join(" ")
        );
        const textMatch = searchText.length > 0 && textCorpus.includes(searchText);
        const structuralHint =
          element.categoryGroup === "ACTIONS"
            ? component.supportedElementTypes.includes("button")
            : element.categoryGroup === "FORM_CONTROLS"
              ? component.supportedElementTypes.includes("input")
              : element.categoryGroup === "TABLES"
                ? component.supportedElementTypes.includes("table")
                : false;

        if (!textMatch && !structuralHint && directCategoryScore < 0.45) {
          return undefined;
        }

        const preliminary = clamp(
          directCategoryScore * 0.75 + (structuralHint ? 0.15 : 0) + (textMatch ? 0.1 : 0)
        );
        const retrievalStage = directCategoryScore >= 0.88
          ? "CATEGORY_FILTER"
          : structuralHint
            ? "STRUCTURAL_RETRIEVAL"
            : "TEXT_SEARCH";
        const reason = directCategoryScore >= 0.88
          ? `Classification category ${element.category} maps to ${component.inferredCategory.category}.`
          : structuralHint
            ? "Supported element types align with the production structure."
            : "Component metadata text reinforces the production classification.";

        return createCandidate(element, component, reason, retrievalStage, preliminary);
      })
      .filter((candidate): candidate is MatchingCandidate => Boolean(candidate))
      .sort((left, right) => {
        if (right.preliminaryScore !== left.preliminaryScore) {
          return right.preliminaryScore - left.preliminaryScore;
        }
        return left.figmaComponentId.localeCompare(right.figmaComponentId);
      })
      .slice(0, context.request.matchingOptions.maximumCandidatesPerElement);
  }

  private evaluateCandidate(
    context: MatchingContext,
    element: ClassifiedElementResult,
    candidate: MatchingCandidate
  ): MatchCandidateEvaluation {
    const component = context.componentsById.get(candidate.figmaComponentId);

    if (!component) {
      throw new DomainError({
        code: "MATCHING_ERROR",
        message: `Candidate component "${candidate.figmaComponentId}" was not found in the provided catalog.`,
        details: {
          figmaComponentId: candidate.figmaComponentId
        }
      });
    }

    const semanticCompatibility = categoryMatchScore(
      element.category,
      component.inferredCategory.category
    );
    const structuralCompatibility = scoreStructuralCompatibility(element, component);
    const behavioralCompatibility = scoreBehavioralCompatibility(element, component);
    const requiredProperties = deriveRequiredProperties(element);
    const propertyDetails = scorePropertyCompatibility(requiredProperties, component);
    const requiredVariants = deriveRequiredVariants(element);
    const variantDetails = scoreVariantCompatibility(requiredVariants, component);
    const visualDetails = scoreVisualCompatibility(element, component);
    const contextCompatibility = scoreContextCompatibility(element, component);
    const governanceCompatibility = scoreGovernanceCompatibility(
      component,
      scopeFromComponent(component)
    );

    const breakdown: MatchDimensionScoreBreakdown = {
      semanticCompatibility: round(semanticCompatibility),
      structuralCompatibility: round(structuralCompatibility),
      behavioralCompatibility: round(behavioralCompatibility),
      propertyCompatibility: round(propertyDetails.score),
      variantCompatibility: round(variantDetails.score),
      visualCompatibility: round(visualDetails.score),
      contextCompatibility: round(contextCompatibility),
      governanceCompatibility: round(governanceCompatibility)
    };
    const score = computeOverallScore(breakdown, DEFAULT_WEIGHTS);
    const similarToGovernedPattern =
      semanticCompatibility >= 0.88 &&
      structuralCompatibility >= 0.75 &&
      visualDetails.score < 0.76 &&
      governanceCompatibility >= 0.7;
    const legacyCandidate = Boolean(
      context.request.matchingOptions.enableLegacyDetection &&
        similarToGovernedPattern &&
        score >= 0.7 &&
        element.categoryGroup !== "OVERLAYS"
    );
    const reviewRequired =
      element.reviewRequired ||
      governanceCompatibility <= 0.35 ||
      component.deprecated ||
      requiredVariants.length > 0 && variantDetails.score < 1;
    const unsupportedRequirements = [
      ...propertyDetails.missing.map((item) => `property:${item}`),
      ...variantDetails.missing.map((item) => `variant:${item}`)
    ];
    candidate.missingProperties = propertyDetails.missing;
    candidate.extraProperties = propertyDetails.extra;
    candidate.unsupportedRequirements = unsupportedRequirements;

    const status = resolveMatchStatus(
      score,
      breakdown,
      reviewRequired,
      legacyCandidate,
      element.category === "SEARCH_INPUT" || hasProductSpecificSignal(element)
    );

    const negativeEvidence: MatchEvidence[] = [];
    if (propertyDetails.missing.length > 0) {
      negativeEvidence.push(
        makeEvidence(
          "PROPERTY",
          `Candidate is missing required properties: ${propertyDetails.missing.join(", ")}.`,
          [element.elementId],
          [component.id],
          "property-compatibility"
        )
      );
    }

    if (component.deprecated) {
      negativeEvidence.push(
        makeEvidence(
          "GOVERNANCE",
          "Candidate is deprecated and should not be preferred automatically.",
          [element.elementId],
          [component.id],
          "governance-compatibility"
        )
      );
    }

    return {
      candidate,
      status,
      score: {
        overall: score,
        confidenceLevel: levelFromScore(score),
        breakdown,
        weights: DEFAULT_WEIGHTS
      },
      positiveEvidence: [
        makeEvidence(
          "SEMANTIC",
          `Production category ${element.category} is compatible with Figma category ${component.inferredCategory.category}.`,
          [element.elementId],
          [component.id],
          "semantic-compatibility"
        ),
        makeEvidence(
          "STRUCTURAL",
          "The candidate passed category-aware retrieval and structural compatibility checks.",
          [element.elementId],
          [component.id],
          "structural-compatibility"
        )
      ],
      negativeEvidence,
      contradictoryEvidence:
        component.deprecated && semanticCompatibility > 0.85
          ? [
              makeEvidence(
                "GOVERNANCE",
                "The strongest semantic candidate is deprecated, which conflicts with governance-safe reuse.",
                [element.elementId],
                [component.id],
                "governance-compatibility"
              )
            ]
          : [],
      missingEvidence: [
        ...(propertyDetails.missing.length > 0 ? ["property coverage"] : []),
        ...(variantDetails.missing.length > 0 ? ["variant coverage"] : [])
      ],
      differences: [
        ...visualDetails.differences,
        ...variantDetails.missing.map((variant) => ({
          field: "variant",
          productionValue: variant,
          designSystemValue: "missing",
          severity: "MODERATE" as VisualDifferenceSeverity,
          note: "No existing variant combination satisfies this requirement."
        }))
      ],
      reviewRequired
    };
  }

  private retrieveCompoundCandidates(
    context: MatchingContext,
    compound: CompoundClassification
  ): MatchingCandidate[] {
    const pseudoElement: ClassifiedElementResult = {
      ...context.classification.elementClassifications[0]!,
      id: compound.id,
      elementId: compound.rootElementId,
      sourceElementIds: compound.memberElementIds,
      categoryGroup: compound.categoryGroup,
      category: compound.category,
      subcategory: compound.subcategory,
      confidenceScore: compound.confidenceScore,
      confidenceLevel: compound.confidenceLevel,
      finalCandidate: context.classification.elementClassifications[0]!.finalCandidate,
      alternativeCandidates: [],
      positiveEvidence: compound.evidence,
      negativeEvidence: [],
      unresolvedEvidence: [],
      supportingRuleIds: [],
      reviewRequired: compound.reviewRequired,
      traceability: context.classification.elementClassifications[0]!.traceability
    };

    return this.retrieveCandidates(context, pseudoElement);
  }

  private evaluateCompoundCandidate(
    context: MatchingContext,
    compound: CompoundClassification,
    candidate: MatchingCandidate
  ): MatchCandidateEvaluation {
    const pseudoElement: ClassifiedElementResult = {
      ...context.classification.elementClassifications[0]!,
      id: compound.id,
      elementId: compound.rootElementId,
      sourceElementIds: compound.memberElementIds,
      categoryGroup: compound.categoryGroup,
      category: compound.category,
      subcategory: compound.subcategory,
      confidenceScore: compound.confidenceScore,
      confidenceLevel: compound.confidenceLevel,
      finalCandidate: context.classification.elementClassifications[0]!.finalCandidate,
      alternativeCandidates: [],
      positiveEvidence: compound.evidence,
      negativeEvidence: [],
      unresolvedEvidence: [],
      supportingRuleIds: [],
      reviewRequired: compound.reviewRequired,
      traceability: context.classification.elementClassifications[0]!.traceability
    };

    return this.evaluateCandidate(context, pseudoElement, candidate);
  }

  private validateConsistency(
    context: MatchingContext,
    elementMatches: ElementMatchResult[],
    compoundMatches: ComponentMatch["compoundMatches"],
    reviewItems: MatchReviewItem[]
  ): string[] {
    const warnings: string[] = [];

    for (const match of elementMatches) {
      if (match.bestCandidate && !context.componentsById.has(match.bestCandidate.candidate.figmaComponentId)) {
        warnings.push(`Matching inconsistency: component ${match.bestCandidate.candidate.figmaComponentId} is missing from the catalog.`);
      }

      if (match.reviewRequired && !reviewItems.some((item) => item.productionElementIds.includes(match.productionElementId))) {
        warnings.push(`Matching inconsistency: review-required element ${match.productionElementId} has no review item.`);
      }

      if (
        match.status === "EXACT_MATCH" &&
        match.adaptationRecommendations.some((recommendation) =>
          ["CREATE_CANDIDATE_COMPONENT", "CREATE_PRODUCT_EXTENSION"].includes(recommendation.type)
        )
      ) {
        warnings.push(`Matching inconsistency: exact match ${match.productionElementId} still requests a new component.`);
      }
    }

    for (const compound of compoundMatches) {
      if (
        compound.status !== "NO_MATCH" &&
        compound.matchedComponentIds.length === 0
      ) {
        warnings.push(`Matching inconsistency: compound ${compound.compoundId} has no matched component ids.`);
      }
    }

    return warnings;
  }

  private buildStatistics(
    elementMatches: ElementMatchResult[]
  ): ComponentMatch["statistics"] {
    const total = elementMatches.length;
    const exactMatches = elementMatches.filter((match) => match.status === "EXACT_MATCH").length;
    const structuralMatches = elementMatches.filter(
      (match) => match.status === "STRUCTURAL_MATCH"
    ).length;
    const partialMatches = elementMatches.filter((match) => match.status === "PARTIAL_MATCH").length;
    const nearMatches = elementMatches.filter((match) => match.status === "NEAR_MATCH").length;
    const noMatches = elementMatches.filter((match) => match.status === "NO_MATCH").length;
    const legacyProductionPatterns = elementMatches.filter(
      (match) => match.status === "LEGACY_PRODUCTION_PATTERN"
    ).length;
    const reviewRequiredElements = elementMatches.filter((match) => match.reviewRequired).length;
    const highConfidenceMatches = elementMatches.filter(
      (match) => match.bestCandidate?.score.confidenceLevel === "HIGH"
    ).length;
    const mediumConfidenceMatches = elementMatches.filter(
      (match) => match.bestCandidate?.score.confidenceLevel === "MEDIUM"
    ).length;
    const lowConfidenceMatches = elementMatches.filter(
      (match) => match.bestCandidate?.score.confidenceLevel === "LOW"
    ).length;
    const unknownConfidenceMatches = elementMatches.filter(
      (match) => !match.bestCandidate || match.bestCandidate.score.confidenceLevel === "UNKNOWN"
    ).length;

    return {
      totalClassifiedProductionElements: total,
      matchableElements: total,
      exactMatches,
      structuralMatches,
      partialMatches,
      nearMatches,
      noMatches,
      legacyProductionPatterns,
      reviewRequiredElements,
      existingComponentReuseRate: total === 0 ? 0 : round(exactMatches / total),
      existingComponentAdaptationRate:
        total === 0 ? 0 : round((structuralMatches + legacyProductionPatterns) / total),
      composedComponentRate: total === 0 ? 0 : round(partialMatches / total),
      candidateComponentRate: total === 0 ? 0 : round(noMatches / total),
      unresolvedRate:
        total === 0 ? 0 : round((nearMatches + reviewRequiredElements) / total),
      highConfidenceMatches,
      mediumConfidenceMatches,
      lowConfidenceMatches,
      unknownConfidenceMatches
    };
  }

  private generateReport(
    result: ComponentMatch,
    stageDurations: MatchingStageDuration[] = []
  ): ComponentMatchReport {
    const adaptationRequirements = result.elementMatches
      .flatMap((match) => match.adaptationRecommendations)
      .reduce<Record<string, number>>((accumulator, recommendation) => {
        accumulator[recommendation.type] = (accumulator[recommendation.type] ?? 0) + 1;
        return accumulator;
      }, {});
    const gapSummary = result.designSystemGaps.reduce<Record<string, number>>((accumulator, gap) => {
      const key = `${gap.type}:${gap.severity}`;
      accumulator[key] = (accumulator[key] ?? 0) + 1;
      return accumulator;
    }, {});

    return ComponentMatchReportSchema.parse({
      id: result.reportId ?? createStableId("report", stableSeed(result.id)),
      matchingId: result.id,
      classificationId: result.classificationId,
      figmaCatalogId: result.figmaCatalogId,
      figmaCatalogVersion: result.figmaCatalogVersion,
      overallCoverage: {
        totalClassifiedProductionElements: result.statistics.totalClassifiedProductionElements,
        matchableElements: result.statistics.matchableElements,
        exactMatches: result.statistics.exactMatches,
        structuralMatches: result.statistics.structuralMatches,
        partialMatches: result.statistics.partialMatches,
        nearMatches: result.statistics.nearMatches,
        noMatches: result.statistics.noMatches,
        legacyProductionPatterns: result.statistics.legacyProductionPatterns,
        reviewRequiredElements: result.statistics.reviewRequiredElements
      },
      designSystemReuse: {
        existingComponentReuseRate: result.statistics.existingComponentReuseRate,
        existingComponentAdaptationRate: result.statistics.existingComponentAdaptationRate,
        composedComponentRate: result.statistics.composedComponentRate,
        candidateComponentRate: result.statistics.candidateComponentRate,
        unresolvedRate: result.statistics.unresolvedRate
      },
      matchConfidence: {
        highConfidenceMatches: result.statistics.highConfidenceMatches,
        mediumConfidenceMatches: result.statistics.mediumConfidenceMatches,
        lowConfidenceMatches: result.statistics.lowConfidenceMatches,
        unknownConfidenceMatches: result.statistics.unknownConfidenceMatches
      },
      adaptationRequirements,
      designSystemGaps: gapSummary,
      legacyFindings: {
        likelyImplementationInconsistencies: result.legacyFindings.length,
        deprecatedProductionPatterns: result.designSystemGaps.filter(
          (gap) => gap.type === "DEPRECATED_ONLY_MATCH"
        ).length,
        rawValuesBypassingSystem: result.legacyFindings.filter((finding) =>
          finding.observedDifferences.some((difference) => difference.field === "height")
        ).length,
        missingAccessibilityBehavior: result.reviewItems.filter((item) =>
          normalizeText(item.reason).includes("behavior")
        ).length,
        outdatedComponentStructures: result.legacyFindings.filter((finding) =>
          finding.observedDifferences.some((difference) => difference.severity === "MODERATE")
        ).length
      },
      humanReview: {
        totalReviewItems: result.reviewItems.length,
        highPriorityDecisions: result.reviewItems.filter(
          (item) => item.priority === "HIGH" || item.priority === "CRITICAL"
        ).length,
        blockedMatches: result.elementMatches.filter(
          (match) => match.status === "REQUIRES_HUMAN_REVIEW" || match.status === "NO_MATCH"
        ).length,
        productSpecificDecisions: result.elementMatches.filter((match) =>
          match.adaptationRecommendations.some(
            (recommendation) => recommendation.type === "CREATE_PRODUCT_EXTENSION"
          )
        ).length,
        governanceImpactingDecisions: result.designSystemGaps.filter(
          (gap) => gap.governanceImpact === "HIGH"
        ).length
      },
      stageDurations
    });
  }
}

export class FixtureComponentMatchingService extends ProductionComponentMatchingService {}
