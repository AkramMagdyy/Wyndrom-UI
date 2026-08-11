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

type CatalogRecordNormalizationResult<T> =
  | {
      status: "NORMALIZED";
      value: T;
      warnings: string[];
      catalogWarnings: FigmaDesignSystemCatalog["warnings"];
    }
  | {
      status: "PARTIAL";
      value: T;
      warnings: string[];
      catalogWarnings: FigmaDesignSystemCatalog["warnings"];
    }
  | {
      status: "SKIPPED";
      warnings: string[];
      catalogWarnings: FigmaDesignSystemCatalog["warnings"];
    };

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

const getRuntimeType = (value: unknown): string => {
  if (Array.isArray(value)) {
    return "array";
  }

  if (value === null) {
    return "null";
  }

  return typeof value;
};

const createSafeNormalizationEntityId = (input: {
  nodeId: string;
  fieldName?: string;
}): string =>
  createHash("sha256")
    .update(`${input.nodeId}:${input.fieldName ?? "record"}`)
    .digest("hex")
    .slice(0, 16);

const createNormalizationCatalogWarning = (input: {
  code:
    | "FIGMA_COMPONENT_NORMALIZATION_PARTIAL"
    | "FIGMA_COMPONENT_NORMALIZATION_SKIPPED"
    | "FIGMA_COMPONENT_SET_NORMALIZATION_PARTIAL"
    | "FIGMA_COMPONENT_SET_NORMALIZATION_SKIPPED"
    | "FIGMA_VARIANT_METADATA_INVALID"
    | "FIGMA_COMPONENT_PROPERTIES_INVALID"
    | "FIGMA_OPTIONAL_BINDING_INVALID"
    | "FIGMA_DOCUMENTATION_LINK_INVALID";
  message: string;
  nodeId: string;
  fieldName?: string;
}): FigmaDesignSystemCatalog["warnings"][number] => ({
  id: createStableId("audit"),
  classification: "VERIFIED_FINDING",
  message: input.message,
  entityType: input.code,
  entityId: createSafeNormalizationEntityId({
    nodeId: input.nodeId,
    ...(input.fieldName ? { fieldName: input.fieldName } : {})
  })
});

const normalizePropertyDefinitions = (input: {
  node: RawFigmaNode;
}): {
  properties: FigmaDesignSystemCatalog["components"][number]["properties"];
  warnings: string[];
  catalogWarnings: FigmaDesignSystemCatalog["warnings"];
  partial: boolean;
} => {
  const raw = input.node.componentPropertyDefinitions;
  const warnings: string[] = [];
  const catalogWarnings: FigmaDesignSystemCatalog["warnings"] = [];

  if (raw === undefined) {
    return { properties: [], warnings, catalogWarnings, partial: false };
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    warnings.push("Component property metadata was malformed and was skipped.");
    catalogWarnings.push(
      createNormalizationCatalogWarning({
        code: "FIGMA_COMPONENT_PROPERTIES_INVALID",
        message:
          "Component property metadata had an unexpected runtime shape and was skipped.",
        nodeId: input.node.id,
        fieldName: "componentPropertyDefinitions"
      })
    );
    return { properties: [], warnings, catalogWarnings, partial: true };
  }

  const properties: FigmaDesignSystemCatalog["components"][number]["properties"] = [];
  let partial = false;

  for (const [name, definition] of Object.entries(
    raw as Record<string, unknown>
  )) {
    if (!definition || typeof definition !== "object" || Array.isArray(definition)) {
      partial = true;
      catalogWarnings.push(
        createNormalizationCatalogWarning({
          code: "FIGMA_COMPONENT_PROPERTIES_INVALID",
          message: `Component property "${name}" had runtime type "${getRuntimeType(
            definition
          )}" and was skipped.`,
          nodeId: input.node.id,
          fieldName: `componentPropertyDefinitions.${name}`
        })
      );
      continue;
    }

    const typed = definition as {
      type?: unknown;
      defaultValue?: unknown;
      preferredValues?: unknown;
    };
    const type =
      typed.type === "BOOLEAN"
        ? "boolean"
        : typed.type === "TEXT"
          ? "text"
          : typed.type === "INSTANCE_SWAP"
            ? "instance-swap"
            : typed.type === "VARIANT"
              ? "variant"
              : "unknown";
    const preferredValues = Array.isArray(typed.preferredValues)
      ? typed.preferredValues.filter(
          (value): value is string => typeof value === "string" && value.length > 0
        )
      : [];

    properties.push({
      name,
      type,
      ...(typed.defaultValue !== undefined
        ? { defaultValue: String(typed.defaultValue) }
        : {}),
      preferredValues
    });
  }

  if (partial) {
    warnings.push("Some component property metadata was malformed and was skipped.");
  }

  return { properties, warnings, catalogWarnings, partial };
};

const normalizeVariantMetadata = (input: {
  node: RawFigmaNode;
  fallbackName: string;
}): {
  variants: Array<{ property: string; value: string; originalValue: string }>;
  variantAxes: FigmaDesignSystemCatalog["components"][number]["variantAxes"];
  warnings: string[];
  catalogWarnings: FigmaDesignSystemCatalog["warnings"];
  partial: boolean;
} => {
  const warnings: string[] = [];
  const catalogWarnings: FigmaDesignSystemCatalog["warnings"] = [];
  let partial = false;
  let variants: Array<{ property: string; value: string; originalValue: string }> = [];

  if (input.node.variantProperties === undefined) {
    variants = parseVariantName(input.fallbackName);
  } else if (
    input.node.variantProperties &&
    typeof input.node.variantProperties === "object" &&
    !Array.isArray(input.node.variantProperties)
  ) {
    variants = Object.entries(input.node.variantProperties as Record<string, unknown>)
      .filter((entry): entry is [string, string] => {
        const [, value] = entry;
        return typeof value === "string" && value.length > 0;
      })
      .map(([property, value]) => ({
        property,
        value,
        originalValue: value
      }));
    partial = Object.keys(input.node.variantProperties).length !== variants.length;
  } else {
    partial = true;
    variants = parseVariantName(input.fallbackName);
    catalogWarnings.push(
      createNormalizationCatalogWarning({
        code: "FIGMA_VARIANT_METADATA_INVALID",
        message:
          "Variant metadata had an unexpected runtime shape, so Wyndrom fell back to parsing the component name.",
        nodeId: input.node.id,
        fieldName: "variantProperties"
      })
    );
  }

  if (partial) {
    warnings.push("Some variant metadata was malformed and was normalized defensively.");
  }

  const variantAxes = Object.entries(
    variants.reduce<Record<string, string[]>>((accumulator, item) => {
      accumulator[item.property] = [
        ...new Set([...(accumulator[item.property] ?? []), item.value])
      ];
      return accumulator;
    }, {})
  ).map(([name, values]) => ({
    name,
    values,
    originalNames: [name]
  }));

  return { variants, variantAxes, warnings, catalogWarnings, partial };
};

const normalizeOptionalStringArray = (input: {
  values: unknown;
  nodeId: string;
  fieldName: "documentationLinks";
}): {
  values: string[];
  warnings: string[];
  catalogWarnings: FigmaDesignSystemCatalog["warnings"];
  partial: boolean;
} => {
  const warnings: string[] = [];
  const catalogWarnings: FigmaDesignSystemCatalog["warnings"] = [];

  if (input.values === undefined) {
    return { values: [], warnings, catalogWarnings, partial: false };
  }

  if (!Array.isArray(input.values)) {
    warnings.push("Documentation links were malformed and were skipped.");
    catalogWarnings.push(
      createNormalizationCatalogWarning({
        code: "FIGMA_DOCUMENTATION_LINK_INVALID",
        message: `Documentation links had runtime type "${getRuntimeType(
          input.values
        )}" and were skipped.`,
        nodeId: input.nodeId,
        fieldName: input.fieldName
      })
    );
    return { values: [], warnings, catalogWarnings, partial: true };
  }

  const retained = input.values
    .map((item) =>
      item && typeof item === "object" && !Array.isArray(item)
        ? (item as { uri?: unknown }).uri
        : undefined
    )
    .filter((uri): uri is string => typeof uri === "string" && uri.length > 0);
  const partial = retained.length !== input.values.length;

  if (partial) {
    warnings.push("Some documentation links were malformed and were skipped.");
    catalogWarnings.push(
      createNormalizationCatalogWarning({
        code: "FIGMA_DOCUMENTATION_LINK_INVALID",
        message:
          "Some documentation links were malformed and were skipped during normalization.",
        nodeId: input.nodeId,
        fieldName: input.fieldName
      })
    );
  }

  return { values: retained, warnings, catalogWarnings, partial };
};

const normalizeBindingIds = (input: {
  values: unknown;
  nodeId: string;
  fieldName: "boundVariables" | "styles";
}): {
  values: string[];
  warnings: string[];
  catalogWarnings: FigmaDesignSystemCatalog["warnings"];
  partial: boolean;
} => {
  const warnings: string[] = [];
  const catalogWarnings: FigmaDesignSystemCatalog["warnings"] = [];

  if (input.values === undefined) {
    return { values: [], warnings, catalogWarnings, partial: false };
  }

  if (!input.values || typeof input.values !== "object" || Array.isArray(input.values)) {
    warnings.push("Optional binding metadata was malformed and was skipped.");
    catalogWarnings.push(
      createNormalizationCatalogWarning({
        code: "FIGMA_OPTIONAL_BINDING_INVALID",
        message: `${input.fieldName} had runtime type "${getRuntimeType(
          input.values
        )}" and was skipped.`,
        nodeId: input.nodeId,
        fieldName: input.fieldName
      })
    );
    return { values: [], warnings, catalogWarnings, partial: true };
  }

  const retained =
    input.fieldName === "boundVariables"
      ? Object.values(input.values as Record<string, unknown>)
          .map((binding) =>
            binding && typeof binding === "object" && !Array.isArray(binding)
              ? (binding as { id?: unknown }).id
              : undefined
          )
          .filter((value): value is string => typeof value === "string" && value.length > 0)
      : Object.values(input.values as Record<string, unknown>).filter(
          (value): value is string => typeof value === "string" && value.length > 0
        );
  const partial = retained.length !== Object.keys(input.values as Record<string, unknown>).length;

  if (partial) {
    warnings.push("Some optional binding metadata was malformed and was skipped.");
    catalogWarnings.push(
      createNormalizationCatalogWarning({
        code: "FIGMA_OPTIONAL_BINDING_INVALID",
        message:
          "Some optional binding metadata was malformed and was skipped during normalization.",
        nodeId: input.nodeId,
        fieldName: input.fieldName
      })
    );
  }

  return { values: retained, warnings, catalogWarnings, partial };
};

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
): {
  catalog: FigmaDesignSystemCatalog;
  limitations: string[];
  normalizationMetrics: {
    partiallyNormalizedRecords: number;
    skippedNormalizationRecords: number;
    normalizationWarnings: number;
  };
} => {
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
  const pagesByName = new Map(pages.map((page) => [page.name, page] as const));
  const allowedPageNames = new Set(
    pages
      .map((page) => page.name)
      .filter((pageName): pageName is string => Boolean(pageName))
  );
  const normalizationCatalogWarnings: FigmaDesignSystemCatalog["warnings"] = [];
  let partiallyNormalizedRecords = 0;
  let skippedNormalizationRecords = 0;
  const componentResults = flattened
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
    .map((entry): CatalogRecordNormalizationResult<FigmaDesignSystemCatalog["components"][number]> => {
      const category = inferComponentCategory(
        entry.node,
        entry.pageName ?? "",
        entry.path.join(" ")
      );
      const safeName =
        typeof entry.node.name === "string" && entry.node.name.trim().length > 0
          ? entry.node.name
          : `Unnamed component ${entry.node.id}`;
      const warnings: string[] = [];
      const catalogWarnings: FigmaDesignSystemCatalog["warnings"] = [];

      try {
        const properties = normalizePropertyDefinitions({ node: entry.node });
        const variants = normalizeVariantMetadata({
          node: entry.node,
          fallbackName: safeName
        });
        const variableBindings = normalizeBindingIds({
          values: entry.node.boundVariables,
          nodeId: entry.node.id,
          fieldName: "boundVariables"
        });
        const styleBindings = normalizeBindingIds({
          values: entry.node.styles,
          nodeId: entry.node.id,
          fieldName: "styles"
        });
        const documentationLinks = normalizeOptionalStringArray({
          values: entry.node.documentationLinks,
          nodeId: entry.node.id,
          fieldName: "documentationLinks"
        });

        warnings.push(
          ...properties.warnings,
          ...variants.warnings,
          ...variableBindings.warnings,
          ...styleBindings.warnings,
          ...documentationLinks.warnings
        );
        catalogWarnings.push(
          ...properties.catalogWarnings,
          ...variants.catalogWarnings,
          ...variableBindings.catalogWarnings,
          ...styleBindings.catalogWarnings,
          ...documentationLinks.catalogWarnings
        );

        if (!entry.node.key) {
          warnings.push("Component key missing.");
        }

        if (normalizeValue(safeName) === "component 1") {
          warnings.push("Generic component naming detected.");
        }

        return {
          status:
            properties.partial ||
            variants.partial ||
            variableBindings.partial ||
            styleBindings.partial ||
            documentationLinks.partial
              ? "PARTIAL"
              : "NORMALIZED",
          value: {
            id: createStableId("catalog", entry.node.id.replace(/[^a-zA-Z0-9]/g, "")),
            ...(entry.node.key ? { key: entry.node.key } : {}),
            figmaNodeId: entry.node.id,
            name: safeName,
            originalName: safeName,
            ...(typeof entry.node.description === "string" && entry.node.description.length > 0
              ? { description: entry.node.description }
              : {}),
            ...(entry.pageName && pagesByName.get(entry.pageName)
              ? {
                  pageId: pagesByName.get(entry.pageName)!.pageId,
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
            properties: properties.properties,
            variantAxes: variants.variantAxes,
            variants: variants.variants,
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
            variableBindings: variableBindings.values,
            styleBindings: styleBindings.values,
            exportSettings: (entry.node.exportSettings ?? []).map((item) => item.format),
            documentationLinks: documentationLinks.values,
            deprecated: normalizeValue(safeName).includes("deprecated"),
            productMetadata: entry.pageName?.toLowerCase().includes("product")
              ? { extension: "product-specific" }
              : {},
            structuralFingerprint: createStructuralFingerprint(entry.node),
            visualSignature: createVisualSignature(entry.node),
            textSummary: aggregateTextSummary(entry.node),
            textSlots: collectTextSlots(entry.node),
            warnings,
            nodeReference: buildNodeReference(entry.node, entry.path, entry.pageName)
          },
          warnings,
          catalogWarnings
        };
      } catch {
        return {
          status: "SKIPPED",
          warnings: ["A malformed component record was skipped during normalization."],
          catalogWarnings: [
            createNormalizationCatalogWarning({
              code: "FIGMA_COMPONENT_NORMALIZATION_SKIPPED",
              message:
                "A component record could not be normalized safely and was skipped.",
              nodeId: entry.node.id
            })
          ]
        };
      }
    });

  const components: FigmaDesignSystemCatalog["components"] = componentResults.flatMap(
    (result) => {
      normalizationCatalogWarnings.push(...result.catalogWarnings);
      if (result.status === "SKIPPED") {
        skippedNormalizationRecords += 1;
        return [];
      }
      if (result.status === "PARTIAL") {
        partiallyNormalizedRecords += 1;
      }
      return [result.value];
    }
  );

  const componentSets: FigmaDesignSystemCatalog["componentSets"] = flattened
    .filter((entry) => entry.node.type === "COMPONENT_SET")
    .map(
      (entry): CatalogRecordNormalizationResult<FigmaDesignSystemCatalog["componentSets"][number]> => {
        const childComponents = components.filter((component) =>
          (entry.node.children ?? []).some((child) => child.id === component.figmaNodeId)
        );
        const safeName =
          typeof entry.node.name === "string" && entry.node.name.trim().length > 0
            ? entry.node.name
            : `Unnamed component set ${entry.node.id}`;
        const warnings: string[] = [];
        const catalogWarnings: FigmaDesignSystemCatalog["warnings"] = [];

        try {
          const variantAxes = childComponents.reduce<
            typeof childComponents[number]["variantAxes"]
          >((accumulator, component) => {
            for (const axis of component.variantAxes) {
              const existing = accumulator.find((item) => item.name === axis.name);

              if (existing) {
                existing.values = [...new Set([...existing.values, ...axis.values])];
                existing.originalNames = [
                  ...new Set([...existing.originalNames, ...axis.originalNames])
                ];
              } else {
                accumulator.push({
                  name: axis.name,
                  values: [...axis.values],
                  originalNames: [...axis.originalNames]
                });
              }
            }

            return accumulator;
          }, []);
          let partial = false;

          if (
            entry.node.description !== undefined &&
            typeof entry.node.description !== "string"
          ) {
            partial = true;
            warnings.push(
              "Component set description metadata was malformed and was skipped."
            );
            catalogWarnings.push(
              createNormalizationCatalogWarning({
                code: "FIGMA_COMPONENT_SET_NORMALIZATION_PARTIAL",
                message:
                  "Component set description metadata had an unexpected runtime shape and was skipped.",
                nodeId: entry.node.id,
                fieldName: "description"
              })
            );
          }

          if (variantAxes.length === 0) {
            warnings.push("No variant axes detected.");
          }

          if (
            entry.node.children !== undefined &&
            !Array.isArray(entry.node.children)
          ) {
            partial = true;
            warnings.push(
              "Component set child metadata was malformed and was normalized defensively."
            );
            catalogWarnings.push(
              createNormalizationCatalogWarning({
                code: "FIGMA_COMPONENT_SET_NORMALIZATION_PARTIAL",
                message:
                  "Component set child metadata had an unexpected runtime shape and was normalized defensively.",
                nodeId: entry.node.id,
                fieldName: "children"
              })
            );
          }

          return {
            status: partial ? "PARTIAL" : "NORMALIZED",
            value: {
              id: createStableId("catalog", entry.node.id.replace(/[^a-zA-Z0-9]/g, "")),
              ...(entry.node.key ? { key: entry.node.key } : {}),
              name: safeName,
              ...(typeof entry.node.description === "string" && entry.node.description.length > 0
                ? { description: entry.node.description }
                : {}),
              nodeReference: buildNodeReference(
                {
                  ...entry.node,
                  name: safeName
                },
                entry.path,
                entry.pageName
              ),
              componentIds: childComponents.map((component) => component.id),
              variantAxes,
              missingVariantCombinations: [],
              ...(childComponents[0]?.variants.length
                ? {
                    defaultVariant: Object.fromEntries(
                      childComponents[0].variants.map((variant) => [
                        variant.property,
                        variant.value
                      ])
                    )
                  }
                : {}),
              structuralDivergence:
                new Set(
                  childComponents.map((component) => component.structuralFingerprint)
                ).size > 1,
              warnings
            },
            warnings,
            catalogWarnings
          };
        } catch {
          return {
            status: "SKIPPED",
            warnings: ["A malformed component set record was skipped during normalization."],
            catalogWarnings: [
              createNormalizationCatalogWarning({
                code: "FIGMA_COMPONENT_SET_NORMALIZATION_SKIPPED",
                message:
                  "A component set record could not be normalized safely and was skipped.",
                nodeId: entry.node.id
              })
            ]
          };
        }
      }
    )
    .flatMap((result) => {
      normalizationCatalogWarnings.push(...result.catalogWarnings);
      if (result.status === "SKIPPED") {
        skippedNormalizationRecords += 1;
        return [];
      }
      if (result.status === "PARTIAL") {
        partiallyNormalizedRecords += 1;
      }
      return [result.value];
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
  if (partiallyNormalizedRecords > 0 || skippedNormalizationRecords > 0) {
    limitations.push(
      "Some Design System records contained malformed optional metadata. Wyndrom retained usable records and skipped only the malformed portions."
    );
  }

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
      warnings: [...warnings, ...normalizationCatalogWarnings],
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
    limitations,
    normalizationMetrics: {
      partiallyNormalizedRecords,
      skippedNormalizationRecords,
      normalizationWarnings: normalizationCatalogWarnings.length
    }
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
      const { catalog, limitations, normalizationMetrics } = normalizeCatalog(
        sourceBundleResult.value,
        parsedRequest.data
      );
      const rawComponentRecordCount = flattenNodes(sourceBundleResult.value.document).filter(
        (entry) =>
          entry.node.type === "COMPONENT" || entry.node.type === "COMPONENT_SET"
      ).length;

      if (
        rawComponentRecordCount > 0 &&
        catalog.components.length === 0 &&
        catalog.componentSets.length === 0
      ) {
        throw new FigmaDomainError({
          code: "FIGMA_CATALOG_NORMALIZATION_FAILED",
          message:
            "Figma catalog normalization failed because no usable component identities remained.",
          retryable: false,
          details: {
            category: "figma_catalog_normalization",
            rawComponentRecordCount,
            skippedNormalizationRecords:
              normalizationMetrics.skippedNormalizationRecords
          }
        });
      }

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
          (sourceBundleResult.value.partialFailures?.length ?? 0) > 0 ||
          normalizationMetrics.partiallyNormalizedRecords > 0 ||
          normalizationMetrics.skippedNormalizationRecords > 0
            ? "PARTIALLY_COMPLETED"
            : "COMPLETED",
        fromCache: false,
        failedStages: sourceBundleResult.value.partialFailures ?? [],
        endpointResults: sourceBundleResult.value.endpointResults ?? [],
        loadingMetrics: {
          publishedComponents:
            sourceBundleResult.value.loadingMetrics?.publishedComponents ??
            parsedCatalog.components.filter((component) => component.published).length,
          indexedComponents:
            sourceBundleResult.value.loadingMetrics?.indexedComponents ??
            parsedCatalog.components.length,
          rawIndexRecords:
            sourceBundleResult.value.loadingMetrics?.rawIndexRecords ??
            rawComponentRecordCount,
          normalizedRecords:
            sourceBundleResult.value.loadingMetrics?.normalizedRecords ??
            parsedCatalog.components.length + parsedCatalog.componentSets.length,
          partiallyNormalizedRecords:
            normalizationMetrics.partiallyNormalizedRecords,
          demandedSemanticRoles:
            sourceBundleResult.value.loadingMetrics?.demandedSemanticRoles ?? 0,
          prefilteredCandidates:
            sourceBundleResult.value.loadingMetrics?.prefilteredCandidates ??
            parsedCatalog.components.length,
          hydratedCandidates:
            sourceBundleResult.value.loadingMetrics?.hydratedCandidates ??
            parsedCatalog.components.length,
          eligibleCandidates:
            sourceBundleResult.value.loadingMetrics?.eligibleCandidates ??
            parsedCatalog.components.length,
          componentSetsHydrated:
            sourceBundleResult.value.loadingMetrics?.componentSetsHydrated ??
            parsedCatalog.componentSets.length,
          skippedUnrelatedComponents:
            sourceBundleResult.value.loadingMetrics?.skippedUnrelatedComponents ?? 0,
          malformedRecordsSkipped:
            (sourceBundleResult.value.loadingMetrics?.malformedRecordsSkipped ?? 0) +
            normalizationMetrics.skippedNormalizationRecords,
          normalizationWarnings: normalizationMetrics.normalizationWarnings,
          publicationEvidenceRetained:
            sourceBundleResult.value.loadingMetrics?.publicationEvidenceRetained ?? 0,
          hydrationMergeFallbacks:
            sourceBundleResult.value.loadingMetrics?.hydrationMergeFallbacks ?? 0,
          detailRequestsPlanned:
            sourceBundleResult.value.loadingMetrics?.detailRequestsPlanned ?? 0,
          detailRequestsStarted:
            sourceBundleResult.value.loadingMetrics?.detailRequestsStarted ?? 0,
          detailRequestsCompleted:
            sourceBundleResult.value.loadingMetrics?.detailRequestsCompleted ?? 0,
          detailRequestsDeduplicated:
            sourceBundleResult.value.loadingMetrics?.detailRequestsDeduplicated ?? 0,
          detailRequestsSkippedByEarlyStop:
            sourceBundleResult.value.loadingMetrics?.detailRequestsSkippedByEarlyStop ??
            0,
          metadataOnlyMatches:
            sourceBundleResult.value.loadingMetrics?.metadataOnlyMatches ?? 0,
          hydrationCacheHits:
            sourceBundleResult.value.loadingMetrics?.hydrationCacheHits ?? 0,
          hydrationCacheMisses:
            sourceBundleResult.value.loadingMetrics?.hydrationCacheMisses ?? 0,
          rateLimitResponses:
            sourceBundleResult.value.loadingMetrics?.rateLimitResponses ?? 0,
          retryCount: sourceBundleResult.value.loadingMetrics?.retryCount ?? 0,
          cooldownMs: sourceBundleResult.value.loadingMetrics?.cooldownMs ?? 0,
          finalConcurrency:
            sourceBundleResult.value.loadingMetrics?.finalConcurrency ?? 0,
          hydrationBudgetUsed:
            sourceBundleResult.value.loadingMetrics?.hydrationBudgetUsed ?? 0,
          hydrationBudgetRemaining:
            sourceBundleResult.value.loadingMetrics?.hydrationBudgetRemaining ?? 0,
          semanticRolesResolvedWithoutHydration:
            sourceBundleResult.value.loadingMetrics
              ?.semanticRolesResolvedWithoutHydration ?? 0,
          hydrationRequests: sourceBundleResult.value.loadingMetrics?.hydrationRequests ?? 0,
          largestHydrationBatch:
            sourceBundleResult.value.loadingMetrics?.largestHydrationBatch ?? 0,
          largestResponseBytes:
            sourceBundleResult.value.loadingMetrics?.largestResponseBytes ?? 0,
          sizeGuardTriggers:
            sourceBundleResult.value.loadingMetrics?.sizeGuardTriggers ?? 0,
          candidateBudgetReached:
            sourceBundleResult.value.loadingMetrics?.candidateBudgetReached ?? false,
          cacheHits: sourceBundleResult.value.loadingMetrics?.cacheHits ?? 0,
          cacheMisses: sourceBundleResult.value.loadingMetrics?.cacheMisses ?? 0
        },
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
