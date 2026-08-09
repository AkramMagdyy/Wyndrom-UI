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
  demandedSemanticRoles: number;
  prefilteredCandidates: number;
  hydratedCandidates: number;
  eligibleCandidates: number;
  componentSetsHydrated: number;
  skippedUnrelatedComponents: number;
  candidateBudgetReached: boolean;
  cacheHits: number;
  cacheMisses: number;
}
