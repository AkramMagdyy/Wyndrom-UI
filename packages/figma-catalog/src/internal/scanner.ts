import { createHash } from "node:crypto";

import {
  CURRENT_SCHEMA_VERSION,
  type DomainError,
  DomainError as FigmaDomainError,
  FigmaCatalogAuditSummarySchema,
  FigmaCatalogScanRequestSchema,
  FigmaCatalogScanResultSchema,
  FigmaCatalogSearchQuerySchema,
  FigmaDesignSystemCatalogSchema,
  createFoundationFixtureBundle,
  createStableId,
  err,
  ok,
  type FigmaCatalogAuditSummary,
  type FigmaCatalogScanRequest,
  type FigmaCatalogScanResult,
  type FigmaCatalogSearchQuery,
  type FigmaCatalogSearchResult,
  type FigmaDesignSystemCatalog,
  type Result
} from "@wyndrom/shared-types";
import type {
  FigmaCatalogAuditRepository,
  FigmaCatalogRepository,
  FigmaCatalogScanRepository
} from "@wyndrom/persistence";

import { inferComponentCategory } from "./category.js";
import { type FigmaApiClient } from "./client.js";
import { createFixtureFigmaSourceBundle } from "./fixture-data.js";
import { createStructuralFingerprint, createVisualSignature } from "./fingerprints.js";
import { generateAuditSummary } from "./audit.js";
import type { SemanticComponentDemandProfile } from "./demand.js";
import type {
  RawFigmaNode,
  RawFigmaSourceBundle,
  RawFigmaVariable
} from "./raw-types.js";

const supportedModes = new Set<FigmaCatalogScanRequest["scanMode"]>([
  "FULL_FILE",
  "SELECTED_PAGES",
  "SELECTED_NODES",
  "FOUNDATIONS_ONLY",
  "COMPONENTS_ONLY",
  "INCREMENTAL"
]);

const normalizeEndpointCategory = (
  category: unknown
):
  | "AUTHENTICATION"
  | "AUTHORIZATION"
  | "BAD_REQUEST"
  | "NOT_FOUND"
  | "RATE_LIMIT"
  | "REMOTE_SERVICE"
  | "NETWORK"
  | "PARSE"
  | "UNKNOWN"
  | undefined => {
  switch (category) {
    case "AUTHENTICATION":
    case "AUTHORIZATION":
    case "BAD_REQUEST":
    case "NOT_FOUND":
    case "RATE_LIMIT":
    case "REMOTE_SERVICE":
    case "NETWORK":
    case "PARSE":
    case "UNKNOWN":
      return category;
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
      return undefined;
  }
};

const normalizeValue = (value: string): string =>
  value.toLowerCase().replace(/\s+/g, " ").trim();

const parseVariantName = (
  value: string
): Array<{ property: string; value: string; originalValue: string }> =>
  value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [property, rawValue] = part.split("=").map((segment) => segment.trim());
      return {
        property: property || "Variant",
        value: rawValue || part,
        originalValue: rawValue || part
      };
    });

type FlattenedNode = {
  node: RawFigmaNode;
  path: string[];
  pageName?: string;
  parentNode?: RawFigmaNode;
};

const flattenNodes = (
  node: RawFigmaNode,
  path: string[] = [],
  pageName?: string,
  parentNode?: RawFigmaNode
): FlattenedNode[] => {
  const currentPath = [...path, node.name];
  const entries: FlattenedNode[] = [
    {
      node,
      path: currentPath,
      ...(pageName ? { pageName } : {}),
      ...(parentNode ? { parentNode } : {})
    }
  ];
  const effectivePageName = node.type === "CANVAS" ? node.name : pageName;

  for (const child of node.children ?? []) {
    entries.push(...flattenNodes(child, currentPath, effectivePageName, node));
  }

  return entries;
};

const buildNodeReference = (
  node: RawFigmaNode,
  path: string[],
  pageName?: string
): {
  nodeId: string;
  nodeName: string;
  nodeType?: string;
  pageId?: string;
  path: string[];
} => ({
  nodeId: node.id,
  nodeName: node.name,
  nodeType: node.type,
  ...(pageName ? { pageId: pageName } : {}),
  path
});

const collectNestedInstances = (
  node: RawFigmaNode,
  path: string[] = [],
  depth: number = 0
): FigmaDesignSystemCatalog["nestedRelationships"] => {
  const nested: FigmaDesignSystemCatalog["nestedRelationships"] = [];

  for (const child of node.children ?? []) {
    const childPath = [...path, child.name];

    if (child.type === "INSTANCE") {
      nested.push({
        instanceNodeId: child.id,
        ...(child.key ? { componentKey: child.key } : {}),
        path: childPath,
        depth,
        missingComponent: !child.key,
        overrideSummary: Object.keys(child.componentProperties ?? {}),
        ...(normalizeValue(child.name).includes("icon") ? { role: "icon" } : {})
      });
    }

    nested.push(...collectNestedInstances(child, childPath, depth + 1));
  }

  return nested;
};

const aggregateTextSummary = (node: RawFigmaNode) => {
  const textNodes = flattenNodes(node)
    .map((entry) => entry.node)
    .filter((child) => child.type === "TEXT");

  return {
    hasTextNodes: textNodes.length > 0,
    fontFamilies: [...new Set(textNodes.map((child) => child.style?.fontFamily).filter(Boolean))] as string[],
    fontSizes: [...new Set(textNodes.map((child) => child.style?.fontSize).filter((value): value is number => typeof value === "number"))],
    textStyleIds: [
      ...new Set(textNodes.map((child) => child.styles?.text).filter(Boolean))
    ] as string[],
    variableBindingIds: [
      ...new Set(
        textNodes
          .map((child) => child.boundVariables?.fills?.id)
          .filter(Boolean)
      )
    ] as string[]
  };
};

const collectTextSlots = (node: RawFigmaNode): Array<{
  nodeId: string;
  name: string;
  defaultText?: string;
  propertyReference?: string;
}> =>
  flattenNodes(node)
    .map((entry) => entry.node)
    .filter((child) => child.type === "TEXT")
    .slice(0, 24)
    .map((child) => ({
      nodeId: child.id,
      name: child.name,
      ...(child.characters ? { defaultText: child.characters.slice(0, 120) } : {}),
      ...(Object.keys(child.componentProperties ?? {})[0]
        ? { propertyReference: Object.keys(child.componentProperties ?? {})[0] }
        : {})
    }));

const resolveVariableAliases = (
  variables: RawFigmaVariable[]
): Array<{
  id: string;
  aliasPath: string[];
  resolvedValuesByMode: Record<string, string | number | boolean | null>;
  warnings: string[];
}> => {
  const byId = new Map(variables.map((variable) => [variable.id, variable]));

  const visit = (
    variable: RawFigmaVariable,
    chain: string[]
  ): {
    aliasPath: string[];
    resolvedValuesByMode: Record<string, string | number | boolean | null>;
    warnings: string[];
  } => {
    if (!variable.aliasTo) {
      return {
        aliasPath: chain,
        resolvedValuesByMode: variable.valuesByMode,
        warnings: []
      };
    }

    if (chain.includes(variable.aliasTo)) {
      return {
        aliasPath: [...chain, variable.aliasTo],
        resolvedValuesByMode: variable.valuesByMode,
        warnings: ["Variable alias cycle detected."]
      };
    }

    const next = byId.get(variable.aliasTo);

    if (!next) {
      return {
        aliasPath: [...chain, variable.aliasTo],
        resolvedValuesByMode: variable.valuesByMode,
        warnings: ["Variable alias target is missing."]
      };
    }

    const result = visit(next, [...chain, variable.aliasTo]);
    return {
      aliasPath: result.aliasPath,
      resolvedValuesByMode: result.resolvedValuesByMode,
      warnings: result.warnings
    };
  };

  return variables.map((variable) => {
    const result = visit(variable, variable.aliasTo ? [variable.aliasTo] : []);
    return {
      id: variable.id,
      aliasPath: result.aliasPath,
      resolvedValuesByMode: result.resolvedValuesByMode,
      warnings: result.warnings
    };
  });
};

const normalizeCatalog = (
  bundle: RawFigmaSourceBundle,
  request: FigmaCatalogScanRequest
): { catalog: FigmaDesignSystemCatalog; limitations: string[] } => {
  const now = new Date().toISOString();
  const flattened = flattenNodes(bundle.document);
  const pages = flattened
    .filter((entry) => entry.node.type === "CANVAS")
    .filter((entry) =>
      request.targetPageIds.length > 0
        ? request.targetPageIds.includes(entry.node.id)
        : true
    )
    .map((entry) => ({
      id: createStableId("page", entry.node.id.replace(/[^a-zA-Z0-9]/g, "")),
      pageId: entry.node.id,
      name: entry.node.name,
      nodePath: entry.path
    }));

  const aliasResolution = resolveVariableAliases(bundle.variables);
  const allowedPageNames = new Set(
    pages
      .map((page) => page.name)
      .filter((pageName): pageName is string => Boolean(pageName))
  );
  const components: FigmaDesignSystemCatalog["components"] = flattened
    .filter((entry) => entry.node.type === "COMPONENT")
    .filter((entry) =>
      request.scanMode === "FOUNDATIONS_ONLY"
        ? false
        : request.targetNodeIds.length > 0
          ? request.targetNodeIds.includes(entry.node.id)
          : request.targetPageIds.length > 0
            ? entry.pageName
              ? allowedPageNames.has(entry.pageName)
              : false
            : true
    )
    .filter((entry) =>
      request.includeFilters.length > 0
        ? request.includeFilters.some((filter) =>
            normalizeValue(entry.node.name).includes(normalizeValue(filter))
          )
        : true
    )
    .filter(
      (entry) =>
        !request.excludeFilters.some((filter) =>
          normalizeValue(entry.node.name).includes(normalizeValue(filter))
        )
    )
    .map((entry) => {
      const category = inferComponentCategory(
        entry.node,
        entry.pageName ?? "",
        entry.path.join(" ")
      );
      const variants =
        entry.node.variantProperties
          ? Object.entries(entry.node.variantProperties).map(([property, value]) => ({
              property,
              value,
              originalValue: value
            }))
          : parseVariantName(entry.node.name);
      const variantAxes = Object.entries(
        variants.reduce<Record<string, string[]>>((accumulator, item) => {
          accumulator[item.property] = [...new Set([...(accumulator[item.property] ?? []), item.value])];
          return accumulator;
        }, {})
      ).map(([name, values]) => ({
        name,
        values,
        originalNames: [name]
      }));
      const structuralFingerprint = createStructuralFingerprint(entry.node);
      const visualSignature = createVisualSignature(entry.node);
      const warnings = [];

      if (!entry.node.key) {
        warnings.push("Component key missing.");
      }

      if (normalizeValue(entry.node.name) === "component 1") {
        warnings.push("Generic component naming detected.");
      }

      return {
        id: createStableId("catalog", entry.node.id.replace(/[^a-zA-Z0-9]/g, "")),
        ...(entry.node.key ? { key: entry.node.key } : {}),
        figmaNodeId: entry.node.id,
        name: entry.node.name,
        originalName: entry.node.name,
        ...(entry.node.description ? { description: entry.node.description } : {}),
        ...(pages.find((page) => page.name === entry.pageName)
          ? {
              pageId: pages.find((page) => page.name === entry.pageName)!.pageId,
              pageName: entry.pageName
            }
          : {}),
        parentPath: entry.path.slice(0, -1),
        source: (bundle.fileKey.startsWith("fixture") ? "fixture" : "local") as
          | "fixture"
          | "local",
        published:
          entry.node.publicationEvidence?.publicationStatus === "PUBLISHED" ||
          Boolean(entry.node.key),
        remote: Boolean(entry.node.remote),
        ...(entry.node.publicationEvidence
          ? { publicationEvidence: entry.node.publicationEvidence }
          : {}),
        ...(entry.parentNode?.type === "COMPONENT_SET"
          ? {
              componentSetId: createStableId(
                "catalog",
                entry.parentNode.id.replace(/[^a-zA-Z0-9]/g, "")
              )
            }
          : {}),
        properties: Object.entries(entry.node.componentPropertyDefinitions ?? {}).map(
          ([name, definition]) => ({
            name,
            type:
              definition.type === "BOOLEAN"
                ? "boolean"
                : definition.type === "TEXT"
                  ? "text"
                  : definition.type === "INSTANCE_SWAP"
                    ? "instance-swap"
                    : definition.type === "VARIANT"
                      ? "variant"
                      : "unknown",
            ...(definition.defaultValue !== undefined
              ? { defaultValue: String(definition.defaultValue) }
              : {}),
            preferredValues: definition.preferredValues ?? []
          })
        ),
        variantAxes,
        variants,
        nestedComponents: collectNestedInstances(entry.node),
        supportedElementTypes: category.supportedElementTypes,
        inferredCategory: {
          category: category.category,
          evidence: category.evidence,
          confidence: category.confidence,
          reviewRecommended: category.reviewRecommended
        },
        ...(entry.node.absoluteBoundingBox
          ? {
              dimensions: {
                width: entry.node.absoluteBoundingBox.width,
                height: entry.node.absoluteBoundingBox.height
              }
            }
          : {}),
        ...(entry.node.layoutMode
          ? {
              layout: {
                layoutMode: entry.node.layoutMode,
                ...(typeof entry.node.paddingTop === "number"
                  ? { paddingTop: entry.node.paddingTop }
                  : {}),
                ...(typeof entry.node.paddingRight === "number"
                  ? { paddingRight: entry.node.paddingRight }
                  : {}),
                ...(typeof entry.node.paddingBottom === "number"
                  ? { paddingBottom: entry.node.paddingBottom }
                  : {}),
                ...(typeof entry.node.paddingLeft === "number"
                  ? { paddingLeft: entry.node.paddingLeft }
                  : {}),
                ...(typeof entry.node.itemSpacing === "number"
                  ? { itemSpacing: entry.node.itemSpacing }
                  : {}),
                ...(entry.node.primaryAxisAlignItems
                  ? { primaryAxisAlignItems: entry.node.primaryAxisAlignItems }
                  : {}),
                ...(entry.node.counterAxisAlignItems
                  ? { counterAxisAlignItems: entry.node.counterAxisAlignItems }
                  : {})
              }
            }
          : {}),
        visible: entry.node.visible ?? true,
        ...(typeof entry.node.opacity === "number" ? { opacity: entry.node.opacity } : {}),
        ...(typeof entry.node.cornerRadius === "number"
          ? { cornerRadius: entry.node.cornerRadius }
          : {}),
        strokes: (entry.node.strokes ?? []).map((stroke) => stroke.type),
        fills: (entry.node.fills ?? []).map((fill) => fill.type),
        effects: (entry.node.effects ?? []).map((effect) => effect.type),
        variableBindings: Object.values(entry.node.boundVariables ?? {})
          .map((binding) => binding?.id)
          .filter((binding): binding is string => typeof binding === "string" && binding.length > 0),
        styleBindings: Object.values(entry.node.styles ?? {}).filter(
          (styleId): styleId is string => typeof styleId === "string" && styleId.length > 0
        ),
        exportSettings: (entry.node.exportSettings ?? []).map((item) => item.format),
        documentationLinks: (entry.node.documentationLinks ?? [])
          .map((item) => item.uri)
          .filter((uri): uri is string => typeof uri === "string" && uri.length > 0),
        deprecated: normalizeValue(entry.node.name).includes("deprecated"),
        productMetadata: entry.pageName?.toLowerCase().includes("product")
          ? { extension: "product-specific" }
          : {},
        structuralFingerprint,
        visualSignature,
        textSummary: aggregateTextSummary(entry.node),
        textSlots: collectTextSlots(entry.node),
        warnings,
        nodeReference: buildNodeReference(entry.node, entry.path, entry.pageName)
      };
    });

  const componentSets: FigmaDesignSystemCatalog["componentSets"] = flattened
    .filter((entry) => entry.node.type === "COMPONENT_SET")
    .map((entry) => {
      const childComponents = components.filter((component) =>
        (entry.node.children ?? []).some((child) => child.id === component.figmaNodeId)
      );
      const variantAxes = childComponents.reduce<typeof childComponents[number]["variantAxes"]>(
        (accumulator, component) => {
          for (const axis of component.variantAxes) {
            const existing = accumulator.find((item) => item.name === axis.name);

            if (existing) {
              existing.values = [...new Set([...existing.values, ...axis.values])];
            } else {
              accumulator.push({
                name: axis.name,
                values: [...axis.values],
                originalNames: [...axis.originalNames]
              });
            }
          }

          return accumulator;
        },
        []
      );
      const warnings = [];

      if (variantAxes.length === 0) {
        warnings.push("No variant axes detected.");
      }

      return {
        id: createStableId("catalog", entry.node.id.replace(/[^a-zA-Z0-9]/g, "")),
        ...(entry.node.key ? { key: entry.node.key } : {}),
        name: entry.node.name,
        ...(entry.node.description ? { description: entry.node.description } : {}),
        nodeReference: buildNodeReference(entry.node, entry.path, entry.pageName),
        componentIds: childComponents.map((component) => component.id),
        variantAxes,
        missingVariantCombinations: [],
        defaultVariant:
          childComponents[0]?.variants.length
            ? Object.fromEntries(
                childComponents[0].variants.map((variant) => [
                  variant.property,
                  variant.value
                ])
              )
            : undefined,
        structuralDivergence:
          new Set(childComponents.map((component) => component.structuralFingerprint)).size > 1,
        warnings
      };
    });

  const variableCollections: FigmaDesignSystemCatalog["variableCollections"] =
    bundle.variableCollections.map((collection) => ({
      id: collection.id,
      name: collection.name,
    ...(collection.defaultModeId ? { defaultModeId: collection.defaultModeId } : {}),
    remote: Boolean(collection.remote),
    hidden: Boolean(collection.hiddenFromPublishing),
    modes: collection.modes.map((mode) => ({
      id: mode.modeId,
      name: mode.name
    }))
    }));

  const variables: FigmaDesignSystemCatalog["variables"] = bundle.variables.map((variable) => {
    const alias = aliasResolution.find((item) => item.id === variable.id);

    return {
      id: variable.id,
      name: variable.name,
      collectionId: variable.variableCollectionId,
      type: (
        variable.resolvedType === "COLOR"
          ? "color"
          : variable.resolvedType === "FLOAT"
            ? "number"
            : variable.resolvedType === "BOOLEAN"
              ? "boolean"
              : "string"
      ) as "color" | "number" | "boolean" | "string",
      valuesByMode: variable.valuesByMode,
      resolvedValuesByMode: alias?.resolvedValuesByMode ?? variable.valuesByMode,
      ...(variable.aliasTo ? { aliasToVariableId: variable.aliasTo } : {}),
      aliasPath: alias?.aliasPath ?? [],
      scopes: variable.scopes ?? [],
      ...(variable.description ? { description: variable.description } : {}),
      remote: Boolean(variable.remote),
      hidden: Boolean(variable.hiddenFromPublishing),
      warnings: alias?.warnings ?? []
    };
  });

  const styles: FigmaDesignSystemCatalog["styles"] = bundle.styles.map((style) => ({
    id: style.id,
    ...(style.key ? { key: style.key } : {}),
    name: style.name,
    ...(style.description ? { description: style.description } : {}),
    styleType: (
      style.styleType === "TEXT"
        ? "text"
        : style.styleType === "FILL"
          ? "color"
          : style.styleType === "EFFECT"
            ? "effect"
            : "grid"
    ) as "text" | "color" | "effect" | "grid",
    remote: Boolean(style.remote),
    appliedProperties: style.appliedProperties ?? {},
    ...(style.nodeId
      ? {
          nodeReference: {
            nodeId: style.nodeId,
            nodeName: style.name,
            path: []
          }
        }
      : {})
  }));

  const nestedRelationships = components.flatMap((component) => component.nestedComponents);
  const warnings = components.flatMap((component) =>
    component.warnings.map((message) => ({
      id: createStableId("audit"),
      classification: "HEURISTIC_FINDING" as const,
      message,
      entityType: "component",
      entityId: component.id
    }))
  );
  const searchIndex: FigmaDesignSystemCatalog["searchIndex"] = [
    ...components.map((component) => ({
      id: createStableId("search"),
      itemType: "component" as const,
      itemId: component.id,
      text: [
        component.name,
        component.description ?? "",
        ...component.parentPath,
        component.inferredCategory.category,
        ...component.variantAxes.map((axis) => `${axis.name}:${axis.values.join("|")}`)
      ]
        .filter(Boolean)
        .join(" "),
      sourceReference: component.nodeReference,
      pageName: component.pageName,
      componentSetId: component.componentSetId,
      componentCategory: component.inferredCategory.category,
      local: !component.remote,
      remote: component.remote,
      published: component.published,
      deprecated: component.deprecated,
      nestedComponentKeys: component.nestedComponents
        .map((nested) => nested.componentKey)
        .filter((value): value is string => Boolean(value)),
      variableCollectionIds: variables
        .filter((variable) =>
          component.variableBindings.includes(variable.id)
        )
        .map((variable) => variable.collectionId)
    })),
    ...componentSets.map((set) => ({
      id: createStableId("search"),
      itemType: "component-set" as const,
      itemId: set.id,
      text: `${set.name} ${set.description ?? ""}`,
      sourceReference: set.nodeReference,
      componentSetId: set.id,
      local: true,
      remote: false,
      published: Boolean(set.key),
      deprecated: false,
      nestedComponentKeys: [],
      variableCollectionIds: []
    })),
    ...variables.map((variable) => ({
      id: createStableId("search"),
      itemType: "variable" as const,
      itemId: variable.id,
      text: `${variable.name} ${variable.type}`,
      local: !variable.remote,
      remote: variable.remote,
      published: true,
      deprecated: false,
      nestedComponentKeys: [],
      variableCollectionIds: [variable.collectionId]
    })),
    ...styles.map((style) => ({
      id: createStableId("search"),
      itemType: "style" as const,
      itemId: style.id,
      text: `${style.name} ${style.styleType}`,
      ...(style.nodeReference ? { sourceReference: style.nodeReference } : {}),
      local: !style.remote,
      remote: style.remote,
      published: true,
      deprecated: false,
      nestedComponentKeys: [],
      variableCollectionIds: []
    }))
  ];

  const sourceFingerprint = createHash("sha1")
    .update(
      JSON.stringify({
        fileKey: bundle.fileKey,
        fileVersion: bundle.fileVersion,
        componentCount: components.length,
        variableCount: variables.length,
        styleCount: styles.length
      })
    )
    .digest("hex");

  const limitations = (bundle.partialFailures ?? []).map((failure) => failure.message);

  return {
    catalog: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: createStableId("catalog"),
      fileReference: {
        fileKey: bundle.fileKey,
        sourceType: bundle.fileKey.startsWith("fixture")
          ? "fixture"
          : "figma-file",
        fileName: bundle.fileName,
        fileVersion: bundle.fileVersion,
        lastModified: bundle.lastModified,
        editorType: bundle.editorType
      },
      pages,
      components,
      componentSets,
      variableCollections,
      variables,
      styles,
      nestedRelationships,
      searchIndex,
      warnings,
      catalogVersion: {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        capturedAt: now,
        sourceFingerprint,
        scannerVersion: "2.0.0",
        fileVersion: bundle.fileVersion,
        lastModified: bundle.lastModified,
        incomplete: (bundle.partialFailures?.length ?? 0) > 0
      }
    },
    limitations
  };
};

export interface FigmaScannerService {
  scan(
    request: FigmaCatalogScanRequest,
    options?: {
      demandProfile?: SemanticComponentDemandProfile;
    }
  ): Promise<
    Result<
      {
        catalog: FigmaDesignSystemCatalog;
        audit: FigmaCatalogAuditSummary;
        scanResult: FigmaCatalogScanResult;
      },
      DomainError
    >
  >;
  getScanStatus(id: string): Promise<FigmaCatalogScanResult | undefined>;
  getAudit(id: string): Promise<FigmaCatalogAuditSummary | undefined>;
  search(
    query: FigmaCatalogSearchQuery
  ): Promise<Result<FigmaCatalogSearchResult[], DomainError>>;
}

export class FixtureFigmaCatalogService {
  public async loadCatalog(): Promise<Result<FigmaDesignSystemCatalog, DomainError>>;
  public async loadCatalog(
    _productContext?: unknown
  ): Promise<Result<FigmaDesignSystemCatalog, DomainError>> {
    return ok(
      FigmaDesignSystemCatalogSchema.parse(createFoundationFixtureBundle().catalog)
    );
  }
}

export class FigmaCatalogScannerService implements FigmaScannerService {
  public constructor(
    private readonly apiClient: FigmaApiClient,
    private readonly repositories: {
      catalogs: FigmaCatalogRepository;
      scans: FigmaCatalogScanRepository;
      audits: FigmaCatalogAuditRepository;
    }
  ) {}

  public async scan(
    request: FigmaCatalogScanRequest,
    options?: {
      demandProfile?: SemanticComponentDemandProfile;
    }
  ): Promise<
    Result<
      {
        catalog: FigmaDesignSystemCatalog;
        audit: FigmaCatalogAuditSummary;
        scanResult: FigmaCatalogScanResult;
      },
      DomainError
    >
  > {
    const parsedRequest = FigmaCatalogScanRequestSchema.safeParse(request);

    if (!parsedRequest.success) {
      return err(
        new FigmaDomainError({
          code: "VALIDATION_ERROR",
          message: "Invalid Figma catalog scan request.",
          details: {
            issues: parsedRequest.error.issues.length
          }
        })
      );
    }

    if (!supportedModes.has(parsedRequest.data.scanMode)) {
      return err(
        new FigmaDomainError({
          code: "VALIDATION_ERROR",
          message: `Unsupported scan mode "${parsedRequest.data.scanMode}".`
        })
      );
    }

    await this.repositories.scans.saveRequest(parsedRequest.data);
    const startedAt = new Date().toISOString();
    const sourceBundleResult = await this.apiClient.getSourceBundle(
      parsedRequest.data.fileKey,
      options
    );

    if (!sourceBundleResult.ok) {
      const failed = FigmaCatalogScanResultSchema.parse({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: createStableId("scan"),
        requestId: parsedRequest.data.id,
        status: "FAILED",
        fromCache: false,
        failedStages: [
          {
            stage: "load-source",
            retryable: sourceBundleResult.error.retryable,
            message: sourceBundleResult.error.message,
            ...(sourceBundleResult.error.code
              ? { code: sourceBundleResult.error.code }
              : {}),
            ...(normalizeEndpointCategory(sourceBundleResult.error.details?.category)
              ? {
                  category: normalizeEndpointCategory(
                    sourceBundleResult.error.details?.category
                  )
                }
              : {}),
            ...(typeof sourceBundleResult.error.details?.httpStatus === "number"
              ? { httpStatus: sourceBundleResult.error.details.httpStatus }
              : {})
          }
        ],
        endpointResults: [],
        startedAt,
        completedAt: new Date().toISOString()
      });
      await this.repositories.scans.saveResult(failed);
      return err(sourceBundleResult.error);
    }

    const latest = await this.repositories.catalogs.getLatestByFileKey(
      parsedRequest.data.fileKey
    );

    if (
      latest &&
      !options?.demandProfile &&
      parsedRequest.data.allowCached &&
      !parsedRequest.data.forceRefresh &&
      latest.fileReference.fileVersion === sourceBundleResult.value.fileVersion &&
      latest.catalogVersion.scannerVersion === "2.0.0"
    ) {
      const audit = await this.repositories.audits.getById(
        createStableId("audit", latest.id.replace("catalog_", ""))
      );
      const cachedAudit = audit ?? generateAuditSummary(latest, []);
      const cachedResult = FigmaCatalogScanResultSchema.parse({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: createStableId("scan"),
        requestId: parsedRequest.data.id,
        catalogId: latest.id,
        auditId: cachedAudit.id,
        status: "COMPLETED",
        fromCache: true,
        failedStages: [],
        endpointResults: [],
        ...(sourceBundleResult.value.loadingMetrics
          ? { loadingMetrics: sourceBundleResult.value.loadingMetrics }
          : {}),
        startedAt,
        completedAt: new Date().toISOString()
      });
      await this.repositories.scans.saveResult(cachedResult);
      return ok({
        catalog: latest,
        audit: cachedAudit,
        scanResult: cachedResult
      });
    }

    try {
      const { catalog, limitations } = normalizeCatalog(
        sourceBundleResult.value,
        parsedRequest.data
      );
      const parsedCatalogResult = FigmaDesignSystemCatalogSchema.safeParse(catalog);
      if (!parsedCatalogResult.success) {
        const firstIssue = parsedCatalogResult.error.issues[0];
        return err(
          new FigmaDomainError({
            code: "FIGMA_CATALOG_NORMALIZATION_FAILED",
            message: "Figma catalog normalization failed.",
            retryable: false,
            details: {
              category: "figma_catalog_normalization",
              issuePath: firstIssue?.path.join(".") || "unknown",
              issueCode: firstIssue?.code ?? "unknown"
            }
          })
        );
      }

      const parsedCatalog = parsedCatalogResult.data;
      const parsedAuditResult = FigmaCatalogAuditSummarySchema.safeParse(
        generateAuditSummary(parsedCatalog, limitations)
      );
      if (!parsedAuditResult.success) {
        const firstIssue = parsedAuditResult.error.issues[0];
        return err(
          new FigmaDomainError({
            code: "FIGMA_CATALOG_NORMALIZATION_FAILED",
            message: "Figma catalog audit normalization failed.",
            retryable: false,
            details: {
              category: "figma_catalog_normalization",
              issuePath: firstIssue?.path.join(".") || "unknown",
              issueCode: firstIssue?.code ?? "unknown"
            }
          })
        );
      }
      const audit = parsedAuditResult.data;
      await this.repositories.catalogs.save(parsedCatalog);
      await this.repositories.audits.save(audit);

      const scanResult = FigmaCatalogScanResultSchema.parse({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: createStableId("scan"),
        requestId: parsedRequest.data.id,
        catalogId: parsedCatalog.id,
        auditId: audit.id,
        status:
          (sourceBundleResult.value.partialFailures?.length ?? 0) > 0
            ? "PARTIALLY_COMPLETED"
            : "COMPLETED",
        fromCache: false,
        failedStages: sourceBundleResult.value.partialFailures ?? [],
        endpointResults: sourceBundleResult.value.endpointResults ?? [],
        ...(sourceBundleResult.value.loadingMetrics
          ? { loadingMetrics: sourceBundleResult.value.loadingMetrics }
          : {}),
        startedAt,
        completedAt: new Date().toISOString()
      });
      await this.repositories.scans.saveResult(scanResult);

      return ok({
        catalog: parsedCatalog,
        audit,
        scanResult
      });
    } catch (error) {
      const normalizedError =
        error instanceof FigmaDomainError
          ? error
          : new FigmaDomainError({
              code: "FIGMA_CATALOG_NORMALIZATION_FAILED",
              message: "Figma catalog normalization failed.",
              retryable: false,
              details: {
                category: "figma_catalog_normalization"
              },
              ...(error instanceof Error ? { cause: error } : {})
            });
      const failed = FigmaCatalogScanResultSchema.parse({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: createStableId("scan"),
        requestId: parsedRequest.data.id,
        status: "FAILED",
        fromCache: false,
        failedStages: [
          {
            stage: "normalize-catalog",
            retryable: normalizedError.retryable,
            message: normalizedError.message,
            code: normalizedError.code,
            ...(normalizeEndpointCategory(normalizedError.details?.category)
              ? {
                  category: normalizeEndpointCategory(
                    normalizedError.details?.category
                  )
                }
              : {}),
            ...(typeof normalizedError.details?.httpStatus === "number"
              ? { httpStatus: normalizedError.details.httpStatus }
              : {}),
            ...(typeof normalizedError.details?.pathCategory === "string"
              ? { pathCategory: normalizedError.details.pathCategory }
              : {}),
            ...(typeof normalizedError.details?.requestedIdCount === "number"
              ? { requestedIdCount: normalizedError.details.requestedIdCount }
              : {}),
            ...(typeof normalizedError.details?.responseBytes === "number"
              ? { responseBytes: normalizedError.details.responseBytes }
              : {}),
            ...(typeof normalizedError.details?.elapsedMs === "number"
              ? { elapsedMs: normalizedError.details.elapsedMs }
              : {}),
            ...(typeof normalizedError.details?.safeSizeGuardTriggered === "boolean"
              ? {
                  safeSizeGuardTriggered:
                    normalizedError.details.safeSizeGuardTriggered
                }
              : {}),
            ...(typeof normalizedError.details?.parsingSucceeded === "boolean"
              ? { parsingSucceeded: normalizedError.details.parsingSucceeded }
              : {}),
            ...(typeof normalizedError.details?.parsedRecordCount === "number"
              ? { parsedRecordCount: normalizedError.details.parsedRecordCount }
              : {}),
            ...(typeof normalizedError.details?.required === "boolean"
              ? { required: normalizedError.details.required }
              : {})
          }
        ],
        endpointResults: sourceBundleResult.value.endpointResults ?? [],
        startedAt,
        completedAt: new Date().toISOString()
      });
      await this.repositories.scans.saveResult(failed);

      return err(normalizedError);
    }
  }

  public async getScanStatus(id: string): Promise<FigmaCatalogScanResult | undefined> {
    return this.repositories.scans.getResultById(id);
  }

  public async getAudit(id: string): Promise<FigmaCatalogAuditSummary | undefined> {
    return this.repositories.audits.getById(id);
  }

  public async search(
    query: FigmaCatalogSearchQuery
  ): Promise<Result<FigmaCatalogSearchResult[], DomainError>> {
    const parsed = FigmaCatalogSearchQuerySchema.safeParse(query);

    if (!parsed.success) {
      return err(
        new FigmaDomainError({
          code: "VALIDATION_ERROR",
          message: "Invalid Figma catalog search query.",
          details: {
            issues: parsed.error.issues.length
          }
        })
      );
    }

    return ok(await this.repositories.catalogs.search(parsed.data));
  }
}

export const createFixtureScanRequest = (): FigmaCatalogScanRequest =>
  FigmaCatalogScanRequestSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId("scan"),
    fileKey: createFixtureFigmaSourceBundle().fileKey,
    scanMode: "FULL_FILE",
    allowCached: true,
    forceRefresh: false,
    correlationId: "corr-figma-scan-fixture"
  });
