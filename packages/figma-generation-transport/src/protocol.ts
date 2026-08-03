import { z } from "zod";

import {
  CURRENT_SCHEMA_VERSION,
  DestinationReadinessArtifactSchema,
  FigmaDesignGenerationArtifactSchema,
  FigmaDesignGenerationDiagnosticSchema,
  FigmaDesignGenerationOptionsSchema,
  ReconstructionManifestArtifactSchema,
  StableIdSchema,
  type DestinationReadinessArtifact,
  type ReconstructionManifestArtifact,
  type FigmaDesignGenerationArtifact,
  type FigmaDesignGenerationDiagnostic,
  type FigmaDesignGenerationOptions
} from "@wyndrom/shared-types";

export const FIGMA_GENERATION_JOB_VERSION = "1";

export const FigmaGenerationJobStatusSchema = z.enum([
  "PENDING_PAIRING",
  "CLAIMED",
  "AWAITING_CONFIRMATION",
  "RUNNING",
  "VERIFYING",
  "COMPLETED",
  "COMPLETED_WITH_WARNINGS",
  "FAILED",
  "ROLLING_BACK",
  "ROLLED_BACK",
  "EXPIRED",
  "CANCELLED"
]);

export const FigmaGenerationJobStageSchema = z.enum([
  "connected",
  "validating_destination",
  "loading_manifest",
  "awaiting_confirmation",
  "preparing_page",
  "creating_section",
  "creating_root_frame",
  "creating_structure",
  "importing_components",
  "creating_instances",
  "applying_variants",
  "applying_properties",
  "applying_text",
  "applying_images",
  "applying_layout",
  "verifying_nodes",
  "verifying_linked_instances",
  "finalizing",
  "completed",
  "failed",
  "rolling_back",
  "rolled_back"
]);

export const FigmaGenerationJobProgressSchema = z.object({
  sequence: z.number().int().nonnegative(),
  stage: FigmaGenerationJobStageSchema,
  completedOperations: z.number().int().nonnegative().default(0),
  totalOperations: z.number().int().nonnegative().default(0),
  createdNodes: z.number().int().nonnegative().default(0),
  warningCount: z.number().int().nonnegative().default(0),
  errorCount: z.number().int().nonnegative().default(0),
  message: z.string().min(1).max(160),
  timestamp: z.string().datetime(),
  pluginConnected: z.boolean().default(false)
});

export const FigmaGenerationJobSchema = z.object({
  version: z.literal(FIGMA_GENERATION_JOB_VERSION),
  jobId: StableIdSchema,
  runId: StableIdSchema,
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  revision: z.number().int().nonnegative().default(0),
  status: FigmaGenerationJobStatusSchema,
  destination: z.object({
    expectedFileKeyReference: z.string().min(1),
    expectedFileName: z.string().min(1).optional(),
    expectedFileUrl: z.url().optional()
  }),
  manifestReference: z.object({
    runId: StableIdSchema,
    manifestVersion: z.string().min(1),
    manifestDigest: z.string().min(1)
  }),
  pairing: z.object({
    codeHash: z.string().min(1),
    expiresAt: z.string().datetime(),
    claimedAt: z.string().datetime().optional(),
    pluginSessionId: z.string().min(1).optional(),
    failedAttempts: z.number().int().nonnegative().default(0)
  }),
  latestSequence: z.number().int().nonnegative().default(0),
  progress: FigmaGenerationJobProgressSchema.optional(),
  progressHistory: z.array(FigmaGenerationJobProgressSchema).max(50).default([]),
  result: FigmaDesignGenerationArtifactSchema.optional(),
  resultDigest: z.string().min(1).optional(),
  terminalAt: z.string().datetime().optional(),
  diagnostics: z.array(FigmaDesignGenerationDiagnosticSchema).default([])
});

export interface StoredGenerationSessionAssets {
  schemaVersion: "1";
  storedAt: string;
  jobId: string;
  runId: string;
  bridgeOrigin: string;
  baseSnapshot: {
    runId: string;
    [key: string]: unknown;
  };
  reconstructionManifest: ReconstructionManifestArtifact;
  destinationReadiness: DestinationReadinessArtifact;
  options: FigmaDesignGenerationOptions;
}

export const StoredGenerationSessionAssetsSchema: z.ZodType<StoredGenerationSessionAssets> = z.object({
  schemaVersion: z.literal("1"),
  storedAt: z.string().datetime(),
  jobId: StableIdSchema,
  runId: StableIdSchema,
  bridgeOrigin: z.url(),
  baseSnapshot: z.object({
    runId: StableIdSchema
  }).passthrough(),
  reconstructionManifest: ReconstructionManifestArtifactSchema,
  destinationReadiness: DestinationReadinessArtifactSchema,
  options: FigmaDesignGenerationOptionsSchema
});

export const GenerationStorageProviderSchema = z.enum([
  "REDIS",
  "MEMORY",
  "UNAVAILABLE"
]);

export const GenerationStorageEnvironmentSchema = z.enum([
  "TEST",
  "LOCAL",
  "PREVIEW",
  "PRODUCTION"
]);

export const GenerationStorageHealthSchema = z.object({
  configured: z.boolean(),
  durable: z.boolean(),
  provider: GenerationStorageProviderSchema,
  writable: z.boolean(),
  readable: z.boolean(),
  environment: GenerationStorageEnvironmentSchema,
  diagnostics: z.array(FigmaDesignGenerationDiagnosticSchema).default([])
});

export interface FigmaGenerationExecutionPayload {
  schemaVersion: typeof CURRENT_SCHEMA_VERSION;
  jobId: string;
  runId: string;
  pluginSessionId: string;
  destination: {
    fileKey: string;
    fileName?: string | undefined;
    fileUrl?: string | undefined;
    proposedPageName: string;
    proposedSectionName: string;
    proposedRootFrameName: string;
  };
  options: FigmaDesignGenerationOptions;
  manifestDigest: string;
  reconstructionManifest: ReconstructionManifestArtifact;
  destinationReadiness: DestinationReadinessArtifact;
  confirmationSummary: {
    linkedInstancesPlanned: number;
    primitiveNodesPlanned: number;
    placeholdersPlanned: number;
    warnings: string[];
    blockers: string[];
  };
}

export const FigmaGenerationExecutionPayloadSchema: z.ZodType<FigmaGenerationExecutionPayload> = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  jobId: StableIdSchema,
  runId: StableIdSchema,
  pluginSessionId: z.string().min(1),
  destination: z.object({
    fileKey: z.string().min(1),
    fileName: z.string().min(1).optional(),
    fileUrl: z.url().optional(),
    proposedPageName: z.string().min(1).max(120),
    proposedSectionName: z.string().min(1).max(120),
    proposedRootFrameName: z.string().min(1).max(120)
  }),
  options: FigmaDesignGenerationOptionsSchema,
  manifestDigest: z.string().min(1),
  reconstructionManifest: ReconstructionManifestArtifactSchema,
  destinationReadiness: DestinationReadinessArtifactSchema,
  confirmationSummary: z.object({
    linkedInstancesPlanned: z.number().int().nonnegative(),
    primitiveNodesPlanned: z.number().int().nonnegative(),
    placeholdersPlanned: z.number().int().nonnegative(),
    warnings: z.array(z.string().min(1).max(160)).default([]),
    blockers: z.array(z.string().min(1).max(160)).default([])
  })
});

export const FigmaGenerationClientStateSchema = z.object({
  version: z.literal(FIGMA_GENERATION_JOB_VERSION),
  jobId: StableIdSchema,
  runId: StableIdSchema,
  revision: z.number().int().nonnegative(),
  status: FigmaGenerationJobStatusSchema,
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  destinationFileName: z.string().min(1).optional(),
  destinationFileUrl: z.url().optional(),
  bridgeOrigin: z.url(),
  pairingCode: z.string().min(1).max(32).optional(),
  pairingExpiresAt: z.string().datetime(),
  connectedToPlugin: z.boolean(),
  progress: FigmaGenerationJobProgressSchema.optional(),
  result: FigmaDesignGenerationArtifactSchema.optional(),
  diagnostics: z.array(FigmaDesignGenerationDiagnosticSchema).default([])
});

export type FigmaGenerationJob = z.infer<typeof FigmaGenerationJobSchema>;
export type FigmaGenerationJobStatus = z.infer<
  typeof FigmaGenerationJobStatusSchema
>;
export type FigmaGenerationJobProgress = z.infer<
  typeof FigmaGenerationJobProgressSchema
>;
export type GenerationStorageHealth = z.infer<
  typeof GenerationStorageHealthSchema
>;
export type GenerationStorageProvider = z.infer<
  typeof GenerationStorageProviderSchema
>;
export type GenerationStorageEnvironment = z.infer<
  typeof GenerationStorageEnvironmentSchema
>;
export type {
  DestinationReadinessArtifact,
  ReconstructionManifestArtifact,
  FigmaDesignGenerationArtifact,
  FigmaDesignGenerationDiagnostic,
  FigmaDesignGenerationOptions
};
export type FigmaGenerationClientState = z.infer<
  typeof FigmaGenerationClientStateSchema
>;
