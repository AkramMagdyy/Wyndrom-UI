import { describe, expect, it } from "vitest";

import {
  InMemoryCaptureRepository,
  InMemoryDestinationReadinessRepository,
  InMemoryReconstructionManifestRepository,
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

  it("stores reconstruction manifest artifacts independently", async () => {
    const repository = new InMemoryReconstructionManifestRepository();
    const artifact = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: createStableId("reconstruction_manifest", "fixture"),
      version: "1",
      plannerVersion: "1.0.0",
      runId: createStableId("analysis", "fixture"),
      sourceVersions: {
        pageStructureVersion: "1",
        componentResolutionVersion: "1",
        destinationReadinessVersion: "1"
      },
      options: {
        allowUnverifiedDestinationLibrary: true,
        allowReviewRequiredComponents: false,
        allowPrimitiveFallbacks: true,
        allowMeaningfulPlaceholders: true,
        maximumManifestNodes: 2000,
        maximumDepth: 30,
        maximumOperations: 10000,
        blockingUnresolvedThreshold: 1,
        reviewRequiredThreshold: 1
      },
      destinationPlan: {
        destinationFileKeyReference: "ZyX987654321",
        destinationFileName: "FleetOps Generated",
        proposedPageName: "Wyndrom Generated",
        proposedSectionName: "FleetOps Generated - fixture",
        proposedRootFrameName: "FleetOps Generated / Desktop",
        destinationReadiness: "READY_WITH_WARNINGS" as const,
        generationAllowed: true,
        blockingReasons: [],
        warnings: []
      },
      root: {
        id: createStableId("reconstruction_manifest_node", "root"),
        parentId: null,
        childIds: [],
        sourceStructureNodeIds: [createStableId("structure_node", "root")],
        sourceResolutionIds: [],
        kind: "ROOT_FRAME" as const,
        name: "Dashboard Root",
        creationStrategy: "CREATE_PRIMITIVE" as const,
        geometry: {
          x: 0,
          y: 0,
          width: 1440,
          height: 900,
          widthBehavior: "FIXED" as const,
          heightBehavior: "FIXED" as const
        },
        layout: {
          mode: "VERTICAL" as const,
          primaryAxisSizing: "FIXED" as const,
          counterAxisSizing: "FIXED" as const
        },
        order: 0,
        confidence: 0.9,
        warnings: [],
        children: []
      },
      flatNodes: [],
      operations: [],
      verificationPlan: {
        requiredChecks: [],
        expectedNodeCount: 0,
        expectedOperationCount: 0,
        manualReviewRequired: false
      },
      summary: {
        status: "READY_WITH_WARNINGS" as const,
        totalManifestNodes: 0,
        maximumDepth: 0,
        totalOperations: 0,
        rootFrames: 1,
        structuralFrames: 0,
        autoLayoutFrames: 0,
        linkedComponentInstances: 0,
        uniqueComponentKeys: 0,
        variantAssignments: 0,
        textPropertyAssignments: 0,
        booleanPropertyAssignments: 0,
        instanceSwapAssignments: 0,
        standaloneTextNodes: 0,
        imageNodes: 0,
        primitiveNodes: 0,
        coveredByParentNodes: 0,
        unresolvedPlaceholders: 0,
        reviewRequiredNodes: 0,
        blockingNodes: 0,
        skippedDecorativeNodes: 0,
        readyNodes: 0,
        warningNodes: 0,
        truncated: false
      },
      diagnostics: [],
      generatedAt: "2026-08-03T10:00:00.000Z"
    };

    await repository.save(artifact);

    await expect(repository.getById(artifact.id)).resolves.toEqual(artifact);
    await expect(repository.getByRunId(artifact.runId)).resolves.toEqual(artifact);
  });
});
