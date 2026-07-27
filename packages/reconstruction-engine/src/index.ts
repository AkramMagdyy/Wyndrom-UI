import {
  FigmaReconstructionPlanSchema,
  type ComponentMatch,
  type DomainError,
  type FigmaReconstructionPlan,
  type GovernanceDecision,
  type NormalizedUIPage,
  createFoundationFixtureBundle,
  ok,
  type Result
} from "@wyndrom/shared-types";

export interface ReconstructionPlanningService {
  plan(
    page: NormalizedUIPage,
    match: ComponentMatch,
    decision: GovernanceDecision
  ): Promise<Result<FigmaReconstructionPlan, DomainError>>;
}

export class FixtureReconstructionPlanningService
  implements ReconstructionPlanningService
{
  public async plan(
    _page: NormalizedUIPage,
    _match: ComponentMatch,
    _decision: GovernanceDecision
  ): Promise<Result<FigmaReconstructionPlan, DomainError>> {
    return ok(
      FigmaReconstructionPlanSchema.parse(
        createFoundationFixtureBundle().reconstructionPlan
      )
    );
  }
}
