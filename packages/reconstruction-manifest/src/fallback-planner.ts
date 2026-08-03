import type {
  DestinationComponentEligibilityRecord,
  PageStructureNodeRecord,
  ReconstructionFallbackPlan,
  ReconstructionManifestOptions
} from "@wyndrom/shared-types";

const MEANINGFUL_KINDS = new Set([
  "BUTTON",
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "CHECKBOX",
  "RADIO",
  "LINK",
  "TABLE",
  "TABLE_ROW",
  "TABLE_CELL",
  "FORM",
  "FIELD_GROUP",
  "CARD"
]);

export const planFallback = (
  node: PageStructureNodeRecord,
  eligibility: DestinationComponentEligibilityRecord | undefined,
  options: ReconstructionManifestOptions
): ReconstructionFallbackPlan | undefined => {
  if (!eligibility) {
    return undefined;
  }

  if (eligibility.destinationStatus === "REVIEW_REQUIRED") {
    return {
      decision: "REVIEW_REQUIRED",
      placeholderLabel: `Review: ${node.name}`.slice(0, 80),
      reason: "The selected component still requires human review before generation.",
      blocking: !options.allowReviewRequiredComponents
    };
  }

  if (eligibility.destinationStatus.startsWith("BLOCKED")) {
    if (options.allowMeaningfulPlaceholders && MEANINGFUL_KINDS.has(node.kind)) {
      return {
        decision: "PLACEHOLDER_REQUIRED",
        placeholderLabel: `Unresolved: ${node.name}`.slice(0, 80),
        reason: eligibility.blockingReasons[0] ?? "This element remains blocked for reconstruction.",
        blocking: false
      };
    }

    return {
      decision: "BLOCKING",
      reason: eligibility.blockingReasons[0] ?? "This element remains blocked for reconstruction.",
      blocking: true
    };
  }

  return undefined;
};

