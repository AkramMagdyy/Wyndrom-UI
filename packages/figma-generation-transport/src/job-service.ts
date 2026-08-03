import { randomUUID } from "node:crypto";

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
  type ReconstructionManifestArtifact,
  type Result
} from "@wyndrom/shared-types";
import {
  FigmaGenerationClientStateSchema,
  FigmaGenerationExecutionPayloadSchema,
  FigmaGenerationJobSchema,
  type FigmaGenerationClientState,
  type FigmaGenerationExecutionPayload,
  type FigmaGenerationJob,
  type FigmaGenerationJobProgress,
  type FigmaGenerationJobStatus
} from "./protocol.js";
import {
  createManifestDigest,
  createPairingCode,
  createPluginSessionId,
  hashPairingCode,
  pairingCodesMatch
} from "./security.js";

const JOB_TTL_MS = 10 * 60 * 1000;
const MAX_PAIRING_ATTEMPTS = 5;

export interface StoredGenerationDashboardSnapshot {
  runId: string;
}

interface StoredJobContext {
  job: FigmaGenerationJob;
  baseSnapshot: StoredGenerationDashboardSnapshot;
  reconstructionManifest: ReconstructionManifestArtifact;
  destinationReadiness: DestinationReadinessArtifact;
  options: FigmaDesignGenerationOptions;
  bridgeOrigin: string;
}

interface CreateGenerationJobInput {
  runId: string;
  bridgeOrigin: string;
  baseSnapshot: StoredGenerationDashboardSnapshot;
  reconstructionManifest: ReconstructionManifestArtifact;
  destinationReadiness: DestinationReadinessArtifact;
  destinationFileUrl?: string;
  options: FigmaDesignGenerationOptions;
}

interface ClaimGenerationJobInput {
  jobId: string;
  pairingCode: string;
  currentFileKey?: string | null;
  currentFileName?: string | null;
  pluginSessionId?: string;
}

const safeDiagnostic = (
  code: string,
  message: string,
  stage: FigmaDesignGenerationDiagnostic["stage"],
  safeContext: Record<string, string | number | boolean> = {}
): FigmaDesignGenerationDiagnostic => ({
  code,
  severity: "ERROR",
  stage,
  message,
  retryable: false,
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

export class InMemoryFigmaGenerationJobService {
  private readonly jobs = new Map<string, StoredJobContext>();

  public createJob(input: CreateGenerationJobInput): {
    clientState: FigmaGenerationClientState;
    pairingCode: string;
  } {
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + JOB_TTL_MS);
    const pairingCode = createPairingCode();
    const manifestDigest = createManifestDigest(
      JSON.stringify(input.reconstructionManifest)
    );
    const jobId = createStableId(
      "job",
      randomUUID().replaceAll("-", "").slice(0, 16)
    );

    const job = FigmaGenerationJobSchema.parse({
      version: "1",
      jobId,
      runId: input.runId,
      createdAt: createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      status: "PENDING_PAIRING",
      destination: {
        expectedFileKeyReference: input.destinationReadiness.destination.fileKey,
        ...(input.destinationReadiness.destination.fileName
          ? { expectedFileName: input.destinationReadiness.destination.fileName }
          : {}),
        ...(input.destinationFileUrl
          ? { expectedFileUrl: input.destinationFileUrl }
          : {})
      },
      manifestReference: {
        runId: input.runId,
        manifestVersion: input.reconstructionManifest.version,
        manifestDigest
      },
      pairing: {
        codeHash: hashPairingCode(pairingCode),
        expiresAt: expiresAt.toISOString(),
        failedAttempts: 0
      },
      progress: createProgress(
        "connected",
        "Waiting for the Wyndrom Bridge plugin to claim this job."
      ),
      diagnostics: []
    });

    this.jobs.set(jobId, {
      job,
      baseSnapshot: input.baseSnapshot,
      reconstructionManifest: input.reconstructionManifest,
      destinationReadiness: input.destinationReadiness,
      options: input.options,
      bridgeOrigin: input.bridgeOrigin
    });

    return {
      pairingCode,
      clientState: this.toClientState(jobId, pairingCode)
    };
  }

  public getJobContext(jobId: string): StoredJobContext | undefined {
    const context = this.jobs.get(jobId);

    if (!context) {
      return undefined;
    }

    if (
      !isTerminalStatus(context.job.status) &&
      new Date(context.job.expiresAt).getTime() < Date.now()
    ) {
      context.job = {
        ...context.job,
        status: "EXPIRED",
        diagnostics: [
          ...context.job.diagnostics,
          safeDiagnostic(
            "FIGMA_GENERATION_JOB_EXPIRED",
            "The pending generation job expired before completion.",
            "ADAPTER"
          )
        ]
      };
      this.jobs.set(jobId, context);
    }

    return context;
  }

  public getClientState(
    jobId: string,
    pairingCode?: string
  ): FigmaGenerationClientState | undefined {
    if (!this.getJobContext(jobId)) {
      return undefined;
    }

    return this.toClientState(jobId, pairingCode);
  }

  public claimJob(
    input: ClaimGenerationJobInput
  ): Result<FigmaGenerationExecutionPayload, DomainError> {
    const context = this.getJobContext(input.jobId);

    if (!context) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "The generation job does not exist."
        })
      );
    }

    if (context.job.status !== "PENDING_PAIRING") {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "This generation job cannot be claimed.",
          details: { status: context.job.status }
        })
      );
    }

    if (context.job.pairing.failedAttempts >= MAX_PAIRING_ATTEMPTS) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "The pairing code is no longer valid."
        })
      );
    }

    if (!pairingCodesMatch(context.job.pairing.codeHash, input.pairingCode)) {
      context.job = {
        ...context.job,
        pairing: {
          ...context.job.pairing,
          failedAttempts: context.job.pairing.failedAttempts + 1
        }
      };
      this.jobs.set(input.jobId, context);
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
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

    context.job = {
      ...context.job,
      status: "AWAITING_CONFIRMATION",
      pairing: {
        ...context.job.pairing,
        claimedAt: new Date().toISOString(),
        pluginSessionId,
        codeHash: hashPairingCode(createPairingCode())
      },
      progress: createProgress(
        "awaiting_confirmation",
        "Plugin connected. Waiting for confirmation inside Figma.",
        {
          sequence: (context.job.progress?.sequence ?? 0) + 1,
          pluginConnected: true,
          totalOperations: context.reconstructionManifest.operations.length
        }
      )
    };
    this.jobs.set(input.jobId, context);

    return ok(
      FigmaGenerationExecutionPayloadSchema.parse({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        jobId: context.job.jobId,
        runId: context.job.runId,
        pluginSessionId,
        destination: {
          fileKey: context.destinationReadiness.destination.fileKey,
          ...(context.destinationReadiness.destination.fileName
            ? { fileName: context.destinationReadiness.destination.fileName }
            : {}),
          ...(context.job.destination.expectedFileUrl
            ? { fileUrl: context.job.destination.expectedFileUrl }
            : {}),
          proposedPageName:
            context.reconstructionManifest.destinationPlan.proposedPageName,
          proposedSectionName:
            context.reconstructionManifest.destinationPlan.proposedSectionName,
          proposedRootFrameName:
            context.reconstructionManifest.destinationPlan.proposedRootFrameName
        },
        options: context.options,
        manifestDigest: context.job.manifestReference.manifestDigest,
        reconstructionManifest: context.reconstructionManifest,
        destinationReadiness: context.destinationReadiness,
        confirmationSummary: {
          linkedInstancesPlanned:
            context.reconstructionManifest.summary.linkedComponentInstances,
          primitiveNodesPlanned:
            context.reconstructionManifest.summary.primitiveNodes,
          placeholdersPlanned:
            context.reconstructionManifest.summary.unresolvedPlaceholders,
          warnings: context.reconstructionManifest.destinationPlan.warnings.slice(0, 5),
          blockers:
            context.reconstructionManifest.destinationPlan.blockingReasons.slice(0, 5)
        }
      })
    );
  }

  public claimJobByPairingCode(input: {
    pairingCode: string;
    currentFileKey?: string | null;
    currentFileName?: string | null;
    pluginSessionId?: string;
  }): Result<FigmaGenerationExecutionPayload, DomainError> {
    for (const context of this.jobs.values()) {
      if (
        context.job.status === "PENDING_PAIRING" &&
        pairingCodesMatch(context.job.pairing.codeHash, input.pairingCode)
      ) {
        return this.claimJob({
          jobId: context.job.jobId,
          pairingCode: input.pairingCode,
          ...(input.currentFileKey ? { currentFileKey: input.currentFileKey } : {}),
          ...(input.currentFileName ? { currentFileName: input.currentFileName } : {}),
          ...(input.pluginSessionId ? { pluginSessionId: input.pluginSessionId } : {})
        });
      }
    }

    return err(
      new DomainError({
        code: "VALIDATION_ERROR",
        message: "The pairing code is invalid."
      })
    );
  }

  public markRunning(
    jobId: string,
    pluginSessionId: string
  ): Result<FigmaGenerationClientState, DomainError> {
    const context = this.getJobContext(jobId);

    if (!context || context.job.pairing.pluginSessionId !== pluginSessionId) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "The generation job session is invalid."
        })
      );
    }

    context.job = {
      ...context.job,
      status: "RUNNING",
      progress: createProgress("preparing_page", "Preparing the destination page.", {
        sequence: (context.job.progress?.sequence ?? 0) + 1,
        pluginConnected: true,
        totalOperations: context.reconstructionManifest.operations.length
      })
    };
    this.jobs.set(jobId, context);

    return ok(this.toClientState(jobId));
  }

  public updateProgress(
    jobId: string,
    pluginSessionId: string,
    progress: FigmaGenerationJobProgress
  ): Result<FigmaGenerationClientState, DomainError> {
    const context = this.getJobContext(jobId);

    if (!context || context.job.pairing.pluginSessionId !== pluginSessionId) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "The generation job session is invalid."
        })
      );
    }

    if ((context.job.progress?.sequence ?? -1) >= progress.sequence) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "Out-of-order progress updates are not accepted."
        })
      );
    }

    const nextStatus: FigmaGenerationJobStatus =
      progress.stage === "verifying_nodes" ||
      progress.stage === "verifying_linked_instances"
        ? "VERIFYING"
        : progress.stage === "rolling_back"
          ? "ROLLING_BACK"
          : progress.stage === "rolled_back"
            ? "ROLLED_BACK"
            : progress.stage === "failed"
              ? "FAILED"
              : progress.stage === "completed"
                ? context.job.status
                : "RUNNING";

    context.job = {
      ...context.job,
      status: nextStatus,
      progress: {
        ...progress,
        pluginConnected: true
      }
    };
    this.jobs.set(jobId, context);

    return ok(this.toClientState(jobId));
  }

  public completeJob(
    jobId: string,
    pluginSessionId: string,
    artifact: FigmaDesignGenerationArtifact
  ): Result<FigmaGenerationClientState, DomainError> {
    const context = this.getJobContext(jobId);

    if (!context || context.job.pairing.pluginSessionId !== pluginSessionId) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "The generation job session is invalid."
        })
      );
    }

    const parsedArtifact = FigmaDesignGenerationArtifactSchema.parse(artifact);

    context.job = {
      ...context.job,
      status:
        parsedArtifact.status === "COMPLETED_WITH_WARNINGS"
          ? "COMPLETED_WITH_WARNINGS"
          : "COMPLETED",
      progress: createProgress(
        "completed",
        "The generated design was verified successfully.",
        {
          sequence: (context.job.progress?.sequence ?? 0) + 1,
          completedOperations: parsedArtifact.summary.completedOperations,
          totalOperations: parsedArtifact.summary.totalOperations,
          createdNodes: parsedArtifact.summary.createdNodeCount,
          warningCount: parsedArtifact.diagnostics.filter(
            (item) => item.severity === "WARNING"
          ).length,
          errorCount: 0,
          pluginConnected: true
        }
      ),
      result: parsedArtifact,
      diagnostics: parsedArtifact.diagnostics
    };
    this.jobs.set(jobId, context);

    return ok(this.toClientState(jobId));
  }

  public failJob(
    jobId: string,
    pluginSessionId: string,
    diagnostics: FigmaDesignGenerationDiagnostic[],
    rolledBack = false
  ): Result<FigmaGenerationClientState, DomainError> {
    const context = this.getJobContext(jobId);

    if (!context || context.job.pairing.pluginSessionId !== pluginSessionId) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "The generation job session is invalid."
        })
      );
    }

    context.job = {
      ...context.job,
      status: rolledBack ? "ROLLED_BACK" : "FAILED",
      progress: createProgress(
        rolledBack ? "rolled_back" : "failed",
        rolledBack
          ? "Generation failed and the Wyndrom-created section was rolled back."
          : "Generation failed before verification completed.",
        {
          sequence: (context.job.progress?.sequence ?? 0) + 1,
          pluginConnected: true,
          errorCount: diagnostics.length
        }
      ),
      diagnostics
    };
    this.jobs.set(jobId, context);

    return ok(this.toClientState(jobId));
  }

  public cancelJob(jobId: string): Result<FigmaGenerationClientState, DomainError> {
    const context = this.getJobContext(jobId);

    if (!context) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "The generation job does not exist."
        })
      );
    }

    context.job = {
      ...context.job,
      status: "CANCELLED",
      progress: createProgress("failed", "The generation job was cancelled.", {
        sequence: (context.job.progress?.sequence ?? 0) + 1,
        pluginConnected: Boolean(context.job.pairing.pluginSessionId)
      })
    };
    this.jobs.set(jobId, context);

    return ok(this.toClientState(jobId));
  }

  private toClientState(
    jobId: string,
    pairingCode?: string
  ): FigmaGenerationClientState {
    const context = this.jobs.get(jobId);

    if (!context) {
      throw new Error(`Unknown generation job: ${jobId}`);
    }

    return FigmaGenerationClientStateSchema.parse({
      version: "1",
      jobId: context.job.jobId,
      runId: context.job.runId,
      status: context.job.status,
      createdAt: context.job.createdAt,
      expiresAt: context.job.expiresAt,
      ...(context.job.destination.expectedFileName
        ? { destinationFileName: context.job.destination.expectedFileName }
        : {}),
      ...(context.job.destination.expectedFileUrl
        ? { destinationFileUrl: context.job.destination.expectedFileUrl }
        : {}),
      bridgeOrigin: context.bridgeOrigin,
      ...(pairingCode ? { pairingCode } : {}),
      pairingExpiresAt: context.job.pairing.expiresAt,
      connectedToPlugin: Boolean(context.job.pairing.pluginSessionId),
      ...(context.job.progress ? { progress: context.job.progress } : {}),
      ...(context.job.result ? { result: context.job.result } : {}),
      diagnostics: context.job.diagnostics
    });
  }
}

const globalState = globalThis as typeof globalThis & {
  __wyndromFigmaGenerationJobService?: InMemoryFigmaGenerationJobService;
};

export const getFigmaGenerationJobService =
  (): InMemoryFigmaGenerationJobService => {
    globalState.__wyndromFigmaGenerationJobService ??=
      new InMemoryFigmaGenerationJobService();

    return globalState.__wyndromFigmaGenerationJobService;
  };
