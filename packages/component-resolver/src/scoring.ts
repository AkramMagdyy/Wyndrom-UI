import type {
  ComponentScoreBreakdown,
  DesignSystemComponentRecord,
  DesignSystemComponentSetRecord,
  PageStructureNodeRecord
} from "@wyndrom/shared-types";

import { scoreLayoutCompatibility } from "./layout-matching.js";
import { findContradictions, normalizeName, semanticScoreForNode, tokenize } from "./semantic-matching.js";

const round = (value: number): number => Number(value.toFixed(4));

const overlapScore = (left: string[], right: string[]): number => {
  if (left.length === 0 || right.length === 0) {
    return 0;
  }

  const matches = left.filter((term) => right.includes(term)).length;
  return matches / Math.max(left.length, right.length);
};

export const scoreCandidate = (input: {
  node: PageStructureNodeRecord;
  childNodes: PageStructureNodeRecord[];
  component: DesignSystemComponentRecord;
  componentSet: DesignSystemComponentSetRecord | undefined;
}): {
  breakdown: ComponentScoreBreakdown;
  contradictions: string[];
} => {
  const haystack = [
    input.component.name,
    input.component.componentSetName ?? "",
    input.component.description ?? "",
    input.component.searchableText
  ].join(" ");

  const semantic = semanticScoreForNode(input.node, haystack);
  const name = overlapScore(tokenize(input.node.name), tokenize(haystack));
  const childKinds = input.childNodes.map((child) => child.kind.toLowerCase());
  const componentVocabulary = tokenize(
    [
      ...input.component.textSlots.map((slot) => slot.name),
      ...input.component.nestedInstances.map((nested) => nested.name),
      ...input.component.propertyDefinitions.map((property) => property.name),
      ...Object.keys(input.component.variantProperties),
      ...Object.values(input.component.variantProperties)
    ].join(" ")
  );
  const structure = overlapScore(childKinds, componentVocabulary);
  const interaction =
    input.node.kind === "BUTTON" && normalizeName(haystack).includes("button")
      ? 1
      : ["INPUT", "CHECKBOX", "RADIO", "SELECT"].includes(input.node.kind) &&
          /(field|input|checkbox|radio|select|dropdown|search)/.test(normalizeName(haystack))
        ? 0.92
        : ["CARD", "SECTION", "LIST_ITEM"].includes(input.node.kind) &&
            /(card|tile|panel|item)/.test(normalizeName(haystack))
          ? 0.86
          : semantic > 0
            ? 0.68
            : 0.2;
  const layout = scoreLayoutCompatibility(input.node, input.component);
  const content =
    input.component.textSlots.length > 0 || input.component.propertyDefinitions.some((item) => item.type === "TEXT")
      ? Math.min(1, (input.node.name.trim().length > 0 ? 0.7 : 0.35) + input.childNodes.length * 0.03)
      : 0.35;
  const propertyCompatibility =
    input.component.propertyDefinitions.length > 0 || input.component.textSlots.length > 0
      ? Math.min(1, 0.55 + input.component.propertyDefinitions.length * 0.05)
      : 0.4;
  const publicationReadiness =
    input.component.publicationStatus === "PUBLISHED" && input.component.componentKey
      ? 1
      : input.component.publicationStatus === "LOCAL_ONLY"
        ? 0.45
        : 0.6;
  const contradictions = findContradictions(
    input.node,
    `${haystack} ${input.component.propertyDefinitions.map((property) => property.name).join(" ")}`
  );
  const penalties = contradictions.length > 0 ? Math.min(1, contradictions.length * 0.35) : 0;
  const alignmentBonus =
    semantic >= 0.5 && interaction >= 0.8 && publicationReadiness >= 1 ? 0.18 : 0;
  const familyBonus =
    semantic >= 0.5 && (name >= 0.2 || structure >= 0.2) && layout >= 0.55 ? 0.14 : 0;
  const final = Math.min(
    1,
    Math.max(
      0,
    semantic * 0.24 +
      name * 0.18 +
      structure * 0.15 +
      interaction * 0.16 +
      layout * 0.12 +
      content * 0.05 +
      propertyCompatibility * 0.05 +
      publicationReadiness * 0.05 -
      penalties +
      alignmentBonus +
      familyBonus
    )
  );

  return {
    breakdown: {
      semantic: round(semantic),
      name: round(name),
      structure: round(structure),
      interaction: round(interaction),
      layout: round(layout),
      content: round(content),
      propertyCompatibility: round(propertyCompatibility),
      publicationReadiness: round(publicationReadiness),
      penalties: round(penalties),
      final: round(final)
    },
    contradictions
  };
};
