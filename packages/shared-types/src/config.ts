import { z } from "zod";

import { DomainError } from "./errors.js";

const booleanFromEnv = z
  .enum(["true", "false"])
  .transform((value) => value === "true");

export const AppConfigSchema = z.object({
  environment: z.object({
    nodeEnv: z.enum(["development", "test", "production"]).default("development")
  }),
  logging: z.object({
    level: z.enum(["debug", "info", "warn", "error"]).default("info"),
    redactProductionText: z.boolean().default(true)
  }),
  persistence: z.object({
    driver: z.enum(["memory"]).default("memory")
  }),
  browserCapture: z.object({
    browserEngine: z.enum(["chromium"]).default("chromium"),
    executablePath: z.string().optional(),
    launchTimeoutMs: z.number().int().positive().default(10000),
    navigationTimeoutMs: z.number().int().positive().default(15000),
    stabilityObservationMs: z.number().int().positive().default(300),
    defaultTimeoutMs: z.number().int().positive().default(15000),
    defaultWaitStrategy: z
      .enum(["load", "domcontentloaded", "networkidle"])
      .default("networkidle"),
    maxElementCount: z.number().int().positive().default(1500),
    maxPageHeight: z.number().int().positive().default(12000),
    maxArtifactSizeBytes: z.number().int().positive().default(10_000_000),
    allowPrivateNetworks: z.boolean().default(false),
    allowedDomains: z.array(z.string()).default([]),
    blockedPorts: z.array(z.number().int().positive()).default([
      22, 25, 3306, 5432, 6379
    ])
  }),
  normalization: z.object({
    maximumTreeDepth: z.number().int().positive().default(12),
    maximumElementCount: z.number().int().positive().default(1500),
    minimumVisibleArea: z.number().nonnegative().default(16),
    simplifyWrappers: z.boolean().default(true),
    detectRepeatedPatterns: z.boolean().default(true),
    detectPageRegions: z.boolean().default(true),
    preserveRawEvidence: z.boolean().default(true)
  }),
  classification: z.object({
    minimumConfidence: z.number().min(0).max(1).default(0.45),
    maximumCandidatesPerElement: z.number().int().positive().default(3),
    reviewThreshold: z.number().min(0).max(1).default(0.65),
    includeAlternativeCandidates: z.boolean().default(true),
    enableCompoundDetection: z.boolean().default(true),
    enableRepeatedPatternContext: z.boolean().default(true),
    enableHeuristicRules: z.boolean().default(true),
    enableAIReview: z.boolean().default(false),
    unknownCategoryPolicy: z.enum(["ALLOW_UNKNOWN", "REQUIRE_REVIEW"]).default("REQUIRE_REVIEW")
  }),
  matching: z.object({
    minimumCandidateScore: z.number().min(0).max(1).default(0.45),
    maximumCandidatesPerElement: z.number().int().positive().default(5),
    includeAlternativeCandidates: z.boolean().default(true),
    enableVisualComparison: z.boolean().default(true),
    enableCompoundMatching: z.boolean().default(true),
    enableProductSpecificMatching: z.boolean().default(true),
    enableLegacyDetection: z.boolean().default(true),
    enableHeuristicMatching: z.boolean().default(true),
    enableAIReview: z.boolean().default(false),
    humanReviewThreshold: z.number().min(0).max(1).default(0.7),
    preferredProductTheme: z.string().optional(),
    allowedComponentScopes: z.array(z.enum(["core", "product", "local", "deprecated"])).default([
      "core",
      "product",
      "local"
    ]),
    excludedComponentScopes: z.array(z.enum(["core", "product", "local", "deprecated"])).default([])
  }),
  analysis: z.object({
    pipelineVersion: z.string().default("1.0.0"),
    defaultMode: z.enum(["fixture", "real"]).default("fixture"),
    allowRealMode: z.boolean().default(false),
    outputDirectory: z.string().default(".artifacts/analysis-runs"),
    retainStageArtifacts: z.boolean().default(true),
    enableMarkdownExport: z.boolean().default(true),
    enableJsonExport: z.boolean().default(true)
  }),
  figma: z.object({
    apiBaseUrl: z.url().default("https://api.figma.com"),
    accessToken: z.string().optional(),
    fileKey: z.string().optional(),
    requestTimeoutMs: z.number().int().positive().default(10000),
    maxRetries: z.number().int().min(0).default(2),
    maxResponseBytes: z.number().int().positive().default(8_000_000),
    nodeBatchSize: z.number().int().positive().default(1),
    nodeBatchConcurrency: z.number().int().positive().default(2),
    maxDetailedCandidatesPerRole: z.number().int().positive().default(6),
    maxTotalDetailedComponents: z.number().int().positive().default(48),
    allowCachedCatalog: z.boolean().default(true)
  }),
  ai: z.object({
    provider: z.string().default("disabled"),
    model: z.string().optional()
  }),
  featureFlags: z.object({
    enableFixtureCapture: z.boolean().default(true),
    enableFixtureFigmaCatalog: z.boolean().default(true)
  }),
  security: z.object({
    sensitiveQueryParams: z.array(z.string()).default(["token", "auth", "password", "session"])
  }),
  artifactStorage: z.object({
    directory: z.string().default(".artifacts")
  }),
  jobProcessing: z.object({
    maxRetries: z.number().int().min(0).default(2)
  })
});

export type AppConfig = z.infer<typeof AppConfigSchema>;

export const parseConfig = (
  env: Record<string, string | undefined>
): AppConfig => {
  const parsed = AppConfigSchema.safeParse({
    environment: {
      nodeEnv: env.NODE_ENV
    },
    logging: {
      level: env.LOG_LEVEL,
      redactProductionText: env.LOG_REDACT_PRODUCTION_TEXT
        ? booleanFromEnv.parse(env.LOG_REDACT_PRODUCTION_TEXT)
        : undefined
    },
    persistence: {
      driver: env.PERSISTENCE_DRIVER
    },
    browserCapture: {
      browserEngine: env.CAPTURE_BROWSER_ENGINE,
      executablePath: env.CAPTURE_BROWSER_EXECUTABLE_PATH || undefined,
      launchTimeoutMs: env.CAPTURE_LAUNCH_TIMEOUT_MS
        ? Number(env.CAPTURE_LAUNCH_TIMEOUT_MS)
        : undefined,
      navigationTimeoutMs: env.CAPTURE_NAVIGATION_TIMEOUT_MS
        ? Number(env.CAPTURE_NAVIGATION_TIMEOUT_MS)
        : undefined,
      stabilityObservationMs: env.CAPTURE_STABILITY_OBSERVATION_MS
        ? Number(env.CAPTURE_STABILITY_OBSERVATION_MS)
        : undefined,
      defaultTimeoutMs: env.CAPTURE_DEFAULT_TIMEOUT_MS
        ? Number(env.CAPTURE_DEFAULT_TIMEOUT_MS)
        : undefined,
      defaultWaitStrategy: env.CAPTURE_DEFAULT_WAIT_STRATEGY,
      maxElementCount: env.CAPTURE_MAX_ELEMENT_COUNT
        ? Number(env.CAPTURE_MAX_ELEMENT_COUNT)
        : undefined,
      maxPageHeight: env.CAPTURE_MAX_PAGE_HEIGHT
        ? Number(env.CAPTURE_MAX_PAGE_HEIGHT)
        : undefined,
      maxArtifactSizeBytes: env.CAPTURE_MAX_ARTIFACT_SIZE_BYTES
        ? Number(env.CAPTURE_MAX_ARTIFACT_SIZE_BYTES)
        : undefined,
      allowPrivateNetworks: env.CAPTURE_ALLOW_PRIVATE_NETWORKS
        ? booleanFromEnv.parse(env.CAPTURE_ALLOW_PRIVATE_NETWORKS)
        : undefined,
      allowedDomains: env.CAPTURE_ALLOWED_DOMAINS?.split(",").filter(Boolean),
      blockedPorts: env.CAPTURE_BLOCKED_PORTS
        ?.split(",")
        .filter(Boolean)
        .map((value) => Number(value))
    },
    normalization: {
      maximumTreeDepth: env.NORMALIZATION_MAX_TREE_DEPTH
        ? Number(env.NORMALIZATION_MAX_TREE_DEPTH)
        : undefined,
      maximumElementCount: env.NORMALIZATION_MAX_ELEMENT_COUNT
        ? Number(env.NORMALIZATION_MAX_ELEMENT_COUNT)
        : undefined,
      minimumVisibleArea: env.NORMALIZATION_MIN_VISIBLE_AREA
        ? Number(env.NORMALIZATION_MIN_VISIBLE_AREA)
        : undefined,
      simplifyWrappers: env.NORMALIZATION_SIMPLIFY_WRAPPERS
        ? booleanFromEnv.parse(env.NORMALIZATION_SIMPLIFY_WRAPPERS)
        : undefined,
      detectRepeatedPatterns: env.NORMALIZATION_DETECT_REPEATED_PATTERNS
        ? booleanFromEnv.parse(env.NORMALIZATION_DETECT_REPEATED_PATTERNS)
        : undefined,
      detectPageRegions: env.NORMALIZATION_DETECT_PAGE_REGIONS
        ? booleanFromEnv.parse(env.NORMALIZATION_DETECT_PAGE_REGIONS)
        : undefined,
      preserveRawEvidence: env.NORMALIZATION_PRESERVE_RAW_EVIDENCE
        ? booleanFromEnv.parse(env.NORMALIZATION_PRESERVE_RAW_EVIDENCE)
        : undefined
    },
    classification: {
      minimumConfidence: env.CLASSIFICATION_MINIMUM_CONFIDENCE
        ? Number(env.CLASSIFICATION_MINIMUM_CONFIDENCE)
        : undefined,
      maximumCandidatesPerElement: env.CLASSIFICATION_MAX_CANDIDATES_PER_ELEMENT
        ? Number(env.CLASSIFICATION_MAX_CANDIDATES_PER_ELEMENT)
        : undefined,
      reviewThreshold: env.CLASSIFICATION_REVIEW_THRESHOLD
        ? Number(env.CLASSIFICATION_REVIEW_THRESHOLD)
        : undefined,
      includeAlternativeCandidates: env.CLASSIFICATION_INCLUDE_ALTERNATIVE_CANDIDATES
        ? booleanFromEnv.parse(env.CLASSIFICATION_INCLUDE_ALTERNATIVE_CANDIDATES)
        : undefined,
      enableCompoundDetection: env.CLASSIFICATION_ENABLE_COMPOUND_DETECTION
        ? booleanFromEnv.parse(env.CLASSIFICATION_ENABLE_COMPOUND_DETECTION)
        : undefined,
      enableRepeatedPatternContext: env.CLASSIFICATION_ENABLE_REPEATED_PATTERN_CONTEXT
        ? booleanFromEnv.parse(env.CLASSIFICATION_ENABLE_REPEATED_PATTERN_CONTEXT)
        : undefined,
      enableHeuristicRules: env.CLASSIFICATION_ENABLE_HEURISTIC_RULES
        ? booleanFromEnv.parse(env.CLASSIFICATION_ENABLE_HEURISTIC_RULES)
        : undefined,
      enableAIReview: env.CLASSIFICATION_ENABLE_AI_REVIEW
        ? booleanFromEnv.parse(env.CLASSIFICATION_ENABLE_AI_REVIEW)
        : undefined,
      unknownCategoryPolicy: env.CLASSIFICATION_UNKNOWN_CATEGORY_POLICY
    },
    matching: {
      minimumCandidateScore: env.MATCHING_MINIMUM_CANDIDATE_SCORE
        ? Number(env.MATCHING_MINIMUM_CANDIDATE_SCORE)
        : undefined,
      maximumCandidatesPerElement: env.MATCHING_MAX_CANDIDATES_PER_ELEMENT
        ? Number(env.MATCHING_MAX_CANDIDATES_PER_ELEMENT)
        : undefined,
      includeAlternativeCandidates: env.MATCHING_INCLUDE_ALTERNATIVE_CANDIDATES
        ? booleanFromEnv.parse(env.MATCHING_INCLUDE_ALTERNATIVE_CANDIDATES)
        : undefined,
      enableVisualComparison: env.MATCHING_ENABLE_VISUAL_COMPARISON
        ? booleanFromEnv.parse(env.MATCHING_ENABLE_VISUAL_COMPARISON)
        : undefined,
      enableCompoundMatching: env.MATCHING_ENABLE_COMPOUND_MATCHING
        ? booleanFromEnv.parse(env.MATCHING_ENABLE_COMPOUND_MATCHING)
        : undefined,
      enableProductSpecificMatching: env.MATCHING_ENABLE_PRODUCT_SPECIFIC_MATCHING
        ? booleanFromEnv.parse(env.MATCHING_ENABLE_PRODUCT_SPECIFIC_MATCHING)
        : undefined,
      enableLegacyDetection: env.MATCHING_ENABLE_LEGACY_DETECTION
        ? booleanFromEnv.parse(env.MATCHING_ENABLE_LEGACY_DETECTION)
        : undefined,
      enableHeuristicMatching: env.MATCHING_ENABLE_HEURISTIC_MATCHING
        ? booleanFromEnv.parse(env.MATCHING_ENABLE_HEURISTIC_MATCHING)
        : undefined,
      enableAIReview: env.MATCHING_ENABLE_AI_REVIEW
        ? booleanFromEnv.parse(env.MATCHING_ENABLE_AI_REVIEW)
        : undefined,
      humanReviewThreshold: env.MATCHING_HUMAN_REVIEW_THRESHOLD
        ? Number(env.MATCHING_HUMAN_REVIEW_THRESHOLD)
        : undefined,
      preferredProductTheme: env.MATCHING_PREFERRED_PRODUCT_THEME || undefined,
      allowedComponentScopes: env.MATCHING_ALLOWED_COMPONENT_SCOPES?.split(",").filter(Boolean),
      excludedComponentScopes: env.MATCHING_EXCLUDED_COMPONENT_SCOPES?.split(",").filter(Boolean)
    },
    analysis: {
      pipelineVersion: env.ANALYSIS_PIPELINE_VERSION,
      defaultMode: env.ANALYSIS_DEFAULT_MODE,
      allowRealMode: env.ANALYSIS_ALLOW_REAL_MODE
        ? booleanFromEnv.parse(env.ANALYSIS_ALLOW_REAL_MODE)
        : undefined,
      outputDirectory: env.ANALYSIS_OUTPUT_DIRECTORY || undefined,
      retainStageArtifacts: env.ANALYSIS_RETAIN_STAGE_ARTIFACTS
        ? booleanFromEnv.parse(env.ANALYSIS_RETAIN_STAGE_ARTIFACTS)
        : undefined,
      enableMarkdownExport: env.ANALYSIS_ENABLE_MARKDOWN_EXPORT
        ? booleanFromEnv.parse(env.ANALYSIS_ENABLE_MARKDOWN_EXPORT)
        : undefined,
      enableJsonExport: env.ANALYSIS_ENABLE_JSON_EXPORT
        ? booleanFromEnv.parse(env.ANALYSIS_ENABLE_JSON_EXPORT)
        : undefined
    },
    figma: {
      apiBaseUrl: env.FIGMA_API_BASE_URL,
      accessToken: env.FIGMA_ACCESS_TOKEN || undefined,
      fileKey: env.FIGMA_FILE_KEY || undefined,
      requestTimeoutMs: env.FIGMA_REQUEST_TIMEOUT_MS
        ? Number(env.FIGMA_REQUEST_TIMEOUT_MS)
        : undefined,
      maxRetries: env.FIGMA_MAX_RETRIES
        ? Number(env.FIGMA_MAX_RETRIES)
        : undefined,
      maxResponseBytes: env.FIGMA_MAX_RESPONSE_BYTES
        ? Number(env.FIGMA_MAX_RESPONSE_BYTES)
        : undefined,
      nodeBatchSize: env.FIGMA_NODE_BATCH_SIZE
        ? Number(env.FIGMA_NODE_BATCH_SIZE)
        : undefined,
      nodeBatchConcurrency: env.FIGMA_NODE_BATCH_CONCURRENCY
        ? Number(env.FIGMA_NODE_BATCH_CONCURRENCY)
        : undefined,
      maxDetailedCandidatesPerRole: env.FIGMA_MAX_DETAILED_CANDIDATES_PER_ROLE
        ? Number(env.FIGMA_MAX_DETAILED_CANDIDATES_PER_ROLE)
        : undefined,
      maxTotalDetailedComponents: env.FIGMA_MAX_TOTAL_DETAILED_COMPONENTS
        ? Number(env.FIGMA_MAX_TOTAL_DETAILED_COMPONENTS)
        : undefined,
      allowCachedCatalog: env.FIGMA_ALLOW_CACHED_CATALOG
        ? booleanFromEnv.parse(env.FIGMA_ALLOW_CACHED_CATALOG)
        : undefined
    },
    ai: {
      provider: env.AI_PROVIDER,
      model: env.AI_MODEL || undefined
    },
    featureFlags: {
      enableFixtureCapture: env.FEATURE_ENABLE_FIXTURE_CAPTURE
        ? booleanFromEnv.parse(env.FEATURE_ENABLE_FIXTURE_CAPTURE)
        : undefined,
      enableFixtureFigmaCatalog: env.FEATURE_ENABLE_FIXTURE_FIGMA_CATALOG
        ? booleanFromEnv.parse(env.FEATURE_ENABLE_FIXTURE_FIGMA_CATALOG)
        : undefined
    },
    security: {
      sensitiveQueryParams: env.SECURITY_REDACT_QUERY_PARAMS?.split(",").filter(Boolean)
    },
    artifactStorage: {
      directory: env.CAPTURE_ARTIFACT_DIRECTORY
    },
    jobProcessing: {
      maxRetries: env.JOB_MAX_RETRIES ? Number(env.JOB_MAX_RETRIES) : undefined
    }
  });

  if (!parsed.success) {
    throw new DomainError({
      code: "CONFIGURATION_ERROR",
      message: "Invalid application configuration.",
      details: {
        issues: parsed.error.issues.length
      }
    });
  }

  return parsed.data;
};
