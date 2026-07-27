import {
  type DomainError,
  type NormalizedUIPage,
  ok,
  type Result
} from "@wyndrom/shared-types";

export interface UIClassificationService {
  classify(
    page: NormalizedUIPage
  ): Promise<Result<NormalizedUIPage, DomainError>>;
}

export class RuleBasedFixtureClassificationService
  implements UIClassificationService
{
  public async classify(
    page: NormalizedUIPage
  ): Promise<Result<NormalizedUIPage, DomainError>> {
    const classifiedPage: NormalizedUIPage = {
      ...page,
      elements: page.elements.map((element) =>
        element.type === "unknown" && element.accessibility.role === "button"
          ? { ...element, type: "button" }
          : element
      )
    };

    return ok(classifiedPage);
  }
}
