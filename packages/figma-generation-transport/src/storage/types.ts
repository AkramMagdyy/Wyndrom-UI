import type {
  FigmaGenerationJob,
  GenerationStorageEnvironment,
  GenerationStorageHealth,
  StoredGenerationSessionAssets
} from "../protocol.js";

export interface GenerationJobStoreLock {
  release(): Promise<void>;
}

export interface CreateGenerationJobStoreRecordInput {
  job: FigmaGenerationJob;
  assets: StoredGenerationSessionAssets;
}

export interface FigmaGenerationJobStore {
  createJob(input: CreateGenerationJobStoreRecordInput): Promise<void>;
  getJob(jobId: string): Promise<FigmaGenerationJob | null>;
  getAssets(jobId: string): Promise<StoredGenerationSessionAssets | null>;
  getJobIdByPairingHash(pairingHash: string): Promise<string | null>;
  getActiveJobIdForRun(runId: string): Promise<string | null>;
  getLatestCompletedJobIdForRun(runId: string): Promise<string | null>;
  saveJob(job: FigmaGenerationJob): Promise<void>;
  saveLatestCompletedJobId(runId: string, jobId: string): Promise<void>;
  clearActiveJobIdForRun(runId: string, jobId: string): Promise<void>;
  deletePairingIndex(pairingHash: string): Promise<void>;
  acquireLocks(keys: string[]): Promise<GenerationJobStoreLock>;
  expireJobs(now: Date, limit?: number): Promise<number>;
  deleteExpiredJobs(before: Date, limit?: number): Promise<number>;
  getHealth(): Promise<GenerationStorageHealth>;
}

export interface GenerationJobStoreConfiguration {
  provider: "memory" | "redis";
  pairingTtlSeconds: number;
  jobTtlSeconds: number;
  allowLocalMemoryFallback: boolean;
  environment: GenerationStorageEnvironment;
  redisUrl?: string;
  redisToken?: string;
}
