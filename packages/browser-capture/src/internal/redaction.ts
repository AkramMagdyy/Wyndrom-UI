import type { ProductionPageCaptureRequest } from "@wyndrom/shared-types";

const DEFAULT_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: "email", regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi },
  { name: "phone", regex: /\+?\d[\d\s().-]{7,}\d/g },
  { name: "account", regex: /\b(?:acct|account|user)[-_:\s]?\d{3,}\b/gi }
];

export const redactTextValue = (
  input: string | undefined,
  request: ProductionPageCaptureRequest
): string | undefined => {
  if (input === undefined) {
    return undefined;
  }

  const policy = request.sensitiveDataPolicy.textPolicy;

  if (policy === "FULL_TEXT") {
    return input;
  }

  if (policy === "STRUCTURE_ONLY") {
    return undefined;
  }

  let output = input;
  const configuredPatterns = request.sensitiveDataPolicy.patterns.map((pattern) => ({
    name: pattern,
    regex: new RegExp(pattern, "gi")
  }));

  for (const pattern of [...DEFAULT_PATTERNS, ...configuredPatterns]) {
    output = output.replace(pattern.regex, `[REDACTED_${pattern.name.toUpperCase()}]`);
  }

  if (policy === "REDACTED_TEXT" && output === input) {
    return "[REDACTED_TEXT]";
  }

  return output;
};
