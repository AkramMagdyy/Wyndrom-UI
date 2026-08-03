import type { PageStructureKind, PageStructureNodeRecord } from "@wyndrom/shared-types";

const STRUCTURE_ALIAS_MAP: Record<PageStructureKind, string[]> = {
  PAGE: ["page"],
  HEADER: ["header", "top bar", "masthead"],
  FOOTER: ["footer"],
  NAVIGATION: ["navigation", "nav", "menu", "tabs"],
  SIDEBAR: ["sidebar", "side nav", "drawer nav"],
  MAIN: ["main", "content"],
  SECTION: ["section", "panel", "block"],
  CONTAINER: ["container", "wrapper"],
  FORM: ["form"],
  FIELD_GROUP: ["field group", "form field", "input group"],
  LABEL: ["label", "field label"],
  INPUT: ["input", "text field", "field"],
  TEXTAREA: ["textarea", "text area", "multiline"],
  SELECT: ["select", "dropdown", "combobox"],
  CHECKBOX: ["checkbox", "selection control"],
  RADIO: ["radio", "radio group", "selection control"],
  BUTTON: ["button", "cta", "action", "submit"],
  LINK: ["link", "action link"],
  CARD: ["card", "tile", "panel"],
  TABLE: ["table", "data grid"],
  TABLE_HEADER: ["table header"],
  TABLE_ROW: ["table row", "row"],
  TABLE_CELL: ["table cell", "cell"],
  LIST: ["list", "menu list"],
  LIST_ITEM: ["list item", "item"],
  REPEATED_GROUP: ["repeated group", "collection", "cards"],
  TEXT_GROUP: ["text group", "copy"],
  TEXT: ["text", "copy", "label"],
  IMAGE: ["image", "media", "thumbnail"],
  ICON: ["icon", "glyph"],
  OVERLAY: ["overlay", "layer"],
  MODAL: ["modal", "dialog", "confirmation dialog"],
  UNKNOWN: ["unknown"]
};

const CONTRADICTION_TERMS: Partial<Record<PageStructureKind, string[]>> = {
  BUTTON: ["input", "field", "checkbox", "radio", "tooltip"],
  INPUT: ["button", "checkbox", "radio", "card", "modal"],
  CHECKBOX: ["button", "radio", "card", "modal"],
  RADIO: ["button", "checkbox", "card", "modal"],
  MODAL: ["tooltip", "badge", "checkbox"],
  CARD: ["tooltip", "checkbox", "radio"],
  NAVIGATION: ["card", "input", "modal"]
};

const splitWords = (value: string): string[] =>
  value
    .toLowerCase()
    .replace(/[,_/]+/g, " ")
    .replace(/[^a-z0-9\s-]+/g, " ")
    .split(/[\s-]+/)
    .map((part) => (part.endsWith("s") && part.length > 4 ? part.slice(0, -1) : part))
    .filter(Boolean);

export const normalizeName = (value: string | undefined): string =>
  splitWords(value ?? "").join(" ").trim();

export const tokenize = (value: string | undefined): string[] =>
  [...new Set(splitWords(value ?? ""))];

export const getStructureTerms = (node: Pick<PageStructureNodeRecord, "kind" | "name">): string[] =>
  [...new Set([...STRUCTURE_ALIAS_MAP[node.kind], ...tokenize(node.name)])];

export const semanticScoreForNode = (
  node: Pick<PageStructureNodeRecord, "kind" | "name">,
  haystack: string
): number => {
  const normalizedHaystack = normalizeName(haystack);
  const terms = getStructureTerms(node);
  const matches = terms.filter((term) => normalizedHaystack.includes(normalizeName(term))).length;

  if (matches === 0) {
    return 0;
  }

  return Math.min(1, matches / Math.max(2, Math.min(terms.length, 4)));
};

export const findContradictions = (
  node: Pick<PageStructureNodeRecord, "kind">,
  haystack: string
): string[] => {
  const normalizedHaystack = normalizeName(haystack);
  return (CONTRADICTION_TERMS[node.kind] ?? []).filter((term) =>
    normalizedHaystack.includes(normalizeName(term))
  );
};

export const getNormalizedAxisAliases = (): Record<string, string[]> => ({
  type: ["type", "style", "hierarchy", "variant", "appearance"],
  size: ["size", "density", "scale"],
  state: ["state", "status"],
  icon: ["icon", "leading icon", "trailing icon", "accessory"],
  checked: ["checked", "selected"],
  selected: ["selected", "active"],
  disabled: ["disabled", "enabled"]
});
