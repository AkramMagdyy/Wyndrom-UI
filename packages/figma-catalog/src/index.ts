import {
  FigmaDesignSystemCatalogSchema,
  type DomainError,
  type FigmaDesignSystemCatalog,
  type ProductContext,
  createFoundationFixtureBundle,
  ok,
  type Result
} from "@wyndrom/shared-types";

export interface FigmaCatalogService {
  loadCatalog(
    productContext: ProductContext
  ): Promise<Result<FigmaDesignSystemCatalog, DomainError>>;
}

export class FixtureFigmaCatalogService implements FigmaCatalogService {
  public async loadCatalog(
    _productContext: ProductContext
  ): Promise<Result<FigmaDesignSystemCatalog, DomainError>> {
    return ok(
      FigmaDesignSystemCatalogSchema.parse(createFoundationFixtureBundle().catalog)
    );
  }
}
