import type {
  PageStructureNodeRecord,
  ReconstructionContentPlan
} from "@wyndrom/shared-types";

const boundText = (value: string): string => value.trim().slice(0, 160);

export const planContent = (
  node: PageStructureNodeRecord,
  strategy:
    | "COMPONENT_PROPERTY"
    | "TEXT_SLOT"
    | "NESTED_OVERRIDE"
    | "STANDALONE_TEXT"
    | "IMAGE"
    | "NONE" = "NONE"
): ReconstructionContentPlan | undefined => {
  if (strategy === "IMAGE" || node.kind === "IMAGE") {
    return {
      image: {
        sourceKind: "PLACEHOLDER",
        fit: "FIT",
        preserveAspectRatio: true,
        placeholderRequired: true,
        altText: boundText(node.name)
      }
    };
  }

  if (
    strategy !== "NONE" ||
    node.kind === "TEXT" ||
    node.kind === "LABEL" ||
    node.kind === "TEXT_GROUP"
  ) {
    return {
      text: {
        value: boundText(node.name),
        sourceStructureNodeIds: [node.id],
        strategy:
          strategy === "NONE" ? "STANDALONE_TEXT" : strategy,
        redacted: false
      }
    };
  }

  return undefined;
};

