import { createHash, randomUUID } from "node:crypto";

import {
  CURRENT_SCHEMA_VERSION,
  DomainError,
  FigmaDesignGenerationArtifactSchema,
  createStableId,
  err,
  ok,
  type DestinationReadinessArtifact,
  type FigmaDesignGenerationArtifact,
  type FigmaDesignGenerationDiagnostic,
  type FigmaDesignGenerationOptions,
  type Result,
  type ReconstructionManifestArtifact
} from "@wyndrom/shared-types";
import {
  FigmaGenerationClientStateSchema,
  FigmaGenerationExecutionPayloadSchema,
  FigmaGenerationJobSchema,
  type FigmaGenerationClientState,
  type FigmaGenerationExecutionPayload,
  type FigmaGenerationJob,
  type FigmaGenerationJobProgress,
  type FigmaGenerationJobStatus,
  type GenerationStorageHealth,
  type StoredGenerationSessionAssets
} from "./protocol.js";
import {
  createManifestDigest,
  createPairingCode,
  createPluginSessionId,
  hashPairingCode,
  pairingCodesMatch
} from "./security.js";
import { getFigmaGenerationJobStore } from "./storage/factory.js";
import type { FigmaGenerationJobStore } from "./storage/types.js";

const MAX_PAIRING_ATTEMPTS = 5;

const safeDiagnostic = (
  code: string,
  message: string,
  stage: FigmaDesignGenerationDiagnostic["stage"],
  safeContext: Record<string, string | number | boolean> = {},
  severity: FigmaDesignGenerationDiagnostic["severity"] = "ERROR",
  retryable = false
): FigmaDesignGenerationDiagnostic => ({
  code,
  severity,
  stage,
  message,
  retryable,
  safeContext
});

const createProgress = (
  stage: FigmaGenerationJobProgress["stage"],
  message: string,
  overrides: Partial<FigmaGenerationJobProgress> = {}
): FigmaGenerationJobProgress => ({
  sequence: 0,
  stage,
  completedOperations: 0,
  totalOperations: 0,
  createdNodes: 0,
  warningCount: 0,
  errorCount: 0,
  message,
  timestamp: new Date().toISOString(),
  pluginConnected: false,
  ...overrides
});

const isTerminalStatus = (status: FigmaGenerationJobStatus): boolean =>
  status === "COMPLETED" ||
  status === "COMPLETED_WITH_WARNINGS" ||
  status === "FAILED" ||
  status === "ROLLED_BACK" ||
  status === "EXPIRED" ||
  status === "CANCELLED";

const nextStatusForProgress = (
  stage: FigmaGenerationJobProgress["stage"]
): FigmaGenerationJobStatus => {
  if (
    stage === "verifying_nodes" ||
    stage === "verifying_linked_instances" ||
    stage === "finalizing"
  ) {
    return "VERIFYING";
  }

  if (stage === "rolling_back") {
    return "ROLLING_BACK";
  }

  if (stage === "rolled_back") {
    return "ROLLED_BACK";
  }

  if (stage === "failed") {
    return "FAILED";
  }

  if (stage === "awaiting_confirmation") {
    return "AWAITING_CONFIRMATION";
  }

  if (stage === "completed") {
    return "COMPLETED";
  }

  return "RUNNING";
};

const canTransition = (
  from: FigmaGenerationJobStatus,
  to: FigmaGenerationJobStatus
): boolean => {
  const allowed: Record<FigmaGenerationJobStatus, FigmaGenerationJobStatus[]> = {
    PENDING_PAIRING: ["CLAIMED", "EXPIRED", "CANCELLED"],
    CLAIMED: ["AWAITING_CONFIRMATION", "RUNNING", "CANCELLED"],
    AWAITING_CONFIRMATION: ["RUNNING", "CANCELLED"],
    RUNNING: ["VERIFYING", "FAILED", "ROLLING_BACK", "COMPLETED"],
    VERIFYING: ["COMPLETED", "COMPLETED_WITH_WARNINGS", "FAILED", "ROLLING_BACK"],
    COMPLETED: [],
    COMPLETED_WITH_WARNINGS: [],
    FAILED: [],
    ROLLING_BACK: ["ROLLED_BACK", "FAILED"],
    ROLLED_BACK: [],
    EXPIRED: [],
    CANCELLED: []
  };

  return allowed[from].includes(to) || from === to;
};

const digestPayload = (value: unknown): string =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

export interface StoredGenerationDashboardSnapshot {
  runId: string;
  [key: string]: unknown;
}

interface StoredJobContext {
  job: FigmaGenerationJob;
  assets: StoredGenerationSessionAssets;
}

interface CreateGenerationJobInput {
  runId: string;
  bridgeOrigin: string;
  baseSnapshot: StoredGenerationDashboardSnapshot;
  reconstructionManifest: ReconstructionManifestArtifact;
  destinationReadiness: DestinationReadinessArtifact;
  options: FigmaDesignGenerationOptions;
}

interface ClaimGenerationJobInput {
  jobId: string;
  pairingCode: string;
  currentFileKey?: string | null;
  currentFileName?: string | null;
  pluginSessionId?: string;
}

export class FigmaGenerationJobService {
  public constructor(
    private readonly store: FigmaGenerationJobStore = getFigmaGenerationJobStore()
  ) {}

  public async createJob(
    input: CreateGenerationJobInput
  ): Promise<{
    clientState: FigmaGenerationClientState;
    pairingCode: string;
  }> {
    const createdAt = new Date();
    const pairingCode = createPairingCode();
    const pairingExpiresAt = new Date(
      createdAt.getTime() + 10 * 60 * 1000
    ).toISOString();
    const expiresAt = new Date(createdAt.getTime() + 60 * 60 * 1000).toISOString();
    const manifestDigest = createManifestDigest(
      JSON.stringify(input.reconstructionManifest)
    );
    const jobId = createStableId(
      "job",
      randomUUID().replaceAll("-", "").slice(0, 16)
    );
    const createdAtIso = createdAt.toISOString();

    const job = FigmaGenerationJobSchema.parse({
      version: "1",
      jobId,
      runId: input.runId,
      createdAt: createdAtIso,
      expiresAt,
      updatedAt: createdAtIso,
      revision: 0,
      status: "PENDING_PAIRING",
      destination: {
        expectedFileKeyReference: input.destinationReadiness.destination.fileKey,
        ...(input.destinationReadiness.destination.fileName
          ? { expectedFileName: input.destinationReadiness.destination.fileName }
          : {}),
        ...(input.destinationReadiness.destination.normalizedUrl
          ? { expectedFileUrl: input.destinationReadiness.destination.normalizedUrl }
          : {})
      },
      manifestReference: {
        runId: input.runId,
        manifestVersion: input.reconstructionManifest.version,
        manifestDigest
      },
      pairing: {
        codeHash: hashPairingCode(pairingCode),
        expiresAt: pairingExpiresAt,
        failedAttempts: 0
      },
      latestSequence: 0,
      progress: createProgress(
        "connected",
        "Waiting for the Wyndrom Bridge plugin to claim this job."
      ),
      progressHistory: [
        createProgress(
          "connected",
          "Waiting for the Wyndrom Bridge plugin to claim this job."
        )
      ],
      diagnostics: []
    });

    const assets: StoredGenerationSessionAssets = {
      schemaVersion: "1",
      storedAt: createdAtIso,
      jobId,
      runId: input.runId,
      bridgeOrigin: input.bridgeOrigin,
      baseSnapshot: input.baseSnapshot,
      reconstructionManifest: input.reconstructionManifest,
      destinationReadiness: input.destinationReadiness,
      options: input.options
    };

    const lock = await this.store.acquireLocks([`run:${input.runId}`]);

    try {
      const activeJobId = await this.store.getActiveJobIdForRun(input.runId);
      if (activeJobId) {
        throw new DomainError({
          code: "VALIDATION_ERROR",
          message: "A generation job is already active for this run."
        });
      }

      await this.store.createJob({ job, assets });
      return {
        pairingCode,
        clientState: this.toClientState(job, assets.bridgeOrigin, pairingCode)
      };
    } finally {
      await lock.release();
    }
  }

  public async getJobContext(jobId: string): Promise<StoredJobContext | undefined> {
    const [job, assets] = await Promise.all([
      this.store.getJob(jobId),
      this.store.getAssets(jobId)
    ]);

    if (!job || !assets) {
      return undefined;
    }

    if (
      job.status === "PENDING_PAIRING" &&
      new Date(job.expiresAt).getTime() < Date.now()
    ) {
      const expired = await this.expireJobIfNeeded(job);
      return {
        job: expired,
        assets
      };
    }

    return { job, assets };
  }

  public async getClientState(
    jobId: string,
    pairingCode?: string
  ): Promise<FigmaGenerationClientState | undefined> {
    const context = await this.getJobContext(jobId);
    if (!context) {
      return undefined;
    }

    return this.toClientState(context.job, context.assets.bridgeOrigin, pairingCode);
  }

  public async getHealth(): Promise<GenerationStorageHealth> {
    return this.store.getHealth();
  }

  public async claimJob(
    input: ClaimGenerationJobInput
  ): Promise<Result<FigmaGenerationExecutionPayload, DomainError>> {
    const lock = await this.store.acquireLocks([
      `job:${input.jobId}`,
      `pairing:${hashPairingCode(input.pairingCode)}`
    ]);

    try {
      const context = await this.getJobContext(input.jobId);

      if (!context) {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_JOB_NOT_FOUND",
            message: "The generation job does not exist."
          })
        );
      }

      if (context.job.status !== "PENDING_PAIRING") {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_JOB_ALREADY_CLAIMED",
            message: "This generation job cannot be claimed.",
            details: { status: context.job.status }
          })
        );
      }

      if (new Date(context.job.pairing.expiresAt).getTime() <= Date.now()) {
        const expired = await this.expireJobIfNeeded(context.job);
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_JOB_EXPIRED",
            message: "The pairing code expired before the job was claimed.",
            details: { status: expired.status }
          })
        );
      }

      if (context.job.pairing.failedAttempts >= MAX_PAIRING_ATTEMPTS) {
        return err(
          new DomainError({
            code: "FIGMA_PLUGIN_PAIRING_RATE_LIMITED",
            message: "The pairing code is no longer valid."
          })
        );
      }

      if (!pairingCodesMatch(context.job.pairing.codeHash, input.pairingCode)) {
        const next = this.bumpJob(context.job, {
          pairing: {
            ...context.job.pairing,
            failedAttempts: context.job.pairing.failedAttempts + 1
          }
        });
        await this.store.saveJob(next);
        return err(
          new DomainError({
            code: "FIGMA_PLUGIN_PAIRING_INVALID",
            message: "The pairing code is invalid."
          })
        );
      }

      if (
        input.currentFileKey &&
        input.currentFileKey !== context.job.destination.expectedFileKeyReference
      ) {
        return err(
          new DomainError({
            code: "FIGMA_PLUGIN_WRONG_DESTINATION_FILE",
            message:
              "The current Figma file does not match the expected destination file.",
            details: {
              mismatch: true
            }
          })
        );
      }

      const pluginSessionId = input.pluginSessionId ?? createPluginSessionId();
      const progress = createProgress(
        "awaiting_confirmation",
        "Plugin connected. Waiting for confirmation inside Figma.",
        {
          sequence: (context.job.latestSequence ?? 0) + 1,
          pluginConnected: true,
          totalOperations: context.assets.reconstructionManifest.operations.length
        }
      );
      const next = this.bumpJob(context.job, {
        status: "CLAIMED",
        pairing: {
          ...context.job.pairing,
          claimedAt: new Date().toISOString(),
          pluginSessionId,
          codeHash: hashPairingCode(createPairingCode())
        },
        latestSequence: progress.sequence,
        progress,
        progressHistory: this.appendProgressHistory(context.job.progressHistory, progress)
      });

      await this.store.saveJob(next);
      await this.store.deletePairingIndex(context.job.pairing.codeHash);

      return ok(this.toExecutionPayload(next, context.assets, pluginSessionId));
    } finally {
      await lock.release();
    }
  }

  public async claimJobByPairingCode(input: {
    pairingCode: string;
    currentFileKey?: string | null;
    currentFileName?: string | null;
    pluginSessionId?: string;
  }): Promise<Result<FigmaGenerationExecutionPayload, DomainError>> {
    const pairingHash = hashPairingCode(input.pairingCode);
    const jobId = await this.store.getJobIdByPairingHash(pairingHash);

    if (!jobId) {
      return err(
        new DomainError({
          code: "FIGMA_PLUGIN_PAIRING_INVALID",
          message: "The pairing code is invalid."
        })
      );
    }

    return this.claimJob({
      jobId,
      pairingCode: input.pairingCode,
      ...(input.currentFileKey ? { currentFileKey: input.currentFileKey } : {}),
      ...(input.currentFileName ? { currentFileName: input.currentFileName } : {}),
      ...(input.pluginSessionId ? { pluginSessionId: input.pluginSessionId } : {})
    });
  }

  public async updateProgress(
    jobId: string,
    pluginSessionId: string,
    progress: FigmaGenerationJobProgress
  ): Promise<Result<FigmaGenerationClientState, DomainError>> {
    const lock = await this.store.acquireLocks([`job:${jobId}`]);

    try {
      const context = await this.getJobContext(jobId);
      if (!context || context.job.pairing.pluginSessionId !== pluginSessionId) {
        return err(
          new DomainError({
            code: "VALIDATION_ERROR",
            message: "The generation job session is invalid."
          })
        );
      }

      if (isTerminalStatus(context.job.status)) {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_INVALID_STATE_TRANSITION",
            message: "Progress cannot be appended after the job is complete."
          })
        );
      }

      if (progress.sequence < context.job.latestSequence) {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_PROGRESS_SEQUENCE_REJECTED",
            message: "Out-of-order progress updates are not accepted."
          })
        );
      }

      if (
        progress.sequence === context.job.latestSequence &&
        context.job.progress &&
        digestPayload(context.job.progress) === digestPayload(progress)
      ) {
        return ok(this.toClientState(context.job, context.assets.bridgeOrigin));
      }

      const nextStatus = nextStatusForProgress(progress.stage);
      if (!canTransition(context.job.status, nextStatus)) {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_INVALID_STATE_TRANSITION",
            message: "The progress update is not valid for the current job state."
          })
        );
      }

      const next = this.bumpJob(context.job, {
        status: nextStatus,
        latestSequence: progress.sequence,
        progress: {
          ...progress,
          pluginConnected: true
        },
        progressHistory: this.appendProgressHistory(context.job.progressHistory, {
          ...progress,
          pluginConnected: true
        })
      });

      await this.store.saveJob(next);
      return ok(this.toClientState(next, context.assets.bridgeOrigin));
    } finally {
      await lock.release();
    }
  }

  public async completeJob(
    jobId: string,
    pluginSessionId: string,
    artifact: FigmaDesignGenerationArtifact
  ): Promise<Result<FigmaGenerationClientState, DomainError>> {
    const lock = await this.store.acquireLocks([`job:${jobId}`]);

    try {
      const context = await this.getJobContext(jobId);
      if (!context || context.job.pairing.pluginSessionId !== pluginSessionId) {
        return err(
          new DomainError({
            code: "VALIDATION_ERROR",
            message: "The generation job session is invalid."
          })
        );
      }

      const parsedArtifact = FigmaDesignGenerationArtifactSchema.parse(artifact);
      const artifactDigest = digestPayload(parsedArtifact);

      if (
        (context.job.status === "COMPLETED" ||
          context.job.status === "COMPLETED_WITH_WARNINGS") &&
        context.job.resultDigest === artifactDigest
      ) {
        return ok(this.toClientState(context.job, context.assets.bridgeOrigin));
      }

      if (isTerminalStatus(context.job.status)) {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_INVALID_STATE_TRANSITION",
            message: "A completed generation result cannot overwrite the current state."
          })
        );
      }

      const nextStatus: FigmaGenerationJobStatus =
        parsedArtifact.status === "COMPLETED_WITH_WARNINGS"
          ? "COMPLETED_WITH_WARNINGS"
          : "COMPLETED";

      if (!canTransition(context.job.status, nextStatus)) {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_INVALID_STATE_TRANSITION",
            message: "The generation result is not valid for the current job state."
          })
        );
      }

      const progress = createProgress(
        "completed",
        "The generated design was verified successfully.",
        {
          sequence: (context.job.latestSequence ?? 0) + 1,
          completedOperations: parsedArtifact.summary.completedOperations,
          totalOperations: parsedArtifact.summary.totalOperations,
          createdNodes: parsedArtifact.summary.createdNodeCount,
          warningCount: parsedArtifact.diagnostics.filter(
            (item) => item.severity === "WARNING"
          ).length,
          errorCount: 0,
          pluginConnected: true
        }
      );

      const next = this.bumpJob(context.job, {
        status: nextStatus,
        latestSequence: progress.sequence,
        progress,
        progressHistory: this.appendProgressHistory(context.job.progressHistory, progress),
        result: parsedArtifact,
        resultDigest: artifactDigest,
        diagnostics: parsedArtifact.diagnostics,
        terminalAt: new Date().toISOString()
      });

      await this.store.saveJob(next);
      await this.store.saveLatestCompletedJobId(context.job.runId, context.job.jobId);
      await this.store.clearActiveJobIdForRun(context.job.runId, context.job.jobId);
      return ok(this.toClientState(next, context.assets.bridgeOrigin));
    } finally {
      await lock.release();
    }
  }

  public async failJob(
    jobId: string,
    pluginSessionId: string,
    diagnostics: FigmaDesignGenerationDiagnostic[],
    rolledBack = false
  ): Promise<Result<FigmaGenerationClientState, DomainError>> {
    const lock = await this.store.acquireLocks([`job:${jobId}`]);

    try {
      const context = await this.getJobContext(jobId);
      if (!context || context.job.pairing.pluginSessionId !== pluginSessionId) {
        return err(
          new DomainError({
            code: "VALIDATION_ERROR",
            message: "The generation job session is invalid."
          })
        );
      }

      const failureDigest = digestPayload({ diagnostics, rolledBack });
      if (
        (context.job.status === "FAILED" || context.job.status === "ROLLED_BACK") &&
        context.job.resultDigest === failureDigest
      ) {
        return ok(this.toClientState(context.job, context.assets.bridgeOrigin));
      }

      if (isTerminalStatus(context.job.status)) {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_INVALID_STATE_TRANSITION",
            message: "The job already reached a terminal state."
          })
        );
      }

      const nextStatus: FigmaGenerationJobStatus = rolledBack
        ? "ROLLED_BACK"
        : "FAILED";
      if (!canTransition(context.job.status, nextStatus)) {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_INVALID_STATE_TRANSITION",
            message: "The failure update is not valid for the current job state."
          })
        );
      }

      const progress = createProgress(
        rolledBack ? "rolled_back" : "failed",
        rolledBack
          ? "Generation failed and the Wyndrom-created section was rolled back."
          : "Generation failed before verification completed.",
        {
          sequence: (context.job.latestSequence ?? 0) + 1,
          pluginConnected: true,
          errorCount: diagnostics.length
        }
      );
      const next = this.bumpJob(context.job, {
        status: nextStatus,
        latestSequence: progress.sequence,
        progress,
        progressHistory: this.appendProgressHistory(context.job.progressHistory, progress),
        diagnostics,
        resultDigest: failureDigest,
        terminalAt: new Date().toISOString()
      });

      await this.store.saveJob(next);
      await this.store.clearActiveJobIdForRun(context.job.runId, context.job.jobId);
      return ok(this.toClientState(next, context.assets.bridgeOrigin));
    } finally {
      await lock.release();
    }
  }

  public async cancelJob(jobId: string): Promise<Result<FigmaGenerationClientState, DomainError>> {
    const lock = await this.store.acquireLocks([`job:${jobId}`]);

    try {
      const context = await this.getJobContext(jobId);
      if (!context) {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_JOB_NOT_FOUND",
            message: "The generation job does not exist."
          })
        );
      }

      if (isTerminalStatus(context.job.status)) {
        return ok(this.toClientState(context.job, context.assets.bridgeOrigin));
      }

      if (!canTransition(context.job.status, "CANCELLED")) {
        return err(
          new DomainError({
            code: "FIGMA_GENERATION_INVALID_STATE_TRANSITION",
            message: "The generation job cannot be cancelled from the current state."
          })
        );
      }

      const progress = createProgress(
        "failed",
        "The generation job was cancelled.",
        {
          sequence: (context.job.latestSequence ?? 0) + 1,
          pluginConnected: Boolean(context.job.pairing.pluginSessionId)
        }
      );
      const next = this.bumpJob(context.job, {
        status: "CANCELLED",
        latestSequence: progress.sequence,
        progress,
        progressHistory: this.appendProgressHistory(context.job.progressHistory, progress),
        terminalAt: new Date().toISOString(),
        diagnostics: [
          ...context.job.diagnostics,
          safeDiagnostic(
            "FIGMA_PLUGIN_CONFIRMATION_CANCELLED",
            "The generation job was cancelled before completion.",
            "ADAPTER",
            {},
            "WARNING",
            true
          )
        ]
      });

      await this.store.saveJob(next);
      await this.store.clearActiveJobIdForRun(context.job.runId, context.job.jobId);
      return ok(this.toClientState(next, context.assets.bridgeOrigin));
    } finally {
      await lock.release();
    }
  }

  private async expireJobIfNeeded(job: FigmaGenerationJob): Promise<FigmaGenerationJob> {
    if (job.status !== "PENDING_PAIRING") {
      return job;
    }

    const next = this.bumpJob(job, {
      status: "EXPIRED",
      terminalAt: new Date().toISOString(),
      diagnostics: [
        ...job.diagnostics,
        safeDiagnostic(
          "FIGMA_GENERATION_JOB_EXPIRED",
          "The pending generation job expired before completion.",
          "ADAPTER"
        )
      ]
    });
    await this.store.saveJob(next);
    await this.store.deletePairingIndex(job.pairing.codeHash);
    await this.store.clearActiveJobIdForRun(job.runId, job.jobId);
    return next;
  }

  private bumpJob(
    job: FigmaGenerationJob,
    overrides: Partial<FigmaGenerationJob>
  ): FigmaGenerationJob {
    return FigmaGenerationJobSchema.parse({
      ...job,
      ...overrides,
      updatedAt: new Date().toISOString(),
      revision: job.revision + 1
    });
  }

  private appendProgressHistory(
    history: FigmaGenerationJobProgress[] | undefined,
    progress: FigmaGenerationJobProgress
  ): FigmaGenerationJobProgress[] {
    const next = [...(history ?? []), progress];
    return next.slice(-50);
  }

  private toClientState(
    job: FigmaGenerationJob,
    bridgeOrigin: string,
    pairingCode?: string
  ): FigmaGenerationClientState {
    return FigmaGenerationClientStateSchema.parse({
      version: "1",
      jobId: job.jobId,
      runId: job.runId,
      revision: job.revision,
      status: job.status,
      createdAt: job.createdAt,
      expiresAt: job.expiresAt,
      updatedAt: job.updatedAt,
      ...(job.destination.expectedFileName
        ? { destinationFileName: job.destination.expectedFileName }
        : {}),
      ...(job.destination.expectedFileUrl
        ? { destinationFileUrl: job.destination.expectedFileUrl }
        : {}),
      bridgeOrigin,
      ...(pairingCode ? { pairingCode } : {}),
      pairingExpiresAt: job.pairing.expiresAt,
      connectedToPlugin: Boolean(job.pairing.pluginSessionId),
      ...(job.progress ? { progress: job.progress } : {}),
      ...(job.result ? { result: job.result } : {}),
      diagnostics: job.diagnostics
    });
  }

  private toExecutionPayload(
    job: FigmaGenerationJob,
    assets: StoredGenerationSessionAssets,
    pluginSessionId: string
  ): FigmaGenerationExecutionPayload {
    if (
      job.manifestReference.manifestDigest !==
      createManifestDigest(JSON.stringify(assets.reconstructionManifest))
    ) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        message: "The persisted manifest digest does not match the claimed job."
      });
    }

    return FigmaGenerationExecutionPayloadSchema.parse({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      jobId: job.jobId,
      runId: job.runId,
      pluginSessionId,
      destination: {
        fileKey: assets.destinationReadiness.destination.fileKey,
        ...(assets.destinationReadiness.destination.fileName
          ? { fileName: assets.destinationReadiness.destination.fileName }
          : {}),
        ...(job.destination.expectedFileUrl
          ? { fileUrl: job.destination.expectedFileUrl }
          : {}),
        proposedPageName:
          assets.reconstructionManifest.destinationPlan.proposedPageName,
        proposedSectionName:
          assets.reconstructionManifest.destinationPlan.proposedSectionName,
        proposedRootFrameName:
          assets.reconstructionManifest.destinationPlan.proposedRootFrameName
      },
      options: assets.options,
      manifestDigest: job.manifestReference.manifestDigest,
      reconstructionManifest: assets.reconstructionManifest,
      destinationReadiness: assets.destinationReadiness,
      confirmationSummary: {
        linkedInstancesPlanned:
          assets.reconstructionManifest.summary.linkedComponentInstances,
        primitiveNodesPlanned:
          assets.reconstructionManifest.summary.primitiveNodes,
        placeholdersPlanned:
          assets.reconstructionManifest.summary.unresolvedPlaceholders,
        warnings: assets.reconstructionManifest.destinationPlan.warnings.slice(0, 5),
        blockers:
          assets.reconstructionManifest.destinationPlan.blockingReasons.slice(0, 5)
      }
    });
  }
}

const globalState = globalThis as typeof globalThis & {
  __wyndromFigmaGenerationJobService?: FigmaGenerationJobService;
  __wyndromFigmaGenerationJobServiceKey?: string;
};

const createEnvironmentServiceKey = (
  env: Record<string, string | undefined>
): string =>
  [
    env.NODE_ENV,
    env.VERCEL_ENV,
    env.FIGMA_GENERATION_JOB_STORE,
    env.FIGMA_GENERATION_REDIS_URL ? "redis-url" : "",
    env.FIGMA_GENERATION_REDIS_TOKEN ? "redis-token" : "",
    env.FIGMA_GENERATION_ALLOW_LOCAL_MEMORY_FALLBACK
  ].join("|");

export const getFigmaGenerationJobService = (
  env: Record<string, string | undefined> = process.env
): FigmaGenerationJobService => {
  const key = createEnvironmentServiceKey(env);

  if (
    !globalState.__wyndromFigmaGenerationJobService ||
    globalState.__wyndromFigmaGenerationJobServiceKey !== key
  ) {
    globalState.__wyndromFigmaGenerationJobService = new FigmaGenerationJobService(
      getFigmaGenerationJobStore(env)
    );
    globalState.__wyndromFigmaGenerationJobServiceKey = key;
  }

  return globalState.__wyndromFigmaGenerationJobService;
};
