import {
  ComponentResolutionArtifactSchema,
  ComponentResolverOptionsSchema,
  ok,
  type ComponentResolutionArtifact,
  type DomainError,
  type Result
} from "@wyndrom/shared-types";

import { resolveComponents, type ResolveComponentsInput } from "./resolver.js";

export interface ComponentResolverService {
  resolve(
    input: ResolveComponentsInput
  ): Promise<Result<ComponentResolutionArtifact, DomainError>>;
}

export class DeterministicComponentResolverService
  implements ComponentResolverService
{
  public async resolve(
    input: ResolveComponentsInput
  ): Promise<Result<ComponentResolutionArtifact, DomainError>> {
    ComponentResolverOptionsSchema.parse(input.options ?? {});
    return ok(ComponentResolutionArtifactSchema.parse(resolveComponents(input)));
  }
}

export { resolveComponents };
export type { ResolveComponentsInput };
