import { describe, expect, it } from "vitest";

import { DomainError } from "@wyndrom/shared-types";

describe("DomainError", () => {
  it("serializes safe fields", () => {
    const error = new DomainError({
      code: "CAPTURE_ERROR",
      message: "Capture failed.",
      correlationId: "corr-1",
      retryable: true,
      details: {
        timeoutMs: 15000
      }
    });

    expect(error.toJSON()).toEqual({
      code: "CAPTURE_ERROR",
      message: "Capture failed.",
      correlationId: "corr-1",
      retryable: true,
      details: {
        timeoutMs: 15000
      },
      cause: undefined
    });
  });
});
