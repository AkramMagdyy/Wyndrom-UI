import {
  type DomainError,
  ValidationReportSchema,
  type FigmaReconstructionPlan,
  type NormalizedUIPage,
  type ValidationReport,
  createFoundationFixtureBundle,
  ok,
  type Result
} from "@wyndrom/shared-types";

export interface ValidationService {
  validate(
    page: NormalizedUIPage,
    reconstructionPlan: FigmaReconstructionPlan
  ): Promise<Result<ValidationReport, DomainError>>;
}

export class FixtureValidationService implements ValidationService {
  public async validate(
    _page: NormalizedUIPage,
    _reconstructionPlan: FigmaReconstructionPlan
  ): Promise<Result<ValidationReport, DomainError>> {
    return ok(
      ValidationReportSchema.parse(createFoundationFixtureBundle().validationReport)
    );
  }
}
