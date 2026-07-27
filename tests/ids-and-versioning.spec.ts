import { describe, expect, it } from "vitest";

import {
  CURRENT_SCHEMA_VERSION,
  assertSupportedSchemaVersion,
  createStableId,
  isStableId
} from "@wyndrom/shared-types";

describe("stable identifiers", () => {
  it("creates stable prefixed identifiers", () => {
    const id = createStableId("capture", "abc123");

    expect(id).toBe("capture_abc123");
    expect(isStableId(id)).toBe(true);
  });
});

describe("schema versioning", () => {
  it("accepts the supported schema version", () => {
    expect(() =>
      assertSupportedSchemaVersion({ schemaVersion: CURRENT_SCHEMA_VERSION })
    ).not.toThrow();
  });

  it("rejects unsupported schema versions", () => {
    expect(() =>
      assertSupportedSchemaVersion({ schemaVersion: "0.9.0" })
    ).toThrow(/Unsupported schema version/);
  });
});
