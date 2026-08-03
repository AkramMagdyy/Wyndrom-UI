import type { FigmaGenerationClientState } from "../../../../dist/packages/figma-generation-transport/src/index.js";
import {
  FigmaGenerationJobProgressSchema,
  getFigmaGenerationJobService
} from "../../../../dist/packages/figma-generation-transport/src/index.js";
import {
  FigmaDesignGenerationArtifactSchema,
  FigmaDesignGenerationDiagnosticSchema
} from "../../../../dist/packages/shared-types/src/index.js";

export const hasDurableGenerationJobStorage = (
  origin: string,
  env: Record<string, string | undefined> = process.env
): boolean =>
  origin.includes("localhost") ||
  origin.includes("127.0.0.1") ||
  env.WYNDROM_FIGMA_JOB_STORAGE_MODE === "durable";

export type { FigmaGenerationClientState };
export {
  FigmaDesignGenerationArtifactSchema,
  FigmaDesignGenerationDiagnosticSchema,
  FigmaGenerationJobProgressSchema,
  getFigmaGenerationJobService
};
