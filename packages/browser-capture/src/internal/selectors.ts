import { createHash } from "node:crypto";

import type { RawCapturedElement } from "@wyndrom/shared-types";

export interface SelectorInput {
  tagName: string;
  id: string | undefined;
  role: string | undefined;
  text: string | undefined;
  attributes: Record<string, string>;
  classList: string[];
  sourcePath: string[];
  framePath: string[];
}

export const buildSelectorBundle = (
  input: SelectorInput
): NonNullable<RawCapturedElement["selectorBundle"]> => {
  const alternatives: NonNullable<RawCapturedElement["selectorBundle"]>["alternatives"] = [];

  if (input.id) {
    alternatives.push({
      strategy: "id",
      value: `#${input.id}`,
      confidence: 0.98,
      evidence: ["Element has an ID attribute."]
    });
  }

  const dataAttribute = Object.entries(input.attributes).find(([key]) =>
    key.startsWith("data-")
  );

  if (dataAttribute) {
    alternatives.push({
      strategy: "data-attribute",
      value: `[${dataAttribute[0]}="${dataAttribute[1]}"]`,
      confidence: 0.95,
      evidence: ["Element has a data attribute."]
    });
  }

  if (input.role && input.text) {
    alternatives.push({
      strategy: "role-name",
      value: `${input.role}:${input.text.slice(0, 32)}`,
      confidence: 0.84,
      evidence: ["Element has role and accessible text."]
    });
  }

  alternatives.push({
    strategy: "css-path",
    value: input.sourcePath.join(" > "),
    confidence: 0.7,
    evidence: ["Derived from DOM path."]
  });

  alternatives.push({
    strategy: "frame-path",
    value: [...input.framePath, input.tagName].join("::"),
    confidence: 0.4,
    evidence: ["Frame-aware fallback path."]
  });

  const primary = alternatives[0] ?? {
    strategy: "dom-path" as const,
    value: input.sourcePath.join(">"),
    confidence: 0.3,
    evidence: ["DOM path fallback."]
  };

  return {
    primary,
    alternatives: alternatives.slice(1)
  };
};

export const createDeterministicElementIdSeed = (input: SelectorInput): string =>
  createHash("sha1")
    .update(
      JSON.stringify({
        tagName: input.tagName,
        id: input.id,
        role: input.role,
        sourcePath: input.sourcePath,
        framePath: input.framePath
      })
    )
    .digest("hex")
    .slice(0, 16);
