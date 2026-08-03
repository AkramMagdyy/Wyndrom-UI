import { describe, expect, it, vi } from "vitest";

import { parseConfig } from "@wyndrom/shared-types";

import { projectDashboardSnapshot } from "../apps/web/src/lib/analysis-dashboard.ts";
import {
  createFixtureAnalysisRunRequest,
  createFixtureAnalysisWorkspace
} from "../packages/analysis-workspace/src/index.js";
import {
  getFigmaGenerationJobService,
  getGenerationJobStoreConfiguration
} from "../packages/figma-generation-transport/src/index.js";

vi.mock("server-only", () => ({}));

const createFixtureConfig = () =>
  parseConfig({
    NODE_ENV: "test",
    ANALYSIS_OUTPUT_DIRECTORY: ".artifacts/test-analysis",
    ANALYSIS_ENABLE_JSON_EXPORT: "true",
    ANALYSIS_ENABLE_MARKDOWN_EXPORT: "true",
    ANALYSIS_ALLOW_REAL_MODE: "false"
  });

const createFixtureJob = async () => {
  const config = createFixtureConfig();
  const workspace = createFixtureAnalysisWorkspace(config);
  const request = createFixtureAnalysisRunRequest(config);
  const created = await workspace.createRun(request);

  if (!created.ok) {
    throw created.error;
  }

  const analysis = await workspace.run(created.value.id);

  if (
    !analysis.ok ||
    !analysis.value.destinationReadiness ||
    !analysis.value.reconstructionManifest
  ) {
    throw new Error("Fixture analysis did not produce generation prerequisites.");
  }

  const snapshot = await projectDashboardSnapshot(analysis.value);
  const service = getFigmaGenerationJobService();

  return service.createJob({
    runId: `analysis_${Math.random().toString(16).slice(2, 10)}`,
    bridgeOrigin: "http://localhost:3000",
    baseSnapshot: snapshot,
    reconstructionManifest: analysis.value.reconstructionManifest,
    destinationReadiness: analysis.value.destinationReadiness,
    destinationFileUrl: "https://www.figma.com/design/fixturedestination/FleetOps-Generated",
    options: {
      generatedPageName: "Wyndrom Generated",
      createNewSectionPerRun: true,
      allowReadyWithWarnings: true,
      allowUnverifiedLibraryAccess: true,
      allowNonBlockingPlaceholders: true,
      maxNodesCreated: 2000,
      maxComponentImports: 250,
      maxImageTransfers: 50,
      maxConcurrentOperations: 1,
      maxRetriesPerOperation: 1,
      operationTimeoutMs: 15000,
      regenerationPolicy: "CREATE_NEW_VERSION",
      dryRun: false
    }
  });
};

describe("figma generation transport", () => {
  it("claims a pending job using only the pairing code and returns the execution payload", async () => {
    const created = await createFixtureJob();
    const service = getFigmaGenerationJobService();

    const claim = await service.claimJobByPairingCode({
      pairingCode: created.pairingCode,
      currentFileKey: "fixturedestination",
      currentFileName: "Fixture Destination File"
    });

    expect(claim.ok).toBe(true);
    if (!claim.ok) {
      return;
    }

    expect(claim.value.destination.fileKey).toBe("fixturedestination");
    expect(claim.value.jobId).toBe(created.clientState.jobId);
  });

  it("rejects a clear wrong-destination file during claim", async () => {
    const created = await createFixtureJob();
    const service = getFigmaGenerationJobService();

    const claim = await service.claimJobByPairingCode({
      pairingCode: created.pairingCode,
      currentFileKey: "differentdestination"
    });

    expect(claim.ok).toBe(false);
    if (claim.ok) {
      return;
    }

    expect(claim.error.code).toBe("FIGMA_PLUGIN_WRONG_DESTINATION_FILE");
  });

  it("prevents replaying a pairing code after the first successful claim", async () => {
    const created = await createFixtureJob();
    const service = getFigmaGenerationJobService();

    const firstClaim = await service.claimJobByPairingCode({
      pairingCode: created.pairingCode,
      currentFileKey: "fixturedestination"
    });
    expect(firstClaim.ok).toBe(true);

    const secondClaim = await service.claimJobByPairingCode({
      pairingCode: created.pairingCode,
      currentFileKey: "fixturedestination"
    });

    expect(secondClaim.ok).toBe(false);
  });

  it("reports local memory fallback clearly in local development", () => {
    const configuration = getGenerationJobStoreConfiguration({
      NODE_ENV: "development"
    });

    expect(configuration.environment).toBe("LOCAL");
    expect(configuration.allowLocalMemoryFallback).toBe(true);
    expect(configuration.provider).toBe("memory");
  });
});
