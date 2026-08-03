import type { ComponentResolutionEvidence } from "@wyndrom/shared-types";

export const createEvidence = (
  signal: ComponentResolutionEvidence["signal"],
  weight: number,
  description: string
): ComponentResolutionEvidence => ({
  signal,
  weight: Number(weight.toFixed(4)),
  description
});
