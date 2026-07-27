import { describe, expect, it } from "vitest";

import { parseConfig } from "@wyndrom/shared-types";

describe("parseConfig", () => {
  it("applies safe defaults", () => {
    const config = parseConfig({});

    expect(config.browserCapture.defaultTimeoutMs).toBe(15000);
    expect(config.persistence.driver).toBe("memory");
  });

  it("rejects invalid numeric values", () => {
    expect(() =>
      parseConfig({
        CAPTURE_DEFAULT_TIMEOUT_MS: "not-a-number"
      })
    ).toThrow(/Invalid application configuration/);
  });
});
