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
    _match: ComponentMatch
  ): Promise<Result<{ gaps: DesignSystemGap[]; decision: GovernanceDecision }, DomainError>> {
    const bundle = createFoundationFixtureBundle();
    const gap = DesignSystemGapSchema.parse({
      schemaVersion: bundle.project.schemaVersion,
      id: bundle.governanceDecision.gapId,
      type: "review-required",
      normalizedElementId: bundle.match.normalizedElementId,
      summary: "Fixture governance review placeholder.",
      severity: "low"
    });

    return ok({
      gaps: [gap],
      decision: GovernanceDecisionSchema.parse(bundle.governanceDecision)
    });
  }
}
