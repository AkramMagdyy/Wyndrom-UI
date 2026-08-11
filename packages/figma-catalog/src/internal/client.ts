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
const DEFAULT_MAX_DETAILED_CANDIDATES_PER_ROLE = 20;
const DEFAULT_MAX_TOTAL_DETAILED_COMPONENTS = 200;
const DEFAULT_MAX_NODE_BATCH_CONCURRENCY = 4;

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

type NodeHydrationOutcome = {
  nodes: RawFigmaNode[];
  partialFailures: NonNullable<RawFigmaSourceBundle["partialFailures"]>;
  endpointResults: Array<RawFigmaEndpointResult<unknown>>;
  cacheHits: number;
  cacheMisses: number;
  requestCount: number;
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

const chunkValues = <T>(values: T[], chunkSize: number): T[][] => {
  const result: T[][] = [];

  for (let index = 0; index < values.length; index += chunkSize) {
    result.push(values.slice(index, index + chunkSize));
  }

  return result;
};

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

const rankIndexedCandidates = (input: {
  demandProfile?: SemanticComponentDemandProfile;
  componentRecords: IndexedFigmaComponentRecord[];
  maxComponentFamiliesPerRole: number;
  maxDetailedCandidatesPerRole: number;
  maxTotalDetailedComponents: number;
}): {
  selectedComponentKeys: string[];
  selectedComponentSetNodeIds: string[];
  metrics: FigmaCatalogLoadingMetrics;
} => {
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
    hydrationRequests: 0,
    largestHydrationBatch: 0,
    largestResponseBytes: 0,
    sizeGuardTriggers: 0,
    candidateBudgetReached: false,
    cacheHits: 0,
    cacheMisses: 0
  };

  if (!profile || profile.roles.length === 0) {
    const fallbackSelected = input.componentRecords
      .slice(0, input.maxTotalDetailedComponents)
      .map((record) => record.componentKey);
    return {
      selectedComponentKeys: fallbackSelected,
      selectedComponentSetNodeIds: unique(
        input.componentRecords
          .slice(0, input.maxTotalDetailedComponents)
          .map((record) => record.componentSetNodeId)
          .filter((value): value is string => Boolean(value))
      ),
      metrics: {
        ...baseMetrics,
        prefilteredCandidates: input.componentRecords.length,
        hydratedCandidates: fallbackSelected.length,
        eligibleCandidates: fallbackSelected.length,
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
    Array<{ key: string; componentSetNodeId?: string; score: number }>
  >();

  for (const role of stableSortByText(profile.roles, (item) => item.role)) {
    const roleTerms = unique([
      ...(ROLE_HINTS[role.role] ?? []),
      ...role.labels.flatMap(tokenizeText),
      ...role.interactionHints.flatMap(tokenizeText)
    ]);
    const ranked = input.componentRecords
      .map((record) => {
        const tokenHits = roleTerms.filter((term) =>
          record.normalizedNameTokens.includes(term)
        ).length;
        const hintHits = roleTerms.filter((term) =>
          record.semanticHints.includes(term)
        ).length;
        const score = tokenHits * 3 + hintHits * 2;
        return {
          key: record.componentKey,
          ...(record.componentSetNodeId
            ? { componentSetNodeId: record.componentSetNodeId }
            : {}),
          score,
          sortKey: `${record.componentSetName ?? ""}:${record.name}:${record.componentKey}`
        };
      })
      .filter((candidate) => candidate.score > 0)
      .sort((left, right) => {
        if (right.score !== left.score) {
          return right.score - left.score;
        }
        return left.sortKey.localeCompare(right.sortKey);
      })
      .slice(0, input.maxComponentFamiliesPerRole)
      .slice(0, input.maxDetailedCandidatesPerRole);

    selectedByRole.set(role.role, ranked);
  }

  const combined = unique(
    [...selectedByRole.values()].flat().map((candidate) => candidate.key)
  );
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

  const prefilteredCandidates = [...selectedByRole.values()].reduce(
    (total, candidates) => total + candidates.length,
    0
  );

  return {
    selectedComponentKeys,
    selectedComponentSetNodeIds,
    metrics: {
      ...baseMetrics,
      prefilteredCandidates,
      hydratedCandidates: selectedComponentKeys.length,
      eligibleCandidates: selectedComponentKeys.length,
      componentSetsHydrated: selectedComponentSetNodeIds.length,
      skippedUnrelatedComponents: Math.max(
        0,
        input.componentRecords.length - selectedComponentKeys.length
      ),
      candidateBudgetReached:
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

  for (const node of detailedNodes) {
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
            diagnostics: []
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
      maxDetailedCandidatesPerRole: DEFAULT_MAX_DETAILED_CANDIDATES_PER_ROLE,
      maxTotalDetailedComponents: DEFAULT_MAX_TOTAL_DETAILED_COMPONENTS
    });
    const selectedComponentKeySet = new Set(selectedCandidates.selectedComponentKeys);
    const selectedComponentRecords = componentRecords.filter((record) =>
      selectedComponentKeySet.has(record.componentKey)
    );
    const targetedNodeIds = unique(
      selectedComponentRecords
        .flatMap((record) => [
          record.componentSetNodeId,
          record.nodeId
        ])
        .filter((value): value is string => Boolean(value))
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
      targetedNodeIds,
      headers.value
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
        normalizedRecords: detailedNodesResult.value.nodes.length,
        hydratedCandidates: selectedCandidates.selectedComponentKeys.length,
        eligibleCandidates: selectedCandidates.selectedComponentKeys.length,
        componentSetsHydrated: selectedCandidates.selectedComponentSetNodeIds.length,
        publicationEvidenceRetained: scopedDocument.publicationEvidenceRetained,
        hydrationMergeFallbacks: scopedDocument.hydrationMergeFallbacks,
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

  private async fetchNodesByBatch(
    fileKey: string,
    fileVersion: string,
    nodeIds: string[],
    headers: Record<string, string>
  ): Promise<Result<NodeHydrationOutcome, DomainError>> {
    if (nodeIds.length === 0) {
      return ok({
        nodes: [],
        partialFailures: [],
        endpointResults: [],
        cacheHits: 0,
        cacheMisses: 0,
        requestCount: 0,
        largestBatch: 0,
        largestResponseBytes: 0,
        sizeGuardTriggers: 0
      });
    }

    const orderedNodeIds = stableSortByText(unique(nodeIds), (value) => value);
    const cachedNodes: RawFigmaNode[] = [];
    const uncachedNodeIds: string[] = [];

    for (const nodeId of orderedNodeIds) {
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
        uncachedNodeIds.push(nodeId);
      }
    }

    const batches = chunkValues(uncachedNodeIds, this.getNodeBatchSize());
    const nodes: RawFigmaNode[] = [];
    const partialFailures: NonNullable<RawFigmaSourceBundle["partialFailures"]> = [];
    const endpointResults: Array<RawFigmaEndpointResult<unknown>> = [];
    let requestCount = 0;
    let largestBatch = 0;
    let largestResponseBytes = 0;
    let sizeGuardTriggers = 0;

    const fetchNodeBatch = async (
      batch: string[]
    ): Promise<{
      nodes: RawFigmaNode[];
      partialFailures: NonNullable<RawFigmaSourceBundle["partialFailures"]>;
      endpointResults: Array<RawFigmaEndpointResult<unknown>>;
      requestCount: number;
      largestBatch: number;
      largestResponseBytes: number;
      sizeGuardTriggers: number;
    }> => {
      const params = new URLSearchParams({
        ids: batch.join(",")
      });
      const batchResult = await this.fetchJsonWithRetry<RawFigmaNodesResponse>(
        `${this.options.apiBaseUrl}/v1/files/${fileKey}/nodes?${params.toString()}`,
        headers,
        {
          endpoint: "DETAILS",
          optionalStage: true,
          category: "figma_targeted_nodes"
        }
      );

      if (!batchResult.ok) {
        if (
          batch.length > 1 &&
          batchResult.error.code === "FIGMA_COMPONENT_DETAIL_RESPONSE_TOO_LARGE"
        ) {
          const midpoint = Math.ceil(batch.length / 2);
          const left = await fetchNodeBatch(batch.slice(0, midpoint));
          const right = await fetchNodeBatch(batch.slice(midpoint));
          return {
            nodes: [...left.nodes, ...right.nodes],
            partialFailures: [...left.partialFailures, ...right.partialFailures],
            endpointResults: [...left.endpointResults, ...right.endpointResults],
            requestCount: 1 + left.requestCount + right.requestCount,
            largestBatch: Math.max(batch.length, left.largestBatch, right.largestBatch),
            largestResponseBytes: Math.max(
              Number(batchResult.error.details?.responseBytes ?? 0),
              left.largestResponseBytes,
              right.largestResponseBytes
            ),
            sizeGuardTriggers:
              1 + left.sizeGuardTriggers + right.sizeGuardTriggers
          };
        }

        const endpointFailure = toEndpointFailure("DETAILS", batchResult.error);
        return {
          nodes: [],
          partialFailures: [
            toStageFailure(
              {
                ...endpointFailure,
                status: "WARNING"
              },
              "details",
              true
            )
          ],
          endpointResults: [
            {
              ...endpointFailure,
              status: "WARNING"
            }
          ],
          requestCount: 1,
          largestBatch: batch.length,
          largestResponseBytes: Number(batchResult.error.details?.responseBytes ?? 0),
          sizeGuardTriggers: batchResult.error.details?.safeSizeGuardTriggered ? 1 : 0
        };
      }

      const returnedNodes = batch
        .map((nodeId) => batchResult.value.data.nodes?.[nodeId]?.document)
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

      return {
        nodes: returnedNodes,
        partialFailures: [],
        endpointResults: [
          {
            endpoint: "DETAILS",
            status: "SUCCESS",
            httpStatus: batchResult.value.status,
            ...batchResult.value.telemetry
          }
        ],
        requestCount: 1,
        largestBatch: batch.length,
        largestResponseBytes: batchResult.value.telemetry.responseBytes,
        sizeGuardTriggers: batchResult.value.telemetry.safeSizeGuardTriggered ? 1 : 0
      };
    };

    for (let index = 0; index < batches.length; index += this.getNodeBatchConcurrency()) {
      const concurrentBatches = batches.slice(index, index + this.getNodeBatchConcurrency());
      const batchResults = await Promise.all(concurrentBatches.map(fetchNodeBatch));

      for (const batchResult of batchResults) {
        nodes.push(...batchResult.nodes);
        partialFailures.push(...batchResult.partialFailures);
        endpointResults.push(...batchResult.endpointResults);
        requestCount += batchResult.requestCount;
        largestBatch = Math.max(largestBatch, batchResult.largestBatch);
        largestResponseBytes = Math.max(
          largestResponseBytes,
          batchResult.largestResponseBytes
        );
        sizeGuardTriggers += batchResult.sizeGuardTriggers;
      }
    }

    if (nodes.length === 0 && partialFailures.length > 0) {
      return err(
        new FigmaDomainError({
          code: "FIGMA_CATALOG_ERROR",
          message: partialFailures[0]?.message ?? "Figma candidate detail hydration failed.",
          retryable: partialFailures.some((failure) => failure.retryable),
          details: {
            category: "figma_targeted_nodes",
            pathCategory: "FILE_NODES_DETAIL",
            required: true
          }
        })
      );
    }

    return ok({
      nodes: [...cachedNodes, ...nodes],
      partialFailures,
      endpointResults,
      cacheHits: cachedNodes.length,
      cacheMisses: uncachedNodeIds.length,
      requestCount,
      largestBatch,
      largestResponseBytes,
      sizeGuardTriggers
    });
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

    while (attempt <= this.options.maxRetries) {
      attempt += 1;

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
          if (attempt <= this.options.maxRetries) {
            await sleep(50 * attempt);
            continue;
          }

          return err(
            new FigmaDomainError({
              code: "FIGMA_RATE_LIMITED",
              message: "Figma rate limit exceeded.",
              retryable: true,
              details: {
                httpStatus: response.status,
                pathCategory: this.toPathCategory(options.endpoint),
                required: !options.optionalStage,
                category: "figma_rate_limit"
              }
            })
          );
        }

        if (response.status >= 500) {
          clearTimeout(timeout);
          if (attempt <= this.options.maxRetries) {
            await sleep(50 * attempt);
            continue;
          }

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
              code: "FIGMA_CATALOG_ERROR",
              message: `Figma request failed with status ${response.status}.`,
              retryable: false,
              details: {
                httpStatus: response.status,
                pathCategory: this.toPathCategory(options.endpoint),
                required: !options.optionalStage,
                category: options.category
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
              code: "FIGMA_CATALOG_ERROR",
              message: "Figma response exceeded the safe size limit.",
              retryable: false,
              details: {
                category: "figma_response_size"
              }
            })
          );
        }

        const requestedIdCount =
          options.endpoint === "DETAILS"
            ? Number(
                new URL(url).searchParams.get("ids")?.split(",").filter(Boolean)
                  .length ?? 0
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
        const isAbortError =
          error instanceof Error && error.name === "AbortError";

        if (attempt <= this.options.maxRetries) {
          await sleep(50 * attempt);
          continue;
        }

        return err(
          new FigmaDomainError({
            code: "FIGMA_CATALOG_ERROR",
            message: isAbortError
              ? "Figma request timed out."
              : options.optionalStage
                ? "Optional Figma stage failed."
                : "Figma request failed.",
            retryable: true,
            details: {
              category: isAbortError ? "figma_timeout" : "figma_network",
              pathCategory: this.toPathCategory(options.endpoint),
              required: !options.optionalStage
            }
          })
        );
      }
    }

    return err(
      new FigmaDomainError({
        code: "FIGMA_CATALOG_ERROR",
        message: "Figma request exhausted retries.",
        retryable: true,
        details: {
          category: options.category,
          pathCategory: this.toPathCategory(options.endpoint),
          required: !options.optionalStage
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
              code: "FIGMA_CATALOG_ERROR",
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
                required: context.required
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
          const oversizedCode =
            context.endpoint === "DETAILS"
              ? context.requestedIdCount && context.requestedIdCount <= 1
                ? "FIGMA_COMPONENT_SET_DETAIL_RESPONSE_TOO_LARGE"
                : "FIGMA_COMPONENT_DETAIL_RESPONSE_TOO_LARGE"
              : "FIGMA_CATALOG_INDEX_RESPONSE_TOO_LARGE";
          return err(
            new FigmaDomainError({
              code: oversizedCode,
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
                required: context.required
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
