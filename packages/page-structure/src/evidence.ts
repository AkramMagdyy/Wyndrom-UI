import type {
  PageStructureDiagnostic,
  PageStructureEvidence,
  PageStructureEvidenceSignal
} from "@wyndrom/shared-types";

export const createEvidence = (
  signal: PageStructureEvidenceSignal,
  weight: number,
  description: string,
  sourceNodeIds: string[] = []
): PageStructureEvidence => ({
  signal,
  weight: Math.max(0, Math.min(1, Number(weight.toFixed(3)))),
  description: description.slice(0, 160),
  sourceNodeIds
});

export const createStructureDiagnostic = (input: {
  code: string;
  severity: "INFO" | "WARNING" | "ERROR";
  message: string;
  retryable?: boolean;
  suggestedAction?: string;
  safeContext?: Record<string, string | number | boolean>;
}): PageStructureDiagnostic => ({
  code: input.code,
  severity: input.severity,
  message: input.message.slice(0, 200),
  retryable: input.retryable ?? false,
  ...(input.suggestedAction ? { suggestedAction: input.suggestedAction.slice(0, 200) } : {}),
  safeContext: input.safeContext ?? {}
});
