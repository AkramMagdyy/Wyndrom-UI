import {
  GenerationStorageHealthSchema,
  type FigmaGenerationJob,
  type GenerationStorageHealth,
  type StoredGenerationSessionAssets
} from "../protocol.js";
import type {
  CreateGenerationJobStoreRecordInput,
  FigmaGenerationJobStore,
  GenerationJobStoreLock,
  GenerationJobStoreConfiguration
} from "./types.js";

const DEFAULT_LIMIT = 100;

class MemoryLock implements GenerationJobStoreLock {
  public constructor(
    private readonly releaseAll: () => void
  ) {}

  public async release(): Promise<void> {
    this.releaseAll();
  }
}

export class InMemoryFigmaGenerationJobStore implements FigmaGenerationJobStore {
  private readonly jobs = new Map<string, FigmaGenerationJob>();

  private readonly assets = new Map<string, StoredGenerationSessionAssets>();

  private readonly pairingIndex = new Map<string, string>();

  private readonly activeJobsByRun = new Map<string, string>();

  private readonly latestCompletedByRun = new Map<string, string>();

  private readonly heldLocks = new Set<string>();

  public constructor(private readonly configuration: GenerationJobStoreConfiguration) {}

  public async createJob(
    input: CreateGenerationJobStoreRecordInput
  ): Promise<void> {
    if (this.jobs.has(input.job.jobId)) {
      throw new Error("FIGMA_GENERATION_JOB_ALREADY_EXISTS");
    }

    const activeJobId = this.activeJobsByRun.get(input.job.runId);
    if (activeJobId && activeJobId !== input.job.jobId) {
      throw new Error("FIGMA_GENERATION_STORAGE_CONFLICT");
    }

    this.jobs.set(input.job.jobId, input.job);
    this.assets.set(input.job.jobId, input.assets);
    this.pairingIndex.set(input.job.pairing.codeHash, input.job.jobId);
    this.activeJobsByRun.set(input.job.runId, input.job.jobId);
  }

  public async getJob(jobId: string): Promise<FigmaGenerationJob | null> {
    return this.jobs.get(jobId) ?? null;
  }

  public async getAssets(
    jobId: string
  ): Promise<StoredGenerationSessionAssets | null> {
    return this.assets.get(jobId) ?? null;
  }

  public async getJobIdByPairingHash(
    pairingHash: string
  ): Promise<string | null> {
    return this.pairingIndex.get(pairingHash) ?? null;
  }

  public async getActiveJobIdForRun(runId: string): Promise<string | null> {
    return this.activeJobsByRun.get(runId) ?? null;
  }

  public async getLatestCompletedJobIdForRun(
    runId: string
  ): Promise<string | null> {
    return this.latestCompletedByRun.get(runId) ?? null;
  }

  public async saveJob(job: FigmaGenerationJob): Promise<void> {
    this.jobs.set(job.jobId, job);
  }

  public async saveLatestCompletedJobId(
    runId: string,
    jobId: string
  ): Promise<void> {
    this.latestCompletedByRun.set(runId, jobId);
  }

  public async clearActiveJobIdForRun(
    runId: string,
    jobId: string
  ): Promise<void> {
    if (this.activeJobsByRun.get(runId) === jobId) {
      this.activeJobsByRun.delete(runId);
    }
  }

  public async deletePairingIndex(pairingHash: string): Promise<void> {
    this.pairingIndex.delete(pairingHash);
  }

  public async acquireLocks(keys: string[]): Promise<GenerationJobStoreLock> {
    const sortedKeys = [...new Set(keys)].sort();

    while (sortedKeys.some((key) => this.heldLocks.has(key))) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }

    sortedKeys.forEach((key) => this.heldLocks.add(key));

    return new MemoryLock(() => {
      sortedKeys.forEach((key) => this.heldLocks.delete(key));
    });
  }

  public async expireJobs(now: Date, limit = DEFAULT_LIMIT): Promise<number> {
    let expiredCount = 0;
    for (const job of this.jobs.values()) {
      if (expiredCount >= limit) {
        break;
      }

      if (
        job.status === "PENDING_PAIRING" &&
        new Date(job.expiresAt).getTime() <= now.getTime()
      ) {
        const next: FigmaGenerationJob = {
          ...job,
          status: "EXPIRED",
          updatedAt: now.toISOString(),
          terminalAt: now.toISOString(),
          revision: job.revision + 1
        };
        this.jobs.set(job.jobId, next);
        this.activeJobsByRun.delete(job.runId);
        this.pairingIndex.delete(job.pairing.codeHash);
        expiredCount += 1;
      }
    }

    return expiredCount;
  }

  public async deleteExpiredJobs(
    before: Date,
    limit = DEFAULT_LIMIT
  ): Promise<number> {
    let deletedCount = 0;
    for (const job of this.jobs.values()) {
      if (deletedCount >= limit) {
        break;
      }

      if (
        job.status === "EXPIRED" &&
        new Date(job.updatedAt).getTime() <= before.getTime()
      ) {
        this.jobs.delete(job.jobId);
        this.assets.delete(job.jobId);
        this.pairingIndex.delete(job.pairing.codeHash);
        this.activeJobsByRun.delete(job.runId);
        deletedCount += 1;
      }
    }

    return deletedCount;
  }

  public async getHealth(): Promise<GenerationStorageHealth> {
    return GenerationStorageHealthSchema.parse({
      configured: true,
      durable: false,
      provider: "MEMORY",
      writable: true,
      readable: true,
      environment: this.configuration.environment,
      diagnostics:
        this.configuration.environment === "LOCAL"
          ? [
              {
                code: "FIGMA_GENERATION_JOB_STORAGE_UNAVAILABLE",
                severity: "WARNING",
                stage: "ADAPTER",
                message:
                  "Local memory storage is active. Generation jobs disappear when the server restarts.",
                retryable: true
              }
            ]
          : []
    });
  }
}

const globalState = globalThis as typeof globalThis & {
  __wyndromMemoryGenerationStore?: InMemoryFigmaGenerationJobStore;
};

export const getInMemoryFigmaGenerationJobStore = (
  configuration: GenerationJobStoreConfiguration
): InMemoryFigmaGenerationJobStore => {
  globalState.__wyndromMemoryGenerationStore ??=
    new InMemoryFigmaGenerationJobStore(configuration);

  return globalState.__wyndromMemoryGenerationStore;
};
