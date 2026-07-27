import { describe, expect, it } from "vitest";

import { redactSensitive } from "@wyndrom/shared-types";

describe("redactSensitive", () => {
  it("redacts secret-bearing keys and query parameters", () => {
    const result = redactSensitive(
      {
        authorization: "Bearer secret",
        nested: {
          cookie: "abc=123"
        },
        url: "https://example.com?token=secret&safe=value"
      },
      {
        redactProductionText: true,
        sensitiveQueryParams: ["token"]
      }
    ) as {
      authorization: string;
      nested: { cookie: string };
      url: string;
    };

    expect(result.authorization).toBe("[REDACTED]");
    expect(result.nested.cookie).toBe("[REDACTED]");
    expect(result.url).toContain("token=%5BREDACTED%5D");
  });
});
