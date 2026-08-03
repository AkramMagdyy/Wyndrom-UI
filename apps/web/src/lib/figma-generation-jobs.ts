import type {
  FigmaGenerationClientState,
  GenerationStorageHealth
} from "../../../../dist/packages/figma-generation-transport/src/index.js";
import {
  FigmaGenerationJobProgressSchema,
  getFigmaGenerationJobService,
  getUnavailableGenerationStorageHealth
} from "../../../../dist/packages/figma-generation-transport/src/index.js";
import {
  FigmaDesignGenerationArtifactSchema,
  FigmaDesignGenerationDiagnosticSchema
} from "../../../../dist/packages/shared-types/src/index.js";

export const getGenerationStorageHealth = async (
  env: Record<string, string | undefined> = process.env
): Promise<GenerationStorageHealth> => {
  try {
    return await getFigmaGenerationJobService(env).getHealth();
  } catch {
    return getUnavailableGenerationStorageHealth(env);
  }
};

export const hasDurableGenerationJobStorage = async (
  _origin: string,
  env: Record<string, string | undefined> = process.env
): Promise<boolean> => {
  const health = await getGenerationStorageHealth(env);
  return health.durable && health.readable && health.writable;
};

export type { FigmaGenerationClientState, GenerationStorageHealth };
export {
  FigmaDesignGenerationArtifactSchema,
  FigmaDesignGenerationDiagnosticSchema,
  FigmaGenerationJobProgressSchema,
  getFigmaGenerationJobService
};
