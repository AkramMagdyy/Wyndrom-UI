import { randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";

import {
  GenerationStorageHealthSchema,
  type FigmaGenerationJob,
  type GenerationStorageHealth,
  type StoredGenerationSessionAssets
} from "../protocol.js";
import {
  deserializeGenerationJob,
  deserializeGenerationSessionAssets,
  serializeGenerationJob,
  serializeGenerationSessionAssets
} from "./serialization.js";
import type {
  CreateGenerationJobStoreRecordInput,
  FigmaGenerationJobStore,
  GenerationJobStoreLock,
  GenerationJobStoreConfiguration
} from "./types.js";

const KEY_PREFIX = "wyndrom:figma";
const DEFAULT_LOCK_TTL_MS = 5000;
const DEFAULT_LIMIT = 100;

const jobKey = (jobId: string): string => `${KEY_PREFIX}-job:${jobId}`;
const assetsKey = (jobId: string): string => `${KEY_PREFIX}-job-assets:${jobId}`;
const pairingKey = (pairingHash: string): string =>
  `${KEY_PREFIX}-pairing:${pairingHash}`;
const activeRunKey = (runId: string): string => `${KEY_PREFIX}-run:${runId}:active-job`;
const latestCompletedRunKey = (runId: string): string =>
  `${KEY_PREFIX}-run:${runId}:latest-completed`;
const expiryKey = (): string => `${KEY_PREFIX}-job-expiry`;
const lockKey = (key: string): string => `${KEY_PREFIX}-lock:${key}`;

class RedisLock implements GenerationJobStoreLock {
  public constructor(
    private readonly redis: Redis,
    private readonly keys: string[],
    private readonly token: string
  ) {}

  public async release(): Promise<void> {
    await Promise.all(
      this.keys.map(async (key) => {
        const current = await this.redis.get<string>(lockKey(key));
        if (current === this.token) {
          await this.redis.del(lockKey(key));
        }
      })
    );
  }
}

export class RedisFigmaGenerationJobStore implements FigmaGenerationJobStore {
  private readonly redis: Redis;

  public constructor(private readonly configuration: GenerationJobStoreConfiguration) {
    this.redis = new Redis({
      url: configuration.redisUrl!,
      token: configuration.redisToken!
    });
  }

  public async createJob(
    input: CreateGenerationJobStoreRecordInput
  ): Promise<void> {
    const ttlSeconds = this.getTtlSeconds(input.job.expiresAt);
    const activeKey = activeRunKey(input.job.runId);
    const existingJob = await this.redis.get<string>(jobKey(input.job.jobId));
    if (existingJob) {
      throw new Error("FIGMA_GENERATION_JOB_ALREADY_EXISTS");
    }

    const activeJobId = await this.redis.get<string>(activeKey);
    if (activeJobId && activeJobId !== input.job.jobId) {
      throw new Error("FIGMA_GENERATION_STORAGE_CONFLICT");
    }

    try {
      await this.redis.set(jobKey(input.job.jobId), serializeGenerationJob(input.job), {
        ex: ttlSeconds,
        nx: true
      });
      await this.redis.set(
        assetsKey(input.job.jobId),
        serializeGenerationSessionAssets(input.assets),
        { ex: ttlSeconds }
      );
      await this.redis.set(pairingKey(input.job.pairing.codeHash), input.job.jobId, {
        ex: this.getTtlSeconds(input.job.pairing.expiresAt)
      });
      await this.redis.set(activeKey, input.job.jobId, { ex: ttlSeconds });
      await this.redis.zadd(expiryKey(), {
        score: new Date(input.job.expiresAt).getTime(),
        member: input.job.jobId
      });
    } catch (error) {
      await Promise.allSettled([
        this.redis.del(jobKey(input.job.jobId)),
        this.redis.del(assetsKey(input.job.jobId)),
        this.redis.del(pairingKey(input.job.pairing.codeHash)),
        this.redis.del(activeKey),
        this.redis.zrem(expiryKey(), input.job.jobId)
      ]);
      throw error;
    }
  }

  public async getJob(jobId: string): Promise<FigmaGenerationJob | null> {
    const payload = await this.redis.get<string>(jobKey(jobId));
    return payload ? deserializeGenerationJob(payload) : null;
  }

  public async getAssets(
    jobId: string
  ): Promise<StoredGenerationSessionAssets | null> {
    const payload = await this.redis.get<string>(assetsKey(jobId));
    return payload ? deserializeGenerationSessionAssets(payload) : null;
  }

  public async getJobIdByPairingHash(
    pairingHash: string
  ): Promise<string | null> {
    return (await this.redis.get<string>(pairingKey(pairingHash))) ?? null;
  }

  public async getActiveJobIdForRun(runId: string): Promise<string | null> {
    return (await this.redis.get<string>(activeRunKey(runId))) ?? null;
  }

  public async getLatestCompletedJobIdForRun(
    runId: string
  ): Promise<string | null> {
    return (await this.redis.get<string>(latestCompletedRunKey(runId))) ?? null;
  }

  public async saveJob(job: FigmaGenerationJob): Promise<void> {
    await this.redis.set(jobKey(job.jobId), serializeGenerationJob(job), {
      ex: this.getTtlSeconds(job.expiresAt)
    });
    await this.redis.zadd(expiryKey(), {
      score: new Date(job.expiresAt).getTime(),
      member: job.jobId
    });
  }

  public async saveLatestCompletedJobId(
    runId: string,
    jobId: string
  ): Promise<void> {
    await this.redis.set(latestCompletedRunKey(runId), jobId, {
      ex: this.configuration.jobTtlSeconds
    });
  }

  public async clearActiveJobIdForRun(
    runId: string,
    jobId: string
  ): Promise<void> {
    const activeKey = activeRunKey(runId);
    const activeJobId = await this.redis.get<string>(activeKey);
    if (activeJobId === jobId) {
      await this.redis.del(activeKey);
    }
  }

  public async deletePairingIndex(pairingHash: string): Promise<void> {
    await this.redis.del(pairingKey(pairingHash));
  }

  public async acquireLocks(keys: string[]): Promise<GenerationJobStoreLock> {
    const token = randomUUID();
    const sortedKeys = [...new Set(keys)].sort();
    const acquired: string[] = [];

    try {
      for (const key of sortedKeys) {
        let locked = false;

        for (let attempt = 0; attempt < 40; attempt += 1) {
          const response = await this.redis.set(lockKey(key), token, {
            nx: true,
            px: DEFAULT_LOCK_TTL_MS
          });
          if (response === "OK") {
            locked = true;
            acquired.push(key);
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 25));
        }

        if (!locked) {
          throw new Error("FIGMA_GENERATION_STORAGE_CONFLICT");
        }
      }

      return new RedisLock(this.redis, acquired, token);
    } catch (error) {
      await new RedisLock(this.redis, acquired, token).release();
      throw error;
    }
  }

  public async expireJobs(now: Date, limit = DEFAULT_LIMIT): Promise<number> {
    const jobIds = await this.redis.zrange<string[]>(
      expiryKey(),
      0,
      now.getTime(),
      {
        byScore: true,
        offset: 0,
        count: limit
      }
    );

    let expired = 0;
    for (const jobId of jobIds) {
      const job = await this.getJob(jobId);
      if (!job || job.status !== "PENDING_PAIRING") {
        continue;
      }

      const next: FigmaGenerationJob = {
        ...job,
        status: "EXPIRED",
        updatedAt: now.toISOString(),
        terminalAt: now.toISOString(),
        revision: job.revision + 1
      };
      await this.saveJob(next);
      await this.deletePairingIndex(job.pairing.codeHash);
      await this.clearActiveJobIdForRun(job.runId, job.jobId);
      expired += 1;
    }

    return expired;
  }

  public async deleteExpiredJobs(
    before: Date,
    limit = DEFAULT_LIMIT
  ): Promise<number> {
    const jobIds = await this.redis.zrange<string[]>(
      expiryKey(),
      0,
      before.getTime(),
      {
        byScore: true,
        offset: 0,
        count: limit
      }
    );

    let deleted = 0;
    for (const jobId of jobIds) {
      const job = await this.getJob(jobId);
      if (!job || job.status !== "EXPIRED") {
        continue;
      }

      await Promise.all([
        this.redis.del(jobKey(jobId)),
        this.redis.del(assetsKey(jobId)),
        this.redis.del(pairingKey(job.pairing.codeHash)),
        this.redis.zrem(expiryKey(), jobId)
      ]);
      deleted += 1;
    }

    return deleted;
  }

  public async getHealth(): Promise<GenerationStorageHealth> {
    const probeKey = `${KEY_PREFIX}-health:${randomUUID()}`;

    try {
      await this.redis.set(probeKey, "ok", { ex: 30 });
      const readValue = await this.redis.get<string>(probeKey);
      await this.redis.del(probeKey);

      return GenerationStorageHealthSchema.parse({
        configured: true,
        durable: true,
        provider: "REDIS",
        writable: true,
        readable: readValue === "ok",
        environment: this.configuration.environment,
        diagnostics: [
          {
            code: "FIGMA_GENERATION_STORAGE_READY",
            severity: "INFO",
            stage: "ADAPTER",
            message: "Durable generation storage is connected.",
            retryable: false
          }
        ]
      });
    } catch {
      return GenerationStorageHealthSchema.parse({
        configured: true,
        durable: true,
        provider: "REDIS",
        writable: false,
        readable: false,
        environment: this.configuration.environment,
        diagnostics: [
          {
            code: "FIGMA_GENERATION_STORAGE_CONNECTION_FAILED",
            severity: "ERROR",
            stage: "ADAPTER",
            message: "Durable generation storage could not be reached.",
            retryable: true
          }
        ]
      });
    }
  }

  private getTtlSeconds(isoTimestamp: string): number {
    return Math.max(
      1,
      Math.ceil((new Date(isoTimestamp).getTime() - Date.now()) / 1000)
    );
  }
}
