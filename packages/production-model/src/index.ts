import {
  NormalizedUIPageSchema,
  type DomainError,
  type NormalizedUIPage,
  type ProductionPageCapture,
  type ProductContext,
  createFoundationFixtureBundle,
  ok,
  type Result
} from "@wyndrom/shared-types";

export interface UINormalizationService {
  normalize(
    capture: ProductionPageCapture,
    productContext: ProductContext
  ): Promise<Result<NormalizedUIPage, DomainError>>;
}

export class FixtureUINormalizationService implements UINormalizationService {
  public async normalize(
    _capture: ProductionPageCapture,
    _productContext: ProductContext
  ): Promise<Result<NormalizedUIPage, DomainError>> {
    return ok(NormalizedUIPageSchema.parse(createFoundationFixtureBundle().normalizedPage));
  }
}
