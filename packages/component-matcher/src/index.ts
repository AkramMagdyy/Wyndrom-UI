import {
  ComponentMatchSchema,
  type DomainError,
  type ComponentMatch,
  type ComponentMatchRequest,
  type FigmaDesignSystemCatalog,
  type NormalizedUIPage,
  createFoundationFixtureBundle,
  ok,
  type Result
} from "@wyndrom/shared-types";

export interface ComponentMatchingService {
  match(
    request: ComponentMatchRequest,
    page: NormalizedUIPage,
    catalog: FigmaDesignSystemCatalog
  ): Promise<Result<ComponentMatch, DomainError>>;
}

export class FixtureComponentMatchingService
  implements ComponentMatchingService
{
  public async match(
    _request: ComponentMatchRequest,
    _page: NormalizedUIPage,
    _catalog: FigmaDesignSystemCatalog
  ): Promise<Result<ComponentMatch, DomainError>> {
    return ok(ComponentMatchSchema.parse(createFoundationFixtureBundle().match));
  }
}
