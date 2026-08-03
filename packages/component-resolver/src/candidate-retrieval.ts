import type {
  ComponentResolverOptions,
  DesignSystemComponentRecord,
  DesignSystemComponentSetRecord,
  DesignSystemDiscoveryArtifact,
  PageStructureNodeRecord
} from "@wyndrom/shared-types";

import { semanticScoreForNode, tokenize } from "./semantic-matching.js";

export interface RetrievedCandidate {
  component: DesignSystemComponentRecord;
  componentSet: DesignSystemComponentSetRecord | undefined;
  retrievalScore: number;
  retrievalReasons: string[];
  searchText: string;
}

const unique = <T>(values: T[]): T[] => [...new Set(values)];

const buildSearchText = (
  component: DesignSystemComponentRecord,
  componentSet: DesignSystemComponentSetRecord | undefined
): string =>
  unique([
    component.name,
    component.description ?? "",
    component.pageName ?? "",
    component.componentSetName ?? "",
    componentSet?.name ?? "",
    component.searchableText,
    ...component.propertyDefinitions.map((property) => property.name),
    ...component.textSlots.map((slot) => slot.name),
    ...component.nestedInstances.map((nested) => nested.name),
    ...Object.keys(component.variantProperties),
    ...Object.values(component.variantProperties)
  ])
    .join(" ")
    .trim();

const overlapScore = (left: string[], right: string[]): number => {
  if (left.length === 0 || right.length === 0) {
    return 0;
  }

  const matches = left.filter((term) => right.includes(term)).length;
  return matches / Math.max(1, Math.min(left.length + 1, right.length + 1));
};

export const retrieveCandidates = (input: {
  node: PageStructureNodeRecord;
  designSystem: DesignSystemDiscoveryArtifact;
  options: ComponentResolverOptions;
}): RetrievedCandidate[] => {
  const componentSets = new Map(
    input.designSystem.componentSets.map((item) => [item.id, item] as const)
  );
  const nodeTerms = tokenize(input.node.name);

  const ranked = input.designSystem.components
    .map((component) => {
      const componentSet = component.componentSetId
        ? componentSets.get(component.componentSetId)
        : undefined;
      const searchText = buildSearchText(component, componentSet);
      const searchTerms = tokenize(searchText);
      const semanticScore = semanticScoreForNode(input.node, searchText);
      const nameScore = overlapScore(nodeTerms, searchTerms);
      const layoutHint = component.layout?.mode === input.node.layout.mode ? 0.06 : 0;
      const retrievalScore = Number(
        Math.min(1, semanticScore * 0.6 + nameScore * 0.34 + layoutHint).toFixed(4)
      );
      const retrievalReasons = [
        ...(semanticScore > 0 ? ["Semantic family overlap"] : []),
        ...(nameScore > 0 ? ["Normalized name overlap"] : []),
        ...(layoutHint > 0 ? ["Layout profile overlap"] : [])
      ];

      return {
        component,
        componentSet,
        retrievalScore,
        retrievalReasons,
        searchText
      };
    })
    .filter((candidate) => candidate.retrievalScore > 0)
    .sort((left, right) => {
      if (right.retrievalScore !== left.retrievalScore) {
        return right.retrievalScore - left.retrievalScore;
      }

      return left.component.id.localeCompare(right.component.id);
    });

  return ranked.slice(0, input.options.maxCandidatesPerNode);
};
