import type {
  DestinationComponentEligibilityRecord,
  ReconstructionComponentPlan,
  ResolvedComponentCandidate
} from "@wyndrom/shared-types";

import {
  planInstanceSwapAssignments,
  planPropertyAssignments,
  planTextAssignments
} from "./property-planner.js";

export const planComponent = (
  candidate: ResolvedComponentCandidate | undefined,
  eligibility: DestinationComponentEligibilityRecord | undefined,
  sourceStructureNodeIds: string[]
): ReconstructionComponentPlan | undefined => {
  if (!candidate?.componentKey || candidate.publicationStatus !== "PUBLISHED") {
    return undefined;
  }

  if (
    eligibility?.destinationStatus !== "READY" &&
    eligibility?.destinationStatus !== "READY_WITH_UNVERIFIED_LIBRARY_ACCESS"
  ) {
    return undefined;
  }

  return {
    discoveryComponentId: candidate.discoveryComponentId,
    resolutionId: eligibility.resolutionId,
    componentKey: candidate.componentKey,
    componentName: candidate.componentName,
    ...(candidate.componentNodeId ? { componentNodeId: candidate.componentNodeId } : {}),
    ...(candidate.componentSetKey ? { componentSetKey: candidate.componentSetKey } : {}),
    ...(candidate.componentSetNodeId
      ? { componentSetNodeId: candidate.componentSetNodeId }
      : {}),
    ...(candidate.componentSetName
      ? { componentSetName: candidate.componentSetName }
      : {}),
    publicationStatus: "PUBLISHED",
    variantAssignments: candidate.variantProperties,
    propertyAssignments: planPropertyAssignments(candidate, sourceStructureNodeIds),
    textAssignments: planTextAssignments(candidate),
    instanceSwapAssignments: planInstanceSwapAssignments(candidate),
    crossFileEligibility:
      eligibility.destinationStatus === "READY"
        ? "READY"
        : "READY_WITH_UNVERIFIED_LIBRARY_ACCESS",
    verificationRequirements: {
      requireLinkedInstance: true,
      requireComponentKeyMatch: true,
      requireNoDetach: true
    }
  };
};

