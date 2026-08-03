import type {
  ReconstructionManifestDiagnostic
} from "@wyndrom/shared-types";

export const createDiagnostic = (
  diagnostic: ReconstructionManifestDiagnostic
): ReconstructionManifestDiagnostic => ({
  ...diagnostic,
  safeContext: diagnostic.safeContext ?? {}
});

