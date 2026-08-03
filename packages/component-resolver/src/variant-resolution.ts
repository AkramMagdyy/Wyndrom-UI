import type {
  DesignSystemComponentRecord,
  DesignSystemComponentSetRecord,
  PageStructureNodeRecord
} from "@wyndrom/shared-types";

import { getNormalizedAxisAliases, normalizeName } from "./semantic-matching.js";

const lower = (value: string | undefined): string => (value ?? "").toLowerCase();

const inferDesiredValues = (node: PageStructureNodeRecord): Record<string, string[]> => {
  const name = lower(node.name);
  const desired: Record<string, string[]> = {};

  if (node.kind === "BUTTON") {
    desired.type = [
      name.includes("secondary")
        ? "secondary"
        : name.includes("danger")
          ? "danger"
          : name.includes("ghost")
            ? "ghost"
            : name.includes("tertiary")
              ? "tertiary"
              : "primary"
    ];
    desired.state = [name.includes("disabled") ? "disabled" : "default"];
  }

  if (node.kind === "INPUT" || node.kind === "FIELD_GROUP") {
    desired.type = [
      name.includes("search")
        ? "search"
        : name.includes("password")
          ? "password"
          : "text"
    ];
  }

  if (node.geometry.height >= 48) {
    desired.size = ["large"];
  } else if (node.geometry.height <= 34) {
    desired.size = ["small"];
  } else {
    desired.size = ["medium", "default"];
  }

  if (name.includes("icon")) {
    desired.icon = ["leading", "with icon", "true"];
  }

  if (node.kind === "CHECKBOX" || node.kind === "RADIO") {
    desired.selected = [name.includes("checked") || name.includes("selected") ? "true" : "false"];
  }

  return desired;
};

const axisMatchScore = (
  axisName: string,
  value: string,
  desiredValues: Record<string, string[]>
): number => {
  const aliases = getNormalizedAxisAliases();
  const normalizedAxisName = normalizeName(axisName);
  const normalizedValue = normalizeName(value);
  const desiredEntry = Object.entries(aliases).find(([, words]) =>
    words.some((word) => normalizeName(word) === normalizedAxisName)
  );
  const desired = desiredEntry ? desiredValues[desiredEntry[0]] : undefined;

  if (!desired || desired.length === 0) {
    return 0.5;
  }

  return desired.some((candidate) => normalizedValue.includes(normalizeName(candidate))) ? 1 : 0;
};

export const resolveVariantComponent = (input: {
  node: PageStructureNodeRecord;
  component: DesignSystemComponentRecord;
  componentSet: DesignSystemComponentSetRecord | undefined;
  relatedComponents: DesignSystemComponentRecord[];
}): {
  component: DesignSystemComponentRecord;
  warnings: string[];
} => {
  if (!input.componentSet || input.relatedComponents.length === 0) {
    return { component: input.component, warnings: [] };
  }

  const desiredValues = inferDesiredValues(input.node);
  const scored = input.relatedComponents
    .map((component) => {
      const score =
        Object.entries(component.variantProperties).reduce(
          (total, [axisName, value]) => total + axisMatchScore(axisName, value, desiredValues),
          0
        ) / Math.max(1, Object.keys(component.variantProperties).length);

      return { component, score };
    })
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return left.component.id.localeCompare(right.component.id);
    });

  const best = scored[0];
  if (!best || best.score <= 0.5) {
    return {
      component: input.component,
      warnings:
        input.componentSet.variantAxes.length > 0
          ? ["No high-confidence variant assignment was available from the discovered options."]
          : []
    };
  }

  return {
    component: best.component,
    warnings:
      best.component.id === input.component.id
        ? []
        : ["Resolved to the closest discovered variant in the selected component family."]
  };
};
