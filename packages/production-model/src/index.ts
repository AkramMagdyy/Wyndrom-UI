import {
  CURRENT_SCHEMA_VERSION,
  DomainError,
  NormalizationRequestSchema,
  NormalizationStatusRecordSchema,
  NormalizedUIPageSchema,
  ProductContextSchema,
  ProductionPageCaptureSchema,
  assertSupportedSchemaVersion,
  createStableId,
  err,
  ok,
  type DomainError as DomainErrorType,
  type NormalizationOptions,
  type NormalizationRequest,
  type NormalizationStatusRecord,
  type NormalizedUIElement,
  type NormalizedUIPage,
  type NormalizedUIRelationship,
  type NormalizedUIRegion,
  type ProductContext,
  type ProductionPageCapture,
  type RawCapturedElement,
  type RepeatedStructure,
  type StructuralAnalysisReport,
  type StructuralWarning,
  type Result
} from "@wyndrom/shared-types";

const NORMALIZATION_ENGINE_VERSION = "1.0.0";

interface NormalizationStageDuration {
  stage: string;
  durationMs: number;
}

export interface NormalizationRequestStore {
  save(request: NormalizationRequest): Promise<void>;
  getById(id: string): Promise<NormalizationRequest | undefined>;
}

export interface NormalizationStatusStore {
  save(status: NormalizationStatusRecord): Promise<void>;
  getById(id: string): Promise<NormalizationStatusRecord | undefined>;
  getByNormalizationId?(normalizationId: string): Promise<NormalizationStatusRecord | undefined>;
}

export interface NormalizedPageStore {
  save(page: NormalizedUIPage): Promise<void>;
  getById(id: string): Promise<NormalizedUIPage | undefined>;
  getByCaptureId?(captureId: string): Promise<NormalizedUIPage | undefined>;
}

export interface NormalizationPersistence {
  requests?: NormalizationRequestStore;
  statuses?: NormalizationStatusStore;
  pages?: NormalizedPageStore;
}

export interface UINormalizationService {
  normalize(
    capture: ProductionPageCapture,
    productContext: ProductContext,
    options?: Partial<NormalizationOptions>
  ): Promise<Result<NormalizedUIPage, DomainErrorType>>;
}

interface NormalizationContext {
  request: NormalizationRequest;
  capture: ProductionPageCapture;
  productContext: ProductContext;
  options: NormalizationOptions;
  rawById: Map<string, RawCapturedElement>;
  childrenById: Map<string, string[]>;
  parentById: Map<string, string>;
  nodesById: Map<string, NormalizedUIElement>;
  rawToNormalized: Map<string, string>;
  stageDurations: NormalizationStageDuration[];
  warnings: StructuralWarning[];
  filteredElementCount: number;
  simplifiedWrapperCount: number;
  mergedElementCount: number;
  inferredGroupCount: number;
  treeDepthExceeded: boolean;
}

const round = (value: number, precision = 3): number =>
  Number(value.toFixed(precision));

const parseNumericStyle = (
  styles: Record<string, string>,
  ...keys: string[]
): number | undefined => {
  for (const key of keys) {
    const value = styles[key];

    if (!value) {
      continue;
    }

    const match = value.match(/-?\d+(\.\d+)?/);

    if (match) {
      return Number(match[0]);
    }
  }

  return undefined;
};

const getOrderedChildren = (element: RawCapturedElement): string[] =>
  element.orderedChildIds.length > 0 ? element.orderedChildIds : element.childElementIds;

const hasSemanticRole = (element: RawCapturedElement): boolean =>
  Boolean(
    element.role ||
      element.accessibility?.nativeRole ||
      element.accessibility?.accessibleName ||
      element.attributes["aria-label"]
  );

const hasImportantVisualStyle = (element: RawCapturedElement): boolean => {
  const styles = element.computedStyles;

  return Boolean(
    styles.background ||
      styles["background-color"] ||
      styles.border ||
      styles["border-color"] ||
      styles["border-radius"] ||
      styles["box-shadow"] ||
      styles.overflow ||
      styles["overflow-x"] ||
      styles["overflow-y"] ||
      styles.padding ||
      styles["padding-top"] ||
      styles["padding-left"] ||
      styles["padding-right"] ||
      styles["padding-bottom"]
  );
};

const hasImportantLayoutStyle = (element: RawCapturedElement): boolean => {
  const styles = element.computedStyles;

  return Boolean(
    styles.display === "flex" ||
      styles.display === "grid" ||
      styles.position === "sticky" ||
      styles.position === "fixed" ||
      styles.position === "absolute" ||
      styles.gap ||
      styles["row-gap"] ||
      styles["column-gap"]
  );
};

const isMeaninglessWrapper = (
  element: RawCapturedElement,
  visibleChildCount: number
): boolean =>
  visibleChildCount === 1 &&
  !element.textContent &&
  !hasSemanticRole(element) &&
  !hasImportantVisualStyle(element) &&
  !hasImportantLayoutStyle(element) &&
  element.bounds.width * element.bounds.height > 0;

const isFilteredRawElement = (
  element: RawCapturedElement,
  options: NormalizationOptions
): boolean => {
  if (!options.includeHiddenStructuralElements && element.visible === false) {
    return true;
  }

  const area = element.bounds.width * element.bounds.height;

  if (area < options.minimumVisibleArea && !hasSemanticRole(element)) {
    return true;
  }

  if (
    options.decorativeElementPolicy === "FILTER_DECORATIVE_ONLY" &&
    element.pseudoElements.every((item) => item.decorative)
  ) {
    return true;
  }

  return false;
};

const deriveNormalizedType = (
  element: RawCapturedElement
): Pick<NormalizedUIElement, "type" | "normalizedType" | "name"> => {
  const role = element.role ?? element.accessibility?.nativeRole;
  const tag = element.tagName.toLowerCase();

  if (tag === "svg" || element.nodeType === "svg") {
    return {
      type: "icon",
      normalizedType: "VECTOR",
      name: element.accessibility?.accessibleName ?? "Vector asset"
    };
  }

  if (role === "button" || tag === "button") {
    return {
      type: "button",
      normalizedType: "CONTROL",
      name: element.textContent ? `${element.textContent} button` : "Button control"
    };
  }

  if (tag === "input" || tag === "select" || role === "textbox" || role === "combobox") {
    return {
      type: tag === "select" ? "select" : "input",
      normalizedType: "FORM_CONTROL",
      name: element.accessibility?.accessibleName ?? "Form control"
    };
  }

  if (role === "table" || tag === "table") {
    return {
      type: "table",
      normalizedType: "TABLE_STRUCTURE",
      name: "Table structure"
    };
  }

  if (role === "navigation") {
    return {
      type: "section",
      normalizedType: "REGION",
      name: "Navigation region"
    };
  }

  if (element.textContent) {
    return {
      type: "text",
      normalizedType: "TEXT",
      name: element.textContent.slice(0, 40)
    };
  }

  if (element.interaction?.clickable === true || hasSemanticRole(element)) {
    return {
      type: "control",
      normalizedType: "CONTROL",
      name: role ? `${role} control` : "Interactive element"
    };
  }

  return {
    type: hasImportantVisualStyle(element) ? "container" : "group",
    normalizedType: hasImportantVisualStyle(element) ? "CONTAINER" : "GROUP",
    name: `${tag} group`
  };
};

const inferLayout = (
  element: RawCapturedElement,
  children: RawCapturedElement[]
): NormalizedUIElement["layout"] => {
  const styles = element.computedStyles;
  const display = styles.display ?? "block";
  const position = styles.position ?? "static";
  const flexDirection = styles["flex-direction"];
  const gap = parseNumericStyle(styles, "gap");
  const rowGap = parseNumericStyle(styles, "row-gap");
  const columnGap = parseNumericStyle(styles, "column-gap");
  const overflowX = styles["overflow-x"] ?? styles.overflow ?? "visible";
  const overflowY = styles["overflow-y"] ?? styles.overflow ?? "visible";
  const scrollDirection =
    overflowX === "auto" || overflowX === "scroll"
      ? overflowY === "auto" || overflowY === "scroll"
        ? "BOTH"
        : "HORIZONTAL"
      : overflowY === "auto" || overflowY === "scroll"
        ? "VERTICAL"
        : "NONE";

  let mode: NormalizedUIElement["layout"]["mode"] = "BLOCK";
  let direction: NormalizedUIElement["layout"]["direction"] = "unknown";
  const rawLayoutEvidence = [`display:${display}`, `position:${position}`];
  const inferenceReasons: string[] = [];

  if (display === "flex") {
    mode = flexDirection === "column" ? "FLEX_COLUMN" : "FLEX_ROW";
    direction = flexDirection === "column" ? "column" : "row";
    inferenceReasons.push("Raw flexbox styles were present.");
  } else if (display === "grid") {
    mode = "GRID";
    inferenceReasons.push("Raw grid styles were present.");
  } else if (position === "absolute" || position === "fixed" || position === "sticky") {
    mode = position === "absolute" ? "ABSOLUTE" : "OVERLAY";
    direction = "stack";
    inferenceReasons.push(`Positioning (${position}) implies overlay-style layout.`);
  } else if (children.length > 1) {
    const xs = children.map((child) => child.bounds.x);
    const ys = children.map((child) => child.bounds.y);
    const horizontalSpread = Math.max(...xs) - Math.min(...xs);
    const verticalSpread = Math.max(...ys) - Math.min(...ys);

    if (horizontalSpread > verticalSpread * 1.25) {
      mode = "FLOW";
      direction = "row";
      inferenceReasons.push("Sibling geometry suggests a horizontal flow.");
    } else if (verticalSpread > horizontalSpread * 1.25) {
      mode = "FLOW";
      direction = "column";
      inferenceReasons.push("Sibling geometry suggests a vertical flow.");
    }
  }

  return {
    mode,
    direction,
    wrap: styles["flex-wrap"] === "wrap",
    mainAxisAlignment: styles["justify-content"],
    crossAxisAlignment: styles["align-items"],
    gap: gap ?? null,
    rowGap: rowGap ?? null,
    columnGap: columnGap ?? null,
    padding: {
      top: parseNumericStyle(styles, "padding-top"),
      right: parseNumericStyle(styles, "padding-right"),
      bottom: parseNumericStyle(styles, "padding-bottom"),
      left: parseNumericStyle(styles, "padding-left")
    },
    sizingBehavior: styles["box-sizing"],
    positioning: position,
    overflow: {
      x: ["visible", "hidden", "scroll", "auto", "clip"].includes(overflowX)
        ? (overflowX as NormalizedUIElement["layout"]["overflow"]["x"])
        : "unknown",
      y: ["visible", "hidden", "scroll", "auto", "clip"].includes(overflowY)
        ? (overflowY as NormalizedUIElement["layout"]["overflow"]["y"])
        : "unknown"
    },
    scrollBehavior: {
      scrollDirection,
      viewportSize: {
        width: round(element.bounds.width),
        height: round(element.bounds.height)
      },
      contentSize:
        scrollDirection !== "NONE"
          ? {
              width: round(Math.max(element.bounds.width, ...children.map((item) => item.bounds.width))),
              height: round(Math.max(element.bounds.height, ...children.map((item) => item.bounds.height)))
            }
          : undefined,
      scrollPosition: {
        x: element.bounds.scrollOffset?.x ?? 0,
        y: element.bounds.scrollOffset?.y ?? 0
      },
      isVirtualizedCandidate: element.warnings.some((warning) =>
        warning.toLowerCase().includes("virtual")
      )
    },
    childAlignment: styles["align-content"],
    rawLayoutEvidence,
    inferredLayout: mode,
    inferenceReason: inferenceReasons.join(" "),
    autoLayout: {
      suitable: !["ABSOLUTE", "OVERLAY", "UNKNOWN"].includes(mode),
      suggestedDirection: direction === "row" || direction === "column" ? direction : "unknown",
      suggestedPadding: {
        top: parseNumericStyle(styles, "padding-top"),
        right: parseNumericStyle(styles, "padding-right"),
        bottom: parseNumericStyle(styles, "padding-bottom"),
        left: parseNumericStyle(styles, "padding-left")
      },
      suggestedGap: gap ?? null,
      suggestedAlignment: styles["align-items"],
      suggestedChildSizing: styles["grid-auto-columns"] ?? styles.flex,
      suggestedWrapping: styles["flex-wrap"] === "wrap",
      requiresAbsolutePositioning: mode === "ABSOLUTE" || mode === "OVERLAY",
      overlappingChildren: false,
      reviewRequired: inferenceReasons.length === 0
    }
  };
};

const buildGeometry = (
  element: RawCapturedElement,
  parent?: RawCapturedElement
): NormalizedUIElement["geometry"] => {
  const documentBounds = {
    ...element.bounds,
    x: round(element.bounds.documentRelativeBounds?.x ?? element.bounds.x),
    y: round(element.bounds.documentRelativeBounds?.y ?? element.bounds.y),
    width: round(element.bounds.documentRelativeBounds?.width ?? element.bounds.width),
    height: round(element.bounds.documentRelativeBounds?.height ?? element.bounds.height)
  };
  const viewportBounds = element.bounds.viewportRelativeBounds
    ? {
        ...element.bounds,
        x: round(element.bounds.viewportRelativeBounds.x),
        y: round(element.bounds.viewportRelativeBounds.y),
        width: round(element.bounds.viewportRelativeBounds.width),
        height: round(element.bounds.viewportRelativeBounds.height)
      }
    : undefined;
  const parentRelativeBounds = parent
    ? {
        ...element.bounds,
        x: round(documentBounds.x - (parent.bounds.documentRelativeBounds?.x ?? parent.bounds.x)),
        y: round(documentBounds.y - (parent.bounds.documentRelativeBounds?.y ?? parent.bounds.y)),
        width: documentBounds.width,
        height: documentBounds.height
      }
    : undefined;
  const aspectRatio = documentBounds.height === 0 ? null : round(documentBounds.width / documentBounds.height);

  return {
    documentBounds,
    viewportBounds,
    parentRelativeBounds,
    width: documentBounds.width,
    height: documentBounds.height,
    centerX: round(documentBounds.x + documentBounds.width / 2),
    centerY: round(documentBounds.y + documentBounds.height / 2),
    aspectRatio,
    rotation: 0,
    scale: 1,
    transform: element.bounds.transformMatrix,
    coordinateSpace: "DOCUMENT_CSS_PIXELS"
  };
};

const createFingerprint = (
  node: Pick<
    NormalizedUIElement,
    "type" | "normalizedType" | "layout" | "childIds" | "content" | "interaction" | "assetReferences"
  >,
  childTypes: string[]
): string => {
  const textRole = node.content.text ? "text" : "no-text";
  const interactionRole = node.interaction.interactive ? "interactive" : "static";

  return [
    node.type,
    node.normalizedType,
    node.layout.mode,
    node.layout.direction,
    childTypes.join(","),
    node.childIds.length,
    textRole,
    interactionRole,
    node.assetReferences.length > 0 ? "asset" : "no-asset"
  ].join("|");
};

const intersects = (left: NormalizedUIElement, right: NormalizedUIElement): boolean => {
  const a = left.geometry.documentBounds;
  const b = right.geometry.documentBounds;

  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
};

const confidenceFromRule = (
  level: NormalizedUIElement["confidence"]["confidenceLevel"],
  detail: string,
  ruleIdentifier: string,
  reviewRequired = false
): NormalizedUIElement["confidence"] => ({
  confidenceScore:
    level === "HIGH" ? 0.9 : level === "MEDIUM" ? 0.7 : level === "LOW" ? 0.4 : 0.5,
  confidenceLevel: level,
  evidenceItems: [
    {
      kind: level === "HIGH" ? "VERIFIED_EVIDENCE" : "DETERMINISTIC_INFERENCE",
      detail,
      ruleIdentifier
    }
  ],
  ruleIdentifiers: [ruleIdentifier],
  reviewRequired
});

const warningFromCapture = (
  code: StructuralWarning["code"],
  impact: string,
  evidence: string[],
  affectedElementIds: string[] = [],
  severity: StructuralWarning["severity"] = "WARNING",
  reviewRequired = true
): StructuralWarning => ({
  code,
  severity,
  affectedElementIds,
  evidence,
  impact,
  reviewRequired
});

const mapCaptureWarnings = (capture: ProductionPageCapture): StructuralWarning[] => {
  const warnings: StructuralWarning[] = [];

  if (capture.truncated) {
    warnings.push(
      warningFromCapture(
        "TRUNCATED_SOURCE",
        "Some capture evidence was truncated before normalization.",
        ["Capture reported truncation."]
      )
    );
  }

  if (capture.status === "PARTIALLY_COMPLETED") {
    warnings.push(
      warningFromCapture(
        "INCOMPLETE_CAPTURE",
        "Normalization used incomplete source evidence.",
        ["Capture completed only partially."]
      )
    );
  }

  if (capture.stability && capture.stability.stabilityStatus !== "STABLE") {
    warnings.push(
      warningFromCapture(
        "UNSTABLE_LAYOUT",
        "Layout evidence may have shifted during capture.",
        capture.stability.captureWarnings
      )
    );
  }

  for (const failure of capture.failures) {
    if (failure.code.includes("FRAME")) {
      warnings.push(
        warningFromCapture(
          "INACCESSIBLE_IFRAME",
          "Frame contents could not be inspected, so normalization coverage is partial.",
          [failure.message]
        )
      );
    }
  }

  for (const element of capture.elements) {
    if (element.shadowRootMode === "closed") {
      warnings.push(
        warningFromCapture(
          "CLOSED_SHADOW_ROOT",
          "Closed Shadow DOM prevented full structural inspection.",
          ["A closed shadow root was detected."],
          [element.id]
        )
      );
    }
  }

  return warnings;
};

const buildContext = (
  request: NormalizationRequest,
  capture: ProductionPageCapture,
  productContext: ProductContext
): NormalizationContext => {
  const rawById = new Map(capture.elements.map((element) => [element.id, element]));
  const childrenById = new Map<string, string[]>();
  const parentById = new Map<string, string>();

  for (const element of capture.elements) {
    const childIds = getOrderedChildren(element);
    childrenById.set(element.id, childIds);

    for (const childId of childIds) {
      parentById.set(childId, element.id);
    }
  }

  return {
    request,
    capture,
    productContext,
    options: request.normalizationOptions,
    rawById,
    childrenById,
    parentById,
    nodesById: new Map(),
    rawToNormalized: new Map(),
    stageDurations: [],
    warnings: mapCaptureWarnings(capture),
    filteredElementCount: 0,
    simplifiedWrapperCount: 0,
    mergedElementCount: 0,
    inferredGroupCount: 0,
    treeDepthExceeded: false
  };
};

const timeStage = <T>(
  context: NormalizationContext,
  stage: string,
  fn: () => T
): T => {
  const startedAt = Date.now();
  const value = fn();
  context.stageDurations.push({
    stage,
    durationMs: Date.now() - startedAt
  });

  return value;
};

const normalizeRawNode = (
  context: NormalizationContext,
  rawId: string,
  parentNormalizedId: string | undefined,
  depth: number,
  order: number,
  inheritedSimplifiedIds: string[] = []
): string[] => {
  const raw = context.rawById.get(rawId);

  if (!raw) {
    return [];
  }

  if (depth > context.options.maximumTreeDepth) {
    context.treeDepthExceeded = true;
    return [];
  }

  const childRawIds = (context.childrenById.get(raw.id) ?? []).filter((childId) =>
    context.rawById.has(childId)
  );
  const visibleChildRawIds = childRawIds.filter((childId) => {
    const child = context.rawById.get(childId);

    return child ? !isFilteredRawElement(child, context.options) : false;
  });

  if (isFilteredRawElement(raw, context.options)) {
    context.filteredElementCount += 1;
    return [];
  }

  if (context.options.simplifyWrappers && isMeaninglessWrapper(raw, visibleChildRawIds.length)) {
    context.simplifiedWrapperCount += 1;
    const flattened: string[] = [];

    for (const [childOrder, childId] of visibleChildRawIds.entries()) {
      flattened.push(
        ...normalizeRawNode(
          context,
          childId,
          parentNormalizedId,
          depth + 1,
          childOrder,
          [...inheritedSimplifiedIds, raw.id]
        )
      );
    }

    return flattened;
  }

  const parentRawId = context.parentById.get(raw.id);
  const parentRaw = parentRawId ? context.rawById.get(parentRawId) : undefined;
  const typeInfo = deriveNormalizedType(raw);
  const normalizedId = createStableId("normalized_element", raw.id.split("_").slice(1).join(""));
  const geometry = buildGeometry(raw, parentRaw);
  const children = childRawIds
    .map((childId) => context.rawById.get(childId))
    .filter((child): child is RawCapturedElement => Boolean(child));
  const layout = inferLayout(raw, children);
  const contentText = raw.textContent?.trim();
  const placeholderText = raw.attributes.placeholder;
  const helperText =
    raw.accessibility?.label && raw.accessibility.label !== raw.accessibility.accessibleName
      ? raw.accessibility.label
      : undefined;

  const node: NormalizedUIElement = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: normalizedId,
    type: typeInfo.type,
    normalizedType: typeInfo.normalizedType,
    name: typeInfo.name,
    sourceElementIds: [raw.id],
    ...(parentNormalizedId ? { parentId: parentNormalizedId } : {}),
    childIds: [],
    order,
    visible: raw.visible,
    bounds: raw.bounds,
    content: {
      ...(contentText ? { text: contentText } : {}),
      ...(placeholderText ? { placeholderText } : {}),
      ...(helperText ? { helperText } : {}),
      textRuns: contentText
        ? [
            {
              text: contentText,
              start: 0,
              end: contentText.length
            }
          ]
        : [],
      lineCount: contentText ? Math.max(1, contentText.split("\n").length) : undefined,
      truncated: false,
      ellipsisDetected: false
    },
    style: {
      color: raw.computedStyles.color,
      backgroundColor: raw.computedStyles["background-color"],
      borderColor: raw.computedStyles["border-color"],
      borderWidth: parseNumericStyle(raw.computedStyles, "border-width"),
      borderRadius: parseNumericStyle(raw.computedStyles, "border-radius"),
      boxShadow: raw.computedStyles["box-shadow"],
      opacity: parseNumericStyle(raw.computedStyles, "opacity")
    },
    typography: {
      fontFamily: raw.computedStyles["font-family"],
      fontSize: parseNumericStyle(raw.computedStyles, "font-size"),
      fontWeight: parseNumericStyle(raw.computedStyles, "font-weight"),
      lineHeight: parseNumericStyle(raw.computedStyles, "line-height") ?? null,
      letterSpacing: parseNumericStyle(raw.computedStyles, "letter-spacing") ?? null,
      textAlign:
        raw.computedStyles["text-align"] === "left" ||
        raw.computedStyles["text-align"] === "center" ||
        raw.computedStyles["text-align"] === "right" ||
        raw.computedStyles["text-align"] === "justify"
          ? raw.computedStyles["text-align"]
          : undefined
    },
    layoutStyle: {
      direction: layout.direction === "wrap" ? "row" : layout.direction,
      gap: layout.gap ?? undefined,
      alignment: layout.crossAxisAlignment,
      justification: layout.mainAxisAlignment
    },
    spacing: {
      top: parseNumericStyle(raw.computedStyles, "padding-top"),
      right: parseNumericStyle(raw.computedStyles, "padding-right"),
      bottom: parseNumericStyle(raw.computedStyles, "padding-bottom"),
      left: parseNumericStyle(raw.computedStyles, "padding-left")
    },
    border: {
      color: raw.computedStyles["border-color"],
      width: parseNumericStyle(raw.computedStyles, "border-width"),
      radius: parseNumericStyle(raw.computedStyles, "border-radius")
    },
    shadow: {
      value: raw.computedStyles["box-shadow"]
    },
    layoutRelationship: {
      ...(parentNormalizedId ? { parentId: parentNormalizedId } : {}),
      childIds: [],
      order
    },
    interaction: {
      interactive:
        raw.interaction?.clickable === true ||
        raw.interaction?.focusable === true ||
        raw.interaction?.formControl === true,
      disabled: raw.interaction?.disabled ?? false
    },
    accessibility: {
      role: raw.role ?? raw.accessibility?.nativeRole,
      ariaLabel: raw.attributes["aria-label"] ?? raw.accessibility?.accessibleName
    },
    assetReferences: context.capture.assets.filter((asset) =>
      raw.assetReferenceIds.includes(asset.id)
    ),
    traceability: {
      captureId: context.capture.id,
      sourceElementId: raw.id,
      selector: raw.selector,
      pageUrl: context.capture.pageUrl
    },
    semanticEvidence: {
      inferredRole: raw.role,
      verifiedRole: raw.accessibility?.nativeRole,
      landmarkRole: raw.role === "navigation" ? "navigation" : undefined,
      ...(contentText ? { labelText: contentText } : {}),
      ...(helperText ? { helperText } : {}),
      ...(placeholderText ? { placeholderText } : {}),
      evidence: [
        ...(raw.role ? [`role:${raw.role}`] : []),
        ...(raw.accessibility?.nativeRole ? [`native-role:${raw.accessibility.nativeRole}`] : []),
        ...(placeholderText ? ["placeholder attribute was captured."] : [])
      ]
    },
    geometry,
    layout,
    assets: raw.assetReferenceIds,
    visibility: {
      visible: raw.visible,
      visibilityState: raw.visibilityState,
      clipped:
        raw.visibilityState === "CLIPPED" ||
        raw.computedStyles.overflow === "hidden" ||
        raw.computedStyles["overflow-y"] === "hidden",
      partiallyVisible: raw.visibilityState === "PARTIALLY_VISIBLE",
      hiddenReason: raw.visible ? undefined : "Source capture marked the element as hidden."
    },
    sourceTraceability: {
      captureId: context.capture.id,
      pageUrl: context.capture.pageUrl,
      primarySourceElementId: raw.id,
      primarySelector: raw.selector,
      sourceElementIds: [raw.id],
      contributingSources: [
        {
          sourceElementId: raw.id,
          selector: raw.selector,
          role: raw.role,
          tagName: raw.tagName,
          contribution: "DIRECT"
        }
      ],
      simplifiedSourceElementIds: inheritedSimplifiedIds,
      preservedRawEvidence: context.options.preserveRawEvidence
    },
    structuralMetadata: {
      wrapperDepth: inheritedSimplifiedIds.length,
      simplifiedWrapper: inheritedSimplifiedIds.length > 0,
      mergedTextNodes: false,
      inferredContainer: false,
      tableLike: raw.role === "table" || raw.tagName === "table",
      formLike: raw.tagName === "form" || raw.interaction?.formControl === true,
      overlaps: [],
      sticky: raw.computedStyles.position === "sticky",
      fixed: raw.computedStyles.position === "fixed",
      clippedChildren:
        raw.computedStyles.overflow === "hidden" ||
        raw.computedStyles["overflow-y"] === "hidden"
    },
    confidence: confidenceFromRule(
      hasSemanticRole(raw) ? "HIGH" : "MEDIUM",
      hasSemanticRole(raw)
        ? "Normalized type came from verified semantic or accessibility evidence."
        : "Normalized type came from deterministic structural heuristics.",
      hasSemanticRole(raw) ? "semantic-evidence" : "structural-heuristic",
      !hasSemanticRole(raw)
    ),
    warnings: raw.warnings.map((warning) =>
      warningFromCapture(
        warning.toLowerCase().includes("virtual")
          ? "VIRTUALIZED_CONTENT"
          : warning.toLowerCase().includes("iframe")
            ? "INACCESSIBLE_IFRAME"
            : "AMBIGUOUS_CONTAINER",
        warning,
        [warning],
        [normalizedId],
        "INFO",
        false
      )
    )
  };

  context.nodesById.set(normalizedId, node);
  context.rawToNormalized.set(raw.id, normalizedId);

  const normalizedChildIds: string[] = [];

  for (const [childOrder, childRawId] of visibleChildRawIds.entries()) {
    const childNormalizedIds = normalizeRawNode(
      context,
      childRawId,
      normalizedId,
      depth + 1,
      childOrder
    );
    normalizedChildIds.push(...childNormalizedIds);
  }

  node.childIds = normalizedChildIds;
  node.layoutRelationship.childIds = normalizedChildIds;
  node.layout.autoLayout.overlappingChildren = normalizedChildIds.length > 1;

  return [normalizedId];
};

const detectOverlaps = (context: NormalizationContext): NormalizedUIRelationship[] => {
  const relationships: NormalizedUIRelationship[] = [];
  const nodes = [...context.nodesById.values()];
  const parentGroups = new Map<string, NormalizedUIElement[]>();

  for (const node of nodes) {
    const key = node.parentId ?? "__root__";
    const bucket = parentGroups.get(key) ?? [];
    bucket.push(node);
    parentGroups.set(key, bucket);
  }

  for (const siblings of parentGroups.values()) {
    for (let index = 0; index < siblings.length; index += 1) {
      for (let compareIndex = index + 1; compareIndex < siblings.length; compareIndex += 1) {
        const left = siblings[index]!;
        const right = siblings[compareIndex]!;

        if (!intersects(left, right)) {
          continue;
        }

        left.structuralMetadata.overlaps.push(right.id);
        right.structuralMetadata.overlaps.push(left.id);

        relationships.push({
          id: createStableId("relationship", `${left.id}${right.id}`.replace(/_/g, "")),
          sourceElementId: left.id,
          targetElementId: right.id,
          relationshipType: "OVERLAPS",
          evidence: ["Sibling bounds intersected after normalization."],
          confidence: confidenceFromRule("MEDIUM", "Geometric overlap was observed.", "overlap-bounds")
        });
      }
    }
  }

  return relationships;
};

const detectRepeatedPatterns = (context: NormalizationContext): RepeatedStructure[] => {
  if (!context.options.detectRepeatedPatterns) {
    return [];
  }

  const patterns: RepeatedStructure[] = [];
  const groupedByParent = new Map<string, NormalizedUIElement[]>();

  for (const node of context.nodesById.values()) {
    const parentKey = node.parentId ?? "__root__";
    const bucket = groupedByParent.get(parentKey) ?? [];
    bucket.push(node);
    groupedByParent.set(parentKey, bucket);
  }

  for (const [parentKey, nodes] of groupedByParent.entries()) {
    const groups = new Map<string, NormalizedUIElement[]>();

    for (const node of nodes) {
      const childTypes = node.childIds.map((childId) => context.nodesById.get(childId)?.normalizedType ?? "UNKNOWN");
      const fingerprint = createFingerprint(node, childTypes);
      node.structuralMetadata.structuralFingerprint = fingerprint;
      const bucket = groups.get(fingerprint) ?? [];
      bucket.push(node);
      groups.set(fingerprint, bucket);
    }

    for (const [fingerprint, members] of groups.entries()) {
      if (members.length < 2) {
        continue;
      }

      const patternId = createStableId("pattern", fingerprint.replace(/[^a-zA-Z0-9]/g, "").slice(0, 40));

      patterns.push({
        id: patternId,
        patternId,
        memberElementIds: members.map((member) => member.id),
        ...(parentKey !== "__root__" ? { commonParentId: parentKey } : {}),
        structuralFingerprint: fingerprint,
        variationSummary: ["Repeated structure shares layout, type, and child topology."],
        confidence: confidenceFromRule(
          "HIGH",
          "Sibling elements produced the same deterministic structural fingerprint.",
          "repeated-structure-fingerprint"
        ),
        minimumOccurrenceCount: members.length
      });
    }
  }

  return patterns;
};

const detectRegions = (context: NormalizationContext, rootElementIds: string[]): NormalizedUIRegion[] => {
  if (!context.options.detectPageRegions) {
    return [];
  }

  const regions: NormalizedUIRegion[] = [];

  for (const rootId of rootElementIds) {
    const node = context.nodesById.get(rootId);

    if (!node) {
      continue;
    }

    let type: NormalizedUIRegion["type"] = "UNKNOWN_REGION";
    let name = node.name;
    const evidence: string[] = [];

    if (node.accessibility.role === "navigation" || node.semanticEvidence.landmarkRole === "navigation") {
      type = "SIDEBAR_REGION";
      name = "Navigation region";
      evidence.push("Navigation landmark evidence was captured.");
    } else if (node.structuralMetadata.sticky || node.structuralMetadata.fixed) {
      type = "PAGE_HEADER";
      name = "Persistent header region";
      evidence.push("Sticky or fixed positioning suggests a persistent page header.");
    } else if (node.geometry.documentBounds.y <= 160) {
      type = "MAIN_CONTENT";
      name = "Primary content region";
      evidence.push("Top-level visible container occupies the main content area.");
    }

    regions.push({
      id: createStableId("region", rootId.replace("normalized_element_", "")),
      type,
      name,
      elementIds: [rootId],
      sourceElementIds: node.sourceElementIds,
      evidence,
      confidence: confidenceFromRule(
        evidence.length > 0 ? "MEDIUM" : "LOW",
        evidence[0] ?? "Region type remains uncertain.",
        evidence.length > 0 ? "region-detection" : "region-unknown",
        evidence.length === 0
      )
    });
  }

  return regions;
};

const buildRelationships = (
  context: NormalizationContext,
  repeatedPatterns: RepeatedStructure[],
  overlapRelationships: NormalizedUIRelationship[]
): NormalizedUIRelationship[] => {
  const relationships: NormalizedUIRelationship[] = [];

  for (const node of context.nodesById.values()) {
    if (node.parentId) {
      relationships.push({
        id: createStableId("relationship", `${node.parentId}${node.id}`.replace(/_/g, "")),
        sourceElementId: node.parentId,
        targetElementId: node.id,
        relationshipType: "PARENT_OF",
        evidence: ["Normalized tree parent-child structure."],
        confidence: confidenceFromRule("HIGH", "The tree builder created this parent-child edge.", "tree-parent")
      });
      relationships.push({
        id: createStableId("relationship", `${node.id}${node.parentId}`.replace(/_/g, "")),
        sourceElementId: node.id,
        targetElementId: node.parentId,
        relationshipType: "CHILD_OF",
        evidence: ["Normalized tree parent-child structure."],
        confidence: confidenceFromRule("HIGH", "The tree builder created this child-parent edge.", "tree-child")
      });
    }

    if (node.layout.scrollBehavior.scrollDirection !== "NONE" && node.parentId) {
      relationships.push({
        id: createStableId("relationship", `${node.id}scroll`.replace(/_/g, "")),
        sourceElementId: node.id,
        targetElementId: node.parentId,
        relationshipType: "SCROLLS_WITHIN",
        evidence: ["Overflow analysis indicates a nested scroll container."],
        confidence: confidenceFromRule("MEDIUM", "Scroll overflow was captured on the child container.", "scroll-detection")
      });
    }
  }

  for (const pattern of repeatedPatterns) {
    const [first, ...rest] = pattern.memberElementIds;

    if (!first) {
      continue;
    }

    for (const memberId of rest) {
      relationships.push({
        id: createStableId("relationship", `${first}${memberId}`.replace(/_/g, "")),
        sourceElementId: first,
        targetElementId: memberId,
        relationshipType: "REPEATS_STRUCTURE_OF",
        evidence: ["Repeated structure fingerprint matched."],
        confidence: confidenceFromRule("HIGH", "Sibling structures shared the same fingerprint.", "repeat-fingerprint")
      });
    }
  }

  relationships.push(...overlapRelationships);

  const nodes = [...context.nodesById.values()];
  const byParent = new Map<string, NormalizedUIElement[]>();

  for (const node of nodes) {
    if (!node.parentId) {
      continue;
    }

    const bucket = byParent.get(node.parentId) ?? [];
    bucket.push(node);
    byParent.set(node.parentId, bucket);
  }

  for (const siblings of byParent.values()) {
    const sorted = [...siblings].sort(
      (left, right) => left.geometry.documentBounds.y - right.geometry.documentBounds.y
    );

    for (let index = 0; index < sorted.length - 1; index += 1) {
      const current = sorted[index]!;
      const next = sorted[index + 1]!;

      if (
        current.type === "text" &&
        (next.type === "input" || next.type === "select") &&
        Math.abs(current.geometry.documentBounds.y - next.geometry.documentBounds.y) < 80
      ) {
        relationships.push({
          id: createStableId("relationship", `${current.id}${next.id}`.replace(/_/g, "")),
          sourceElementId: current.id,
          targetElementId: next.id,
          relationshipType: "LABELS",
          evidence: ["Text and form control were vertically adjacent within the same group."],
          confidence: confidenceFromRule("MEDIUM", "Form field labeling was inferred from sibling proximity.", "form-label-proximity")
        });
      }
    }
  }

  return relationships;
};

const collectStatistics = (
  context: NormalizationContext,
  page: Pick<NormalizedUIPage, "elements" | "repeatedPatterns" | "regions">
): NormalizedUIPage["statistics"] => ({
  sourceElementCount: context.capture.elements.length,
  normalizedElementCount: page.elements.length,
  filteredElementCount: context.filteredElementCount,
  simplifiedWrapperCount: context.simplifiedWrapperCount,
  mergedElementCount: context.mergedElementCount,
  inferredGroupCount: context.inferredGroupCount,
  flexRowContainers: page.elements.filter((element) => element.layout.mode === "FLEX_ROW").length,
  flexColumnContainers: page.elements.filter((element) => element.layout.mode === "FLEX_COLUMN").length,
  gridContainers: page.elements.filter((element) => element.layout.mode === "GRID").length,
  flowContainers: page.elements.filter((element) => element.layout.mode === "FLOW").length,
  absoluteLayoutGroups: page.elements.filter((element) => element.layout.mode === "ABSOLUTE").length,
  overlapGroups: page.elements.filter((element) => element.structuralMetadata.overlaps.length > 0).length,
  scrollContainers: page.elements.filter(
    (element) => element.layout.scrollBehavior.scrollDirection !== "NONE"
  ).length,
  stickyElements: page.elements.filter((element) => element.structuralMetadata.sticky).length,
  fixedElements: page.elements.filter((element) => element.structuralMetadata.fixed).length,
  tableLikeStructures: page.elements.filter((element) => element.structuralMetadata.tableLike).length,
  formLikeStructures: page.elements.filter((element) => element.structuralMetadata.formLike).length,
  overlayStructures: page.elements.filter((element) => element.layout.mode === "OVERLAY").length
});

const buildReport = (
  context: NormalizationContext,
  page: Pick<NormalizedUIPage, "id" | "elements" | "repeatedPatterns" | "regions" | "warnings" | "statistics" | "status">
): StructuralAnalysisReport => {
  const evidenceBreakdown = page.elements.reduce(
    (accumulator, element) => {
      for (const item of element.confidence.evidenceItems) {
        if (item.kind === "VERIFIED_EVIDENCE") {
          accumulator.verifiedEvidence += 1;
        } else if (item.kind === "DETERMINISTIC_INFERENCE") {
          accumulator.deterministicInference += 1;
        } else if (item.kind === "HEURISTIC_INFERENCE") {
          accumulator.heuristicInference += 1;
        } else {
          accumulator.unknown += 1;
        }
      }

      return accumulator;
    },
    {
      verifiedEvidence: 0,
      deterministicInference: 0,
      heuristicInference: 0,
      unknown: 0
    }
  );

  return {
    id: createStableId("report", page.id.replace("normalization_", "").replace("normalized_page_", "")),
    captureId: context.capture.id,
    normalizationId: page.id,
    sourceStatus: context.capture.status,
    sourceCoverage: {
      sourceElementCount: context.capture.elements.length,
      normalizedElementCount: page.elements.length,
      filteredElementCount: context.filteredElementCount,
      simplifiedWrapperCount: context.simplifiedWrapperCount,
      mergedElementCount: context.mergedElementCount,
      inferredGroupCount: context.inferredGroupCount
    },
    layoutSummary: {
      flexRowContainers: page.statistics.flexRowContainers,
      flexColumnContainers: page.statistics.flexColumnContainers,
      gridContainers: page.statistics.gridContainers,
      flowContainers: page.statistics.flowContainers,
      absoluteLayoutGroups: page.statistics.absoluteLayoutGroups,
      overlapGroups: page.statistics.overlapGroups,
      scrollContainers: page.statistics.scrollContainers,
      stickyElements: page.statistics.stickyElements,
      fixedElements: page.statistics.fixedElements
    },
    structuralSummary: {
      rootRegions: page.regions.length,
      containers: page.elements.filter((element) => element.type === "container").length,
      groups: page.elements.filter((element) => element.type === "group").length,
      textElements: page.elements.filter((element) => element.type === "text").length,
      assetElements: page.elements.filter((element) => element.assetReferences.length > 0).length,
      repeatedPatterns: page.repeatedPatterns.length,
      tableLikeStructures: page.statistics.tableLikeStructures,
      formLikeStructures: page.statistics.formLikeStructures,
      overlayStructures: page.statistics.overlayStructures
    },
    qualitySummary: {
      ambiguousLayouts: page.warnings.filter((warning) => warning.code === "AMBIGUOUS_LAYOUT").length,
      lowConfidenceGroups: page.elements.filter(
        (element) => element.confidence.confidenceLevel === "LOW"
      ).length,
      incompleteSections: page.status === "PARTIALLY_COMPLETED" ? 1 : 0,
      virtualizedContent: page.warnings.filter((warning) => warning.code === "VIRTUALIZED_CONTENT").length,
      excessiveWrapperDepth: page.warnings.filter((warning) => warning.code === "EXCESSIVE_TREE_DEPTH").length,
      unsupportedEvidence: page.warnings.filter((warning) => warning.code === "UNRESOLVED_COORDINATE_SYSTEM").length,
      reviewRequiredElements: page.elements.filter((element) => element.confidence.reviewRequired).length
    },
    stageDurations: context.stageDurations,
    evidenceBreakdown
  };
};

const dedupeAssets = (capture: ProductionPageCapture): ProductionPageCapture["assets"] => {
  const unique = new Map<string, ProductionPageCapture["assets"][number]>();

  for (const asset of capture.assets) {
    const key = `${asset.kind}|${asset.sourceUrl ?? ""}|${asset.storageReference ?? ""}|${asset.contentHash ?? ""}`;
    if (!unique.has(key)) {
      unique.set(key, asset);
    }
  }

  return [...unique.values()];
};

export const createNormalizationRequest = (
  capture: ProductionPageCapture,
  productContext: ProductContext,
  options: Partial<NormalizationOptions> = {}
): NormalizationRequest =>
  NormalizationRequestSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId("normalization_request", capture.id.replace("capture_", "")),
    normalizationId: createStableId("normalization", capture.id.replace("capture_", "")),
    captureId: capture.id,
    projectId: productContext.projectId,
    productId: productContext.id,
    normalizationOptions: options,
    requestCorrelationId: capture.requestId,
    forceRefresh: false
  });

export class ProductionUINormalizationService implements UINormalizationService {
  public constructor(private readonly persistence: NormalizationPersistence = {}) {}

  public async normalize(
    capture: ProductionPageCapture,
    productContext: ProductContext,
    options: Partial<NormalizationOptions> = {}
  ): Promise<Result<NormalizedUIPage, DomainErrorType>> {
    const request = createNormalizationRequest(capture, productContext, options);

    return this.normalizeCapture(request, capture, productContext);
  }

  public async normalizeCapture(
    request: NormalizationRequest,
    capture: ProductionPageCapture,
    productContext: ProductContext
  ): Promise<Result<NormalizedUIPage, DomainErrorType>> {
    try {
      assertSupportedSchemaVersion(request);
      assertSupportedSchemaVersion(capture);
      assertSupportedSchemaVersion(productContext);
      const parsedRequest = NormalizationRequestSchema.parse(request);
      const parsedCapture = ProductionPageCaptureSchema.parse(capture);
      const parsedContext = ProductContextSchema.parse(productContext);

      if (parsedRequest.captureId !== parsedCapture.id) {
        return err(
          new DomainError({
            code: "VALIDATION_ERROR",
            message: "Normalization request captureId does not match the provided capture.",
            details: {
              requestCaptureId: parsedRequest.captureId,
              providedCaptureId: parsedCapture.id
            }
          })
        );
      }

      const startedAt = new Date().toISOString();

      if (this.persistence.requests) {
        await this.persistence.requests.save(parsedRequest);
      }

      if (this.persistence.statuses) {
        await this.persistence.statuses.save(
          NormalizationStatusRecordSchema.parse({
            id: parsedRequest.id,
            normalizationId: parsedRequest.normalizationId,
            captureId: parsedCapture.id,
            status: "PARTIALLY_COMPLETED",
            startedAt,
            warningCount: 0
          })
        );
      }

      const context = buildContext(parsedRequest, parsedCapture, parsedContext);
      const rawRootIds =
        parsedCapture.rootElementIds.length > 0
          ? parsedCapture.rootElementIds
          : parsedCapture.elements
              .filter((element) => !context.parentById.has(element.id))
              .map((element) => element.id);

      const rootElementIds = timeStage(context, "tree-build", () => {
        const ids: string[] = [];

        for (const [index, rawRootId] of rawRootIds.entries()) {
          ids.push(...normalizeRawNode(context, rawRootId, undefined, 0, index));
        }

        return ids;
      });

      const overlapRelationships = timeStage(context, "overlap-detection", () =>
        detectOverlaps(context)
      );
      const repeatedPatterns = timeStage(context, "repetition-detection", () =>
        detectRepeatedPatterns(context)
      );
      const regions = timeStage(context, "region-detection", () =>
        detectRegions(context, rootElementIds)
      );
      const relationships = timeStage(context, "relationship-build", () =>
        buildRelationships(context, repeatedPatterns, overlapRelationships)
      );

      if (context.treeDepthExceeded) {
        context.warnings.push(
          warningFromCapture(
            "EXCESSIVE_TREE_DEPTH",
            "Normalization stopped descending once the maximum tree depth was reached.",
            ["Maximum tree depth limit was exceeded."]
          )
        );
      }

      const elements = [...context.nodesById.values()].map((node) => {
        if (!node.structuralMetadata.structuralFingerprint) {
          node.structuralMetadata.structuralFingerprint = createFingerprint(
            node,
            node.childIds.map((childId) => context.nodesById.get(childId)?.normalizedType ?? "UNKNOWN")
          );
        }

        if (
          node.layout.mode === "UNKNOWN" ||
          (node.layout.mode === "FLOW" && node.layout.direction === "unknown")
        ) {
          node.warnings.push(
            warningFromCapture(
              "AMBIGUOUS_LAYOUT",
              "Layout inference remains uncertain for this element.",
              ["The available CSS and geometry evidence did not converge on a single layout model."],
              [node.id],
              "INFO",
              true
            )
          );
        }

        if (
          node.childIds.length === 1 &&
          !node.structuralMetadata.simplifiedWrapper &&
          !hasImportantVisualStyle(context.rawById.get(node.sourceElementIds[0]!)!)
        ) {
          node.warnings.push(
            warningFromCapture(
              "RAW_WRAPPER_PRESERVED",
              "A wrapper-like element was preserved because it still contributes meaningful structure.",
              ["Single-child wrapper retained after structural analysis."],
              [node.id],
              "INFO",
              false
            )
          );
        }

        return node;
      });

      const status: NormalizedUIPage["status"] =
        parsedCapture.status === "COMPLETED" &&
        context.warnings.length === 0 &&
        elements.every((element) => element.warnings.length === 0)
          ? "COMPLETED"
          : "PARTIALLY_COMPLETED";
      const completedAt = new Date().toISOString();

      const pageDraft: NormalizedUIPage = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: parsedRequest.normalizationId,
        normalizationId: parsedRequest.normalizationId,
        captureId: parsedCapture.id,
        projectId: parsedRequest.projectId,
        productId: parsedRequest.productId,
        productContextId: parsedContext.id,
        pageMetadata: {
          pageUrl: parsedCapture.pageUrl,
          finalUrl: parsedCapture.finalUrl,
          title: parsedCapture.pageMetadata?.title,
          sourceStatus: parsedCapture.status,
          captureWarnings: parsedCapture.warnings,
          truncated: parsedCapture.truncated
        },
        viewport: parsedCapture.viewport ?? parsedContext.defaultViewport,
        documentBounds: {
          x: 0,
          y: 0,
          width: parsedCapture.pageMetadata?.documentWidth ?? (parsedCapture.viewport?.width ?? 0),
          height: parsedCapture.pageMetadata?.documentHeight ?? (parsedCapture.viewport?.height ?? 0),
          top: 0,
          right: parsedCapture.pageMetadata?.documentWidth ?? (parsedCapture.viewport?.width ?? 0),
          bottom: parsedCapture.pageMetadata?.documentHeight ?? (parsedCapture.viewport?.height ?? 0),
          left: 0,
          viewportRelativeBounds: {
            x: 0,
            y: 0,
            width: parsedCapture.viewport?.width ?? 0,
            height: parsedCapture.viewport?.height ?? 0
          },
          documentRelativeBounds: {
            x: 0,
            y: 0,
            width: parsedCapture.pageMetadata?.documentWidth ?? (parsedCapture.viewport?.width ?? 0),
            height: parsedCapture.pageMetadata?.documentHeight ?? (parsedCapture.viewport?.height ?? 0)
          },
          scrollOffset: {
            x: parsedCapture.pageMetadata?.scrollX ?? 0,
            y: parsedCapture.pageMetadata?.scrollY ?? 0
          },
          transformMatrix: [],
          zIndex: "0",
          positionType: "static"
        },
        rootElementIds,
        elements,
        relationships,
        regions,
        repeatedPatterns,
        assets: dedupeAssets(parsedCapture),
        warnings: context.warnings,
        statistics: {
          sourceElementCount: 0,
          normalizedElementCount: 0,
          filteredElementCount: 0,
          simplifiedWrapperCount: 0,
          mergedElementCount: 0,
          inferredGroupCount: 0,
          flexRowContainers: 0,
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
        normalizationEngineVersion: NORMALIZATION_ENGINE_VERSION,
        createdAt: completedAt,
        status
      };

      pageDraft.statistics = collectStatistics(context, pageDraft);
      pageDraft.report = buildReport(context, pageDraft);

      const page = NormalizedUIPageSchema.parse(pageDraft);

      if (this.persistence.pages) {
        await this.persistence.pages.save(page);
      }

      if (this.persistence.statuses) {
        await this.persistence.statuses.save(
          NormalizationStatusRecordSchema.parse({
            id: parsedRequest.id,
            normalizationId: parsedRequest.normalizationId,
            captureId: parsedCapture.id,
            status: page.status,
            startedAt,
            completedAt,
            warningCount: page.warnings.length + page.elements.reduce((sum, element) => sum + element.warnings.length, 0)
          })
        );
      }

      return ok(page);
    } catch (error) {
      const domainError =
        error instanceof DomainError
          ? error
          : new DomainError(
              error instanceof Error
                ? {
                    code: "NORMALIZATION_ERROR",
                    message: "Failed to normalize the production UI capture.",
                    cause: error
                  }
                : {
                    code: "NORMALIZATION_ERROR",
                    message: "Failed to normalize the production UI capture."
                  }
            );

      return err(domainError);
    }
  }

  public async getStatus(
    normalizationId: string
  ): Promise<NormalizationStatusRecord | undefined> {
    if (!this.persistence.statuses) {
      return undefined;
    }

    if (this.persistence.statuses.getByNormalizationId) {
      return this.persistence.statuses.getByNormalizationId(normalizationId);
    }

    return this.persistence.statuses.getById(normalizationId);
  }

  public async getNormalizedPage(
    normalizationId: string
  ): Promise<NormalizedUIPage | undefined> {
    return this.persistence.pages?.getById(normalizationId);
  }

  public async getAnalysisReport(
    normalizationId: string
  ): Promise<StructuralAnalysisReport | undefined> {
    const page = await this.getNormalizedPage(normalizationId);

    return page?.report;
  }

  public async cancel(normalizationId: string): Promise<void> {
    if (!this.persistence.statuses) {
      return;
    }

    const existing =
      (this.persistence.statuses.getByNormalizationId
        ? await this.persistence.statuses.getByNormalizationId(normalizationId)
        : await this.persistence.statuses.getById(normalizationId)) ?? null;

    if (!existing) {
      return;
    }

    await this.persistence.statuses.save({
      ...existing,
      status: "CANCELLED",
      completedAt: new Date().toISOString()
    });
  }
}

export class FixtureUINormalizationService extends ProductionUINormalizationService {}
