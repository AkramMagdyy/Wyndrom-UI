import {
  DesignSystemGapSchema,
  GovernanceDecisionSchema,
  type ComponentMatch,
  type DomainError,
  type DesignSystemGap,
  type GovernanceDecision,
  createFoundationFixtureBundle,
  ok,
  type Result
} from "@wyndrom/shared-types";

export interface GovernanceReviewService {
  review(
    match: ComponentMatch
  ): Promise<Result<{ gaps: DesignSystemGap[]; decision: GovernanceDecision }, DomainError>>;
}

export class FixtureGovernanceReviewService implements GovernanceReviewService {
  public async review(
    match: ComponentMatch
  ): Promise<Result<{ gaps: DesignSystemGap[]; decision: GovernanceDecision }, DomainError>> {
    const bundle = createFoundationFixtureBundle();
    const gap = DesignSystemGapSchema.parse({
      schemaVersion: bundle.project.schemaVersion,
      id: bundle.governanceDecision.gapId,
      type: "UNKNOWN_GAP",
      productionElementIds: match.elementMatches.map((item) => item.productionElementId),
      relatedFigmaComponentIds: match.elementMatches
        .map((item) => item.bestCandidate?.candidate.figmaComponentId)
        .filter((value): value is string => Boolean(value)),
      description: "Fixture governance review placeholder.",
      evidence: [],
      severity: "LOW",
      recommendedAction: "Review match recommendations before approving design-system changes.",
      governanceImpact: "LOW",
      reviewRequired: true
    });

    return ok({
      gaps: [gap],
      decision: GovernanceDecisionSchema.parse(bundle.governanceDecision)
    });
  }
}
