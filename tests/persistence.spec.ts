import { describe, expect, it } from "vitest";

import {
  InMemoryCaptureRepository,
  InMemoryProductContextRepository
} from "@wyndrom/persistence";
import { createFoundationFixtureBundle } from "@wyndrom/shared-types";

describe("in-memory repositories", () => {
  it("save and retrieve records", async () => {
    const fixtures = createFoundationFixtureBundle();
    const productRepository = new InMemoryProductContextRepository();
    const captureRepository = new InMemoryCaptureRepository();

    await productRepository.save(fixtures.productContext);
    await captureRepository.save(fixtures.capture);

    await expect(productRepository.getById(fixtures.productContext.id)).resolves.toEqual(
      fixtures.productContext
    );
    await expect(captureRepository.getById(fixtures.capture.id)).resolves.toEqual(
      fixtures.capture
    );
    await expect(productRepository.list()).resolves.toEqual([fixtures.productContext]);
  });
});
