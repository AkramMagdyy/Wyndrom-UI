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
  name: string;
  description?: string;
  containing_frame?: RawFigmaFrameReference;
  componentSetId?: string;
}

interface RawFigmaComponentSetSummary {
  key?: string;
  node_id?: string;
  name: string;
  description?: string;
  containing_frame?: RawFigmaFrameReference;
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
): FigmaPageReference => ({
  ...(entry?.containing_frame?.pageId
    ? { pageId: entry.containing_frame.pageId }
    : {}),
  ...(entry?.containing_frame?.pageName
    ? { pageName: entry.containing_frame.pageName }
    : {})
});

const normalizeComponentIndex = (
  data: RawFigmaComponentIndexResponse
): Record<string, RawFigmaComponentSummary> => data.meta?.components ?? data.components ?? {};

const normalizeComponentSetIndex = (
  data: RawFigmaComponentSetIndexResponse
): Record<string, RawFigmaComponentSetSummary> =>
  data.meta?.component_sets ??
  data.meta?.componentSets ??
  data.component_sets ??
  data.componentSets ??
  {};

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
}): IndexedFigmaComponentRecord[] =>
  stableSortByText(
    Object.entries(input.componentSummaries).map(([componentKey, summary]) => {
      const componentSet = summary.componentSetId
        ? Object.values(input.componentSetSummaries).find(
            (candidate) => candidate.node_id === summary.componentSetId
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
        componentKey,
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
        fileKey: input.fileKey
      };
    }),
    (record) => `${record.componentSetName ?? ""}:${record.name}:${record.componentKey}`
  );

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
    demandedSemanticRoles: profile?.roles.length ?? 0,
    prefilteredCandidates: 0,
    hydratedCandidates: 0,
    eligibleCandidates: 0,
    componentSetsHydrated: 0,
    skippedUnrelatedComponents: 0,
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
  const selectedComponentKeys = combined.slice(0, input.maxTotalDetailedComponents);
  const selectedComponentSetNodeIds = unique(
    [...selectedByRole.values()]
      .flat()
      .filter((candidate) => selectedComponentKeys.includes(candidate.key))
      .map((candidate) => candidate.componentSetNodeId)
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
      candidateBudgetReached: selectedComponentKeys.length < combined.length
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
  optional
});

const buildScopedDocument = (
  document: RawFigmaNode,
  detailedNodes: RawFigmaNode[],
  pageReferences: Map<string, FigmaPageReference>
): RawFigmaNode => {
  const pages = (document.children ?? [])
    .filter((child) => child.type === "CANVAS")
    .map((page) => ({
      ...page,
      children: [] as RawFigmaNode[]
    }));
  const pagesById = new Map(pages.map((page) => [page.id, page]));
  const pagesByName = new Map(pages.map((page) => [page.name, page]));
  const unmatched: RawFigmaNode[] = [];

  for (const node of detailedNodes) {
    const pageReference = pageReferences.get(node.id);
    const targetPage =
      (pageReference?.pageId ? pagesById.get(pageReference.pageId) : undefined) ??
      (pageReference?.pageName ? pagesByName.get(pageReference.pageName) : undefined);

    if (targetPage) {
      targetPage.children = [...(targetPage.children ?? []), node];
      continue;
    }

    unmatched.push(node);
  }

  return {
    ...document,
    children: unmatched.length > 0 ? [...pages, ...unmatched] : pages
  };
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
          } as RawFigmaComponentIndexResponse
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
          } as RawFigmaComponentSetIndexResponse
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

    const componentSummaries = cachedIndex?.componentSummaries ??
      normalizeComponentIndex(componentsResult.value.data);
    const componentSetSummaries = cachedIndex?.componentSetSummaries ??
      normalizeComponentSetIndex(componentSetsResult.value.data);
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
    const selectedComponentSummaries = Object.fromEntries(
      Object.entries(componentSummaries).filter(([key]) =>
        selectedComponentKeySet.has(key)
      )
    );
    const targetedNodeIds = unique(
      componentRecords
        .filter((record) => selectedComponentKeySet.has(record.componentKey))
        .flatMap((record) => [
          record.componentSetNodeId,
          record.nodeId
        ])
        .filter((value): value is string => Boolean(value))
    );
    const pageReferences = new Map<string, FigmaPageReference>([
      ...Object.values(selectedComponentSummaries)
        .filter((item): item is RawFigmaComponentSummary & { node_id: string } =>
          Boolean(item.node_id)
        )
        .map(
          (item): [string, FigmaPageReference] => [item.node_id, createPageReference(item)]
        ),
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
        httpStatus: fileResult.value.status
      },
      {
        endpoint: "COMPONENTS",
        status: "SUCCESS",
        httpStatus: componentsResult.value.status
      },
      {
        endpoint: "COMPONENT_SETS",
        status: "SUCCESS",
        httpStatus: componentSetsResult.value.status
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
        httpStatus: stylesResult.value.status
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
        httpStatus: variablesResult.value.status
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

    return ok({
      fileKey: normalizedFileKey.value,
      fileName: fileResult.value.data.name,
      fileVersion: fileResult.value.data.version,
      lastModified: fileResult.value.data.lastModified,
      editorType: fileResult.value.data.editorType ?? "figma",
      document: buildScopedDocument(
        fileResult.value.data.document,
        detailedNodesResult.value.nodes,
        pageReferences
      ),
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
        publishedComponents: componentRecords.length,
        indexedComponents: componentRecords.length,
        hydratedCandidates: selectedCandidates.selectedComponentKeys.length,
        eligibleCandidates: selectedCandidates.selectedComponentKeys.length,
        componentSetsHydrated: selectedCandidates.selectedComponentSetNodeIds.length,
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
        cacheMisses: 0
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

    for (let index = 0; index < batches.length; index += this.getNodeBatchConcurrency()) {
      const concurrentBatches = batches.slice(index, index + this.getNodeBatchConcurrency());
      const batchResults = await Promise.all(
        concurrentBatches.map(async (batch) => {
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

          return {
            batch,
            batchResult
          };
        })
      );

      for (const { batch, batchResult } of batchResults) {
        if (!batchResult.ok) {
          const endpointFailure = toEndpointFailure("DETAILS", batchResult.error);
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
              "details",
              true
            )
          );
          continue;
        }

        endpointResults.push({
          endpoint: "DETAILS",
          status: "SUCCESS",
          httpStatus: batchResult.value.status
        });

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

        nodes.push(...returnedNodes);
      }
    }

    if (nodes.length === 0 && partialFailures.length > 0) {
      return err(
        new FigmaDomainError({
          code: "FIGMA_CATALOG_ERROR",
          message: partialFailures[0]?.message ?? "Figma candidate detail hydration failed.",
          retryable: partialFailures.some((failure) => failure.retryable),
          details: {
            category: "figma_targeted_nodes"
          }
        })
      );
    }

    return ok({
      nodes: [...cachedNodes, ...nodes],
      partialFailures,
      endpointResults,
      cacheHits: cachedNodes.length,
      cacheMisses: uncachedNodeIds.length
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
  ): Promise<Result<{ status: number; data: T }, DomainError>> {
    let attempt = 0;

    while (attempt <= this.options.maxRetries) {
      attempt += 1;

      try {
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

        const bodyResult = await this.readJsonResponse<T>(response, controller.signal);
        clearTimeout(timeout);

        if (!bodyResult.ok) {
          return bodyResult;
        }

        return ok({
          status: response.status,
          data: bodyResult.value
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
              category: isAbortError ? "figma_timeout" : "figma_network"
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
          category: options.category
        }
      })
    );
  }

  private async readJsonResponse<T>(
    response: Response,
    signal: AbortSignal
  ): Promise<Result<T, DomainError>> {
    const textResult = await this.readResponseText(response, signal);

    if (!textResult.ok) {
      return textResult;
    }

    try {
      return ok(JSON.parse(textResult.value) as T);
    } catch {
      return err(
        new FigmaDomainError({
          code: "FIGMA_CATALOG_ERROR",
          message: "Figma response contained invalid JSON.",
          retryable: false,
          details: {
            category: "figma_invalid_json"
          }
        })
      );
    }
  }

  private async readResponseText(
    response: Response,
    signal: AbortSignal
  ): Promise<Result<string, DomainError>> {
    if (!response.body) {
      return ok("");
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
                category: "figma_timeout"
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
              code: "FIGMA_CATALOG_ERROR",
              message: "Figma response exceeded the safe size limit.",
              retryable: false,
              details: {
                category: "figma_response_size"
              }
            })
          );
        }

        content += decoder.decode(result.value, { stream: true });
      }
    } finally {
      reader.releaseLock();
    }

    return ok(content);
  }
}
