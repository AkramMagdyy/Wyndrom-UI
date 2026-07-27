import {
  CURRENT_SCHEMA_VERSION,
  ClassificationStatusRecordSchema,
  DomainError,
  UIClassificationRequestSchema,
  UIClassificationResultSchema,
  createStableId,
  err,
  ok,
  type ClassificationCandidate,
  type ClassificationConflict,
  type ClassificationEvidence,
  type ClassificationOptions,
  type ClassificationOverride,
  type ClassificationReport,
  type ClassificationReviewItem,
  type ClassificationRuleDefinition,
  type ClassificationStatistics,
  type ClassificationStatusRecord,
  type ClassifiedElementResult,
  type CompoundClassification,
  type DomainError as DomainErrorType,
  type NormalizedUIElement,
  type NormalizedUIPage,
  type PatternClassification,
  type Result,
  type UIClassificationCategory,
  type UIClassificationGroup,
  type UIClassificationRequest,
  type UIClassificationResult
} from "@wyndrom/shared-types";

const RULE_SET_VERSION = "1.0.0";
const CLASSIFICATION_ENGINE_VERSION = "1.0.0";

export interface ClassificationRequestStore {
  save(request: UIClassificationRequest): Promise<void>;
  getById(id: string): Promise<UIClassificationRequest | undefined>;
}

export interface ClassificationStatusStore {
  save(status: ClassificationStatusRecord): Promise<void>;
  getById(id: string): Promise<ClassificationStatusRecord | undefined>;
  getByClassificationId?(classificationId: string): Promise<ClassificationStatusRecord | undefined>;
}

export interface ClassificationResultStore {
  save(result: UIClassificationResult): Promise<void>;
  getById(id: string): Promise<UIClassificationResult | undefined>;
  getByNormalizationId?(normalizationId: string): Promise<UIClassificationResult | undefined>;
  list?(): Promise<UIClassificationResult[]>;
}

export interface ClassificationOverrideStore {
  save(override: ClassificationOverride): Promise<void>;
  getById(id: string): Promise<ClassificationOverride | undefined>;
  listByClassificationId?(classificationId: string): Promise<ClassificationOverride[]>;
}

export interface ClassificationPersistence {
  requests?: ClassificationRequestStore;
  statuses?: ClassificationStatusStore;
  results?: ClassificationResultStore;
  overrides?: ClassificationOverrideStore;
}

export interface UIClassificationService {
  classify(
    page: NormalizedUIPage,
    options?: Partial<ClassificationOptions>
  ): Promise<Result<UIClassificationResult, DomainErrorType>>;
}

interface ClassificationContext {
  page: NormalizedUIPage;
  request: UIClassificationRequest;
  options: ClassificationOptions;
  elementsById: Map<string, NormalizedUIElement>;
  parentById: Map<string, NormalizedUIElement>;
  childrenByParentId: Map<string, NormalizedUIElement[]>;
  patternByMemberId: Map<string, string>;
  regionByElementId: Map<string, string>;
  stageDurations: Array<{ stage: string; durationMs: number }>;
}

interface RuleHit {
  definition: ClassificationRuleDefinition;
  elementId: string;
  candidate: Omit<ClassificationCandidate, "confidenceLevel"> & {
    confidenceLevel?: ClassificationCandidate["confidenceLevel"];
  };
}

const categoryGroupMap: Record<UIClassificationCategory, UIClassificationGroup> = {
  BUTTON: "ACTIONS",
  PRIMARY_BUTTON: "ACTIONS",
  SECONDARY_BUTTON: "ACTIONS",
  TERTIARY_BUTTON: "ACTIONS",
  GHOST_BUTTON: "ACTIONS",
  DANGER_BUTTON: "ACTIONS",
  ICON_BUTTON: "ACTIONS",
  SPLIT_BUTTON: "ACTIONS",
  TOGGLE_BUTTON: "ACTIONS",
  FLOATING_ACTION_BUTTON: "ACTIONS",
  LINK: "ACTIONS",
  ACTION_LINK: "ACTIONS",
  INPUT: "FORM_CONTROLS",
  TEXT_INPUT: "FORM_CONTROLS",
  PASSWORD_INPUT: "FORM_CONTROLS",
  NUMBER_INPUT: "FORM_CONTROLS",
  SEARCH_INPUT: "FORM_CONTROLS",
  DATE_INPUT: "FORM_CONTROLS",
  TIME_INPUT: "FORM_CONTROLS",
  DATE_TIME_INPUT: "FORM_CONTROLS",
  FILE_INPUT: "FORM_CONTROLS",
  TEXT_AREA: "FORM_CONTROLS",
  SELECT: "FORM_CONTROLS",
  COMBOBOX: "FORM_CONTROLS",
  AUTOCOMPLETE: "FORM_CONTROLS",
  CHECKBOX: "FORM_CONTROLS",
  RADIO: "FORM_CONTROLS",
  SWITCH: "FORM_CONTROLS",
  SLIDER: "FORM_CONTROLS",
  RANGE_CONTROL: "FORM_CONTROLS",
  FORM_FIELD: "FORM_CONTROLS",
  FIELD_LABEL: "FORM_CONTROLS",
  HELPER_TEXT: "FORM_CONTROLS",
  VALIDATION_MESSAGE: "FORM_CONTROLS",
  ERROR_MESSAGE: "FORM_CONTROLS",
  NAVIGATION: "NAVIGATION",
  NAVIGATION_ITEM: "NAVIGATION",
  SIDEBAR: "NAVIGATION",
  SIDEBAR_ITEM: "NAVIGATION",
  TOP_NAVIGATION: "NAVIGATION",
  BREADCRUMB: "NAVIGATION",
  BREADCRUMB_ITEM: "NAVIGATION",
  TAB_LIST: "NAVIGATION",
  TAB: "NAVIGATION",
  MENU: "NAVIGATION",
  MENU_ITEM: "NAVIGATION",
  DROPDOWN_MENU: "NAVIGATION",
  PAGINATION: "NAVIGATION",
  PAGINATION_ITEM: "NAVIGATION",
  STEP_INDICATOR: "NAVIGATION",
  TEXT: "DATA_DISPLAY",
  HEADING: "DATA_DISPLAY",
  PARAGRAPH: "DATA_DISPLAY",
  LABEL: "DATA_DISPLAY",
  CAPTION: "DATA_DISPLAY",
  ICON: "DATA_DISPLAY",
  IMAGE: "DATA_DISPLAY",
  AVATAR: "DATA_DISPLAY",
  BADGE: "DATA_DISPLAY",
  STATUS_BADGE: "DATA_DISPLAY",
  TAG: "DATA_DISPLAY",
  CHIP: "DATA_DISPLAY",
  TOOLTIP: "DATA_DISPLAY",
  KEY_VALUE: "DATA_DISPLAY",
  STATISTIC: "DATA_DISPLAY",
  PROGRESS_BAR: "DATA_DISPLAY",
  PROGRESS_INDICATOR: "DATA_DISPLAY",
  DIVIDER: "DATA_DISPLAY",
  CARD: "CONTAINERS",
  PANEL: "CONTAINERS",
  SECTION: "CONTAINERS",
  TOOLBAR: "CONTAINERS",
  FILTER_BAR: "CONTAINERS",
  ACTION_GROUP: "CONTAINERS",
  FORM_GROUP: "CONTAINERS",
  FIELD_GROUP: "CONTAINERS",
  LIST: "CONTAINERS",
  LIST_ITEM: "CONTAINERS",
  ACCORDION: "CONTAINERS",
  ACCORDION_ITEM: "CONTAINERS",
  TABLE: "TABLES",
  TABLE_HEADER: "TABLES",
  TABLE_BODY: "TABLES",
  TABLE_ROW: "TABLES",
  TABLE_HEADER_ROW: "TABLES",
  TABLE_CELL: "TABLES",
  TABLE_HEADER_CELL: "TABLES",
  TABLE_SELECTION_CELL: "TABLES",
  TABLE_STATUS_CELL: "TABLES",
  TABLE_ACTION_CELL: "TABLES",
  DATA_GRID: "TABLES",
  DATA_GRID_ROW: "TABLES",
  DATA_GRID_CELL: "TABLES",
  ALERT: "FEEDBACK",
  NOTIFICATION: "FEEDBACK",
  TOAST: "FEEDBACK",
  EMPTY_STATE: "FEEDBACK",
  LOADING_STATE: "FEEDBACK",
  SKELETON: "FEEDBACK",
  ERROR_STATE: "FEEDBACK",
  SUCCESS_STATE: "FEEDBACK",
  WARNING_STATE: "FEEDBACK",
  INFO_STATE: "FEEDBACK",
  MODAL: "OVERLAYS",
  DIALOG: "OVERLAYS",
  DRAWER: "OVERLAYS",
  POPOVER: "OVERLAYS",
  DROPDOWN: "OVERLAYS",
  CONTEXT_MENU: "OVERLAYS",
  OVERLAY: "OVERLAYS",
  BACKDROP: "OVERLAYS",
  PRODUCT_SPECIFIC_COMPONENT: "PRODUCT_SPECIFIC",
  COMPOUND_COMPONENT: "PRODUCT_SPECIFIC",
  DECORATIVE_ELEMENT: "UNKNOWN",
  UNKNOWN: "UNKNOWN",
  UNCLASSIFIED: "UNKNOWN"
};

const classificationRules: ClassificationRuleDefinition[] = [
  {
    ruleId: "native-button",
    ruleVersion: RULE_SET_VERSION,
    name: "Native Button",
    description: "Uses button semantics and interaction evidence.",
    priority: 10,
    priorityBucket: "VERIFIED_SEMANTIC",
    supportedInputTypes: ["button", "control"],
    candidateCategory: "BUTTON",
    confidenceContribution: 0.92,
    reviewPolicy: "NONE"
  },
  {
    ruleId: "search-input",
    ruleVersion: RULE_SET_VERSION,
    name: "Search Input",
    description: "Detects explicit search controls.",
    priority: 15,
    priorityBucket: "VERIFIED_SEMANTIC",
    supportedInputTypes: ["input", "form-control"],
    candidateCategory: "SEARCH_INPUT",
    confidenceContribution: 0.91,
    reviewPolicy: "NONE"
  },
  {
    ruleId: "text-input",
    ruleVersion: RULE_SET_VERSION,
    name: "Text Input",
    description: "Detects text-entry form controls.",
    priority: 20,
    priorityBucket: "VERIFIED_SEMANTIC",
    supportedInputTypes: ["input", "form-control"],
    candidateCategory: "TEXT_INPUT",
    confidenceContribution: 0.88,
    reviewPolicy: "NONE"
  },
  {
    ruleId: "select-control",
    ruleVersion: RULE_SET_VERSION,
    name: "Select Control",
    description: "Uses combobox semantics.",
    priority: 25,
    priorityBucket: "VERIFIED_SEMANTIC",
    supportedInputTypes: ["select", "form-control"],
    candidateCategory: "SELECT",
    confidenceContribution: 0.9,
    reviewPolicy: "NONE"
  },
  {
    ruleId: "checkbox-control",
    ruleVersion: RULE_SET_VERSION,
    name: "Checkbox Control",
    description: "Uses checkbox semantics.",
    priority: 30,
    priorityBucket: "VERIFIED_SEMANTIC",
    supportedInputTypes: ["input", "form-control"],
    candidateCategory: "CHECKBOX",
    confidenceContribution: 0.92,
    reviewPolicy: "NONE"
  },
  {
    ruleId: "navigation-region",
    ruleVersion: RULE_SET_VERSION,
    name: "Navigation Region",
    description: "Detects navigation containers from region evidence.",
    priority: 40,
    priorityBucket: "REGION_CONTEXT",
    supportedInputTypes: ["section", "container", "group"],
    candidateCategory: "SIDEBAR",
    confidenceContribution: 0.8,
    reviewPolicy: "WHEN_LOW_CONFIDENCE"
  },
  {
    ruleId: "table-structure",
    ruleVersion: RULE_SET_VERSION,
    name: "Table Structure",
    description: "Uses normalized table structure metadata.",
    priority: 50,
    priorityBucket: "VERIFIED_SEMANTIC",
    supportedInputTypes: ["table", "row", "cell"],
    candidateCategory: "TABLE",
    confidenceContribution: 0.9,
    reviewPolicy: "NONE"
  },
  {
    ruleId: "status-badge",
    ruleVersion: RULE_SET_VERSION,
    name: "Status Badge",
    description: "Classifies small status labels.",
    priority: 70,
    priorityBucket: "VISUAL",
    supportedInputTypes: ["text", "badge"],
    candidateCategory: "STATUS_BADGE",
    confidenceContribution: 0.68,
    reviewPolicy: "WHEN_LOW_CONFIDENCE"
  },
  {
    ruleId: "overlay-container",
    ruleVersion: RULE_SET_VERSION,
    name: "Overlay Container",
    description: "Detects overlay-like fixed or overlapping layers.",
    priority: 80,
    priorityBucket: "COMPOUND_PATTERN",
    supportedInputTypes: ["overlay", "container"],
    candidateCategory: "OVERLAY",
    confidenceContribution: 0.76,
    reviewPolicy: "WHEN_LOW_CONFIDENCE"
  },
  {
    ruleId: "heading-text",
    ruleVersion: RULE_SET_VERSION,
    name: "Heading Text",
    description: "Uses heading semantics or typography scale.",
    priority: 90,
    priorityBucket: "VERIFIED_SEMANTIC",
    supportedInputTypes: ["text"],
    candidateCategory: "HEADING",
    confidenceContribution: 0.78,
    reviewPolicy: "WHEN_LOW_CONFIDENCE"
  },
  {
    ruleId: "body-text",
    ruleVersion: RULE_SET_VERSION,
    name: "Body Text",
    description: "General text fallback.",
    priority: 100,
    priorityBucket: "WEAK_HEURISTIC",
    supportedInputTypes: ["text"],
    candidateCategory: "TEXT",
    confidenceContribution: 0.55,
    reviewPolicy: "WHEN_LOW_CONFIDENCE"
  }
];

const levelFromScore = (score: number): ClassificationCandidate["confidenceLevel"] =>
  score >= 0.85 ? "HIGH" : score >= 0.65 ? "MEDIUM" : score > 0 ? "LOW" : "UNKNOWN";

const stage = <T>(
  context: ClassificationContext,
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

const stableSeed = (value: string): string => value.replace(/[^a-zA-Z0-9]/g, "");

const createClassificationRequest = (
  page: NormalizedUIPage,
  options: Partial<ClassificationOptions> = {}
): UIClassificationRequest =>
  UIClassificationRequestSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId("classification_request", stableSeed(page.id)),
    classificationId: createStableId("classification_result", stableSeed(page.id)),
    normalizationId: page.normalizationId,
    captureId: page.captureId,
    projectId: page.projectId ?? createStableId("project", "unknown"),
    productId: page.productId ?? page.productContextId,
    classificationOptions: options,
    ruleSetVersion: RULE_SET_VERSION,
    requestCorrelationId: page.captureId
  });

const makeEvidence = (
  source: ClassificationEvidence["source"],
  detail: string,
  ruleId?: string,
  relatedElementIds: string[] = []
): ClassificationEvidence => ({
  source,
  detail,
  ...(ruleId ? { ruleId } : {}),
  relatedElementIds
});

const makeCandidate = (
  category: UIClassificationCategory,
  confidenceScore: number,
  ruleId: string,
  positiveEvidence: ClassificationEvidence[],
  negativeEvidence: ClassificationEvidence[] = [],
  missingEvidence: string[] = [],
  roleTags: string[] = [],
  domainTags: string[] = []
): ClassificationCandidate => ({
  categoryGroup: categoryGroupMap[category],
  category,
  confidenceScore,
  confidenceLevel: levelFromScore(confidenceScore),
  supportingRuleIds: [ruleId],
  positiveEvidence,
  negativeEvidence,
  missingEvidence,
  reviewRequired: confidenceScore < 0.65,
  roleTags,
  domainTags
});

const buildContext = (
  page: NormalizedUIPage,
  request: UIClassificationRequest
): ClassificationContext => {
  const elementsById = new Map(page.elements.map((element) => [element.id, element]));
  const parentById = new Map<string, NormalizedUIElement>();
  const childrenByParentId = new Map<string, NormalizedUIElement[]>();
  const patternByMemberId = new Map<string, string>();
  const regionByElementId = new Map<string, string>();

  for (const element of page.elements) {
    if (element.parentId) {
      const parent = elementsById.get(element.parentId);
      if (parent) {
        parentById.set(element.id, parent);
        const bucket = childrenByParentId.get(parent.id) ?? [];
        bucket.push(element);
        childrenByParentId.set(parent.id, bucket);
      }
    }
  }

  for (const pattern of page.repeatedPatterns) {
    for (const memberId of pattern.memberElementIds) {
      patternByMemberId.set(memberId, pattern.patternId);
    }
  }

  for (const region of page.regions) {
    for (const elementId of region.elementIds) {
      regionByElementId.set(elementId, region.type);
    }
  }

  return {
    page,
    request,
    options: request.classificationOptions,
    elementsById,
    parentById,
    childrenByParentId,
    patternByMemberId,
    regionByElementId,
    stageDurations: []
  };
};

const evaluateElementRules = (
  context: ClassificationContext,
  element: NormalizedUIElement
): RuleHit[] => {
  const hits: RuleHit[] = [];
  const text = element.content.text?.toLowerCase() ?? "";
  const role = element.accessibility.role ?? element.semanticEvidence.verifiedRole;
  const regionType = context.regionByElementId.get(element.id);
  const children = context.childrenByParentId.get(element.id) ?? [];

  if (element.type === "button" || role === "button") {
    const destructive = /delete|remove|danger/.test(text);
    const iconOnly = !element.content.text && children.some((child) => child.type === "icon");
    const fill = element.style.backgroundColor;
    const primary = fill && fill !== "#FFFFFF" && fill !== "transparent";
    const category: UIClassificationCategory = destructive
      ? "DANGER_BUTTON"
      : iconOnly
        ? "ICON_BUTTON"
        : primary
          ? "PRIMARY_BUTTON"
          : "BUTTON";
    hits.push({
      definition: classificationRules[0]!,
      elementId: element.id,
      candidate: makeCandidate(
        category,
        destructive ? 0.9 : primary ? 0.88 : 0.84,
        "native-button",
        [
          makeEvidence("VERIFIED_SEMANTIC", "Button semantics were captured.", "native-button", [element.id]),
          makeEvidence("INTERACTION", "Element is interactive and button-like.", "native-button", [element.id])
        ],
        regionType?.includes("TABLE") ? [makeEvidence("CONTEXTUAL", "Element appears in a table context.", "native-button")] : [],
        primary ? [] : ["Distinct primary styling was not captured."],
        iconOnly ? ["icon-only"] : ["text-action"]
      )
    });
  }

  if (role === "link") {
    hits.push({
      definition: classificationRules[0]!,
      elementId: element.id,
      candidate: makeCandidate(
        "ACTION_LINK",
        0.86,
        "native-button",
        [makeEvidence("VERIFIED_SEMANTIC", "Link semantics were captured.", "native-button", [element.id])],
        [],
        [],
        ["link"]
      )
    });
  }

  if (element.type === "input" || element.type === "select" || role === "textbox" || role === "combobox") {
    if (role === "searchbox" || /search/.test(text) || /search/.test(element.content.placeholderText?.toLowerCase() ?? "")) {
      hits.push({
        definition: classificationRules[1]!,
        elementId: element.id,
        candidate: makeCandidate(
          "SEARCH_INPUT",
          0.91,
          "search-input",
          [
            makeEvidence("VERIFIED_SEMANTIC", "Search semantics were captured.", "search-input", [element.id])
          ],
          [],
          [],
          ["search"]
        )
      });
    } else if (element.type === "select" || role === "combobox") {
      hits.push({
        definition: classificationRules[3]!,
        elementId: element.id,
        candidate: makeCandidate(
          "SELECT",
          0.89,
          "select-control",
          [
            makeEvidence("VERIFIED_SEMANTIC", "Combobox/select semantics were captured.", "select-control", [element.id])
          ]
        )
      });
    } else {
      hits.push({
        definition: classificationRules[2]!,
        elementId: element.id,
        candidate: makeCandidate(
          "TEXT_INPUT",
          0.87,
          "text-input",
          [
            makeEvidence("VERIFIED_SEMANTIC", "Text-entry semantics were captured.", "text-input", [element.id]),
            ...(element.content.placeholderText
              ? [makeEvidence("TEXTUAL", "Placeholder text was captured.", "text-input", [element.id])]
              : [])
          ],
          [],
          element.content.placeholderText ? [] : ["Placeholder text was unavailable."]
        )
      });
    }
  }

  if (role === "checkbox") {
    hits.push({
      definition: classificationRules[4]!,
      elementId: element.id,
      candidate: makeCandidate(
        "CHECKBOX",
        0.92,
        "checkbox-control",
        [makeEvidence("VERIFIED_SEMANTIC", "Checkbox semantics were captured.", "checkbox-control", [element.id])]
      )
    });
  }

  if (regionType === "SIDEBAR_REGION" || role === "navigation") {
    hits.push({
      definition: classificationRules[5]!,
      elementId: element.id,
      candidate: makeCandidate(
        children.length > 0 ? "SIDEBAR" : "NAVIGATION_ITEM",
        children.length > 0 ? 0.8 : 0.73,
        "navigation-region",
        [
          makeEvidence("CONTEXTUAL", "Element belongs to a detected sidebar/navigation region.", "navigation-region", [element.id])
        ],
        [],
        [],
        children.length > 0 ? ["container", "navigation"] : ["navigation-item"]
      )
    });
  }

  if (element.structuralMetadata.tableLike || element.normalizedType === "TABLE_STRUCTURE") {
    hits.push({
      definition: classificationRules[6]!,
      elementId: element.id,
      candidate: makeCandidate(
        "TABLE",
        0.9,
        "table-structure",
        [
          makeEvidence("STRUCTURAL", "Normalized table metadata is present.", "table-structure", [element.id])
        ],
        [],
        [],
        ["table"]
      )
    });
  }

  if (element.normalizedType === "ROW") {
    hits.push({
      definition: classificationRules[6]!,
      elementId: element.id,
      candidate: makeCandidate(
        "TABLE_ROW",
        0.84,
        "table-structure",
        [makeEvidence("STRUCTURAL", "Normalized row structure is present.", "table-structure", [element.id])]
      )
    });
  }

  if (element.normalizedType === "CELL") {
    const statusLike = /active|inactive|pending|success|warning|error/.test(text);
    hits.push({
      definition: classificationRules[6]!,
      elementId: element.id,
      candidate: makeCandidate(
        statusLike ? "TABLE_STATUS_CELL" : "TABLE_CELL",
        statusLike ? 0.75 : 0.82,
        "table-structure",
        [
          makeEvidence("STRUCTURAL", "Normalized cell structure is present.", "table-structure", [element.id]),
          ...(statusLike
            ? [makeEvidence("TEXTUAL", "Cell text resembles a status value.", "table-structure", [element.id])]
            : [])
        ]
      )
    });
  }

  if (
    element.type === "text" &&
    element.geometry.width < 140 &&
    /active|inactive|pending|success|warning|error/.test(text)
  ) {
    hits.push({
      definition: classificationRules[7]!,
      elementId: element.id,
      candidate: makeCandidate(
        "STATUS_BADGE",
        0.69,
        "status-badge",
        [
          makeEvidence("TEXTUAL", "Short status wording was captured.", "status-badge", [element.id]),
          makeEvidence("VISUAL", "Element dimensions match a small badge-like label.", "status-badge", [element.id])
        ],
        [],
        [],
        ["status"]
      )
    });
  }

  if (element.layout.mode === "OVERLAY" || element.structuralMetadata.fixed || element.structuralMetadata.overlaps.length > 0) {
    hits.push({
      definition: classificationRules[8]!,
      elementId: element.id,
      candidate: makeCandidate(
        element.geometry.width > context.page.viewport.width * 0.8 &&
          element.geometry.height > context.page.viewport.height * 0.5
          ? "MODAL"
          : "OVERLAY",
        0.76,
        "overlay-container",
        [
          makeEvidence("STRUCTURAL", "Element behaves like an overlay layer.", "overlay-container", [element.id])
        ],
        [],
        [],
        ["overlay"]
      )
    });
  }

  if (element.type === "text") {
    const fontSize = element.typography.fontSize ?? 0;

    if (role === "heading" || fontSize >= 20) {
      hits.push({
        definition: classificationRules[9]!,
        elementId: element.id,
        candidate: makeCandidate(
          "HEADING",
          0.77,
          "heading-text",
          [
            makeEvidence("VISUAL", "Typography scale suggests a heading.", "heading-text", [element.id])
          ]
        )
      });
    }

    hits.push({
      definition: classificationRules[10]!,
      elementId: element.id,
      candidate: makeCandidate(
        "TEXT",
        0.56,
        "body-text",
        [makeEvidence("HEURISTIC", "Text element fallback classification.", "body-text", [element.id])]
      )
    });
  }

  if (
    context.options.enableHeuristicRules &&
    element.type === "container" &&
    element.layout.mode === "FLEX_ROW" &&
    children.filter((child) => child.type === "button").length >= 2
  ) {
    hits.push({
      definition: classificationRules[8]!,
      elementId: element.id,
      candidate: makeCandidate(
        "ACTION_GROUP",
        0.71,
        "overlay-container",
        [
          makeEvidence("STRUCTURAL", "Container groups multiple button actions horizontally.", "overlay-container", [element.id])
        ]
      )
    });
  }

  if (
    element.type === "container" &&
    element.style.backgroundColor &&
    element.spacing.left &&
    children.length >= 2
  ) {
    hits.push({
      definition: classificationRules[8]!,
      elementId: element.id,
      candidate: makeCandidate(
        "CARD",
        0.68,
        "overlay-container",
        [
          makeEvidence("VISUAL", "Container has card-like enclosure styling.", "overlay-container", [element.id])
        ],
        [],
        ["Distinct header/footer semantics were not fully captured."]
      )
    });
  }

  return hits;
};

const aggregateCandidates = (
  context: ClassificationContext,
  element: NormalizedUIElement
): ClassificationCandidate[] => {
  const hits = evaluateElementRules(context, element);
  const byCategory = new Map<UIClassificationCategory, ClassificationCandidate>();

  for (const hit of hits) {
    const existing = byCategory.get(hit.candidate.category);
    if (!existing) {
      byCategory.set(hit.candidate.category, {
        ...hit.candidate,
        confidenceLevel: hit.candidate.confidenceLevel ?? levelFromScore(hit.candidate.confidenceScore)
      });
      continue;
    }

    const mergedScore = Math.min(1, existing.confidenceScore + hit.candidate.confidenceScore * 0.35);
    byCategory.set(hit.candidate.category, {
      ...existing,
      confidenceScore: mergedScore,
      confidenceLevel: levelFromScore(mergedScore),
      supportingRuleIds: [...new Set([...existing.supportingRuleIds, ...hit.candidate.supportingRuleIds])],
      positiveEvidence: [...existing.positiveEvidence, ...hit.candidate.positiveEvidence],
      negativeEvidence: [...existing.negativeEvidence, ...hit.candidate.negativeEvidence],
      missingEvidence: [...new Set([...existing.missingEvidence, ...hit.candidate.missingEvidence])]
    });
  }

  if (byCategory.size === 0) {
    const fallback = makeCandidate(
      "UNKNOWN",
      0.2,
      "unknown-fallback",
      [makeEvidence("HEURISTIC", "No deterministic rule produced a confident category.", "unknown-fallback", [element.id])],
      [],
      ["A stronger semantic or structural rule did not match."]
    );
    byCategory.set("UNKNOWN", fallback);
  }

  return [...byCategory.values()]
    .sort((left, right) => right.confidenceScore - left.confidenceScore)
    .slice(0, context.options.maximumCandidatesPerElement);
};

const buildElementClassification = (
  context: ClassificationContext,
  element: NormalizedUIElement
): ClassifiedElementResult => {
  const candidates = aggregateCandidates(context, element);
  const [finalCandidate, secondCandidate] = candidates;
  const reviewRequired =
    !finalCandidate ||
    finalCandidate.confidenceScore < context.options.reviewThreshold ||
    (secondCandidate !== undefined &&
      Math.abs(finalCandidate.confidenceScore - secondCandidate.confidenceScore) <= 0.12) ||
    finalCandidate.category === "UNKNOWN";

  return {
    id: createStableId("classification_result", element.id.replace("normalized_element_", "")),
    elementId: element.id,
    normalizationId: context.page.normalizationId,
    sourceElementIds: element.sourceElementIds,
    categoryGroup: finalCandidate?.categoryGroup ?? "UNKNOWN",
    category: finalCandidate?.category ?? "UNKNOWN",
    ...(finalCandidate?.subcategory ? { subcategory: finalCandidate.subcategory } : {}),
    roleTags: finalCandidate?.roleTags ?? [],
    domainTags: finalCandidate?.domainTags ?? [],
    confidenceScore: finalCandidate?.confidenceScore ?? 0,
    confidenceLevel: finalCandidate?.confidenceLevel ?? "UNKNOWN",
    finalCandidate: finalCandidate ?? makeCandidate("UNKNOWN", 0, "unknown-fallback", []),
    alternativeCandidates:
      context.options.includeAlternativeCandidates && candidates.length > 1
        ? candidates.slice(1)
        : [],
    positiveEvidence: finalCandidate?.positiveEvidence ?? [],
    negativeEvidence: finalCandidate?.negativeEvidence ?? [],
    unresolvedEvidence: (finalCandidate?.missingEvidence ?? []).map((detail) =>
      makeEvidence("HEURISTIC", detail)
    ),
    supportingRuleIds: finalCandidate?.supportingRuleIds ?? [],
    reviewRequired,
    traceability: element.sourceTraceability
  };
};

const buildCompoundClassifications = (
  context: ClassificationContext,
  elementClassifications: ClassifiedElementResult[]
): CompoundClassification[] => {
  if (!context.options.enableCompoundDetection) {
    return [];
  }

  const compounds: CompoundClassification[] = [];
  const classificationByElementId = new Map(
    elementClassifications.map((item) => [item.elementId, item])
  );

  for (const relationship of context.page.relationships) {
    if (relationship.relationshipType !== "LABELS") {
      continue;
    }

    const label = context.elementsById.get(relationship.sourceElementId);
    const control = context.elementsById.get(relationship.targetElementId);
    const controlClassification = classificationByElementId.get(relationship.targetElementId);

    if (!label || !control || !controlClassification) {
      continue;
    }

    compounds.push({
      id: createStableId("classification_result", `${label.id}${control.id}`.replace(/_/g, "")),
      compoundId: createStableId("classification_result", `field${control.id}`.replace(/_/g, "")),
      rootElementId: control.id,
      memberElementIds: [label.id, control.id],
      categoryGroup: "FORM_CONTROLS",
      category: "FORM_FIELD",
      subcomponentRoles: [
        {
          elementId: label.id,
          role: "FIELD_LABEL"
        },
        {
          elementId: control.id,
          role: "CONTROL"
        }
      ],
      candidateAlternatives: [
        makeCandidate(
          "FIELD_GROUP",
          0.52,
          "form-field-compound",
          [makeEvidence("STRUCTURAL", "Label-control pair was detected.", "form-field-compound", [label.id, control.id])]
        )
      ],
      evidence: [
        makeEvidence("STRUCTURAL", "Label-control relationship produced a form field compound.", "form-field-compound", [label.id, control.id])
      ],
      confidenceScore: Math.max(0.72, controlClassification.confidenceScore),
      confidenceLevel: "MEDIUM",
      reviewRequired: controlClassification.reviewRequired
    });
  }

  for (const element of context.page.elements) {
    const children = context.childrenByParentId.get(element.id) ?? [];
    const buttonChildren = children.filter((child) => {
      const classification = classificationByElementId.get(child.id);
      return classification?.categoryGroup === "ACTIONS";
    });

    if (element.layout.mode === "FLEX_ROW" && buttonChildren.length >= 2) {
      compounds.push({
        id: createStableId("classification_result", `actiongroup${element.id}`.replace(/_/g, "")),
        compoundId: createStableId("classification_result", `actiongroup${element.id}`.replace(/_/g, "")),
        rootElementId: element.id,
        memberElementIds: buttonChildren.map((item) => item.id),
        categoryGroup: "CONTAINERS",
        category: "ACTION_GROUP",
        subcomponentRoles: [],
        candidateAlternatives: [],
        evidence: [
          makeEvidence("STRUCTURAL", "A horizontal container groups multiple button-like actions.", "action-group", [element.id])
        ],
        confidenceScore: 0.74,
        confidenceLevel: "MEDIUM",
        reviewRequired: false
      });
    }
  }

  return compounds;
};

const buildPatternClassifications = (
  context: ClassificationContext,
  elementClassifications: ClassifiedElementResult[]
): PatternClassification[] => {
  const elementClassificationById = new Map(
    elementClassifications.map((item) => [item.elementId, item])
  );

  return context.page.repeatedPatterns.map((pattern) => {
    const memberCategories = pattern.memberElementIds
      .map((elementId) => elementClassificationById.get(elementId)?.category)
      .filter((category): category is UIClassificationCategory => Boolean(category));
    const category =
      memberCategories.find((item) => item === "NAVIGATION_ITEM") ??
      memberCategories.find((item) => item === "BUTTON") ??
      memberCategories.find((item) => item === "TABLE_ROW") ??
      memberCategories[0] ??
      "UNKNOWN";

    return {
      id: createStableId("classification_result", pattern.patternId.replace("pattern_", "")),
      patternId: pattern.patternId,
      categoryGroup: categoryGroupMap[category],
      category,
      memberElementIds: pattern.memberElementIds,
      evidence: [
        makeEvidence("REPEATED_PATTERN", "Repeated members share comparable structural fingerprints.", "pattern-context", pattern.memberElementIds)
      ],
      confidenceScore: category === "UNKNOWN" ? 0.35 : 0.72,
      confidenceLevel: category === "UNKNOWN" ? "LOW" : "MEDIUM",
      supportingRuleIds: ["pattern-context"],
      reviewRequired: category === "UNKNOWN"
    };
  });
};

const buildConflicts = (
  context: ClassificationContext,
  elementClassifications: ClassifiedElementResult[]
): ClassificationConflict[] => {
  const conflicts: ClassificationConflict[] = [];

  for (const classification of elementClassifications) {
    const element = context.elementsById.get(classification.elementId);

    if (!element) {
      continue;
    }

    if ((element.type === "input" || element.type === "select") && classification.category === "DECORATIVE_ELEMENT") {
      conflicts.push({
        conflictId: createStableId("classification_conflict", classification.elementId.replace("normalized_element_", "")),
        elementIds: [classification.elementId],
        classificationCandidates: [classification.category],
        conflictingEvidence: [
          makeEvidence("VERIFIED_SEMANTIC", "Form control semantics contradict a decorative classification.", "conflict-semantic")
        ],
        severity: "BLOCKING",
        resolution: "Review the conflicting semantic and heuristic evidence.",
        reviewRequired: true
      });
    }

    if (element.type === "button" && classification.category === "TEXT") {
      conflicts.push({
        conflictId: createStableId("classification_conflict", `button${classification.elementId}`.replace("normalized_element_", "")),
        elementIds: [classification.elementId],
        classificationCandidates: [classification.category, "BUTTON"],
        conflictingEvidence: [
          makeEvidence("VERIFIED_SEMANTIC", "Button semantics conflict with static text classification.", "conflict-button-text")
        ],
        severity: "ERROR",
        resolution: "Preserve the button family category unless stronger contradictory evidence exists.",
        reviewRequired: true
      });
    }
  }

  return conflicts;
};

const buildReviewItems = (
  context: ClassificationContext,
  elements: ClassifiedElementResult[],
  compounds: CompoundClassification[],
  conflicts: ClassificationConflict[]
): ClassificationReviewItem[] => {
  const items: ClassificationReviewItem[] = [];

  for (const element of elements) {
    if (!element.reviewRequired) {
      continue;
    }

    items.push({
      reviewId: createStableId("classification_review", element.elementId.replace("normalized_element_", "")),
      elementIds: [element.elementId],
      candidateCategories: [
        element.category,
        ...element.alternativeCandidates.map((candidate) => candidate.category)
      ],
      recommendedCategory: element.category,
      reason: "Classification confidence is below the configured review threshold or has close alternatives.",
      evidence: [...element.positiveEvidence, ...element.negativeEvidence],
      impact: "Downstream matching may use an unstable category without review.",
      priority: element.confidenceLevel === "LOW" ? "HIGH" : "MEDIUM",
      status: "PENDING"
    });
  }

  for (const compound of compounds.filter((item) => item.reviewRequired)) {
    items.push({
      reviewId: createStableId("classification_review", compound.rootElementId.replace("normalized_element_", "")),
      elementIds: compound.memberElementIds,
      candidateCategories: [compound.category],
      recommendedCategory: compound.category,
      reason: "Compound component detection requires human confirmation.",
      evidence: compound.evidence,
      impact: "Compound matching and reconstruction may be affected.",
      priority: "MEDIUM",
      status: "PENDING"
    });
  }

  for (const conflict of conflicts) {
    items.push({
      reviewId: createStableId("classification_review", conflict.conflictId.replace("classification_conflict_", "")),
      elementIds: conflict.elementIds,
      candidateCategories: conflict.classificationCandidates,
      recommendedCategory: conflict.classificationCandidates[0],
      reason: conflict.resolution,
      evidence: conflict.conflictingEvidence,
      impact: "Classification conflict blocks full completion.",
      priority: conflict.severity === "BLOCKING" ? "CRITICAL" : "HIGH",
      status: "PENDING"
    });
  }

  return items;
};

const buildStatistics = (
  page: NormalizedUIPage,
  elements: ClassifiedElementResult[],
  compounds: CompoundClassification[]
): ClassificationStatistics => {
  const categoryDistribution = elements.reduce<Record<string, number>>((accumulator, item) => {
    accumulator[item.categoryGroup] = (accumulator[item.categoryGroup] ?? 0) + 1;
    return accumulator;
  }, {});
  const compoundDistribution = compounds.reduce<Record<string, number>>((accumulator, item) => {
    accumulator[item.category] = (accumulator[item.category] ?? 0) + 1;
    return accumulator;
  }, {});

  return {
    totalNormalizedElements: page.elements.length,
    classifiableElements: page.elements.length,
    classifiedElements: elements.filter((item) => item.category !== "UNCLASSIFIED").length,
    unclassifiedElements: elements.filter((item) => item.category === "UNCLASSIFIED").length,
    unknownElements: elements.filter((item) => item.category === "UNKNOWN").length,
    compoundComponents: compounds.length,
    productSpecificComponents: elements.filter((item) => item.category === "PRODUCT_SPECIFIC_COMPONENT").length,
    reviewRequiredElements: elements.filter((item) => item.reviewRequired).length,
    highConfidenceCount: elements.filter((item) => item.confidenceLevel === "HIGH").length,
    mediumConfidenceCount: elements.filter((item) => item.confidenceLevel === "MEDIUM").length,
    lowConfidenceCount: elements.filter((item) => item.confidenceLevel === "LOW").length,
    unknownConfidenceCount: elements.filter((item) => item.confidenceLevel === "UNKNOWN").length,
    categoryDistribution,
    compoundDistribution
  };
};

const buildWarnings = (
  page: NormalizedUIPage,
  elements: ClassifiedElementResult[],
  conflicts: ClassificationConflict[]
): UIClassificationResult["warnings"] => {
  const warnings: UIClassificationResult["warnings"] = [];

  if (page.status === "PARTIALLY_COMPLETED") {
    warnings.push({
      code: "INCOMPLETE_SOURCE",
      severity: "WARNING",
      affectedElementIds: [],
      message: "Classification was produced from a partially completed normalized page.",
      reviewRequired: true
    });
  }

  if (elements.some((item) => item.confidenceLevel === "LOW")) {
    warnings.push({
      code: "LOW_CONFIDENCE_CLASSIFICATION",
      severity: "WARNING",
      affectedElementIds: elements
        .filter((item) => item.confidenceLevel === "LOW")
        .map((item) => item.elementId),
      message: "One or more elements were classified with low confidence.",
      reviewRequired: true
    });
  }

  if (conflicts.length > 0) {
    warnings.push({
      code: "RULE_CONFLICT",
      severity: conflicts.some((item) => item.severity === "BLOCKING") ? "ERROR" : "WARNING",
      affectedElementIds: conflicts.flatMap((item) => item.elementIds),
      message: "Classification conflicts were detected and require review.",
      reviewRequired: true
    });
  }

  return warnings;
};

const buildReport = (
  context: ClassificationContext,
  elements: ClassifiedElementResult[],
  compounds: CompoundClassification[],
  conflicts: ClassificationConflict[],
  reviewItems: ClassificationReviewItem[],
  statistics: ClassificationStatistics
): ClassificationReport => ({
  id: createStableId("report", context.request.classificationId.replace("classification_result_", "")),
  classificationId: context.request.classificationId,
  normalizationId: context.page.normalizationId,
  captureId: context.page.captureId,
  coverage: {
    totalNormalizedElements: statistics.totalNormalizedElements,
    classifiableElements: statistics.classifiableElements,
    classifiedElements: statistics.classifiedElements,
    unclassifiedElements: statistics.unclassifiedElements,
    unknownElements: statistics.unknownElements,
    compoundComponents: statistics.compoundComponents,
    productSpecificComponents: statistics.productSpecificComponents,
    reviewRequiredElements: statistics.reviewRequiredElements
  },
  confidence: {
    highConfidenceCount: statistics.highConfidenceCount,
    mediumConfidenceCount: statistics.mediumConfidenceCount,
    lowConfidenceCount: statistics.lowConfidenceCount,
    unknownConfidenceCount: statistics.unknownConfidenceCount
  },
  categoryDistribution: statistics.categoryDistribution,
  compoundCoverage: statistics.compoundDistribution,
  qualityFindings: {
    conflicts: conflicts.length,
    missingEvidence: elements.reduce((sum, item) => sum + item.unresolvedEvidence.length, 0),
    incompleteSourceSections: context.page.status === "PARTIALLY_COMPLETED" ? 1 : 0,
    ruleAmbiguities: reviewItems.length,
    unresolvedProductSpecificPatterns: elements.filter((item) => item.category === "PRODUCT_SPECIFIC_COMPONENT").length,
    humanReviewItems: reviewItems.length
  },
  evidenceBreakdown: {
    verifiedSemanticClassification: elements.filter((item) =>
      item.positiveEvidence.some((evidence) => evidence.source === "VERIFIED_SEMANTIC")
    ).length,
    deterministicStructuralClassification: elements.filter((item) =>
      item.positiveEvidence.some((evidence) => evidence.source === "STRUCTURAL")
    ).length,
    heuristicClassification: elements.filter((item) =>
      item.positiveEvidence.some((evidence) => evidence.source === "HEURISTIC")
    ).length,
    aiAssistedRecommendation: 0,
    humanOverride: 0,
    unknown: elements.filter((item) => item.category === "UNKNOWN").length
  },
  stageDurations: context.stageDurations
});

export class ProductionUIClassificationService implements UIClassificationService {
  public constructor(private readonly persistence: ClassificationPersistence = {}) {}

  public async classify(
    page: NormalizedUIPage,
    options: Partial<ClassificationOptions> = {}
  ): Promise<Result<UIClassificationResult, DomainErrorType>> {
    try {
      const request = createClassificationRequest(page, options);
      const context = buildContext(page, request);
      const startedAt = new Date().toISOString();

      await this.persistence.requests?.save(request);
      await this.persistence.statuses?.save(
        ClassificationStatusRecordSchema.parse({
          id: request.id,
          classificationId: request.classificationId,
          normalizationId: request.normalizationId,
          captureId: request.captureId,
          status: "PARTIALLY_COMPLETED",
          startedAt,
          warningCount: 0
        })
      );

      const elementClassifications = stage(context, "element-classification", () =>
        page.elements.map((element) => buildElementClassification(context, element))
      );
      const compoundClassifications = stage(context, "compound-detection", () =>
        buildCompoundClassifications(context, elementClassifications)
      );
      const patternClassifications = stage(context, "pattern-classification", () =>
        buildPatternClassifications(context, elementClassifications)
      );
      const conflicts = stage(context, "conflict-detection", () =>
        buildConflicts(context, elementClassifications)
      );
      const reviewItems = stage(context, "review-detection", () =>
        buildReviewItems(context, elementClassifications, compoundClassifications, conflicts)
      );
      const statistics = stage(context, "statistics", () =>
        buildStatistics(page, elementClassifications, compoundClassifications)
      );
      const warnings = stage(context, "warnings", () =>
        buildWarnings(page, elementClassifications, conflicts)
      );
      const report = stage(context, "report", () =>
        buildReport(
          context,
          elementClassifications,
          compoundClassifications,
          conflicts,
          reviewItems,
          statistics
        )
      );

      const completedAt = new Date().toISOString();
      const status: UIClassificationResult["status"] =
        conflicts.some((item) => item.severity === "BLOCKING") ||
        page.status === "PARTIALLY_COMPLETED" ||
        reviewItems.length > 0
          ? "PARTIALLY_COMPLETED"
          : "COMPLETED";

      const result = UIClassificationResultSchema.parse({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: request.classificationId,
        classificationId: request.classificationId,
        normalizationId: request.normalizationId,
        captureId: request.captureId,
        projectId: request.projectId,
        productId: request.productId,
        elementClassifications,
        compoundClassifications,
        patternClassifications,
        reviewItems,
        conflicts,
        overrides: [],
        statistics,
        warnings,
        ruleSetVersion: RULE_SET_VERSION,
        ruleVersionsUsed: [...new Set(classificationRules.map((rule) => `${rule.ruleId}@${rule.ruleVersion}`))],
        classificationEngineVersion: CLASSIFICATION_ENGINE_VERSION,
        report,
        createdAt: completedAt,
        status
      });

      await this.persistence.results?.save(result);
      await this.persistence.statuses?.save(
        ClassificationStatusRecordSchema.parse({
          id: request.id,
          classificationId: request.classificationId,
          normalizationId: request.normalizationId,
          captureId: request.captureId,
          status,
          startedAt,
          completedAt,
          warningCount: warnings.length
        })
      );

      return ok(result);
    } catch (error) {
      const domainError =
        error instanceof DomainError
          ? error
          : new DomainError({
              code: "CLASSIFICATION_ERROR",
              message: "Failed to classify the normalized UI page.",
              ...(error instanceof Error ? { cause: error } : {})
            });

      return err(domainError);
    }
  }

  public async getStatus(
    classificationId: string
  ): Promise<ClassificationStatusRecord | undefined> {
    if (!this.persistence.statuses) {
      return undefined;
    }

    if (this.persistence.statuses.getByClassificationId) {
      return this.persistence.statuses.getByClassificationId(classificationId);
    }

    return this.persistence.statuses.getById(classificationId);
  }

  public async getResult(
    classificationId: string
  ): Promise<UIClassificationResult | undefined> {
    return this.persistence.results?.getById(classificationId);
  }

  public async queryByCategory(
    classificationId: string,
    category: UIClassificationCategory
  ): Promise<ClassifiedElementResult[]> {
    const result = await this.getResult(classificationId);
    return result?.elementClassifications.filter((item) => item.category === category) ?? [];
  }

  public async queryLowConfidence(classificationId: string): Promise<ClassifiedElementResult[]> {
    const result = await this.getResult(classificationId);
    return result?.elementClassifications.filter((item) => item.confidenceLevel === "LOW") ?? [];
  }

  public async queryReviewRequired(classificationId: string): Promise<ClassifiedElementResult[]> {
    const result = await this.getResult(classificationId);
    return result?.elementClassifications.filter((item) => item.reviewRequired) ?? [];
  }

  public async queryUnknown(classificationId: string): Promise<ClassifiedElementResult[]> {
    const result = await this.getResult(classificationId);
    return result?.elementClassifications.filter((item) => item.category === "UNKNOWN") ?? [];
  }

  public async queryCompounds(classificationId: string): Promise<CompoundClassification[]> {
    const result = await this.getResult(classificationId);
    return result?.compoundClassifications ?? [];
  }

  public async queryByRule(
    classificationId: string,
    ruleId: string
  ): Promise<ClassifiedElementResult[]> {
    const result = await this.getResult(classificationId);
    return (
      result?.elementClassifications.filter((item) => item.supportingRuleIds.includes(ruleId)) ?? []
    );
  }

  public async queryConflicts(classificationId: string): Promise<ClassificationConflict[]> {
    const result = await this.getResult(classificationId);
    return result?.conflicts ?? [];
  }

  public async queryByRegion(
    classificationId: string,
    regionType: string
  ): Promise<ClassifiedElementResult[]> {
    const result = await this.getResult(classificationId);
    if (!result) {
      return [];
    }

    const pageRegionMap = new Map<string, string[]>();
    const classification = await this.getResult(classificationId);
    for (const item of classification?.elementClassifications ?? []) {
      pageRegionMap.set(item.elementId, item.traceability.sourceElementIds);
    }

    void pageRegionMap;
    return result.elementClassifications.filter((item) =>
      item.positiveEvidence.some((evidence) => evidence.detail.includes(regionType))
    );
  }

  public async queryByPattern(
    classificationId: string,
    patternId: string
  ): Promise<PatternClassification | undefined> {
    const result = await this.getResult(classificationId);
    return result?.patternClassifications.find((item) => item.patternId === patternId);
  }

  public async queryProductSpecific(
    classificationId: string
  ): Promise<ClassifiedElementResult[]> {
    const result = await this.getResult(classificationId);
    return (
      result?.elementClassifications.filter(
        (item) => item.category === "PRODUCT_SPECIFIC_COMPONENT"
      ) ?? []
    );
  }
}

export class RuleBasedFixtureClassificationService
  extends ProductionUIClassificationService {}
