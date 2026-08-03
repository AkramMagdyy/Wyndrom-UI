import { GenerationStorageHealthSchema, type GenerationStorageEnvironment } from "../protocol.js";
import { RedisFigmaGenerationJobStore } from "./durable-adapter.js";
import { getInMemoryFigmaGenerationJobStore } from "./memory-adapter.js";
import type { FigmaGenerationJobStore, GenerationJobStoreConfiguration } from "./types.js";

const DEFAULT_JOB_TTL_SECONDS = 60 * 60;
const DEFAULT_PAIRING_TTL_SECONDS = 10 * 60;

export const getGenerationStorageEnvironment = (
  env: Record<string, string | undefined> = process.env
): GenerationStorageEnvironment => {
  if (env.NODE_ENV === "test") {
    return "TEST";
  }

  if (env.VERCEL_ENV === "production") {
    return "PRODUCTION";
  }

  if (env.VERCEL_ENV === "preview") {
    return "PREVIEW";
  }

  return "LOCAL";
};

export const getGenerationJobStoreConfiguration = (
  env: Record<string, string | undefined> = process.env
): GenerationJobStoreConfiguration => {
  const environment = getGenerationStorageEnvironment(env);
  const provider =
    env.FIGMA_GENERATION_JOB_STORE === "redis" ? "redis" : "memory";

  return {
    provider,
    pairingTtlSeconds: Number(env.FIGMA_GENERATION_PAIRING_TTL_SECONDS ?? DEFAULT_PAIRING_TTL_SECONDS),
    jobTtlSeconds: Number(env.FIGMA_GENERATION_JOB_TTL_SECONDS ?? DEFAULT_JOB_TTL_SECONDS),
    allowLocalMemoryFallback:
      environment === "LOCAL" &&
      (env.FIGMA_GENERATION_ALLOW_LOCAL_MEMORY_FALLBACK ?? "true") === "true",
    environment,
    ...(env.FIGMA_GENERATION_REDIS_URL
      ? { redisUrl: env.FIGMA_GENERATION_REDIS_URL }
      : {}),
    ...(env.FIGMA_GENERATION_REDIS_TOKEN
      ? { redisToken: env.FIGMA_GENERATION_REDIS_TOKEN }
      : {})
  };
};

export const getFigmaGenerationJobStore = (
  env: Record<string, string | undefined> = process.env
): FigmaGenerationJobStore => {
  const configuration = getGenerationJobStoreConfiguration(env);
  const durableConfigured = Boolean(
    configuration.redisUrl && configuration.redisToken
  );

  if (configuration.provider === "redis" && durableConfigured) {
    return new RedisFigmaGenerationJobStore(configuration);
  }

  if (
    configuration.environment === "PREVIEW" ||
    configuration.environment === "PRODUCTION"
  ) {
    throw new Error("FIGMA_GENERATION_JOB_STORAGE_UNAVAILABLE");
  }

  if (configuration.provider === "redis" && !durableConfigured) {
    throw new Error("FIGMA_GENERATION_STORAGE_CONFIGURATION_INVALID");
  }

  if (!configuration.allowLocalMemoryFallback && configuration.environment === "LOCAL") {
    throw new Error("FIGMA_GENERATION_JOB_STORAGE_UNAVAILABLE");
  }

  return getInMemoryFigmaGenerationJobStore(configuration);
};

export const getUnavailableGenerationStorageHealth = (
  env: Record<string, string | undefined> = process.env
) =>
  GenerationStorageHealthSchema.parse({
    configured: false,
    durable: false,
    provider: "UNAVAILABLE",
    writable: false,
    readable: false,
    environment: getGenerationStorageEnvironment(env),
    diagnostics: [
      {
        code: "FIGMA_GENERATION_JOB_STORAGE_UNAVAILABLE",
        severity: "ERROR",
        stage: "ADAPTER",
        message:
          "Figma generation storage is not configured for this deployment.",
        retryable: true
      }
    ]
  });
