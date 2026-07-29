import type {
  PageStructureEvidence,
  PageStructureKind,
  RawCapturedElement
} from "@wyndrom/shared-types";

import { createEvidence } from "./evidence.js";

const lower = (value: string | undefined): string => (value ?? "").toLowerCase();

const hasVisualCardSignals = (element: RawCapturedElement): boolean => {
  const styles = element.computedStyles;

  return Boolean(
    styles["box-shadow"] ||
      styles["border-radius"] ||
      styles.border ||
      styles["background-color"] ||
      styles.background
  );
};

export const isCollapsibleWrapper = (
  element: RawCapturedElement,
  childCount: number
): boolean => {
  const tag = lower(element.tagName);

  return (
    childCount === 1 &&
    !element.textContent &&
    !element.role &&
    !element.accessibility?.nativeRole &&
    !element.interaction?.clickable &&
    !element.interaction?.formControl &&
    !hasVisualCardSignals(element) &&
    ![
      "header",
      "footer",
      "nav",
      "main",
      "form",
      "table",
      "thead",
      "tbody",
      "tr",
      "td",
      "th",
      "ul",
      "ol",
      "li"
    ].includes(tag)
  );
};

export const inferKind = (input: {
  element: RawCapturedElement;
  parentKind: PageStructureKind | null;
  childKinds: PageStructureKind[];
  viewport: { width: number; height: number };
}): { kind: PageStructureKind; evidence: PageStructureEvidence[] } => {
  const { element, parentKind, childKinds, viewport } = input;
  const tag = lower(element.tagName);
  const role = lower(element.role ?? element.accessibility?.nativeRole ?? "");
  const type = lower(element.inputType ?? element.attributes.type);
  const evidence: PageStructureEvidence[] = [];
  const add = (
    signal: Parameters<typeof createEvidence>[0],
    weight: number,
    description: string
  ) => {
    evidence.push(createEvidence(signal, weight, description, [element.id]));
  };

  if (tag === "header" || role === "banner") {
    add("SEMANTIC_TAG", 0.95, "Header semantics are present.");
    return { kind: "HEADER", evidence };
  }

  if (tag === "footer" || role === "contentinfo") {
    add("SEMANTIC_TAG", 0.95, "Footer semantics are present.");
    return { kind: "FOOTER", evidence };
  }

  if (tag === "nav" || role === "navigation") {
    add("ARIA_ROLE", 0.95, "Navigation semantics are present.");
    return { kind: "NAVIGATION", evidence };
  }

  if (tag === "main" || role === "main") {
    add("ARIA_ROLE", 0.95, "Main content semantics are present.");
    return { kind: "MAIN", evidence };
  }

  if (tag === "form" || role === "form") {
    add("SEMANTIC_TAG", 0.95, "Form semantics are present.");
    return { kind: "FORM", evidence };
  }

  if (tag === "label") {
    add("SEMANTIC_TAG", 0.95, "Label semantics are present.");
    return { kind: "LABEL", evidence };
  }

  if (tag === "textarea") {
    add("SEMANTIC_TAG", 0.95, "Textarea semantics are present.");
    return { kind: "TEXTAREA", evidence };
  }

  if (tag === "select" || role === "combobox") {
    add("SEMANTIC_TAG", 0.95, "Select semantics are present.");
    return { kind: "SELECT", evidence };
  }

  if (tag === "input") {
    if (type === "checkbox") {
      add("SEMANTIC_TAG", 0.95, "Checkbox input semantics are present.");
      return { kind: "CHECKBOX", evidence };
    }

    if (type === "radio") {
      add("SEMANTIC_TAG", 0.95, "Radio input semantics are present.");
      return { kind: "RADIO", evidence };
    }

    add("SEMANTIC_TAG", 0.9, "Input semantics are present.");
    return { kind: "INPUT", evidence };
  }

  if (tag === "button" || role === "button") {
    add("INTERACTION", 0.95, "Button semantics are present.");
    return { kind: "BUTTON", evidence };
  }

  if (tag === "a" || role === "link" || element.interaction?.link) {
    add("INTERACTION", 0.95, "Link semantics are present.");
    return { kind: "LINK", evidence };
  }

  if (tag === "table" || role === "table" || role === "grid") {
    add("SEMANTIC_TAG", 0.95, "Table semantics are present.");
    return { kind: "TABLE", evidence };
  }

  if (tag === "thead") {
    add("SEMANTIC_TAG", 0.95, "Table header semantics are present.");
    return { kind: "TABLE_HEADER", evidence };
  }

  if (tag === "tr" || role === "row") {
    add("SEMANTIC_TAG", 0.9, "Table row semantics are present.");
    return { kind: "TABLE_ROW", evidence };
  }

  if (tag === "td" || tag === "th" || role === "cell" || role === "columnheader") {
    add("SEMANTIC_TAG", 0.9, "Table cell semantics are present.");
    return { kind: "TABLE_CELL", evidence };
  }

  if (tag === "ul" || tag === "ol" || role === "list") {
    add("SEMANTIC_TAG", 0.9, "List semantics are present.");
    return { kind: "LIST", evidence };
  }

  if (tag === "li" || role === "listitem") {
    add("SEMANTIC_TAG", 0.9, "List item semantics are present.");
    return { kind: "LIST_ITEM", evidence };
  }

  if (tag === "img" || role === "img") {
    add("SEMANTIC_TAG", 0.9, "Image semantics are present.");
    return { kind: "IMAGE", evidence };
  }

  if (tag === "svg" || (element.bounds.width <= 32 && element.bounds.height <= 32 && !element.textContent)) {
    add("VISUAL_GROUPING", 0.7, "Small visual asset suggests an icon.");
    return { kind: "ICON", evidence };
  }

  if (
    (element.computedStyles.position === "fixed" || element.computedStyles.position === "absolute") &&
    element.bounds.width >= viewport.width * 0.6 &&
    element.bounds.height >= viewport.height * 0.5
  ) {
    add("LAYOUT_STYLE", 0.8, "Large positioned layer suggests an overlay.");
    return { kind: "OVERLAY", evidence };
  }

  if (
    parentKind === "OVERLAY" &&
    element.bounds.width <= viewport.width * 0.9 &&
    element.bounds.height <= viewport.height * 0.9
  ) {
    add("DOM_HIERARCHY", 0.82, "Overlay child geometry suggests a modal container.");
    return { kind: "MODAL", evidence };
  }

  if (
    element.bounds.x <= viewport.width * 0.1 &&
    element.bounds.height >= viewport.height * 0.5 &&
    element.bounds.width <= viewport.width * 0.35 &&
    childKinds.filter((kind) => kind === "LINK" || kind === "BUTTON").length >= 2
  ) {
    add("GEOMETRY", 0.8, "Left-edge vertical region with navigation controls suggests a sidebar.");
    return { kind: "SIDEBAR", evidence };
  }

  if (
    element.bounds.y <= viewport.height * 0.15 &&
    element.bounds.width >= viewport.width * 0.7 &&
    childKinds.includes("NAVIGATION")
  ) {
    add("GEOMETRY", 0.82, "Top-positioned wide region with navigation descendants suggests a header.");
    return { kind: "HEADER", evidence };
  }

  if (
    hasVisualCardSignals(element) &&
    element.bounds.width >= 120 &&
    element.bounds.height >= 80 &&
    (childKinds.some((kind) => kind === "TEXT" || kind === "TEXT_GROUP" || kind === "BUTTON") ||
      Boolean(element.textContent))
  ) {
    add("VISUAL_GROUPING", 0.74, "Visual container styling suggests a card.");
    return { kind: "CARD", evidence };
  }

  if (element.textContent && childKinds.length === 0) {
    add("TEXT_RELATION", 0.75, "Leaf text content is present.");
    return { kind: "TEXT", evidence };
  }

  if (
    childKinds.filter((kind) => kind === "TEXT").length >= 2 &&
    childKinds.every((kind) => kind === "TEXT" || kind === "ICON")
  ) {
    add("TEXT_RELATION", 0.7, "Grouped text children suggest a text group.");
    return { kind: "TEXT_GROUP", evidence };
  }

  if (
    parentKind === "PAGE" &&
    element.bounds.width >= viewport.width * 0.6 &&
    element.bounds.height >= viewport.height * 0.15
  ) {
    add("GEOMETRY", 0.62, "Large page child region suggests a section.");
    return { kind: "SECTION", evidence };
  }

  if (element.textContent) {
    add("TEXT_RELATION", 0.45, "Text content exists but semantic evidence is weak.");
    return { kind: "TEXT", evidence };
  }

  add("DOM_HIERARCHY", 0.35, "Falling back to a generic structural container.");
  return { kind: "CONTAINER", evidence };
};
