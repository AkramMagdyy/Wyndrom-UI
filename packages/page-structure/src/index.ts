import { ok, type DomainError, type PageStructureArtifact, type ProductionPageCapture, type Result } from "@wyndrom/shared-types";

import { buildPageStructure, type BuildPageStructureInput, type PageStructureBuilderOptions } from "./builder.js";

export interface PageStructureService {
  build(input: BuildPageStructureInput): Promise<Result<PageStructureArtifact, DomainError>>;
}

export class DeterministicPageStructureService implements PageStructureService {
  public async build(
    input: BuildPageStructureInput
  ): Promise<Result<PageStructureArtifact, DomainError>> {
    return ok(buildPageStructure(input));
  }
}

export const buildStructureFromCapture = async (input: {
  runId: string;
  capture: ProductionPageCapture;
  options?: Partial<PageStructureBuilderOptions>;
}): Promise<PageStructureArtifact> => buildPageStructure(input);

export { buildPageStructure };
export type { BuildPageStructureInput, PageStructureBuilderOptions };
