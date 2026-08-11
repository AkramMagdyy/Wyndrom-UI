import { describe, expect, it } from "vitest";

import { DeterministicDestinationReadinessService } from "../packages/destination-readiness/src/index.js";
import {
  createFixtureAnalysisRunRequest,
  createFixtureAnalysisWorkspace
} from "../packages/analysis-workspace/src/index.js";
import { parseConfig } from "@wyndrom/shared-types";

const createConfig = () =>
  parseConfig({
    NODE_ENV: "test",
    ANALYSIS_OUTPUT_DIRECTORY: ".artifacts/test-analysis",
    ANALYSIS_ENABLE_JSON_EXPORT: "true",
    ANALYSIS_ENABLE_MARKDOWN_EXPORT: "true",
    ANALYSIS_ALLOW_REAL_MODE: "false"
  });

const loadFixturePrerequisites = async () => {
  const config = createConfig();
  const workspace = createFixtureAnalysisWorkspace(config);
  const request = createFixtureAnalysisRunRequest(config);
  const created = await workspace.createRun(request);

  if (!created.ok) {
    throw created.error;
  }

  const result = await workspace.run(created.value.id);

  if (!result.ok) {
    throw result.error;
  }

  if (!result.value.designSystem || !result.value.componentResolution) {
    throw new Error("Fixture analysis did not produce Phase 3 and Phase 4 artifacts.");
  }

  return {
    runId: result.value.run.id,
    designSystem: result.value.designSystem,
    componentResolution: result.value.componentResolution
  };
};

describe("destination readiness resolver", () => {
  it("produces a safe artifact with eligibility rows from Phase 4 resolutions", async () => {
    const service = new DeterministicDestinationReadinessService();
    const prerequisites = await loadFixturePrerequisites();

    const resolved = await service.resolve({
      runId: prerequisites.runId,
      destination: {
        normalizedUrl: "https://www.figma.com/design/ZyX987654321/FleetOps-Generated",
        fileKey: "ZyX987654321",
        fileLabel: "FleetOps Generated"
      },
      designSystem: prerequisites.designSystem,
      componentResolution: prerequisites.componentResolution,
      metadata: {
        accessStatus: "READABLE",
        writeReadiness: "UNVERIFIED",
        readable: true,
        fileName: "FleetOps Generated",
        libraryAvailabilityStatus: "POTENTIALLY_AVAILABLE",
        libraryAvailabilityVerified: false,
        libraryAvailabilityExplanation:
          "Published component keys exist, but library availability remains unverified in read-only mode."
      }
    });

    expect(resolved.ok).toBe(true);
    if (!resolved.ok) {
      return;
    }

    expect(resolved.value.summary.eligibleResolutionCount).toBe(
      prerequisites.componentResolution.resolutions.length
    );
    expect(resolved.value.componentEligibility).toHaveLength(
      prerequisites.componentResolution.resolutions.length
    );
    expect(resolved.value.diagnostics.some((item) => item.code === "DESTINATION_READINESS_STARTED")).toBe(
      true
    );
    expect(JSON.stringify(resolved.value)).not.toContain("authorization");
    expect(JSON.stringify(resolved.value)).not.toContain("cookie");
    expect(JSON.stringify(resolved.value)).not.toContain("token");
  });

  it("blocks readiness when the destination reuses the design-system file", async () => {
    const service = new DeterministicDestinationReadinessService();
    const prerequisites = await loadFixturePrerequisites();

    const resolved = await service.resolve({
      runId: prerequisites.runId,
      destination: {
        normalizedUrl: prerequisites.designSystem.source.normalizedUrl,
        fileKey: prerequisites.designSystem.source.fileKey,
        fileLabel: prerequisites.designSystem.source.fileName
      },
      designSystem: prerequisites.designSystem,
      componentResolution: prerequisites.componentResolution,
      metadata: {
        accessStatus: "READABLE",
        writeReadiness: "UNVERIFIED",
        readable: true,
        fileName: prerequisites.designSystem.source.fileName,
        libraryAvailabilityStatus: "POTENTIALLY_AVAILABLE",
        libraryAvailabilityVerified: false,
        libraryAvailabilityExplanation:
          "Library availability is intentionally unverified in this read-only test."
      }
    });

    expect(resolved.ok).toBe(true);
    if (!resolved.ok) {
      return;
    }

    expect(resolved.value.destination.sameAsDesignSystem).toBe(true);
    expect(resolved.value.summary.overallStatus).toBe("BLOCKED");
    expect(
      resolved.value.diagnostics.some(
        (item) => item.code === "DESIGN_SYSTEM_DESTINATION_SAME_FILE"
      )
    ).toBe(true);
  });

  it("separates publication evidence, destination availability, and generation eligibility", async () => {
    const service = new DeterministicDestinationReadinessService();
    const prerequisites = await loadFixturePrerequisites();

    const resolved = await service.resolve({
      runId: prerequisites.runId,
      destination: {
        normalizedUrl: "https://www.figma.com/design/ZyX987654321/FleetOps-Generated",
        fileKey: "ZyX987654321",
        fileLabel: "FleetOps Generated"
      },
      designSystem: prerequisites.designSystem,
      componentResolution: prerequisites.componentResolution,
      metadata: {
        accessStatus: "READABLE",
        writeReadiness: "UNVERIFIED",
        readable: true,
        fileName: "FleetOps Generated",
        libraryAvailabilityStatus: "POTENTIALLY_AVAILABLE",
        libraryAvailabilityVerified: false,
        libraryAvailabilityExplanation:
          "Published component keys exist, but final destination availability is still unverified."
      }
    });

    expect(resolved.ok).toBe(true);
    if (!resolved.ok) {
      return;
    }

    const publishedCandidate = resolved.value.componentEligibility.find(
      (item) =>
        item.publicationStatus === "PUBLISHED" && item.componentKeyAvailable
    );

    expect(publishedCandidate).toBeDefined();
    expect(publishedCandidate?.publicationStatus).toBe("PUBLISHED");
    expect(publishedCandidate?.componentKeyAvailable).toBe(true);
    expect(["POTENTIALLY_AVAILABLE", "UNVERIFIED"]).toContain(
      publishedCandidate?.destinationAvailability
    );
    expect([
      "READY_WITH_UNVERIFIED_DESTINATION",
      "REVIEW_REQUIRED",
      "BLOCKED_RESOLUTION_UNRESOLVED"
    ]).toContain(publishedCandidate?.generationEligibility);
  });
});
