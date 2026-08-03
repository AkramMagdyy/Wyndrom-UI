import type {
  ReconstructionInstanceSwapAssignment,
  ReconstructionPropertyAssignment,
  ReconstructionTextAssignment,
  ResolvedComponentCandidate,
  ResolvedComponentProperty
} from "@wyndrom/shared-types";

export const planPropertyAssignments = (
  candidate: ResolvedComponentCandidate | undefined,
  sourceStructureNodeIds: string[]
): ReconstructionPropertyAssignment[] =>
  (candidate?.componentProperties ?? [])
    .filter(
      (
        property
      ): property is ResolvedComponentProperty & {
        propertyType: "TEXT" | "VARIANT" | "BOOLEAN" | "INSTANCE_SWAP";
      } => property.propertyType !== "UNKNOWN"
    )
    .map((property) => ({
      propertyName: property.propertyName,
      propertyType: property.propertyType,
      value: property.value,
      confidence: property.confidence,
      sourceStructureNodeIds,
      required: property.confidence >= 0.85
    }));

export const planTextAssignments = (
  candidate: ResolvedComponentCandidate | undefined
): ReconstructionTextAssignment[] =>
  (candidate?.textAssignments ?? []).map((assignment) => ({
    targetName: assignment.targetName,
    value: assignment.text,
    ...(assignment.propertyName
      ? { targetPropertyName: assignment.propertyName }
      : {}),
    confidence: assignment.confidence,
    redacted: false
  }));

export const planInstanceSwapAssignments = (
  candidate: ResolvedComponentCandidate | undefined
): ReconstructionInstanceSwapAssignment[] =>
  (candidate?.instanceSwapAssignments ?? []).map((assignment) => ({
    propertyName: assignment.propertyName,
    ...(assignment.preferredComponentId
      ? { preferredComponentId: assignment.preferredComponentId }
      : {}),
    ...(assignment.preferredComponentName
      ? { preferredComponentName: assignment.preferredComponentName }
      : {}),
    ...(assignment.preferredComponentKey
      ? { preferredComponentKey: assignment.preferredComponentKey }
      : {}),
    confidence: assignment.confidence,
    ...(assignment.warning ? { warning: assignment.warning } : {})
  }));
