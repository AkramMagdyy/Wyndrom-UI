import { describe, expect, it } from "vitest";

import {
  InMemoryCaptureRepository,
  InMemoryDestinationReadinessRepository,
  InMemoryProductContextRepository
} from "@wyndrom/persistence";
import {
  CURRENT_SCHEMA_VERSION,
  createFoundationFixtureBundle,
  createStableId
} from "@wyndrom/shared-types";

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

  it("stores destination readiness artifacts independently", async () => {
    const repository = new InMemoryDestinationReadinessRepository();
    const artifact = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: createStableId("destination_readiness", "fixture"),
      version: "1",
      runId: createStableId("analysis", "fixture"),
      designSystemId: createStableId("design_system", "fixture"),
      componentResolutionId: createStableId("component_resolution", "fixture"),
      generatedAt: "2026-08-03T10:00:00.000Z",
      destination: {
        normalizedUrl: "https://www.figma.com/design/ZyX987654321/FleetOps-Generated",
        fileKey: "ZyX987654321",
        fileName: "FleetOps Generated",
        accessStatus: "READABLE" as const,
        writeReadiness: "UNVERIFIED" as const,
        readable: true,
        sameAsDesignSystem: false
      },
      sourceLibrary: {
        designSystemFileKey: "AbC123xyz987654",
        publicationStatus: "PUBLISHED_READY",
        publishedComponents: 3,
        publishedComponentSets: 1,
        crossFilePotential: true
      },
      libraryAvailability: {
        status: "POTENTIALLY_AVAILABLE" as const,
        verified: false,
        explanation: "Library access is not verified during read-only readiness checks."
      },
      policy: {
        requireReadableDestination: true,
        requireDifferentSourceAndDestination: true,
        requirePublishedComponentKeys: true,
        requireVerifiedLibraryAvailability: false,
        allowUnverifiedLibraryAvailability: true,
        unresolvedBlockingThreshold: 1,
        reviewRequiredBlockingThreshold: 2
      },
      componentEligibility: [],
      summary: {
        overallStatus: "READY_WITH_WARNINGS" as const,
        readyComponents: 0,
        readyWithUnverifiedLibraryAccess: 0,
        blockedLocalOnly: 0,
        blockedMissingComponentKey: 0,
        blockedLibraryUnavailable: 0,
        reviewRequired: 0,
        unresolved: 0,
        notApplicable: 0,
        eligibleResolutionCount: 0,
        readableDestination: true,
        sameAsDesignSystem: false,
        sourcePublishedComponents: 3,
        sourcePublishedComponentSets: 1,
        crossFilePotential: true,
        truncated: false
      },
      diagnostics: [],
      truncated: false
    };

    await repository.save(artifact);

    await expect(repository.getById(artifact.id)).resolves.toEqual(artifact);
  });
});
