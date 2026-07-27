import { describe, expect, it } from "vitest";

import {
  canTransitionWorkflow,
  transitionWorkflow
} from "@wyndrom/shared-types";

describe("workflow transitions", () => {
  it("allows valid transitions", () => {
    expect(canTransitionWorkflow("CREATED", "VALIDATING_INPUT")).toBe(true);
    expect(transitionWorkflow("MATCHING", "REVIEW_PENDING")).toBe("REVIEW_PENDING");
  });

  it("rejects invalid transitions", () => {
    expect(() => transitionWorkflow("CREATED", "COMPLETED")).toThrow(
      /Invalid workflow transition/
    );
  });
});
