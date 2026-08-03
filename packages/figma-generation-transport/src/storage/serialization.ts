import {
  FigmaGenerationJobSchema,
  StoredGenerationSessionAssetsSchema,
  type FigmaGenerationJob,
  type StoredGenerationSessionAssets
} from "../protocol.js";

const MAX_STORED_PAYLOAD_BYTES = 2_000_000;

const toUtf8ByteLength = (value: string): number =>
  new TextEncoder().encode(value).byteLength;

export const serializeGenerationJob = (job: FigmaGenerationJob): string => {
  const payload = JSON.stringify(FigmaGenerationJobSchema.parse(job));
  if (toUtf8ByteLength(payload) > MAX_STORED_PAYLOAD_BYTES) {
    throw new Error("Generation job payload exceeded the durable storage limit.");
  }
  return payload;
};

export const deserializeGenerationJob = (payload: string): FigmaGenerationJob =>
  FigmaGenerationJobSchema.parse(JSON.parse(payload));

export const serializeGenerationSessionAssets = (
  assets: StoredGenerationSessionAssets
): string => {
  const payload = JSON.stringify(StoredGenerationSessionAssetsSchema.parse(assets));
  if (toUtf8ByteLength(payload) > MAX_STORED_PAYLOAD_BYTES) {
    throw new Error(
      "Generation session assets exceeded the durable storage limit."
    );
  }
  return payload;
};

export const deserializeGenerationSessionAssets = (
  payload: string
): StoredGenerationSessionAssets =>
  StoredGenerationSessionAssetsSchema.parse(JSON.parse(payload));
