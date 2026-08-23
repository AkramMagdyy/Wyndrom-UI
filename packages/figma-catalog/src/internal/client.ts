import {
  type DomainError,
  DomainError as FigmaDomainError,
  err,
  ok,
  type Result
} from "@wyndrom/shared-types";

import { createFixtureFigmaSourceBundle } from "./fixture-data.js";
import type {
  FigmaCatalogLoadingMetrics,
  SemanticComponentDemandProfile
} from "./demand.js";
import type {
  RawFigmaEndpointResult,
  RawFigmaNode,
  RawFigmaSourceBundle,
  RawFigmaStyle
} from "./raw-types.js";

export interface FigmaApiClient {
  getSourceBundle(
    fileKey: string,
    options?: {
      demandProfile?: SemanticComponentDemandProfile;
    }
  ): Promise<Result<RawFigmaSourceBundle, DomainError>>;
  validateFileAccess(
    fileKey: string
  ): Promise<Result<{ fileKey: string; httpStatus: number }, DomainError>>;
}

const FIGMA_FILE_KEY_PATTERN = /^[A-Za-z0-9_-]+$/;
const DEFAULT_SCOPED_FILE_DEPTH = 2;
const DEFAULT_NODE_BATCH_SIZE = 25;
const DEFAULT_MAX_RESPONSE_BYTES = 8_000_000;
const DEFAULT_MAX_COMPONENT_FAMILIES_PER_ROLE = 50;
const DEFAULT_MAX_DETAILED_CANDIDATES_PER_ROLE = 6;
const DEFAULT_MAX_TOTAL_DETAILED_COMPONENTS = 48;
const DEFAULT_MAX_NODE_BATCH_CONCURRENCY = 2;
const DEFAULT_INITIAL_HYDRATION_CONCURRENCY = 1;
const DEFAULT_MAX_HYDRATION_RETRIES = 3;
const DEFAULT_MAX_HYDRATION_COOLDOWN_MS = 8_000;
const DEFAULT_BASE_HYDRATION_BACKOFF_MS = 400;
const DEFAULT_STRONG_MATCH_METADATA_THRESHOLD = 0.82;
const DEFAULT_STRONG_MATCH_MARGIN = 0.16;
const DEFAULT_METADATA_ONLY_CANDIDATES_PER_ROLE = 2;

const getOversizedResponseCode = (input: {
  endpoint: "FILE" | "COMPONENTS" | "COMPONENT_SETS" | "DETAILS" | "STYLES" | "VARIABLES";
  requestedIdCount?: number;
}): DomainError["code"] =>
  input.endpoint === "DETAILS"
    ? input.requestedIdCount && input.requestedIdCount <= 1
      ? "FIGMA_COMPONENT_SET_DETAIL_RESPONSE_TOO_LARGE"
      : "FIGMA_COMPONENT_DETAIL_RESPONSE_TOO_LARGE"
    : "FIGMA_CATALOG_INDEX_RESPONSE_TOO_LARGE";

interface RawFigmaFrameReference {
  containingStateGroup?: {
    name?: string;
  };
  pageId?: string;
  pageName?: string;
}

interface RawFigmaComponentSummary {
  key?: string;
  node_id?: string;
  nodeId?: string;
  name: string;
  description?: string;
  containing_frame?: RawFigmaFrameReference;
  containingFrame?: RawFigmaFrameReference;
  componentSetId?: string;
}

interface RawFigmaComponentSetSummary {
  key?: string;
  node_id?: string;
  nodeId?: string;
  name: string;
  description?: string;
  containing_frame?: RawFigmaFrameReference;
  containingFrame?: RawFigmaFrameReference;
}

interface RawFigmaStyleSummary {
  key?: string;
  name: string;
  description?: string;
  styleType: "TEXT" | "FILL" | "STROKE" | "EFFECT" | "GRID";
  remote?: boolean;
  nodeId?: string;
}

interface RawFigmaScopedFileResponse {
  name: string;
  version: string;
  lastModified: string;
  editorType?: "figma" | "figjam" | "slides";
  document: RawFigmaNode;
  styles?: RawFigmaStyle[] | Record<string, RawFigmaStyleSummary>;
  components?: Record<string, RawFigmaComponentSummary>;
  componentSets?: Record<string, RawFigmaComponentSetSummary>;
}

interface RawFigmaNodesResponse {
  nodes?: Record<string, { document?: RawFigmaNode }>;
}

interface RawFigmaComponentIndexResponse {
  meta?: {
    components?: Record<string, RawFigmaComponentSummary>;
  };
  components?: Record<string, RawFigmaComponentSummary>;
}

interface RawFigmaComponentSetIndexResponse {
  meta?: {
    component_sets?: Record<string, RawFigmaComponentSetSummary>;
    componentSets?: Record<string, RawFigmaComponentSetSummary>;
  };
  component_sets?: Record<string, RawFigmaComponentSetSummary>;
  componentSets?: Record<string, RawFigmaComponentSetSummary>;
}

interface RawFigmaStyleIndexResponse {
  meta?: {
    styles?: RawFigmaScopedFileResponse["styles"];
  };
  styles?: RawFigmaScopedFileResponse["styles"];
}

interface IndexedFigmaComponentRecord {
  componentKey: string;
  nodeId?: string;
  name: string;
  description?: string;
  componentSetKey?: string;
  componentSetName?: string;
  componentSetNodeId?: string;
  pageName?: string;
  normalizedNameTokens: string[];
  semanticHints: string[];
  variantPropertyNames: string[];
  published: boolean;
  deprecated: boolean;
  remote: boolean;
  fileKey: string;
  sourceKind: "COMPONENT" | "COMPONENT_SET";
}

interface CachedLightweightIndex {
  fileKey: string;
  fileVersion: string;
  componentRecords: IndexedFigmaComponentRecord[];
  componentSummaries: Record<string, RawFigmaComponentSummary>;
  componentSetSummaries: Record<string, RawFigmaComponentSetSummary>;
}

interface HydrationCandidate {
  record: IndexedFigmaComponentRecord;
  semanticRole?: string;
  retrievalScore: number;
  priority: number;
  crossFileEligible: boolean;
  metadataOnly: boolean;
}

interface HydrationTask {
  id: string;
  nodeId: string;
  priority: number;
  sourceKind: "COMPONENT" | "COMPONENT_SET";
  componentKeys: string[];
  componentSetKey?: string;
  componentSetNodeId?: string;
  attempts: number;
}

interface FigmaRateLimitState {
  requestsStarted: number;
  requestsCompleted: number;
  requestsRateLimited: number;
  currentConcurrency: number;
  cooldownUntil?: number;
  retriesPerformed: number;
  budgetRemaining: number;
}

type NodeHydrationOutcome = {
  nodes: RawFigmaNode[];
  partialFailures: NonNullable<RawFigmaSourceBundle["partialFailures"]>;
  endpointResults: Array<RawFigmaEndpointResult<unknown>>;
  cacheHits: number;
  cacheMisses: number;
  plannedRequests: number;
  requestCount: number;
  completedRequestCount: number;
  deduplicatedRequests: number;
  skippedByEarlyStop: number;
  metadataOnlyMatches: number;
  rateLimitResponses: number;
  retryCount: number;
  cooldownMs: number;
  finalConcurrency: number;
  hydrationBudgetUsed: number;
  hydrationBudgetRemaining: number;
  semanticRolesResolvedWithoutHydration: number;
  largestBatch: number;
  largestResponseBytes: number;
  sizeGuardTriggers: number;
};

type FigmaFetchTelemetry = {
  pathCategory: string;
  requestedIdCount?: number;
  responseBytes: number;
  elapsedMs: number;
  safeSizeGuardTriggered: boolean;
  parsingSucceeded: boolean;
  parsedRecordCount: number;
  required: boolean;
};

type FetchJsonResult<T> = {
  status: number;
  data: T;
  telemetry: FigmaFetchTelemetry;
};

type FigmaPageReference = {
  pageId?: string;
  pageName?: string;
};

type RankedCandidatePlan = {
  selectedComponentKeys: string[];
  selectedComponentSetNodeIds: string[];
  metadataOnlyComponentKeys: string[];
  hydrationTasks: HydrationTask[];
  metrics: FigmaCatalogLoadingMetrics;
};

const lightweightIndexCache = new Map<string, CachedLightweightIndex>();
const nodeDetailCache = new Map<string, RawFigmaNode>();

export const resetFigmaClientCachesForTests = (): void => {
  lightweightIndexCache.clear();
  nodeDetailCache.clear();
};

const ROLE_HINTS: Record<string, string[]> = {
  BUTTON: ["button", "action", "cta"],
  ICON_BUTTON: ["icon", "icon button", "ghost", "toolbar"],
  SEARCH_FIELD: ["search", "input", "field", "text field", "form field"],
  TEXT_FIELD: ["input", "field", "text field", "form field"],
  TEXTAREA: ["textarea", "multiline", "comment", "description"],
  SELECT: ["select", "dropdown", "picker", "combo"],
  CHECKBOX: ["checkbox", "check", "toggle"],
  RADIO: ["radio", "choice", "option"],
  SWITCH: ["switch", "toggle"],
  DATA_TABLE: ["table", "data table", "grid", "data grid", "list table"],
  NAVIGATION: ["navigation", "nav", "sidebar", "menu"],
  NAVIGATION_ITEM: ["nav item", "menu item", "sidebar item", "navigation item"],
  MENU_ITEM: ["menu item", "dropdown item", "action item"],
  PAGINATION: ["pagination", "pager", "page item"],
  AVATAR: ["avatar", "profile", "user image"],
  BADGE: ["badge", "status", "label", "pill"],
  CHIP: ["chip", "tag", "token", "pill"],
  CARD: ["card", "panel", "tile"],
  FORM: ["form", "dialog form"],
  FORM_GROUP: ["field group", "form row", "form section"]
};

const tokenizeText = (value: string): string[] =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .map((token) => token.trim())
    .filter(Boolean);

const stableSortByText = <T>(values: T[], getText: (value: T) => string): T[] =>
  [...values].sort((left, right) => getText(left).localeCompare(getText(right)));

export const normalizeFigmaFileKey = (
  fileKey: string
): Result<string, DomainError> => {
  const normalized = fileKey.trim();

  if (!normalized) {
    return err(
      new FigmaDomainError({
        code: "VALIDATION_ERROR",
        message: "A Figma file key is required.",
        details: {
          category: "figma_file_key",
          reason: "missing"
        }
      })
    );
  }

  if (
    normalized.includes("http://") ||
    normalized.includes("https://") ||
    normalized.includes("/") ||
    normalized.includes("?") ||
    normalized.includes("&") ||
    normalized.includes("node-id") ||
    !FIGMA_FILE_KEY_PATTERN.test(normalized)
  ) {
    return err(
      new FigmaDomainError({
        code: "VALIDATION_ERROR",
        message: "The configured Figma file key must contain only the file key.",
        details: {
          category: "figma_file_key",
          reason: "invalid_format"
        }
      })
    );
  }

  return ok(normalized);
};

const sleep = async (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const normalizeStyles = (
  styles: RawFigmaScopedFileResponse["styles"]
): RawFigmaStyle[] => {
  if (Array.isArray(styles)) {
    return styles;
  }

  if (!styles) {
    return [];
  }

  return Object.entries(styles).map(([id, style]) => ({
    id,
    name: style.name,
    styleType: style.styleType,
    ...(style.key ? { key: style.key } : {}),
    ...(style.description ? { description: style.description } : {}),
    ...(typeof style.remote === "boolean" ? { remote: style.remote } : {}),
    ...(style.nodeId ? { nodeId: style.nodeId } : {})
  }));
};

const unique = <T>(values: T[]): T[] => [...new Set(values)];

const createPageReference = (
  entry?: RawFigmaComponentSummary | RawFigmaComponentSetSummary
): FigmaPageReference => {
  const containingFrame = entry?.containing_frame ?? entry?.containingFrame;
  return {
    ...(containingFrame?.pageId ? { pageId: containingFrame.pageId } : {}),
    ...(containingFrame?.pageName ? { pageName: containingFrame.pageName } : {})
  };
};

const normalizeComponentSummaryRecord = (
  summary: RawFigmaComponentSummary,
  fallbackNodeId?: string
): RawFigmaComponentSummary => {
  const normalizedNodeId = summary.node_id ?? summary.nodeId ?? fallbackNodeId;
  const containingFrame = summary.containing_frame ?? summary.containingFrame;

  return {
    name: summary.name,
    ...(summary.key ? { key: summary.key } : {}),
    ...(normalizedNodeId ? { node_id: normalizedNodeId } : {}),
    ...(summary.description ? { description: summary.description } : {}),
    ...(containingFrame ? { containing_frame: containingFrame } : {}),
    ...(summary.componentSetId ? { componentSetId: summary.componentSetId } : {})
  };
};

const normalizeComponentSetSummaryRecord = (
  summary: RawFigmaComponentSetSummary,
  fallbackNodeId?: string
): RawFigmaComponentSetSummary => {
  const normalizedNodeId = summary.node_id ?? summary.nodeId ?? fallbackNodeId;
  const containingFrame = summary.containing_frame ?? summary.containingFrame;

  return {
    name: summary.name,
    ...(summary.key ? { key: summary.key } : {}),
    ...(normalizedNodeId ? { node_id: normalizedNodeId } : {}),
    ...(summary.description ? { description: summary.description } : {}),
    ...(containingFrame ? { containing_frame: containingFrame } : {})
  };
};

const createMetadataOnlyNode = (input: {
  fileKey: string;
  record: IndexedFigmaComponentRecord;
}): RawFigmaNode => ({
  id: input.record.nodeId ?? input.record.componentSetNodeId ?? input.record.componentKey,
  type: input.record.sourceKind === "COMPONENT_SET" ? "COMPONENT_SET" : "COMPONENT",
  name: input.record.name,
  ...(input.record.componentKey ? { key: input.record.componentKey } : {}),
  ...(input.record.description ? { description: input.record.description } : {}),
  remote: input.record.remote,
  visible: true,
  children: [],
  publicationEvidence: {
    ...(input.record.sourceKind === "COMPONENT"
      ? { componentKey: input.record.componentKey }
      : {}),
    ...(input.record.componentSetKey ? { componentSetKey: input.record.componentSetKey } : {}),
    sourceFileKey: input.fileKey,
    sourceKind:
      input.record.sourceKind === "COMPONENT_SET"
        ? "PUBLISHED_COMPONENT_SET"
        : input.record.published
          ? "PUBLISHED_COMPONENT"
          : "LOCAL_MAIN_COMPONENT",
    publishedEvidence: {
      componentsEndpoint: input.record.sourceKind === "COMPONENT",
      componentSetsEndpoint: Boolean(input.record.componentSetKey),
      componentDetailEndpoint: false
    },
    usableComponentKey: Boolean(input.record.componentKey),
    remoteMetadata: input.record.remote,
    publicationStatus: input.record.published ? "PUBLISHED" : "UNVERIFIED",
    diagnostics: [
      {
        code: "METADATA_ONLY_CANDIDATE",
        message:
          "This candidate was retained from published metadata without full detail hydration.",
        retryable: false
      }
    ]
  }
});

const normalizeComponentIndex = (
  data: RawFigmaComponentIndexResponse
): Record<string, RawFigmaComponentSummary> =>
  Object.fromEntries(
    Object.entries(data.meta?.components ?? data.components ?? {}).map(([key, summary]) => [
      key,
      normalizeComponentSummaryRecord(summary, key)
    ])
  );

const normalizeComponentSetIndex = (
  data: RawFigmaComponentSetIndexResponse
): Record<string, RawFigmaComponentSetSummary> =>
  Object.fromEntries(
    Object.entries(
      data.meta?.component_sets ??
        data.meta?.componentSets ??
        data.component_sets ??
        data.componentSets ??
        {}
    ).map(([key, summary]) => [key, normalizeComponentSetSummaryRecord(summary, key)])
  );

const normalizeStyleIndex = (
  data: RawFigmaStyleIndexResponse
): RawFigmaScopedFileResponse["styles"] => data.meta?.styles ?? data.styles ?? {};

const buildLightweightIndexCacheKey = (input: {
  fileKey: string;
  fileVersion: string;
}): string => `${input.fileKey}:${input.fileVersion}:lightweight-index:v2`;

const buildNodeCacheKey = (input: {
  fileKey: string;
  fileVersion: string;
  nodeId: string;
}): string => `${input.fileKey}:${input.fileVersion}:${input.nodeId}:detail:v2`;

const buildSemanticHints = (input: {
  roleTerms: string[];
  searchableText: string;
}): string[] => {
  const searchableText = input.searchableText.toLowerCase();
  return input.roleTerms.filter((term) => searchableText.includes(term.toLowerCase()));
};

const buildIndexedComponentRecords = (input: {
  fileKey: string;
  componentSummaries: Record<string, RawFigmaComponentSummary>;
  componentSetSummaries: Record<string, RawFigmaComponentSetSummary>;
}): IndexedFigmaComponentRecord[] => {
  const records: IndexedFigmaComponentRecord[] = Object.entries(
    input.componentSummaries
  ).map(([componentKey, summary]) => {
      const resolvedComponentKey = summary.key ?? componentKey;
      const componentSet = summary.componentSetId
        ? Object.values(input.componentSetSummaries).find(
            (candidate) =>
              candidate.node_id === summary.componentSetId ||
              candidate.key === summary.componentSetId
          )
        : undefined;
      const searchableText = [
        summary.name,
        summary.description ?? "",
        componentSet?.name ?? "",
        componentSet?.description ?? "",
        summary.containing_frame?.containingStateGroup?.name ?? "",
        summary.containing_frame?.pageName ?? ""
      ]
        .filter(Boolean)
        .join(" ");
      const normalizedNameTokens = tokenizeText(searchableText);
      const semanticHints = unique(
        Object.values(ROLE_HINTS).flatMap((roleTerms) =>
          buildSemanticHints({
            roleTerms,
            searchableText
          })
        )
      );

      return {
        componentKey: resolvedComponentKey,
        ...(summary.node_id ? { nodeId: summary.node_id } : {}),
        name: summary.name,
        ...(summary.description ? { description: summary.description } : {}),
        ...(componentSet?.key ? { componentSetKey: componentSet.key } : {}),
        ...(componentSet?.name ? { componentSetName: componentSet.name } : {}),
        ...(componentSet?.node_id ? { componentSetNodeId: componentSet.node_id } : {}),
        ...(summary.containing_frame?.pageName
          ? { pageName: summary.containing_frame.pageName }
          : {}),
        normalizedNameTokens,
        semanticHints,
        variantPropertyNames: [],
        published: true,
        deprecated: normalizedNameTokens.includes("deprecated"),
        remote: false,
        fileKey: input.fileKey,
        sourceKind: "COMPONENT"
      };
    });

  const knownSetNodeIds = new Set(
    records
      .map((record) => record.componentSetNodeId)
      .filter((value): value is string => Boolean(value))
  );
  const syntheticSetRecords = Object.entries(input.componentSetSummaries)
    .filter(([, summary]) => Boolean(summary.node_id))
    .filter(([, summary]) => !knownSetNodeIds.has(summary.node_id as string))
    .map(([fallbackKey, summary]) => {
      const searchableText = [
        summary.name,
        summary.description ?? "",
        summary.containing_frame?.containingStateGroup?.name ?? "",
        summary.containing_frame?.pageName ?? ""
      ]
        .filter(Boolean)
        .join(" ");
      const normalizedNameTokens = tokenizeText(searchableText);
      const semanticHints = unique(
        Object.values(ROLE_HINTS).flatMap((roleTerms) =>
          buildSemanticHints({
            roleTerms,
            searchableText
          })
        )
      );

      return {
        componentKey: summary.key ? `set:${summary.key}` : `set-node:${fallbackKey}`,
        ...(summary.node_id ? { nodeId: summary.node_id } : {}),
        name: summary.name,
        ...(summary.description ? { description: summary.description } : {}),
        ...(summary.key ? { componentSetKey: summary.key } : {}),
        componentSetName: summary.name,
        ...(summary.node_id ? { componentSetNodeId: summary.node_id } : {}),
        ...(summary.containing_frame?.pageName
          ? { pageName: summary.containing_frame.pageName }
          : {}),
        normalizedNameTokens,
        semanticHints,
        variantPropertyNames: [],
        published: Boolean(summary.key),
        deprecated: normalizedNameTokens.includes("deprecated"),
        remote: false,
        fileKey: input.fileKey,
        sourceKind: "COMPONENT_SET" as const
      };
    });

  return stableSortByText(
    [...records, ...syntheticSetRecords],
    (record) => `${record.componentSetName ?? ""}:${record.name}:${record.componentKey}`
  );
};

const scoreMetadataCandidate = (input: {
  record: IndexedFigmaComponentRecord;
  roleTerms: string[];
  roleCount: number;
}): Pick<HydrationCandidate, "retrievalScore" | "priority" | "crossFileEligible"> => {
  const tokenHits = input.roleTerms.filter((term) =>
    input.record.normalizedNameTokens.includes(term)
  ).length;
  const hintHits = input.roleTerms.filter((term) =>
    input.record.semanticHints.includes(term)
  ).length;
  const publicationBonus = input.record.published ? 0.14 : 0;
  const setBonus = input.record.componentSetKey ? 0.08 : 0;
  const repeatedUsageBonus = Math.min(0.18, Math.max(0, input.roleCount - 1) * 0.03);
  const retrievalScore = Number(
    Math.min(
      1,
      tokenHits * 0.28 + hintHits * 0.18 + publicationBonus + setBonus + repeatedUsageBonus
    ).toFixed(4)
  );
  const priority = Number(
    (
      retrievalScore +
      (input.record.published ? 0.2 : 0) +
      (input.record.componentSetKey ? 0.08 : 0)
    ).toFixed(4)
  );

  return {
    retrievalScore,
    priority,
    crossFileEligible: input.record.published && Boolean(input.record.componentKey)
  };
};

const createHydrationTaskId = (record: IndexedFigmaComponentRecord): string =>
  `${record.fileKey}:${record.componentSetNodeId ?? record.nodeId ?? record.componentKey}`;

const rankIndexedCandidates = (input: {
  demandProfile?: SemanticComponentDemandProfile;
  componentRecords: IndexedFigmaComponentRecord[];
  maxComponentFamiliesPerRole: number;
  maxDetailedCandidatesPerRole: number;
  maxTotalDetailedComponents: number;
}): RankedCandidatePlan => {
  const profile = input.demandProfile;
  const baseMetrics: FigmaCatalogLoadingMetrics = {
    publishedComponents: input.componentRecords.length,
    indexedComponents: input.componentRecords.length,
    rawIndexRecords: input.componentRecords.length,
    normalizedRecords: input.componentRecords.length,
    partiallyNormalizedRecords: 0,
    demandedSemanticRoles: profile?.roles.length ?? 0,
    prefilteredCandidates: 0,
    hydratedCandidates: 0,
    eligibleCandidates: 0,
    componentSetsHydrated: 0,
    skippedUnrelatedComponents: 0,
    malformedRecordsSkipped: 0,
    normalizationWarnings: 0,
    publicationEvidenceRetained: 0,
    hydrationMergeFallbacks: 0,
    detailRequestsPlanned: 0,
    detailRequestsStarted: 0,
    detailRequestsCompleted: 0,
    detailRequestsDeduplicated: 0,
    detailRequestsSkippedByEarlyStop: 0,
    metadataOnlyMatches: 0,
    hydrationCacheHits: 0,
    hydrationCacheMisses: 0,
    rateLimitResponses: 0,
    retryCount: 0,
    cooldownMs: 0,
    finalConcurrency: 0,
    hydrationBudgetUsed: 0,
    hydrationBudgetRemaining: input.maxTotalDetailedComponents,
    semanticRolesResolvedWithoutHydration: 0,
    hydrationRequests: 0,
    largestHydrationBatch: 0,
    largestResponseBytes: 0,
    sizeGuardTriggers: 0,
    candidateBudgetReached: false,
    cacheHits: 0,
    cacheMisses: 0
  };

  if (!profile || profile.roles.length === 0) {
    const fallbackRecords = input.componentRecords.slice(0, input.maxTotalDetailedComponents);
    const fallbackSelected = fallbackRecords.map((record) => record.componentKey);
    const fallbackTasks = unique(
      fallbackRecords.map((record) => record.componentSetNodeId ?? record.nodeId).filter(Boolean)
    ).map((nodeId) => ({
      id: `${input.componentRecords[0]?.fileKey ?? "figma"}:${nodeId}`,
      nodeId: nodeId as string,
      priority: 1,
      sourceKind: "COMPONENT" as const,
      componentKeys: fallbackRecords
        .filter((record) => (record.componentSetNodeId ?? record.nodeId) === nodeId)
        .map((record) => record.componentKey),
      attempts: 0
    }));

    return {
      selectedComponentKeys: fallbackSelected,
      selectedComponentSetNodeIds: unique(
        fallbackRecords
          .map((record) => record.componentSetNodeId)
          .filter((value): value is string => Boolean(value))
      ),
      metadataOnlyComponentKeys: [],
      hydrationTasks: fallbackTasks,
      metrics: {
        ...baseMetrics,
        prefilteredCandidates: input.componentRecords.length,
        hydratedCandidates: fallbackSelected.length,
        eligibleCandidates: fallbackSelected.length,
        detailRequestsPlanned: fallbackTasks.length,
        detailRequestsStarted: 0,
        detailRequestsCompleted: 0,
        detailRequestsDeduplicated: Math.max(
          0,
          fallbackSelected.length - fallbackTasks.length
        ),
        detailRequestsSkippedByEarlyStop: 0,
        metadataOnlyMatches: 0,
        hydrationCacheHits: 0,
        hydrationCacheMisses: 0,
        rateLimitResponses: 0,
        retryCount: 0,
        cooldownMs: 0,
        finalConcurrency: DEFAULT_INITIAL_HYDRATION_CONCURRENCY,
        hydrationBudgetUsed: 0,
        hydrationBudgetRemaining: Math.max(
          0,
          input.maxTotalDetailedComponents - fallbackTasks.length
        ),
        semanticRolesResolvedWithoutHydration: 0,
        skippedUnrelatedComponents: Math.max(
          0,
          input.componentRecords.length - fallbackSelected.length
        ),
        candidateBudgetReached:
          fallbackSelected.length < input.componentRecords.length
      }
    };
  }

  const selectedByRole = new Map<
    string,
    HydrationCandidate[]
  >();
  let metadataOnlyMatches = 0;
  let semanticRolesResolvedWithoutHydration = 0;
  let detailRequestsSkippedByEarlyStop = 0;

  for (const role of stableSortByText(profile.roles, (item) => item.role)) {
    const roleTerms = unique([
      ...(ROLE_HINTS[role.role] ?? []),
      ...role.labels.flatMap(tokenizeText),
      ...role.interactionHints.flatMap(tokenizeText)
    ]);
    const ranked = input.componentRecords
      .map((record) => {
        const metadataScore = scoreMetadataCandidate({
          record,
          roleTerms,
          roleCount: role.count
        });
        return {
          record,
          semanticRole: role.role,
          retrievalScore: metadataScore.retrievalScore,
          priority: metadataScore.priority,
          crossFileEligible: metadataScore.crossFileEligible,
          metadataOnly: false,
          sortKey: `${record.componentSetName ?? ""}:${record.name}:${record.componentKey}`
        };
      })
      .filter((candidate) => candidate.retrievalScore > 0)
      .sort((left, right) => {
        if (right.priority !== left.priority) {
          return right.priority - left.priority;
        }
        return left.sortKey.localeCompare(right.sortKey);
      })
      .slice(0, input.maxComponentFamiliesPerRole)
      .slice(
        0,
        Math.max(
          DEFAULT_METADATA_ONLY_CANDIDATES_PER_ROLE,
          input.maxDetailedCandidatesPerRole
        )
      );

    const strongest = ranked[0];
    const secondStrongest = ranked[1];
    const strongMatchReady =
      strongest &&
      strongest.crossFileEligible &&
      strongest.retrievalScore >= DEFAULT_STRONG_MATCH_METADATA_THRESHOLD &&
      strongest.retrievalScore -
        (secondStrongest?.retrievalScore ?? 0) >=
        DEFAULT_STRONG_MATCH_MARGIN;

    if (strongMatchReady && strongest) {
      strongest.metadataOnly = true;
      semanticRolesResolvedWithoutHydration += 1;
      metadataOnlyMatches += 1;
      detailRequestsSkippedByEarlyStop += Math.max(0, ranked.length - 1);
      selectedByRole.set(role.role, [strongest]);
      continue;
    }

    selectedByRole.set(
      role.role,
      ranked.map((candidate, index) => ({
        ...candidate,
        metadataOnly: index >= input.maxDetailedCandidatesPerRole
      }))
    );
    metadataOnlyMatches += ranked.filter((candidate, index) => index >= input.maxDetailedCandidatesPerRole).length;
  }

  const combined = unique(
    [...selectedByRole.values()].flat().map((candidate) => candidate.record.componentKey)
  );
  const selectedCandidates = [...selectedByRole.values()]
    .flat()
    .sort((left, right) => {
      if (right.priority !== left.priority) {
        return right.priority - left.priority;
      }
      return left.record.componentKey.localeCompare(right.record.componentKey);
    });
  const fallbackCombined =
    combined.length > 0
      ? combined
      : input.componentRecords
          .slice(0, input.maxTotalDetailedComponents)
          .map((record) => record.componentKey);
  const selectedComponentKeys = fallbackCombined.slice(
    0,
    input.maxTotalDetailedComponents
  );
  const selectedComponentSetNodeIds = unique(
    input.componentRecords
      .filter((record) => selectedComponentKeys.includes(record.componentKey))
      .map((record) => record.componentSetNodeId ?? record.nodeId)
      .filter((value): value is string => Boolean(value))
  );
  const metadataOnlyComponentKeys = unique(
    selectedCandidates
      .filter((candidate) => candidate.metadataOnly)
      .map((candidate) => candidate.record.componentKey)
  );
  const hydrationTasksById = new Map<string, HydrationTask>();

  for (const candidate of selectedCandidates.filter((item) => !item.metadataOnly)) {
    const nodeId = candidate.record.componentSetNodeId ?? candidate.record.nodeId;
    if (!nodeId) {
      continue;
    }

    const taskId = createHydrationTaskId(candidate.record);
    const existing = hydrationTasksById.get(taskId);
    if (existing) {
      existing.priority = Math.max(existing.priority, candidate.priority);
      existing.componentKeys = unique([
        ...existing.componentKeys,
        candidate.record.componentKey
      ]);
      continue;
    }

    hydrationTasksById.set(taskId, {
      id: taskId,
      nodeId,
      priority: candidate.priority,
      sourceKind: candidate.record.componentSetNodeId ? "COMPONENT_SET" : "COMPONENT",
      componentKeys: [candidate.record.componentKey],
      ...(candidate.record.componentSetKey
        ? { componentSetKey: candidate.record.componentSetKey }
        : {}),
      ...(candidate.record.componentSetNodeId
        ? { componentSetNodeId: candidate.record.componentSetNodeId }
        : {}),
      attempts: 0
    });
  }
  const hydrationTasks = [...hydrationTasksById.values()]
    .sort((left, right) => {
      if (right.priority !== left.priority) {
        return right.priority - left.priority;
      }
      return left.id.localeCompare(right.id);
    })
    .slice(0, input.maxTotalDetailedComponents);
  const budgetRemaining = Math.max(0, input.maxTotalDetailedComponents - hydrationTasks.length);
  const hydratableKeys = new Set(hydrationTasks.flatMap((task) => task.componentKeys));
  const effectiveMetadataOnlyComponentKeys = unique([
    ...metadataOnlyComponentKeys,
    ...selectedComponentKeys.filter((key) => !hydratableKeys.has(key))
  ]);

  const prefilteredCandidates = [...selectedByRole.values()].reduce(
    (total, candidates) => total + candidates.length,
    0
  );

  return {
    selectedComponentKeys,
    selectedComponentSetNodeIds,
    metadataOnlyComponentKeys: effectiveMetadataOnlyComponentKeys,
    hydrationTasks,
    metrics: {
      ...baseMetrics,
      prefilteredCandidates,
      hydratedCandidates: hydrationTasks.length,
      eligibleCandidates: selectedComponentKeys.length,
      componentSetsHydrated: hydrationTasks.filter(
        (task) => task.sourceKind === "COMPONENT_SET"
      ).length,
      detailRequestsPlanned: hydrationTasks.length,
      detailRequestsStarted: 0,
      detailRequestsCompleted: 0,
      detailRequestsDeduplicated: Math.max(0, selectedCandidates.length - hydrationTasksById.size),
      detailRequestsSkippedByEarlyStop,
      metadataOnlyMatches,
      hydrationCacheHits: 0,
      hydrationCacheMisses: 0,
      rateLimitResponses: 0,
      retryCount: 0,
      cooldownMs: 0,
      finalConcurrency: DEFAULT_INITIAL_HYDRATION_CONCURRENCY,
      hydrationBudgetUsed: 0,
      hydrationBudgetRemaining: budgetRemaining,
      semanticRolesResolvedWithoutHydration,
      skippedUnrelatedComponents: Math.max(
        0,
        input.componentRecords.length - selectedComponentKeys.length
      ),
      candidateBudgetReached:
        hydrationTasks.length < hydrationTasksById.size ||
        selectedComponentKeys.length < Math.max(combined.length, fallbackCombined.length)
    }
  };
};

const toEndpointCategory = (
  category: string | undefined
): NonNullable<RawFigmaEndpointResult<unknown>["error"]>["category"] => {
  switch (category) {
    case "figma_authentication":
      return "AUTHENTICATION";
    case "figma_authorization":
      return "AUTHORIZATION";
    case "figma_bad_request":
      return "BAD_REQUEST";
    case "figma_not_found":
    case "figma_source_access":
      return "NOT_FOUND";
    case "figma_rate_limit":
      return "RATE_LIMIT";
    case "figma_remote_service":
      return "REMOTE_SERVICE";
    case "figma_timeout":
    case "figma_network":
      return "NETWORK";
    case "figma_invalid_json":
      return "PARSE";
    default:
      return "UNKNOWN";
  }
};

const toEndpointFailure = (
  endpoint:
    | "FILE"
    | "COMPONENTS"
    | "COMPONENT_SETS"
    | "DETAILS"
    | "STYLES"
    | "VARIABLES",
  error: DomainError
): RawFigmaEndpointResult<never> => ({
  endpoint,
  status: "FAILED",
  ...(typeof error.details?.httpStatus === "number"
    ? { httpStatus: error.details.httpStatus }
    : {}),
  ...(typeof error.details?.pathCategory === "string"
    ? { pathCategory: error.details.pathCategory }
    : {}),
  ...(typeof error.details?.requestedIdCount === "number"
    ? { requestedIdCount: error.details.requestedIdCount }
    : {}),
  ...(typeof error.details?.responseBytes === "number"
    ? { responseBytes: error.details.responseBytes }
    : {}),
  ...(typeof error.details?.elapsedMs === "number"
    ? { elapsedMs: error.details.elapsedMs }
    : {}),
  ...(typeof error.details?.safeSizeGuardTriggered === "boolean"
    ? { safeSizeGuardTriggered: error.details.safeSizeGuardTriggered }
    : {}),
  ...(typeof error.details?.parsingSucceeded === "boolean"
    ? { parsingSucceeded: error.details.parsingSucceeded }
    : {}),
  ...(typeof error.details?.parsedRecordCount === "number"
    ? { parsedRecordCount: error.details.parsedRecordCount }
    : {}),
  ...(typeof error.details?.required === "boolean"
    ? { required: error.details.required }
    : {}),
  error: {
    code: error.code,
    category: toEndpointCategory(
      typeof error.details?.category === "string" ? error.details.category : undefined
    ),
    message: error.message,
    retryable: error.retryable
  }
});

const toStageFailure = (
  result: RawFigmaEndpointResult<unknown>,
  stage: string,
  optional: boolean
): NonNullable<RawFigmaSourceBundle["partialFailures"]>[number] => ({
  stage,
  retryable: result.error?.retryable ?? false,
  message: result.error?.message ?? "Figma endpoint failed.",
  endpoint: result.endpoint,
  ...(result.error?.code ? { code: result.error.code } : {}),
  ...(result.error?.category ? { category: result.error.category } : {}),
  ...(typeof result.httpStatus === "number" ? { httpStatus: result.httpStatus } : {}),
  ...(typeof result.pathCategory === "string" ? { pathCategory: result.pathCategory } : {}),
  ...(typeof result.requestedIdCount === "number"
    ? { requestedIdCount: result.requestedIdCount }
    : {}),
  ...(typeof result.responseBytes === "number"
    ? { responseBytes: result.responseBytes }
    : {}),
  ...(typeof result.elapsedMs === "number" ? { elapsedMs: result.elapsedMs } : {}),
  ...(typeof result.safeSizeGuardTriggered === "boolean"
    ? { safeSizeGuardTriggered: result.safeSizeGuardTriggered }
    : {}),
  ...(typeof result.parsingSucceeded === "boolean"
    ? { parsingSucceeded: result.parsingSucceeded }
    : {}),
  ...(typeof result.parsedRecordCount === "number"
    ? { parsedRecordCount: result.parsedRecordCount }
    : {}),
  ...(typeof result.required === "boolean" ? { required: result.required } : {}),
  optional
});

const buildScopedDocument = (
  document: RawFigmaNode,
  detailedNodes: RawFigmaNode[],
  metadataOnlyNodes: RawFigmaNode[],
  pageReferences: Map<string, FigmaPageReference>,
  publicationRecords: IndexedFigmaComponentRecord[],
  componentSetSummaries: Record<string, RawFigmaComponentSetSummary>,
  fileKey: string
): {
  document: RawFigmaNode;
  publicationEvidenceRetained: number;
  hydrationMergeFallbacks: number;
} => {
  const pages = (document.children ?? [])
    .filter((child) => child.type === "CANVAS")
    .map((page) => ({
      ...page,
      children: [] as RawFigmaNode[]
    }));
  const pagesById = new Map(pages.map((page) => [page.id, page]));
  const pagesByName = new Map(pages.map((page) => [page.name, page]));
  const unmatched: RawFigmaNode[] = [];
  const publicationByNodeId = new Map(
    publicationRecords
      .filter((record) => Boolean(record.nodeId))
      .map((record) => [record.nodeId as string, record] as const)
  );
  const componentSetByNodeId = new Map(
    Object.values(componentSetSummaries)
      .filter((summary): summary is RawFigmaComponentSetSummary & { node_id: string } =>
        Boolean(summary.node_id)
      )
      .map((summary) => [summary.node_id, summary] as const)
  );
  let publicationEvidenceRetained = 0;
  let hydrationMergeFallbacks = 0;

  const seenNodeIds = new Set<string>();

  for (const node of [...detailedNodes, ...metadataOnlyNodes]) {
    if (seenNodeIds.has(node.id)) {
      continue;
    }
    seenNodeIds.add(node.id);
    const publicationRecord = publicationByNodeId.get(node.id);
    const componentSetSummary = componentSetByNodeId.get(node.id);
    const publicationComponentSetKey =
      publicationRecord?.componentSetKey ?? componentSetSummary?.key;
    const publicationEvidence: RawFigmaNode["publicationEvidence"] =
      publicationRecord || componentSetSummary
        ? {
            ...(publicationRecord?.sourceKind === "COMPONENT" &&
            publicationRecord.componentKey
              ? { componentKey: publicationRecord.componentKey }
              : {}),
            ...(typeof publicationComponentSetKey === "string" &&
            publicationComponentSetKey.length > 0
              ? {
                  componentSetKey: publicationComponentSetKey
                }
              : {}),
            sourceFileKey: fileKey,
            sourceKind:
              publicationRecord?.sourceKind === "COMPONENT_SET"
                ? "PUBLISHED_COMPONENT_SET"
                : publicationRecord?.published
                  ? "PUBLISHED_COMPONENT"
                  : "LOCAL_MAIN_COMPONENT",
            publishedEvidence: {
              componentsEndpoint: Boolean(publicationRecord),
              componentSetsEndpoint: Boolean(publicationComponentSetKey),
              componentDetailEndpoint: Boolean(publicationRecord)
            },
            usableComponentKey: Boolean(publicationRecord?.componentKey),
            ...(typeof publicationRecord?.remote === "boolean"
              ? { remoteMetadata: publicationRecord.remote }
              : {}),
            publicationStatus:
              publicationRecord?.published || componentSetSummary?.key
                ? "PUBLISHED"
                : publicationRecord
                  ? "UNVERIFIED"
                  : "LOCAL_ONLY",
            diagnostics: node.publicationEvidence?.diagnostics ?? []
          }
        : undefined;
    const enrichedNode: RawFigmaNode =
      publicationRecord || componentSetSummary
        ? {
            ...node,
            ...(publicationRecord?.componentKey && !node.key
              ? (hydrationMergeFallbacks += 1, { key: publicationRecord.componentKey })
              : {}),
            ...(typeof publicationRecord?.remote === "boolean" && node.remote === undefined
              ? (hydrationMergeFallbacks += 1, { remote: publicationRecord.remote })
              : {}),
            ...(publicationEvidence ? { publicationEvidence } : {})
          }
        : node;
    if (publicationEvidence) {
      publicationEvidenceRetained += 1;
    }
    const pageReference = pageReferences.get(node.id);
    const targetPage =
      (pageReference?.pageId ? pagesById.get(pageReference.pageId) : undefined) ??
      (pageReference?.pageName ? pagesByName.get(pageReference.pageName) : undefined);

    if (targetPage) {
      targetPage.children = [...(targetPage.children ?? []), enrichedNode];
      continue;
    }

    unmatched.push(enrichedNode);
  }

  return {
    document: {
      ...document,
      children: unmatched.length > 0 ? [...pages, ...unmatched] : pages
    },
    publicationEvidenceRetained,
    hydrationMergeFallbacks
  };
};

const countParsedRecords = (value: unknown): number => {
  if (!value || typeof value !== "object") {
    return 0;
  }

  const candidate = value as Record<string, unknown>;

  if (candidate.nodes && typeof candidate.nodes === "object") {
    return Object.keys(candidate.nodes as Record<string, unknown>).length;
  }

  if (candidate.meta && typeof candidate.meta === "object") {
    const meta = candidate.meta as Record<string, unknown>;
    if (meta.components && typeof meta.components === "object") {
      return Object.keys(meta.components as Record<string, unknown>).length;
    }
    if (meta.component_sets && typeof meta.component_sets === "object") {
      return Object.keys(meta.component_sets as Record<string, unknown>).length;
    }
    if (meta.componentSets && typeof meta.componentSets === "object") {
      return Object.keys(meta.componentSets as Record<string, unknown>).length;
    }
    if (meta.styles && typeof meta.styles === "object") {
      return Array.isArray(meta.styles)
        ? meta.styles.length
        : Object.keys(meta.styles as Record<string, unknown>).length;
    }
    if (meta.variables && Array.isArray(meta.variables)) {
      return meta.variables.length;
    }
    if (meta.variableCollections && Array.isArray(meta.variableCollections)) {
      return meta.variableCollections.length;
    }
  }

  if (candidate.components && typeof candidate.components === "object") {
    return Object.keys(candidate.components as Record<string, unknown>).length;
  }
  if (candidate.componentSets && typeof candidate.componentSets === "object") {
    return Object.keys(candidate.componentSets as Record<string, unknown>).length;
  }
  if (candidate.component_sets && typeof candidate.component_sets === "object") {
    return Object.keys(candidate.component_sets as Record<string, unknown>).length;
  }
  if (candidate.styles && typeof candidate.styles === "object") {
    return Array.isArray(candidate.styles)
      ? candidate.styles.length
      : Object.keys(candidate.styles as Record<string, unknown>).length;
  }

  return 0;
};

export class FixtureFigmaApiClient implements FigmaApiClient {
  public async getSourceBundle(
    fileKey: string,
    _options?: {
      demandProfile?: SemanticComponentDemandProfile;
    }
  ): Promise<Result<RawFigmaSourceBundle, DomainError>> {
    const fixture = createFixtureFigmaSourceBundle();

    if (fixture.fileKey !== fileKey) {
      return err(
        new FigmaDomainError({
          code: "FIGMA_CATALOG_ERROR",
          message: `No fixture Figma source is available for file key "${fileKey}".`
        })
      );
    }

    return ok(fixture);
  }

  public async validateFileAccess(
    fileKey: string
  ): Promise<Result<{ fileKey: string; httpStatus: number }, DomainError>> {
    const normalizedFileKey = normalizeFigmaFileKey(fileKey);

    if (!normalizedFileKey.ok) {
      return normalizedFileKey;
    }

    const fixture = createFixtureFigmaSourceBundle();

    if (fixture.fileKey !== normalizedFileKey.value) {
      return err(
        new FigmaDomainError({
          code: "FIGMA_CATALOG_ERROR",
          message: "The configured Figma file was not found.",
          details: {
            httpStatus: 404,
            category: "figma_source_access"
          }
        })
      );
    }

    return ok({
      fileKey: normalizedFileKey.value,
      httpStatus: 200
    });
  }
}

export class HttpFigmaApiClient implements FigmaApiClient {
  public constructor(
    private readonly options: {
      apiBaseUrl: string;
      accessToken?: string;
      requestTimeoutMs: number;
      maxRetries: number;
      maxResponseBytes?: number;
      nodeBatchSize?: number;
      nodeBatchConcurrency?: number;
      maxDetailedCandidatesPerRole?: number;
      maxTotalDetailedComponents?: number;
    }
  ) {}

  public async getSourceBundle(
    fileKey: string,
    options?: {
      demandProfile?: SemanticComponentDemandProfile;
    }
  ): Promise<Result<RawFigmaSourceBundle, DomainError>> {
    const normalizedFileKey = normalizeFigmaFileKey(fileKey);

    if (!normalizedFileKey.ok) {
      return normalizedFileKey;
    }

    const headers = this.buildAuthHeaders();
    if (!headers.ok) {
      return headers;
    }

    const fileResult = await this.fetchJsonWithRetry<RawFigmaScopedFileResponse>(
      `${this.options.apiBaseUrl}/v1/files/${normalizedFileKey.value}?depth=${DEFAULT_SCOPED_FILE_DEPTH}`,
      headers.value,
      {
        endpoint: "FILE",
        category: "figma_source_access"
      }
    );

    if (!fileResult.ok) {
      return fileResult;
    }

    const indexCacheKey = buildLightweightIndexCacheKey({
      fileKey: normalizedFileKey.value,
      fileVersion: fileResult.value.data.version
    });
    const cachedIndex = lightweightIndexCache.get(indexCacheKey);
    const componentsResult = cachedIndex
      ? ok({
          status: 200,
          data: {
            components: cachedIndex.componentSummaries
          } as RawFigmaComponentIndexResponse,
          telemetry: {
            pathCategory: "FILE_COMPONENTS",
            responseBytes: 0,
            elapsedMs: 0,
            safeSizeGuardTriggered: false,
            parsingSucceeded: true,
            parsedRecordCount: Object.keys(cachedIndex.componentSummaries).length,
            required: true
          } satisfies FigmaFetchTelemetry
        })
      : await this.fetchJsonWithRetry<RawFigmaComponentIndexResponse>(
          `${this.options.apiBaseUrl}/v1/files/${normalizedFileKey.value}/components`,
          headers.value,
          {
            endpoint: "COMPONENTS",
            category: "figma_components"
          }
        );

    if (!componentsResult.ok) {
      return componentsResult;
    }

    const componentSetsResult = cachedIndex
      ? ok({
          status: 200,
          data: {
            component_sets: cachedIndex.componentSetSummaries
          } as RawFigmaComponentSetIndexResponse,
          telemetry: {
            pathCategory: "FILE_COMPONENT_SETS",
            responseBytes: 0,
            elapsedMs: 0,
            safeSizeGuardTriggered: false,
            parsingSucceeded: true,
            parsedRecordCount: Object.keys(cachedIndex.componentSetSummaries).length,
            required: true
          } satisfies FigmaFetchTelemetry
        })
      : await this.fetchJsonWithRetry<RawFigmaComponentSetIndexResponse>(
          `${this.options.apiBaseUrl}/v1/files/${normalizedFileKey.value}/component_sets`,
          headers.value,
          {
            endpoint: "COMPONENT_SETS",
            category: "figma_component_sets"
          }
        );

    if (!componentSetsResult.ok) {
      return componentSetsResult;
    }

    const stylesResult = await this.fetchJsonWithRetry<RawFigmaStyleIndexResponse>(
      `${this.options.apiBaseUrl}/v1/files/${normalizedFileKey.value}/styles`,
      headers.value,
      {
        endpoint: "STYLES",
        optionalStage: true,
        category: "figma_styles"
      }
    );

    const componentSummaries =
      cachedIndex?.componentSummaries ??
      (() => {
        const endpointComponents = normalizeComponentIndex(componentsResult.value.data);
        const fileComponents = Object.fromEntries(
          Object.entries(fileResult.value.data.components ?? {}).map(([key, summary]) => [
            key,
            normalizeComponentSummaryRecord(summary, key)
          ])
        );
        return Object.keys(endpointComponents).length > 0
          ? endpointComponents
          : fileComponents;
      })();
    const componentSetSummaries =
      cachedIndex?.componentSetSummaries ??
      (() => {
        const endpointComponentSets = normalizeComponentSetIndex(
          componentSetsResult.value.data
        );
        const fileComponentSets = Object.fromEntries(
          Object.entries(fileResult.value.data.componentSets ?? {}).map(
            ([key, summary]) => [key, normalizeComponentSetSummaryRecord(summary, key)]
          )
        );
        return Object.keys(endpointComponentSets).length > 0
          ? endpointComponentSets
          : fileComponentSets;
      })();
    const componentRecords =
      cachedIndex?.componentRecords ??
      buildIndexedComponentRecords({
        fileKey: normalizedFileKey.value,
        componentSummaries,
        componentSetSummaries
      });
    if (!cachedIndex) {
      lightweightIndexCache.set(indexCacheKey, {
        fileKey: normalizedFileKey.value,
        fileVersion: fileResult.value.data.version,
        componentRecords,
        componentSummaries,
        componentSetSummaries
      });
    }

    const selectedCandidates = rankIndexedCandidates({
      ...(options?.demandProfile ? { demandProfile: options.demandProfile } : {}),
      componentRecords,
      maxComponentFamiliesPerRole: DEFAULT_MAX_COMPONENT_FAMILIES_PER_ROLE,
      maxDetailedCandidatesPerRole: this.getMaxDetailedCandidatesPerRole(),
      maxTotalDetailedComponents: this.getMaxTotalDetailedComponents()
    });
    const selectedComponentKeySet = new Set(selectedCandidates.selectedComponentKeys);
    const metadataOnlyKeySet = new Set(selectedCandidates.metadataOnlyComponentKeys);
    const selectedComponentRecords = componentRecords.filter((record) =>
      selectedComponentKeySet.has(record.componentKey)
    );
    const pageReferences = new Map<string, FigmaPageReference>([
      ...selectedComponentRecords
        .filter((record): record is IndexedFigmaComponentRecord & { nodeId: string } =>
          Boolean(record.nodeId)
        )
        .map((record): [string, FigmaPageReference] => [
          record.nodeId,
          {
            ...(record.pageName ? { pageName: record.pageName } : {})
          }
        ]),
      ...Object.values(componentSetSummaries)
        .filter((item): item is RawFigmaComponentSetSummary & { node_id: string } =>
          Boolean(item.node_id)
        )
        .map(
          (item): [string, FigmaPageReference] => [item.node_id, createPageReference(item)]
        )
    ]);
    const detailedNodesResult = await this.fetchNodesByBatch(
      normalizedFileKey.value,
      fileResult.value.data.version,
      selectedCandidates.hydrationTasks,
      headers.value,
      selectedCandidates.metrics
    );

    if (!detailedNodesResult.ok) {
      return detailedNodesResult;
    }

    const variablesResult = await this.fetchJsonWithRetry<{
      meta?: {
        variableCollections?: RawFigmaSourceBundle["variableCollections"];
        variables?: RawFigmaSourceBundle["variables"];
      };
    }>(
      `${this.options.apiBaseUrl}/v1/files/${normalizedFileKey.value}/variables/local`,
      headers.value,
      {
        endpoint: "VARIABLES",
        optionalStage: true,
        category: "figma_variables"
      }
    );

    const endpointResults: Array<RawFigmaEndpointResult<unknown>> = [
      {
        endpoint: "FILE",
        status: "SUCCESS",
        httpStatus: fileResult.value.status,
        ...fileResult.value.telemetry
      },
      {
        endpoint: "COMPONENTS",
        status: "SUCCESS",
        httpStatus: componentsResult.value.status,
        ...componentsResult.value.telemetry
      },
      {
        endpoint: "COMPONENT_SETS",
        status: "SUCCESS",
        httpStatus: componentSetsResult.value.status,
        ...componentSetsResult.value.telemetry
      },
      ...detailedNodesResult.value.endpointResults
    ];
    const partialFailures = [];
    let variableCollections: RawFigmaSourceBundle["variableCollections"] = [];
    let variables: RawFigmaSourceBundle["variables"] = [];
    let styles: RawFigmaSourceBundle["styles"] = [];

    if (stylesResult.ok) {
      styles = normalizeStyles(normalizeStyleIndex(stylesResult.value.data));
      endpointResults.push({
        endpoint: "STYLES",
        status: "SUCCESS",
        httpStatus: stylesResult.value.status,
        ...stylesResult.value.telemetry
      });
    } else {
      const endpointFailure = toEndpointFailure("STYLES", stylesResult.error);
      endpointResults.push({
        ...endpointFailure,
        status: "WARNING"
      });
      partialFailures.push(
        toStageFailure(
          {
            ...endpointFailure,
            status: "WARNING"
          },
          "styles",
          true
        )
      );
    }

    if (variablesResult.ok) {
      variableCollections = variablesResult.value.data.meta?.variableCollections ?? [];
      variables = variablesResult.value.data.meta?.variables ?? [];
      endpointResults.push({
        endpoint: "VARIABLES",
        status: "SUCCESS",
        httpStatus: variablesResult.value.status,
        ...variablesResult.value.telemetry
      });
    } else {
      const endpointFailure = toEndpointFailure("VARIABLES", variablesResult.error);
      endpointResults.push({
        ...endpointFailure,
        status: "WARNING"
      });
      partialFailures.push(
        toStageFailure(
          {
            ...endpointFailure,
            status: "WARNING"
          },
          "variables",
          true
        )
      );
    }

    const scopedDocument = buildScopedDocument(
      fileResult.value.data.document,
      detailedNodesResult.value.nodes,
      selectedComponentRecords
        .filter((record) => metadataOnlyKeySet.has(record.componentKey))
        .map((record) =>
          createMetadataOnlyNode({
            fileKey: normalizedFileKey.value,
            record
          })
        ),
      pageReferences,
      selectedComponentRecords,
      componentSetSummaries,
      normalizedFileKey.value
    );

    return ok({
      fileKey: normalizedFileKey.value,
      fileName: fileResult.value.data.name,
      fileVersion: fileResult.value.data.version,
      lastModified: fileResult.value.data.lastModified,
      editorType: fileResult.value.data.editorType ?? "figma",
      document: scopedDocument.document,
      variableCollections,
      variables,
      styles,
      partialFailures: [
        ...partialFailures,
        ...detailedNodesResult.value.partialFailures
      ],
      endpointResults,
      loadingMetrics: {
        ...selectedCandidates.metrics,
        publishedComponents: Object.keys(componentSummaries).length,
        indexedComponents: componentRecords.length,
        rawIndexRecords: componentRecords.length,
        normalizedRecords:
          detailedNodesResult.value.nodes.length + selectedCandidates.metadataOnlyComponentKeys.length,
        hydratedCandidates: detailedNodesResult.value.nodes.length,
        eligibleCandidates: selectedCandidates.selectedComponentKeys.length,
        componentSetsHydrated: detailedNodesResult.value.nodes.filter(
          (node) => node.type === "COMPONENT_SET"
        ).length,
        publicationEvidenceRetained: scopedDocument.publicationEvidenceRetained,
        hydrationMergeFallbacks: scopedDocument.hydrationMergeFallbacks,
        detailRequestsStarted: detailedNodesResult.value.requestCount,
        detailRequestsCompleted: detailedNodesResult.value.completedRequestCount,
        detailRequestsPlanned: detailedNodesResult.value.plannedRequests,
        detailRequestsDeduplicated: detailedNodesResult.value.deduplicatedRequests,
        detailRequestsSkippedByEarlyStop: detailedNodesResult.value.skippedByEarlyStop,
        metadataOnlyMatches: detailedNodesResult.value.metadataOnlyMatches,
        hydrationCacheHits: detailedNodesResult.value.cacheHits,
        hydrationCacheMisses: detailedNodesResult.value.cacheMisses,
        rateLimitResponses: detailedNodesResult.value.rateLimitResponses,
        retryCount: detailedNodesResult.value.retryCount,
        cooldownMs: detailedNodesResult.value.cooldownMs,
        finalConcurrency: detailedNodesResult.value.finalConcurrency,
        hydrationBudgetUsed: detailedNodesResult.value.hydrationBudgetUsed,
        hydrationBudgetRemaining: detailedNodesResult.value.hydrationBudgetRemaining,
        semanticRolesResolvedWithoutHydration:
          detailedNodesResult.value.semanticRolesResolvedWithoutHydration,
        hydrationRequests: detailedNodesResult.value.requestCount,
        largestHydrationBatch: detailedNodesResult.value.largestBatch,
        largestResponseBytes: Math.max(
          detailedNodesResult.value.largestResponseBytes,
          fileResult.value.telemetry.responseBytes,
          componentsResult.value.telemetry.responseBytes,
          componentSetsResult.value.telemetry.responseBytes,
          stylesResult.ok ? stylesResult.value.telemetry.responseBytes : 0,
          variablesResult.ok ? variablesResult.value.telemetry.responseBytes : 0
        ),
        sizeGuardTriggers:
          detailedNodesResult.value.sizeGuardTriggers +
          [
            fileResult.value.telemetry,
            componentsResult.value.telemetry,
            componentSetsResult.value.telemetry,
            ...(stylesResult.ok ? [stylesResult.value.telemetry] : []),
            ...(variablesResult.ok ? [variablesResult.value.telemetry] : [])
          ].filter((telemetry) => telemetry.safeSizeGuardTriggered).length,
        cacheHits:
          selectedCandidates.metrics.cacheHits + detailedNodesResult.value.cacheHits,
        cacheMisses:
          selectedCandidates.metrics.cacheMisses + detailedNodesResult.value.cacheMisses
      }
    });
  }

  public async validateFileAccess(
    fileKey: string
  ): Promise<Result<{ fileKey: string; httpStatus: number }, DomainError>> {
    const normalizedFileKey = normalizeFigmaFileKey(fileKey);

    if (!normalizedFileKey.ok) {
      return normalizedFileKey;
    }

    const headers = this.buildAuthHeaders();
    if (!headers.ok) {
      return headers;
    }

    const result = await this.fetchJsonWithRetry<{ name: string }>(
      `${this.options.apiBaseUrl}/v1/files/${normalizedFileKey.value}?depth=1`,
      headers.value,
      {
        endpoint: "FILE",
        category: "figma_source_access"
      }
    );

    if (!result.ok) {
      return result;
    }

    return ok({
      fileKey: normalizedFileKey.value,
      httpStatus: result.value.status
    });
  }

  private buildAuthHeaders(): Result<Record<string, string>, DomainError> {
    if (!this.options.accessToken) {
      return err(
        new FigmaDomainError({
          code: "AUTHENTICATION_REFERENCE_ERROR",
          message: "Missing Figma access token.",
          details: {
            category: "figma_authentication"
          }
        })
      );
    }

    return ok({
      "X-Figma-Token": this.options.accessToken
    });
  }

  private getMaxResponseBytes(): number {
    return this.options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
  }

  private getNodeBatchSize(): number {
    return this.options.nodeBatchSize ?? DEFAULT_NODE_BATCH_SIZE;
  }

  private getNodeBatchConcurrency(): number {
    return this.options.nodeBatchConcurrency ?? DEFAULT_MAX_NODE_BATCH_CONCURRENCY;
  }

  private getMaxDetailedCandidatesPerRole(): number {
    return (
      this.options.maxDetailedCandidatesPerRole ??
      DEFAULT_MAX_DETAILED_CANDIDATES_PER_ROLE
    );
  }

  private getMaxTotalDetailedComponents(): number {
    return (
      this.options.maxTotalDetailedComponents ??
      DEFAULT_MAX_TOTAL_DETAILED_COMPONENTS
    );
  }

  private async fetchNodesByBatch(
    fileKey: string,
    fileVersion: string,
    tasks: HydrationTask[],
    headers: Record<string, string>,
    planningMetrics: FigmaCatalogLoadingMetrics
  ): Promise<Result<NodeHydrationOutcome, DomainError>> {
    if (tasks.length === 0) {
      return ok({
        nodes: [],
        partialFailures: [],
        endpointResults: [],
        cacheHits: 0,
        cacheMisses: 0,
        plannedRequests: 0,
        requestCount: 0,
        completedRequestCount: 0,
        deduplicatedRequests: planningMetrics.detailRequestsDeduplicated,
        skippedByEarlyStop: planningMetrics.detailRequestsSkippedByEarlyStop,
        metadataOnlyMatches: planningMetrics.metadataOnlyMatches,
        rateLimitResponses: 0,
        retryCount: 0,
        cooldownMs: 0,
        finalConcurrency: DEFAULT_INITIAL_HYDRATION_CONCURRENCY,
        hydrationBudgetUsed: 0,
        hydrationBudgetRemaining: planningMetrics.hydrationBudgetRemaining,
        semanticRolesResolvedWithoutHydration:
          planningMetrics.semanticRolesResolvedWithoutHydration,
        largestBatch: 0,
        largestResponseBytes: 0,
        sizeGuardTriggers: 0
      });
    }

    const orderedTasks = [...tasks].sort((left, right) => {
      if (right.priority !== left.priority) {
        return right.priority - left.priority;
      }
      return left.id.localeCompare(right.id);
    });
    const cachedNodes: RawFigmaNode[] = [];
    const queuedTasks: HydrationTask[] = [];
    const deduplicated = new Set<string>();

    for (const task of orderedTasks) {
      if (deduplicated.has(task.id)) {
        continue;
      }
      deduplicated.add(task.id);
      const nodeId = task.nodeId;
      const cachedNode = nodeDetailCache.get(
        buildNodeCacheKey({
          fileKey,
          fileVersion,
          nodeId
        })
      );
      if (cachedNode) {
        cachedNodes.push(cachedNode);
      } else {
        queuedTasks.push(task);
      }
    }

    const nodes: RawFigmaNode[] = [];
    const partialFailures: NonNullable<RawFigmaSourceBundle["partialFailures"]> = [];
    const endpointResults: Array<RawFigmaEndpointResult<unknown>> = [];
    let requestCount = 0;
    let largestBatch = 0;
    let largestResponseBytes = 0;
    let sizeGuardTriggers = 0;
    const governor: FigmaRateLimitState = {
      requestsStarted: 0,
      requestsCompleted: 0,
      requestsRateLimited: 0,
      currentConcurrency: Math.min(
        this.getNodeBatchConcurrency(),
        DEFAULT_INITIAL_HYDRATION_CONCURRENCY
      ),
      retriesPerformed: 0,
      budgetRemaining:
        planningMetrics.detailRequestsPlanned + planningMetrics.hydrationBudgetRemaining
    };
    let cooldownMs = 0;
    let healthyCompletions = 0;
    const maxConcurrency = this.getNodeBatchConcurrency();
    const queue = [...queuedTasks];

    while (queue.length > 0) {
      if (governor.budgetRemaining <= 0) {
        partialFailures.push({
          stage: "details",
          code: "FIGMA_DETAIL_HYDRATION_BUDGET_REACHED",
          category: "RATE_LIMIT",
          retryable: false,
          message:
            "The bounded Figma detail hydration budget was exhausted, so Wyndrom continued with the candidate details already available.",
          endpoint: "DETAILS",
          optional: true,
          pathCategory: this.toPathCategory("DETAILS"),
          required: false
        });
        break;
      }

      if (governor.cooldownUntil && governor.cooldownUntil > Date.now()) {
        const waitMs = governor.cooldownUntil - Date.now();
        cooldownMs += waitMs;
        await sleep(waitMs);
      }

      const batch = queue.splice(
        0,
        Math.max(
          1,
          Math.min(queue.length, governor.currentConcurrency, governor.budgetRemaining)
        )
      );
      const batchResults = await Promise.all(
        batch.map(async (task) => {
          governor.requestsStarted += 1;
          governor.budgetRemaining = Math.max(0, governor.budgetRemaining - 1);
          const params = new URLSearchParams({
            ids: task.nodeId
          });
          const batchResult = await this.fetchJsonForScheduler<RawFigmaNodesResponse>(
            `${this.options.apiBaseUrl}/v1/files/${fileKey}/nodes?${params.toString()}`,
            headers,
            {
              endpoint: "DETAILS",
              optionalStage: true,
              category: "figma_targeted_nodes"
            }
          );
          return {
            task,
            result: batchResult
          };
        })
      );

      for (const batchResult of batchResults) {
        requestCount += 1;
        largestBatch = Math.max(largestBatch, batch.length);

        if (!batchResult.result.ok) {
          const error = batchResult.result.error;
          largestResponseBytes = Math.max(
            largestResponseBytes,
            Number(error.details?.responseBytes ?? 0)
          );
          sizeGuardTriggers += error.details?.safeSizeGuardTriggered ? 1 : 0;

          if (
            error.code === "FIGMA_RATE_LIMITED" &&
            batchResult.task.attempts + 1 < DEFAULT_MAX_HYDRATION_RETRIES
          ) {
            governor.requestsRateLimited += 1;
            governor.retriesPerformed += 1;
            governor.currentConcurrency = DEFAULT_INITIAL_HYDRATION_CONCURRENCY;
            healthyCompletions = 0;
            const waitMs = this.resolveRateLimitDelayMs(
              error.details?.retryAfterMs,
              batchResult.task.attempts + 1
            );
            governor.cooldownUntil = Date.now() + waitMs;
            queue.unshift({
              ...batchResult.task,
              attempts: batchResult.task.attempts + 1
            });
            continue;
          }

          const endpointFailure = toEndpointFailure("DETAILS", error);
          partialFailures.push(
            toStageFailure(
              {
                ...endpointFailure,
                status: "WARNING"
              },
              "details",
              true
            )
          );
          endpointResults.push({
            ...endpointFailure,
            status: "WARNING"
          });
          continue;
        }

        governor.requestsCompleted += 1;
        healthyCompletions += 1;
        delete governor.cooldownUntil;
        if (
          healthyCompletions >= 4 &&
          governor.currentConcurrency < maxConcurrency
        ) {
          governor.currentConcurrency += 1;
          healthyCompletions = 0;
        }

        const successfulResult = batchResult.result.value;
        const returnedNodes = [batchResult.task.nodeId]
          .map((nodeId) => successfulResult.data.nodes?.[nodeId]?.document)
          .filter((node): node is RawFigmaNode => Boolean(node));

        for (const node of returnedNodes) {
          nodeDetailCache.set(
            buildNodeCacheKey({
              fileKey,
              fileVersion,
              nodeId: node.id
            }),
            node
          );
        }

        nodes.push(...returnedNodes);
        endpointResults.push({
          endpoint: "DETAILS",
          status: "SUCCESS",
          httpStatus: successfulResult.status,
          ...successfulResult.telemetry
        });
        largestResponseBytes = Math.max(
          largestResponseBytes,
          successfulResult.telemetry.responseBytes
        );
        sizeGuardTriggers += successfulResult.telemetry.safeSizeGuardTriggered ? 1 : 0;
      }
    }

    if (nodes.length === 0 && partialFailures.length > 0) {
      const primaryFailure = partialFailures[0];
      return err(
        new FigmaDomainError({
          code: "FIGMA_CANDIDATE_HYDRATION_FAILED",
          message:
            primaryFailure?.message ?? "Figma candidate detail hydration failed.",
          retryable: partialFailures.some((failure) => failure.retryable),
          details: {
            category: "figma_targeted_nodes",
            pathCategory: "FILE_NODES_DETAIL",
            required: true,
            discoveryPhase: "DETAIL_HYDRATION",
            ...(primaryFailure?.code ? { underlyingCode: primaryFailure.code } : {}),
            detailRequestsPlanned: tasks.length,
            detailRequestsStarted: requestCount,
            detailRequestsCompleted: governor.requestsCompleted,
            rateLimitResponses: governor.requestsRateLimited,
            retryCount: governor.retriesPerformed,
            sizeGuardTriggers,
            usableComponentsRetained: cachedNodes.length
          }
        })
      );
    }

    return ok({
      nodes: [...cachedNodes, ...nodes],
      partialFailures,
      endpointResults,
      cacheHits: cachedNodes.length,
      cacheMisses: queuedTasks.length,
      plannedRequests: tasks.length,
      requestCount,
      completedRequestCount: governor.requestsCompleted,
      deduplicatedRequests: planningMetrics.detailRequestsDeduplicated,
      skippedByEarlyStop: planningMetrics.detailRequestsSkippedByEarlyStop,
      metadataOnlyMatches: planningMetrics.metadataOnlyMatches,
      rateLimitResponses: governor.requestsRateLimited,
      retryCount: governor.retriesPerformed,
      cooldownMs,
      finalConcurrency: governor.currentConcurrency,
      hydrationBudgetUsed:
        planningMetrics.detailRequestsPlanned +
        planningMetrics.hydrationBudgetRemaining -
        governor.budgetRemaining,
      hydrationBudgetRemaining: governor.budgetRemaining,
      semanticRolesResolvedWithoutHydration:
        planningMetrics.semanticRolesResolvedWithoutHydration,
      largestBatch,
      largestResponseBytes,
      sizeGuardTriggers
    });
  }

  private resolveRateLimitDelayMs(
    retryAfterMs: unknown,
    attempt: number
  ): number {
    if (typeof retryAfterMs === "number" && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
      return Math.min(DEFAULT_MAX_HYDRATION_COOLDOWN_MS, retryAfterMs);
    }

    const backoffMs =
      DEFAULT_BASE_HYDRATION_BACKOFF_MS * Math.pow(2, Math.max(0, attempt - 1)) +
      attempt * 75;
    return Math.min(DEFAULT_MAX_HYDRATION_COOLDOWN_MS, backoffMs);
  }

  private readRetryAfterMs(value: string | null): number | undefined {
    if (!value) {
      return undefined;
    }

    const asSeconds = Number(value);
    if (Number.isFinite(asSeconds) && asSeconds >= 0) {
      return asSeconds * 1000;
    }

    const asDate = Date.parse(value);
    if (Number.isNaN(asDate)) {
      return undefined;
    }

    return Math.max(0, asDate - Date.now());
  }

  private async fetchJsonForScheduler<T>(
    url: string,
    headers: Record<string, string>,
    options: {
      endpoint:
        | "FILE"
        | "COMPONENTS"
        | "COMPONENT_SETS"
        | "DETAILS"
        | "STYLES"
        | "VARIABLES";
      optionalStage?: boolean;
      category: string;
    }
  ): Promise<Result<FetchJsonResult<T>, DomainError>> {
    try {
      const startedAt = Date.now();
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        this.options.requestTimeoutMs
      );
      const response = await fetch(url, {
        headers,
        signal: controller.signal
      });

      if (response.status === 401 || response.status === 403) {
        clearTimeout(timeout);
        return err(
          new FigmaDomainError({
            code:
              response.status === 401
                ? "FIGMA_AUTHENTICATION_FAILED"
                : "FIGMA_AUTHORIZATION_FAILED",
            message:
              response.status === 401
                ? "Figma authentication failed."
                : "Figma authorization failed.",
            retryable: false,
            details: {
              httpStatus: response.status,
              pathCategory: this.toPathCategory(options.endpoint),
              required: !options.optionalStage,
              category:
                response.status === 401
                  ? "figma_authentication"
                  : "figma_authorization"
            }
          })
        );
      }

      if (response.status === 400) {
        clearTimeout(timeout);
        return err(
          new FigmaDomainError({
            code: "FIGMA_BAD_REQUEST",
            message: "Figma request was rejected as a bad request.",
            retryable: false,
            details: {
              httpStatus: response.status,
              pathCategory: this.toPathCategory(options.endpoint),
              required: !options.optionalStage,
              category: "figma_bad_request"
            }
          })
        );
      }

      if (response.status === 404) {
        clearTimeout(timeout);
        return err(
          new FigmaDomainError({
            code: "FIGMA_RESOURCE_NOT_FOUND",
            message: "The configured Figma resource was not found.",
            retryable: false,
            details: {
              httpStatus: response.status,
              pathCategory: this.toPathCategory(options.endpoint),
              required: !options.optionalStage,
              category: "figma_not_found"
            }
          })
        );
      }

      if (response.status === 429) {
        clearTimeout(timeout);
        const retryAfterMs = this.readRetryAfterMs(response.headers.get("Retry-After"));
        return err(
          new FigmaDomainError({
            code: "FIGMA_RATE_LIMITED",
            message: "Figma rate limit exceeded.",
            retryable: true,
            details: {
              httpStatus: response.status,
              pathCategory: this.toPathCategory(options.endpoint),
              required: !options.optionalStage,
              category: "figma_rate_limit",
              ...(typeof retryAfterMs === "number" ? { retryAfterMs } : {})
            }
          })
        );
      }

      if (response.status >= 500) {
        clearTimeout(timeout);
        return err(
          new FigmaDomainError({
            code: "FIGMA_REMOTE_SERVICE_FAILED",
            message: "Figma remote service failed.",
            retryable: true,
            details: {
              httpStatus: response.status,
              pathCategory: this.toPathCategory(options.endpoint),
              required: !options.optionalStage,
              category: "figma_remote_service"
            }
          })
        );
      }

      if (!response.ok) {
        clearTimeout(timeout);
        return err(
          new FigmaDomainError({
            code: "FIGMA_UNEXPECTED_HTTP_STATUS",
            message: "Figma request failed with an unexpected HTTP status.",
            retryable: false,
            details: {
              httpStatus: response.status,
              pathCategory: this.toPathCategory(options.endpoint),
              required: !options.optionalStage,
              category: options.category,
              discoveryPhase:
                options.endpoint === "DETAILS" ? "DETAIL_HYDRATION" : "SOURCE_LOADING"
            }
          })
        );
      }

      const contentLength = response.headers.get("content-length");

      if (
        contentLength &&
        Number.isFinite(Number(contentLength)) &&
        Number(contentLength) > this.getMaxResponseBytes()
      ) {
        clearTimeout(timeout);
        return err(
          new FigmaDomainError({
            code: getOversizedResponseCode(
              options.endpoint === "DETAILS"
                ? {
                    endpoint: options.endpoint,
                    requestedIdCount: Number(
                      new URL(url)
                        .searchParams.get("ids")
                        ?.split(",")
                        .filter(Boolean).length ?? 0
                    )
                  }
                : {
                    endpoint: options.endpoint
                  }
            ),
            message: "Figma response exceeded the safe size limit.",
            retryable: false,
            details: {
              category: "figma_response_size",
              pathCategory: this.toPathCategory(options.endpoint),
              ...(options.endpoint === "DETAILS"
                ? {
                    requestedIdCount: Number(
                      new URL(url)
                        .searchParams.get("ids")
                        ?.split(",")
                        .filter(Boolean).length ?? 0
                    )
                  }
                : {}),
              required: !options.optionalStage,
              discoveryPhase:
                options.endpoint === "DETAILS" ? "DETAIL_HYDRATION" : "SOURCE_LOADING"
            }
          })
        );
      }

      const requestedIdCount =
        options.endpoint === "DETAILS"
          ? Number(
              new URL(url).searchParams.get("ids")?.split(",").filter(Boolean).length ?? 0
            )
          : undefined;
      const bodyResult = await this.readJsonResponse<T>(response, controller.signal, {
        endpoint: options.endpoint,
        required: !options.optionalStage,
        ...(typeof requestedIdCount === "number" ? { requestedIdCount } : {}),
        startedAt
      });
      clearTimeout(timeout);

      if (!bodyResult.ok) {
        return bodyResult;
      }

      return ok({
        status: response.status,
        data: bodyResult.value.data,
        telemetry: bodyResult.value.telemetry
      });
    } catch (error) {
      const isAbortError = error instanceof Error && error.name === "AbortError";

      return err(
        new FigmaDomainError({
          code: isAbortError ? "FIGMA_REQUEST_TIMEOUT" : "FIGMA_NETWORK_FAILURE",
          message: isAbortError
            ? "Figma request timed out."
            : options.optionalStage
              ? "Optional Figma stage failed."
              : "Figma request failed.",
          retryable: true,
          details: {
            category: isAbortError ? "figma_timeout" : "figma_network",
            pathCategory: this.toPathCategory(options.endpoint),
            required: !options.optionalStage,
            discoveryPhase:
              options.endpoint === "DETAILS" ? "DETAIL_HYDRATION" : "SOURCE_LOADING"
          }
        })
      );
    }
  }

  private async fetchJsonWithRetry<T>(
    url: string,
    headers: Record<string, string>,
    options: {
      endpoint:
        | "FILE"
        | "COMPONENTS"
        | "COMPONENT_SETS"
        | "DETAILS"
        | "STYLES"
        | "VARIABLES";
      optionalStage?: boolean;
      category: string;
    }
  ): Promise<Result<FetchJsonResult<T>, DomainError>> {
    let attempt = 0;
    let lastError: DomainError | undefined;

    while (attempt <= this.options.maxRetries) {
      attempt += 1;
      const result = await this.fetchJsonForScheduler<T>(url, headers, options);
      if (result.ok) {
        return result;
      }
      lastError = result.error;

      if (
        result.error.code === "FIGMA_RATE_LIMITED" ||
        result.error.code === "FIGMA_REMOTE_SERVICE_FAILED" ||
        result.error.code === "FIGMA_REQUEST_TIMEOUT" ||
        result.error.code === "FIGMA_NETWORK_FAILURE" ||
        (result.error.details?.category === "figma_network" &&
          result.error.retryable)
      ) {
        if (attempt <= this.options.maxRetries) {
          await sleep(
            result.error.code === "FIGMA_RATE_LIMITED"
              ? this.resolveRateLimitDelayMs(result.error.details?.retryAfterMs, attempt)
              : DEFAULT_BASE_HYDRATION_BACKOFF_MS * attempt
          );
          continue;
        }
      }

      return result;
    }

    if (lastError) {
      return err(lastError);
    }

    return err(
      new FigmaDomainError({
        code: "FIGMA_DISCOVERY_RUNTIME_ERROR",
        message: "Figma request exhausted retries.",
        retryable: true,
        details: {
          category: options.category,
          pathCategory: this.toPathCategory(options.endpoint),
          required: !options.optionalStage,
          discoveryPhase:
            options.endpoint === "DETAILS" ? "DETAIL_HYDRATION" : "SOURCE_LOADING"
        }
      })
    );
  }

  private async readJsonResponse<T>(
    response: Response,
    signal: AbortSignal,
    context: {
      endpoint: "FILE" | "COMPONENTS" | "COMPONENT_SETS" | "DETAILS" | "STYLES" | "VARIABLES";
      required: boolean;
      requestedIdCount?: number;
      startedAt: number;
    }
  ): Promise<Result<{ data: T; telemetry: FigmaFetchTelemetry }, DomainError>> {
    const textResult = await this.readResponseText(response, signal, context);

    if (!textResult.ok) {
      return textResult;
    }

    try {
      const parsed = JSON.parse(textResult.value.content) as T;
      return ok({
        data: parsed,
        telemetry: {
          pathCategory: this.toPathCategory(context.endpoint),
          ...(typeof context.requestedIdCount === "number"
            ? { requestedIdCount: context.requestedIdCount }
            : {}),
          responseBytes: textResult.value.bytes,
          elapsedMs: Date.now() - context.startedAt,
          safeSizeGuardTriggered: false,
          parsingSucceeded: true,
          parsedRecordCount: countParsedRecords(parsed),
          required: context.required
        }
      });
    } catch {
      return err(
        new FigmaDomainError({
          code: "FIGMA_CATALOG_INDEX_PARSE_FAILED",
          message: "Figma response contained invalid JSON.",
          retryable: false,
          details: {
            category: "figma_invalid_json",
            pathCategory: this.toPathCategory(context.endpoint),
            ...(typeof context.requestedIdCount === "number"
              ? { requestedIdCount: context.requestedIdCount }
              : {}),
            responseBytes: textResult.value.bytes,
            elapsedMs: Date.now() - context.startedAt,
            safeSizeGuardTriggered: false,
            parsingSucceeded: false,
            parsedRecordCount: 0,
            required: context.required
          }
        })
      );
    }
  }

  private async readResponseText(
    response: Response,
    signal: AbortSignal,
    context: {
      endpoint: "FILE" | "COMPONENTS" | "COMPONENT_SETS" | "DETAILS" | "STYLES" | "VARIABLES";
      required: boolean;
      requestedIdCount?: number;
      startedAt: number;
    }
  ): Promise<Result<{ content: string; bytes: number }, DomainError>> {
    if (!response.body) {
      return ok({
        content: "",
        bytes: 0
      });
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let totalBytes = 0;
    let content = "";

    try {
      while (true) {
        const result = await Promise.race([
          reader.read(),
          new Promise<symbol>((resolve) => {
            signal.addEventListener(
              "abort",
              () => resolve(Symbol.for("figma-read-abort")),
              { once: true }
            );
          })
        ]);

        if (typeof result === "symbol") {
          await reader.cancel();
          return err(
            new FigmaDomainError({
              code: "FIGMA_REQUEST_TIMEOUT",
              message: "Figma request timed out.",
              retryable: true,
              details: {
                category: "figma_timeout",
                pathCategory: this.toPathCategory(context.endpoint),
                responseBytes: totalBytes,
                elapsedMs: Date.now() - context.startedAt,
                safeSizeGuardTriggered: false,
                parsingSucceeded: false,
                parsedRecordCount: 0,
                required: context.required,
                discoveryPhase:
                  context.endpoint === "DETAILS" ? "DETAIL_HYDRATION" : "SOURCE_LOADING"
              }
            })
          );
        }

        if (result.done) {
          content += decoder.decode();
          break;
        }

        totalBytes += result.value.byteLength;

        if (totalBytes > this.getMaxResponseBytes()) {
          await reader.cancel();
          return err(
            new FigmaDomainError({
              code: getOversizedResponseCode(
                typeof context.requestedIdCount === "number"
                  ? {
                      endpoint: context.endpoint,
                      requestedIdCount: context.requestedIdCount
                    }
                  : {
                      endpoint: context.endpoint
                    }
              ),
              message: "Figma response exceeded the safe size limit.",
              retryable: false,
              details: {
                category: "figma_response_size",
                pathCategory: this.toPathCategory(context.endpoint),
                ...(typeof context.requestedIdCount === "number"
                  ? { requestedIdCount: context.requestedIdCount }
                  : {}),
                responseBytes: totalBytes,
                elapsedMs: Date.now() - context.startedAt,
                safeSizeGuardTriggered: true,
                parsingSucceeded: false,
                parsedRecordCount: 0,
                required: context.required,
                discoveryPhase:
                  context.endpoint === "DETAILS" ? "DETAIL_HYDRATION" : "SOURCE_LOADING"
              }
            })
          );
        }

        content += decoder.decode(result.value, { stream: true });
      }
    } finally {
      reader.releaseLock();
    }

    return ok({
      content,
      bytes: totalBytes
    });
  }

  private toPathCategory(
    endpoint: "FILE" | "COMPONENTS" | "COMPONENT_SETS" | "DETAILS" | "STYLES" | "VARIABLES"
  ): string {
    switch (endpoint) {
      case "FILE":
        return "FILE_METADATA";
      case "COMPONENTS":
        return "FILE_COMPONENTS";
      case "COMPONENT_SETS":
        return "FILE_COMPONENT_SETS";
      case "DETAILS":
        return "FILE_NODES_DETAIL";
      case "STYLES":
        return "FILE_STYLES";
      case "VARIABLES":
        return "FILE_VARIABLES";
    }
  }
}
