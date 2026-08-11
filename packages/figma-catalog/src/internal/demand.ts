export interface SemanticComponentDemandRole {
  role: string;
  count: number;
  labels: string[];
  interactionHints: string[];
}

export interface SemanticComponentDemandProfile {
  roles: SemanticComponentDemandRole[];
  requiredFamilies: string[];
  optionalFamilies: string[];
  repeatedPatterns: string[];
}

export interface FigmaCatalogLoadingMetrics {
  publishedComponents: number;
  indexedComponents: number;
  rawIndexRecords: number;
  normalizedRecords: number;
  partiallyNormalizedRecords: number;
  demandedSemanticRoles: number;
  prefilteredCandidates: number;
  hydratedCandidates: number;
  eligibleCandidates: number;
  componentSetsHydrated: number;
  skippedUnrelatedComponents: number;
  malformedRecordsSkipped: number;
  normalizationWarnings: number;
  publicationEvidenceRetained: number;
  hydrationMergeFallbacks: number;
  detailRequestsPlanned: number;
  detailRequestsStarted: number;
  detailRequestsCompleted: number;
  detailRequestsDeduplicated: number;
  detailRequestsSkippedByEarlyStop: number;
  metadataOnlyMatches: number;
  hydrationCacheHits: number;
  hydrationCacheMisses: number;
  rateLimitResponses: number;
  retryCount: number;
  cooldownMs: number;
  finalConcurrency: number;
  hydrationBudgetUsed: number;
  hydrationBudgetRemaining: number;
  semanticRolesResolvedWithoutHydration: number;
  hydrationRequests: number;
  largestHydrationBatch: number;
  largestResponseBytes: number;
  sizeGuardTriggers: number;
  candidateBudgetReached: boolean;
  cacheHits: number;
  cacheMisses: number;
}
