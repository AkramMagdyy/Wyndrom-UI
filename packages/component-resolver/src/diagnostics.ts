import type { ComponentResolutionDiagnostic } from "@wyndrom/shared-types";

export const createDiagnostic = (
  input: Omit<ComponentResolutionDiagnostic, "retryable" | "safeContext"> & {
    retryable?: boolean;
    safeContext?: Record<string, string | number | boolean>;
  }
): ComponentResolutionDiagnostic => ({
  retryable: false,
  safeContext: {},
  ...input
});
