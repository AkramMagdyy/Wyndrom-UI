export interface RawFigmaColor {
  r: number;
  g: number;
  b: number;
  a?: number;
}

export interface RawFigmaPaint {
  type: "SOLID" | "IMAGE" | "GRADIENT" | "NONE";
  visible?: boolean;
  color?: RawFigmaColor;
}

export interface RawFigmaEffect {
  type: string;
  visible?: boolean;
}

export interface RawFigmaNode {
  id: string;
  type: string;
  name: string;
  description?: string;
  key?: string;
  remote?: boolean;
  visible?: boolean;
  opacity?: number;
  absoluteBoundingBox?: {
    width: number;
    height: number;
  };
  layoutMode?: "NONE" | "HORIZONTAL" | "VERTICAL";
  primaryAxisAlignItems?: string;
  counterAxisAlignItems?: string;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  itemSpacing?: number;
  componentPropertyDefinitions?: Record<
    string,
    {
      type: "BOOLEAN" | "TEXT" | "INSTANCE_SWAP" | "VARIANT";
      defaultValue?: string | boolean;
      preferredValues?: string[];
    }
  >;
  componentProperties?: Record<
    string,
    {
      type: "BOOLEAN" | "TEXT" | "INSTANCE_SWAP" | "VARIANT";
      value?: string | boolean;
    }
  >;
  variantProperties?: Record<string, string>;
  fills?: RawFigmaPaint[];
  strokes?: RawFigmaPaint[];
  effects?: RawFigmaEffect[];
  cornerRadius?: number;
  exportSettings?: Array<{ format: string }>;
  documentationLinks?: Array<{ uri: string }>;
  children?: RawFigmaNode[];
  characters?: string;
  publicationEvidence?: {
    componentKey?: string;
    componentSetKey?: string;
    sourceFileKey: string;
    sourceKind:
      | "LOCAL_MAIN_COMPONENT"
      | "PUBLISHED_COMPONENT"
      | "PUBLISHED_COMPONENT_SET";
    publishedEvidence: {
      componentsEndpoint: boolean;
      componentSetsEndpoint: boolean;
      componentDetailEndpoint?: boolean;
    };
    usableComponentKey: boolean;
    remoteMetadata?: boolean;
    publicationStatus: "LOCAL_ONLY" | "PUBLISHED" | "UNVERIFIED" | "INVALID";
    diagnostics: Array<{
      code: string;
      message: string;
      retryable: boolean;
    }>;
  };
  style?: {
    fontFamily?: string;
    fontWeight?: number;
    fontSize?: number;
    lineHeightPx?: number;
    letterSpacing?: number;
    textAlignHorizontal?: string;
  };
  boundVariables?: Record<string, { id: string }>;
  styles?: Record<string, string>;
}

export interface RawFigmaVariableMode {
  modeId: string;
  name: string;
}

export interface RawFigmaVariableCollection {
  id: string;
  name: string;
  defaultModeId?: string;
  hiddenFromPublishing?: boolean;
  remote?: boolean;
  modes: RawFigmaVariableMode[];
}

export interface RawFigmaVariable {
  id: string;
  name: string;
  resolvedType: "COLOR" | "FLOAT" | "STRING" | "BOOLEAN";
  variableCollectionId: string;
  remote?: boolean;
  hiddenFromPublishing?: boolean;
  description?: string;
  scopes?: string[];
  valuesByMode: Record<string, string | number | boolean | null>;
  aliasTo?: string;
}

export interface RawFigmaStyle {
  id: string;
  key?: string;
  name: string;
  description?: string;
  styleType: "TEXT" | "FILL" | "STROKE" | "EFFECT" | "GRID";
  remote?: boolean;
  nodeId?: string;
  appliedProperties?: Record<string, string>;
}

export interface RawFigmaStageFailure {
  stage: string;
  retryable: boolean;
  message: string;
  endpoint?:
    | "FILE"
    | "COMPONENTS"
    | "COMPONENT_SETS"
    | "DETAILS"
    | "STYLES"
    | "VARIABLES";
  code?: string;
  category?:
    | "AUTHENTICATION"
    | "AUTHORIZATION"
    | "BAD_REQUEST"
    | "NOT_FOUND"
    | "RATE_LIMIT"
    | "REMOTE_SERVICE"
    | "NETWORK"
    | "PARSE"
    | "UNKNOWN";
  httpStatus?: number;
  optional?: boolean;
  pathCategory?: string;
  requestedIdCount?: number;
  responseBytes?: number;
  elapsedMs?: number;
  safeSizeGuardTriggered?: boolean;
  parsingSucceeded?: boolean;
  parsedRecordCount?: number;
  required?: boolean;
}

export interface RawFigmaEndpointError {
  code: string;
  category:
    | "AUTHENTICATION"
    | "AUTHORIZATION"
    | "BAD_REQUEST"
    | "NOT_FOUND"
    | "RATE_LIMIT"
    | "REMOTE_SERVICE"
    | "NETWORK"
    | "PARSE"
    | "UNKNOWN";
  message: string;
  retryable: boolean;
}

export interface RawFigmaEndpointResult<T> {
  endpoint:
    | "FILE"
    | "COMPONENTS"
    | "COMPONENT_SETS"
    | "DETAILS"
    | "STYLES"
    | "VARIABLES";
  status: "SUCCESS" | "WARNING" | "FAILED";
  httpStatus?: number;
  pathCategory?: string;
  requestedIdCount?: number;
  responseBytes?: number;
  elapsedMs?: number;
  safeSizeGuardTriggered?: boolean;
  parsingSucceeded?: boolean;
  parsedRecordCount?: number;
  required?: boolean;
  data?: T;
  error?: RawFigmaEndpointError;
}

export interface RawFigmaSourceBundle {
  fileKey: string;
  fileName: string;
  fileVersion: string;
  lastModified: string;
  editorType: "figma" | "figjam" | "slides";
  document: RawFigmaNode;
  variableCollections: RawFigmaVariableCollection[];
  variables: RawFigmaVariable[];
  styles: RawFigmaStyle[];
  partialFailures?: RawFigmaStageFailure[];
  endpointResults?: Array<RawFigmaEndpointResult<unknown>>;
  loadingMetrics?: {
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
  };
}
