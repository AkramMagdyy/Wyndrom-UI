import { createHash } from "node:crypto";

import {
  CURRENT_SCHEMA_VERSION,
  SemanticInterfaceArtifactSchema,
  createStableId,
  type ClassifiedElementResult,
  type PageStructureArtifact,
  type PageStructureNodeRecord,
  type ProductionPageCapture,
  type SemanticCoverageRecord,
  type SemanticInterfaceArtifact,
  type SemanticInterfaceElement,
  type SemanticRepeatedPattern,
  type UIClassificationResult
} from "@wyndrom/shared-types";

const STRUCTURAL_ROLES = new Set([
  "PAGE",
  "APP_SHELL",
  "HEADER",
  "SIDEBAR",
  "NAVIGATION",
  "NAVIGATION_GROUP",
  "TOOLBAR",
  "CONTENT_REGION",
  "SECTION",
  "CARD",
  "DATA_TABLE",
  "TABLE_ROW_PATTERN",
  "TABLE_CELL_PATTERN",
  "TABS",
  "PAGINATION",
  "MENU",
  "FORM",
  "FORM_GROUP",
  "STRUCTURAL_GROUP"
]);

const TEXT_ROLES = new Set(["HEADING", "TEXT"]);
const PRIMITIVE_ROLES = new Set(["BADGE", "CHIP", "ICON", "IMAGE", "DIVIDER", "AVATAR"]);
const INTERACTIVE_ROLES = new Set([
  "SEARCH_FIELD",
  "TEXT_FIELD",
  "TEXTAREA",
  "SELECT",
  "CHECKBOX",
  "RADIO",
  "SWITCH",
  "BUTTON",
  "ICON_BUTTON",
  "LINK",
  "TAB",
  "DROPDOWN",
  "MENU_ITEM",
  "NAVIGATION_ITEM"
]);

const SUPPRESSED_TAGS = new Set([
  "html",
  "body",
  "div",
  "span",
  "svg",
  "path",
  "g",
  "defs",
  "use"
]);

const round = (value: number): number => Number(value.toFixed(4));

const hashSeed = (value: string): string =>
  createHash("sha256").update(value).digest("hex").slice(0, 16);

const clampText = (value: string | undefined, max = 160): string | undefined => {
  const normalized = value?.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return undefined;
  }

  return normalized.slice(0, max);
};

const roleFromCategory = (category: string): string => {
  switch (category) {
    case "PRIMARY_BUTTON":
    case "SECONDARY_BUTTON":
    case "TERTIARY_BUTTON":
    case "GHOST_BUTTON":
    case "DANGER_BUTTON":
    case "BUTTON":
      return "BUTTON";
    case "ICON_BUTTON":
      return "ICON_BUTTON";
    case "SEARCH_INPUT":
      return "SEARCH_FIELD";
    case "TEXT_INPUT":
    case "PASSWORD_INPUT":
    case "NUMBER_INPUT":
    case "DATE_INPUT":
    case "TIME_INPUT":
    case "DATE_TIME_INPUT":
    case "FILE_INPUT":
    case "INPUT":
      return "TEXT_FIELD";
    case "TEXT_AREA":
      return "TEXTAREA";
    case "SELECT":
    case "COMBOBOX":
    case "AUTOCOMPLETE":
      return "SELECT";
    case "CHECKBOX":
      return "CHECKBOX";
    case "RADIO":
      return "RADIO";
    case "SWITCH":
      return "SWITCH";
    case "NAVIGATION":
    case "TOP_NAVIGATION":
      return "NAVIGATION";
    case "NAVIGATION_ITEM":
    case "SIDEBAR_ITEM":
    case "MENU_ITEM":
    case "BREADCRUMB_ITEM":
    case "PAGINATION_ITEM":
      return "NAVIGATION_ITEM";
    case "SIDEBAR":
      return "SIDEBAR";
    case "PAGINATION":
      return "PAGINATION";
    case "MENU":
    case "DROPDOWN_MENU":
      return "MENU";
    case "TAB":
      return "TAB";
    case "TAB_LIST":
      return "TABS";
    case "LINK":
    case "ACTION_LINK":
      return "LINK";
    case "HEADING":
      return "HEADING";
    case "PARAGRAPH":
    case "LABEL":
    case "CAPTION":
    case "TEXT":
    case "HELPER_TEXT":
    case "VALIDATION_MESSAGE":
    case "ERROR_MESSAGE":
      return "TEXT";
    case "AVATAR":
      return "AVATAR";
    case "BADGE":
    case "STATUS_BADGE":
    case "TAG":
      return "BADGE";
    case "CHIP":
      return "CHIP";
    case "IMAGE":
      return "IMAGE";
    case "ICON":
      return "ICON";
    case "CARD":
    case "PANEL":
      return "CARD";
    case "SECTION":
      return "SECTION";
    case "TOOLBAR":
    case "FILTER_BAR":
      return "TOOLBAR";
    case "FORM_GROUP":
    case "FIELD_GROUP":
      return "FORM_GROUP";
    case "FORM_FIELD":
      return "FORM_GROUP";
    case "FORM":
      return "FORM";
    case "TABLE":
    case "DATA_GRID":
      return "DATA_TABLE";
    case "TABLE_ROW":
    case "TABLE_HEADER_ROW":
    case "DATA_GRID_ROW":
      return "TABLE_ROW_PATTERN";
    case "TABLE_CELL":
    case "TABLE_HEADER_CELL":
    case "TABLE_SELECTION_CELL":
    case "TABLE_STATUS_CELL":
    case "TABLE_ACTION_CELL":
    case "DATA_GRID_CELL":
      return "TABLE_CELL_PATTERN";
    case "EMPTY_STATE":
      return "EMPTY_STATE";
    case "MODAL":
    case "DIALOG":
      return "MODAL";
    case "DRAWER":
      return "DRAWER";
    default:
      return "STRUCTURAL_GROUP";
  }
};

const roleFromStructure = (node: PageStructureNodeRecord): string => {
  switch (node.kind) {
    case "PAGE":
    case "MAIN":
      return "PAGE";
    case "HEADER":
      return "HEADER";
    case "SIDEBAR":
      return "SIDEBAR";
    case "NAVIGATION":
      return "NAVIGATION";
    case "FORM":
      return "FORM";
    case "FIELD_GROUP":
      return "FORM_GROUP";
    case "INPUT":
      return "TEXT_FIELD";
    case "TEXTAREA":
      return "TEXTAREA";
    case "SELECT":
      return "SELECT";
    case "CHECKBOX":
      return "CHECKBOX";
    case "RADIO":
      return "RADIO";
    case "BUTTON":
      return "BUTTON";
    case "LINK":
      return "LINK";
    case "CARD":
      return "CARD";
    case "TABLE":
      return "DATA_TABLE";
    case "TABLE_ROW":
      return "TABLE_ROW_PATTERN";
    case "TABLE_CELL":
    case "TABLE_HEADER":
      return "TABLE_CELL_PATTERN";
    case "LIST_ITEM":
      return "NAVIGATION_ITEM";
    case "TEXT":
      return "TEXT";
    case "IMAGE":
      return "IMAGE";
    case "ICON":
      return "ICON";
    case "MODAL":
      return "MODAL";
    case "SECTION":
      return "SECTION";
    default:
      return "STRUCTURAL_GROUP";
  }
};

const inferGenerationPolicy = (role: string): SemanticInterfaceElement["generationPolicy"] => {
  if (TEXT_ROLES.has(role)) {
    return "CREATE_TEXT";
  }

  if (PRIMITIVE_ROLES.has(role)) {
    return "CREATE_PRIMITIVE";
  }

  if (STRUCTURAL_ROLES.has(role)) {
    return "CREATE_EDITABLE_FRAME";
  }

  if (INTERACTIVE_ROLES.has(role)) {
    return "MATCH_COMPONENT";
  }

  return "CREATE_EDITABLE_FRAME";
};

const inferReviewPolicy = (
  role: string,
  generationPolicy: SemanticInterfaceElement["generationPolicy"],
  confidence: number
): SemanticInterfaceElement["reviewPolicy"] => {
  if (
    generationPolicy === "CREATE_EDITABLE_FRAME" ||
    generationPolicy === "CREATE_TEXT" ||
    generationPolicy === "CREATE_PRIMITIVE"
  ) {
    return "NO_REVIEW";
  }

  if (confidence >= 0.9) {
    return "AUTO_ACCEPT";
  }

  if (INTERACTIVE_ROLES.has(role)) {
    return "REVIEW_IF_UNCERTAIN";
  }

  return "NO_REVIEW";
};

const deriveActionType = (classification: ClassifiedElementResult | undefined): string | undefined => {
  const category = classification?.category;
  if (!category) {
    return undefined;
  }

  if (category.includes("BUTTON")) {
    return "press";
  }
  if (category.includes("INPUT") || category === "TEXT_AREA") {
    return "input";
  }
  if (category === "SELECT" || category === "COMBOBOX" || category === "AUTOCOMPLETE") {
    return "select";
  }
  if (category === "CHECKBOX" || category === "RADIO" || category === "SWITCH") {
    return "toggle";
  }
  if (category.includes("LINK") || category.includes("NAVIGATION")) {
    return "navigate";
  }

  return undefined;
};

const pickClassification = (
  node: PageStructureNodeRecord,
  classificationByElementId: Map<string, ClassifiedElementResult>,
  captureById: Map<string, ProductionPageCapture["elements"][number]>
): ClassifiedElementResult | undefined => {
  for (const sourceId of node.sourceNodeIds) {
    const direct = classificationByElementId.get(sourceId);
    if (direct) {
      return direct;
    }
  }

  for (const sourceId of node.sourceNodeIds) {
    const capture = captureById.get(sourceId);
    const label = capture?.accessibility?.accessibleName ?? capture?.textContent;
    if (!label) {
      continue;
    }

    for (const classification of classificationByElementId.values()) {
      if (classification.traceability.sourceElementIds.includes(sourceId)) {
        return classification;
      }
    }
  }

  return undefined;
};

const isMeaningfulNode = (
  node: PageStructureNodeRecord,
  captureElements: ProductionPageCapture["elements"][number][],
  classification: ClassifiedElementResult | undefined
): boolean => {
  if (node.geometry.width <= 0 || node.geometry.height <= 0) {
    return false;
  }

  const captures = captureElements.filter((element) => node.sourceNodeIds.includes(element.id));
  if (captures.some((element) => element.visible === false)) {
    return false;
  }

  const tags = captures.map((element) => element.tagName.toLowerCase());
  const allSuppressedTags =
    tags.length > 0 && tags.every((tag) => SUPPRESSED_TAGS.has(tag));
  if (allSuppressedTags && !classification) {
    return false;
  }

  if (classification?.category === "DECORATIVE_ELEMENT") {
    return false;
  }

  return true;
};

const structuralSignature = (element: SemanticInterfaceElement): string =>
  [
    element.role,
    element.generationPolicy,
    Math.round(element.geometry?.width ?? 0),
    Math.round(element.geometry?.height ?? 0),
    element.interaction.interactive ? "interactive" : "static"
  ].join(":");

export interface BuildSemanticInterfaceInput {
  runId: string;
  capture: ProductionPageCapture;
  pageStructure: PageStructureArtifact;
  classification: UIClassificationResult;
  compatibilityMode?: boolean;
}

export const buildSemanticInterfaceArtifact = (
  input: BuildSemanticInterfaceInput
): SemanticInterfaceArtifact => {
  const captureById = new Map(
    input.capture.elements.map((element) => [element.id, element] as const)
  );
  const classificationByElementId = new Map(
    input.classification.elementClassifications.flatMap((item) => [
      [item.elementId, item] as const,
      ...item.sourceElementIds.map((elementId) => [elementId, item] as const)
    ])
  );
  const semanticByStructureId = new Map<string, SemanticInterfaceElement>();
  const suppressedNodeIds = new Set<string>();

  const rootSemanticElementId = createStableId(
    "semantic_element",
    hashSeed(`${input.runId}:${input.pageStructure.root.id}:root`)
  );
  const pageRole =
    input.pageStructure.root.kind === "PAGE" ? "PAGE" : roleFromStructure(input.pageStructure.root);
  const rootElement: SemanticInterfaceElement = {
    semanticElementId: rootSemanticElementId,
    runId: input.runId,
    role: pageRole,
    primarySourceNodeId: input.pageStructure.root.id,
    sourceNodeIds: input.pageStructure.root.sourceNodeIds,
    childSemanticElementIds: [],
    label: clampText(input.pageStructure.root.name, 120),
    textSummary: undefined,
    geometry: input.pageStructure.root.geometry,
    interaction: {
      interactive: false
    },
    evidence: [],
    confidence: input.pageStructure.root.confidence,
    generationPolicy: "CREATE_EDITABLE_FRAME",
    reviewPolicy: "NO_REVIEW"
  };

  const orderedNodes = [...input.pageStructure.flatNodes].sort((left, right) =>
    left.id.localeCompare(right.id)
  );
  const elements: SemanticInterfaceElement[] = [rootElement];
  semanticByStructureId.set(input.pageStructure.root.id, rootElement);

  for (const node of orderedNodes) {
    if (node.id === input.pageStructure.root.id) {
      continue;
    }

    const captures = node.sourceNodeIds
      .map((sourceId) => captureById.get(sourceId))
      .filter(
        (element): element is ProductionPageCapture["elements"][number] => Boolean(element)
      );
    const classification = pickClassification(node, classificationByElementId, captureById);

    if (!isMeaningfulNode(node, captures, classification)) {
      suppressedNodeIds.add(node.id);
      continue;
    }

    const parentSemanticElementId =
      node.parentId && semanticByStructureId.has(node.parentId)
        ? semanticByStructureId.get(node.parentId)?.semanticElementId
        : rootSemanticElementId;
    const role = classification ? roleFromCategory(classification.category) : roleFromStructure(node);
    const generationPolicy = inferGenerationPolicy(role);
    const reviewPolicy = inferReviewPolicy(
      role,
      generationPolicy,
      classification?.confidenceScore ?? node.confidence
    );
    const capture = captures[0];
    const label =
      clampText(
        capture?.accessibility?.accessibleName ??
          capture?.accessibility?.label ??
          capture?.nameAttribute ??
          classification?.category ??
          node.name,
        160
      ) ?? role;
    const textSummary = clampText(capture?.textContent ?? capture?.accessibility?.accessibleName, 240);
    const element: SemanticInterfaceElement = {
      semanticElementId: createStableId(
        "semantic_element",
        hashSeed(`${input.runId}:${node.id}:${role}`)
      ),
      runId: input.runId,
      role,
      primarySourceNodeId: node.id,
      sourceNodeIds: node.sourceNodeIds,
      ...(parentSemanticElementId ? { parentSemanticElementId } : {}),
      childSemanticElementIds: [],
      label,
      ...(textSummary ? { textSummary } : {}),
      geometry: node.geometry,
      interaction: {
        interactive:
          capture?.interaction?.clickable === true ||
          capture?.interaction?.focusable === true ||
          INTERACTIVE_ROLES.has(role),
        ...(deriveActionType(classification)
          ? { actionType: deriveActionType(classification) }
          : {})
      },
      evidence: [],
      confidence: round(classification?.confidenceScore ?? node.confidence),
      generationPolicy,
      reviewPolicy
    };

    elements.push(element);
    semanticByStructureId.set(node.id, element);

    if (parentSemanticElementId) {
      const parent = elements.find(
        (item) => item.semanticElementId === parentSemanticElementId
      );
      if (parent) {
        parent.childSemanticElementIds.push(element.semanticElementId);
      }
    }
  }

  const repeatedPatterns: SemanticRepeatedPattern[] = [];
  const repeatedGroups = new Map<string, SemanticInterfaceElement[]>();
  for (const element of elements.slice(1)) {
    const key = `${element.parentSemanticElementId ?? "root"}:${structuralSignature(element)}`;
    const members = repeatedGroups.get(key) ?? [];
    members.push(element);
    repeatedGroups.set(key, members);
  }

  for (const members of repeatedGroups.values()) {
    if (members.length < 3) {
      continue;
    }

    const representative = members[0];
    if (!representative) {
      continue;
    }

    const patternId = createStableId(
      "pattern",
      hashSeed(`${input.runId}:${representative.semanticElementId}:pattern`)
    );
    repeatedPatterns.push({
      patternId,
      role: representative.role,
      representativeElementId: representative.semanticElementId,
      memberElementIds: members.map((item) => item.semanticElementId),
      itemCount: members.length,
      structuralSignature: structuralSignature(representative),
      contentVariance: Array.from(
        new Set(members.map((item) => item.label).filter((value): value is string => Boolean(value)))
      ).slice(0, 6)
    });
    for (const member of members) {
      member.repeatedPatternId = patternId;
    }
  }

  const coverage: SemanticCoverageRecord[] = [];
  const semanticById = new Map(elements.map((element) => [element.semanticElementId, element] as const));
  for (const element of elements) {
    if (
      !["BUTTON", "ICON_BUTTON", "SEARCH_FIELD", "NAVIGATION_ITEM", "BADGE", "CARD", "DATA_TABLE"].includes(
        element.role
      )
    ) {
      continue;
    }

    const coveredSemanticElementIds: string[] = [];
    const coveredSourceNodeIds = new Set<string>();
    for (const childId of element.childSemanticElementIds) {
      const child = semanticById.get(childId);
      if (!child) {
        continue;
      }

      if (
        child.interaction.interactive &&
        !["ICON", "TEXT", "BADGE", "IMAGE"].includes(child.role)
      ) {
        continue;
      }

      coveredSemanticElementIds.push(child.semanticElementId);
      for (const sourceNodeId of child.sourceNodeIds) {
        coveredSourceNodeIds.add(sourceNodeId);
      }
    }

    if (coveredSemanticElementIds.length === 0 && coveredSourceNodeIds.size === 0) {
      continue;
    }

    coverage.push({
      parentSemanticElementId: element.semanticElementId,
      coveredSourceNodeIds: Array.from(coveredSourceNodeIds),
      coveredSemanticElementIds,
      coverageType: element.role === "DATA_TABLE" ? "COMPOSITE_CHILD" : "COMPONENT_INTERNAL"
    });
  }

  return SemanticInterfaceArtifactSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId(
      "semantic_interface",
      hashSeed(`${input.runId}:${input.pageStructure.id}`)
    ),
    version: "1",
    runId: input.runId,
    createdAt: new Date().toISOString(),
    source: {
      captureArtifactId: input.capture.id,
      pageStructureArtifactId: input.pageStructure.id,
      classificationArtifactId: input.classification.id
    },
    compatibilityMode: input.compatibilityMode ?? false,
    rootSemanticElementId,
    elements,
    repeatedPatterns,
    coverage,
    metrics: {
      rawCapturedNodes: input.capture.elements.length,
      classifiedNodes: input.classification.elementClassifications.length,
      semanticElements: elements.length,
      suppressedRawNodes: suppressedNodeIds.size,
      coveredChildNodes: coverage.reduce(
        (total, record) => total + record.coveredSemanticElementIds.length,
        0
      ),
      repeatedPatterns: repeatedPatterns.length,
      meaningfulInteractiveElements: elements.filter((element) => element.interaction.interactive).length,
      structuralElements: elements.filter((element) => STRUCTURAL_ROLES.has(element.role)).length,
      ignoredNonVisualNodes: suppressedNodeIds.size
    },
    diagnostics: [
      {
        code: "SEMANTIC_STAGE_COMPLETED",
        severity: "INFO",
        message: "Semantic interface grouping completed.",
        retryable: false,
        safeContext: {
          semanticElements: elements.length,
          repeatedPatterns: repeatedPatterns.length,
          suppressedNodes: suppressedNodeIds.size
        }
      }
    ]
  });
};
