import { createHash } from "node:crypto";

import {
  CURRENT_SCHEMA_VERSION,
  DesignSystemDiscoveryArtifactSchema,
  type DesignSystemDiscoveryArtifact,
  type DesignSystemDiagnostic,
  type FigmaCatalogAuditSummary,
  type FigmaCatalogScanResult,
  type FigmaDesignSystemCatalog,
  createStableId
} from "@wyndrom/shared-types";

const createDeterministicId = (
  prefix:
    | "design_system"
    | "design_system_component"
    | "design_system_component_set"
    | "design_system_page"
    | "design_system_variable"
    | "design_system_variable_collection"
    | "design_system_style",
  ...parts: string[]
) =>
  createStableId(
    prefix,
    createHash("sha1")
      .update(parts.join(":"))
      .digest("hex")
      .slice(0, 20)
  );

const toPublicationStatus = (input: {
  published?: boolean;
  key?: string;
  publicationEvidence?: {
    publicationStatus: "LOCAL_ONLY" | "PUBLISHED" | "UNVERIFIED" | "INVALID";
  };
}): "PUBLISHED" | "LOCAL_ONLY" | "UNVERIFIED" | "INVALID" | "UNKNOWN" => {
  if (input.publicationEvidence?.publicationStatus === "PUBLISHED") {
    return "PUBLISHED";
  }

  if (input.publicationEvidence?.publicationStatus === "UNVERIFIED") {
    return "UNVERIFIED";
  }

  if (input.publicationEvidence?.publicationStatus === "INVALID") {
    return "INVALID";
  }

  if (input.publicationEvidence?.publicationStatus === "LOCAL_ONLY") {
    return "LOCAL_ONLY";
  }

  if (input.published === true || typeof input.key === "string") {
    return "PUBLISHED";
  }

  if (input.published === false) {
    return "LOCAL_ONLY";
  }

  return "UNKNOWN";
};

const inferLibraryStatus = (catalog: FigmaDesignSystemCatalog): {
  status: DesignSystemDiscoveryArtifact["library"]["status"];
  crossFileInstanceReady: boolean;
  explanation: string;
  publishedComponents: number;
  publishedComponentSets: number;
  localOnlyComponents: number;
} => {
  const publishedOrVerifiedComponents = catalog.components.filter(
    (component) =>
      component.published ||
      component.publicationEvidence?.publicationStatus === "PUBLISHED" ||
      typeof component.key === "string"
  ).length;
  const publishedComponentSets = catalog.componentSets.filter((componentSet) => Boolean(componentSet.key)).length;
  const localOnlyComponents = catalog.components.filter(
    (component) =>
      !component.published &&
      component.publicationEvidence?.publicationStatus !== "PUBLISHED" &&
      !component.key
  ).length;

  if (catalog.components.length === 0) {
    return {
      status: "NO_REUSABLE_COMPONENTS",
      crossFileInstanceReady: false,
      explanation: "No reusable Figma components were discovered in the source file.",
      publishedComponents: publishedOrVerifiedComponents,
      publishedComponentSets,
      localOnlyComponents
    };
  }

  if (publishedOrVerifiedComponents > 0 && localOnlyComponents === 0) {
    return {
      status: "PUBLISHED_READY",
      crossFileInstanceReady: true,
      explanation:
        "Published component keys are available, so this source can support future cross-file instances.",
      publishedComponents: publishedOrVerifiedComponents,
      publishedComponentSets,
      localOnlyComponents
    };
  }

  if (publishedOrVerifiedComponents > 0) {
    return {
      status: "PARTIALLY_PUBLISHED",
      crossFileInstanceReady: true,
      explanation:
        "Published components are available, but some discovered assets remain local-only.",
      publishedComponents: publishedOrVerifiedComponents,
      publishedComponentSets,
      localOnlyComponents
    };
  }

  return {
    status: "LOCAL_ONLY",
    crossFileInstanceReady: false,
    explanation:
      "Components were discovered, but no published component keys are available for cross-file instances.",
    publishedComponents: publishedOrVerifiedComponents,
    publishedComponentSets,
    localOnlyComponents
  };
};

const createDiagnostics = (input: {
  catalog: FigmaDesignSystemCatalog;
  audit: FigmaCatalogAuditSummary;
  scanResult: FigmaCatalogScanResult;
  libraryStatus: DesignSystemDiscoveryArtifact["library"]["status"];
}): DesignSystemDiagnostic[] => {
  const diagnostics: DesignSystemDiagnostic[] = [
    {
      code: "DESIGN_SYSTEM_DISCOVERY_STARTED",
      severity: "INFO",
      stage: "FILE_METADATA",
      message: "Design System discovery started.",
      retryable: false,
      safeContext: {}
    }
  ];

  if (input.scanResult.loadingMetrics) {
    diagnostics.push({
      code: "FIGMA_CATALOG_INDEX_LOADED",
      severity: "INFO",
      stage: "COMPONENTS",
      message: "A lightweight Design System component index was loaded.",
      retryable: false,
      safeContext: {
        indexedComponents: input.scanResult.loadingMetrics.indexedComponents,
        publishedComponents: input.scanResult.loadingMetrics.publishedComponents
      }
    });

    diagnostics.push({
      code: "FIGMA_CATALOG_PREFILTER_COMPLETED",
      severity: "INFO",
      stage: "COMPONENTS",
      message: "Wyndrom identified relevant Design System component families for this interface.",
      retryable: false,
      safeContext: {
        demandedSemanticRoles: input.scanResult.loadingMetrics.demandedSemanticRoles,
        prefilteredCandidates: input.scanResult.loadingMetrics.prefilteredCandidates,
        skippedUnrelatedComponents:
          input.scanResult.loadingMetrics.skippedUnrelatedComponents,
        metadataOnlyMatches: input.scanResult.loadingMetrics.metadataOnlyMatches,
        detailRequestsSkippedByEarlyStop:
          input.scanResult.loadingMetrics.detailRequestsSkippedByEarlyStop
      }
    });

    diagnostics.push({
      code:
        input.scanResult.loadingMetrics.hydratedCandidates <
        input.scanResult.loadingMetrics.eligibleCandidates
          ? "FIGMA_CANDIDATE_HYDRATION_PARTIAL"
          : "FIGMA_CANDIDATE_HYDRATION_COMPLETED",
      severity:
        input.scanResult.loadingMetrics.hydratedCandidates <
        input.scanResult.loadingMetrics.eligibleCandidates
          ? "WARNING"
          : "INFO",
      stage: "DETAILS",
      message:
        input.scanResult.loadingMetrics.hydratedCandidates <
        input.scanResult.loadingMetrics.eligibleCandidates
          ? "Some candidate component details could not be loaded, but Wyndrom kept the successful subset."
          : "Wyndrom hydrated the bounded candidate details needed for matching.",
      retryable: false,
      safeContext: {
        hydratedCandidates: input.scanResult.loadingMetrics.hydratedCandidates,
        eligibleCandidates: input.scanResult.loadingMetrics.eligibleCandidates,
        componentSetsHydrated: input.scanResult.loadingMetrics.componentSetsHydrated,
        detailRequestsPlanned: input.scanResult.loadingMetrics.detailRequestsPlanned,
        detailRequestsStarted: input.scanResult.loadingMetrics.detailRequestsStarted,
        detailRequestsCompleted: input.scanResult.loadingMetrics.detailRequestsCompleted
      }
    });

    if (input.scanResult.loadingMetrics.candidateBudgetReached) {
      diagnostics.push({
        code: "FIGMA_DETAIL_HYDRATION_BUDGET_REACHED",
        severity: "WARNING",
        stage: "DETAILS",
        message:
          "The Design System candidate hydration budget was reached, so Wyndrom kept the highest-priority candidates only.",
        retryable: false,
        safeContext: {
          prefilteredCandidates: input.scanResult.loadingMetrics.prefilteredCandidates,
          hydratedCandidates: input.scanResult.loadingMetrics.hydratedCandidates,
          detailRequestsPlanned: input.scanResult.loadingMetrics.detailRequestsPlanned,
          detailRequestsDeduplicated:
            input.scanResult.loadingMetrics.detailRequestsDeduplicated
        }
      });
    }

    if (input.scanResult.loadingMetrics.rateLimitResponses > 0) {
      diagnostics.push({
        code: "FIGMA_RATE_LIMITED",
        severity: "WARNING",
        stage: "DETAILS",
        message:
          "Wyndrom continued using the Design System information already available.",
        retryable: true,
        safeContext: {
          rateLimitResponses: input.scanResult.loadingMetrics.rateLimitResponses,
          retryCount: input.scanResult.loadingMetrics.retryCount,
          cooldownMs: input.scanResult.loadingMetrics.cooldownMs,
          finalConcurrency: input.scanResult.loadingMetrics.finalConcurrency
        }
      });
    }
  }

  for (const endpointResult of input.scanResult.endpointResults ?? []) {
    if (endpointResult.endpoint === "DETAILS" && endpointResult.status === "SUCCESS") {
      continue;
    }

    if (endpointResult.status === "SUCCESS") {
      diagnostics.push({
        code:
          endpointResult.endpoint === "COMPONENTS"
            ? "FIGMA_COMPONENTS_LOAD_SUCCEEDED"
            : endpointResult.endpoint === "COMPONENT_SETS"
              ? "FIGMA_COMPONENT_SETS_LOAD_SUCCEEDED"
              : endpointResult.endpoint === "STYLES"
                ? "FIGMA_STYLES_LOAD_SUCCEEDED"
                : endpointResult.endpoint === "VARIABLES"
                  ? "FIGMA_VARIABLES_LOAD_SUCCEEDED"
                  : "FIGMA_FILE_LOAD_SUCCEEDED",
        severity: "INFO",
        stage:
          endpointResult.endpoint === "COMPONENTS"
            ? "COMPONENTS"
            : endpointResult.endpoint === "COMPONENT_SETS"
              ? "COMPONENTS"
              : endpointResult.endpoint === "STYLES"
                ? "STYLES"
                : endpointResult.endpoint === "VARIABLES"
                  ? "VARIABLES"
                  : "FILE_METADATA",
        message:
          endpointResult.endpoint === "COMPONENTS"
            ? "Figma components loaded successfully."
            : endpointResult.endpoint === "COMPONENT_SETS"
              ? "Figma component sets loaded successfully."
              : endpointResult.endpoint === "STYLES"
                ? "Figma styles loaded successfully."
                : endpointResult.endpoint === "VARIABLES"
                  ? "Figma variables loaded successfully."
                  : "Figma file metadata loaded successfully.",
        retryable: false,
        safeContext: {
          ...(typeof endpointResult.httpStatus === "number"
            ? { httpStatus: endpointResult.httpStatus }
            : {})
        }
      });
      continue;
    }

    const classifiedCode =
      endpointResult.error?.code ?? "DESIGN_SYSTEM_METADATA_FAILED";

    diagnostics.push({
      code: classifiedCode,
      severity: endpointResult.status === "WARNING" ? "WARNING" : "ERROR",
      stage:
        endpointResult.endpoint === "STYLES"
          ? "STYLES"
          : endpointResult.endpoint === "COMPONENTS" ||
              endpointResult.endpoint === "COMPONENT_SETS"
            ? "COMPONENTS"
            : "FILE_METADATA",
      message:
        endpointResult.endpoint === "STYLES"
          ? "Some optional Design System style metadata could not be loaded."
          : endpointResult.error?.message ?? "Figma endpoint failed.",
      retryable: endpointResult.error?.retryable ?? false,
      safeContext: {
        endpoint: endpointResult.endpoint,
        ...(typeof endpointResult.httpStatus === "number"
          ? { httpStatus: endpointResult.httpStatus }
          : {})
      }
    });

    if (endpointResult.endpoint === "STYLES") {
      diagnostics.push({
        code: "FIGMA_STYLES_LOAD_FAILED",
        severity: endpointResult.status === "WARNING" ? "WARNING" : "ERROR",
        stage: "STYLES",
        message: "Some optional Design System style metadata could not be loaded.",
        retryable: endpointResult.error?.retryable ?? false,
        safeContext: {
          endpoint: endpointResult.endpoint,
          ...(typeof endpointResult.httpStatus === "number"
            ? { httpStatus: endpointResult.httpStatus }
            : {})
        }
      });
    }
  }

  for (const failedStage of input.scanResult.failedStages) {
    const classifiedCode =
      failedStage.code === "FIGMA_BAD_REQUEST"
        ? "FIGMA_BAD_REQUEST"
        : failedStage.code === "FIGMA_AUTHENTICATION_FAILED"
          ? "FIGMA_AUTHENTICATION_FAILED"
        : failedStage.code === "FIGMA_AUTHORIZATION_FAILED"
          ? "FIGMA_AUTHORIZATION_FAILED"
            : failedStage.code === "FIGMA_RESOURCE_NOT_FOUND"
              ? "FIGMA_RESOURCE_NOT_FOUND"
              : failedStage.code === "FIGMA_RATE_LIMITED"
                ? "FIGMA_RATE_LIMITED"
                : failedStage.code === "FIGMA_REMOTE_SERVICE_FAILED"
                  ? "FIGMA_REMOTE_SERVICE_FAILED"
                  : failedStage.code === "FIGMA_REQUEST_TIMEOUT"
                    ? "FIGMA_REQUEST_TIMEOUT"
                    : failedStage.code === "FIGMA_NETWORK_FAILURE"
                      ? "FIGMA_NETWORK_FAILURE"
                      : failedStage.code === "FIGMA_UNEXPECTED_HTTP_STATUS"
                        ? "FIGMA_UNEXPECTED_HTTP_STATUS"
                        : failedStage.code === "FIGMA_CANDIDATE_HYDRATION_FAILED"
                          ? "FIGMA_CANDIDATE_HYDRATION_FAILED"
                          : failedStage.code === "FIGMA_DISCOVERY_RUNTIME_ERROR"
                            ? "FIGMA_DISCOVERY_RUNTIME_ERROR"
                  : "DESIGN_SYSTEM_METADATA_FAILED";

    diagnostics.push({
      code: classifiedCode,
      severity: failedStage.optional ? "WARNING" : "ERROR",
      stage:
        failedStage.stage === "styles"
          ? "STYLES"
          : failedStage.stage === "variables"
            ? "VARIABLES"
            : "FILE_METADATA",
      message: failedStage.message,
      retryable: failedStage.retryable,
      safeContext: {
        failedStage: failedStage.stage,
        ...(failedStage.endpoint ? { endpoint: failedStage.endpoint } : {}),
        ...(typeof failedStage.httpStatus === "number"
          ? { httpStatus: failedStage.httpStatus }
          : {})
      }
    });

    if (failedStage.stage === "styles") {
      diagnostics.push({
        code: "FIGMA_STYLES_LOAD_FAILED",
        severity: failedStage.optional ? "WARNING" : "ERROR",
        stage: "STYLES",
        message: "Some optional Design System style metadata could not be loaded.",
        retryable: failedStage.retryable,
        safeContext: {
          failedStage: failedStage.stage,
          ...(failedStage.endpoint ? { endpoint: failedStage.endpoint } : {}),
          ...(typeof failedStage.httpStatus === "number"
            ? { httpStatus: failedStage.httpStatus }
            : {})
        }
      });
    }
  }

  for (const limitation of input.audit.limitations) {
    const lower = limitation.toLowerCase();
    diagnostics.push({
      code: lower.includes("variable")
        ? "DESIGN_SYSTEM_VARIABLES_UNAVAILABLE"
        : lower.includes("style")
          ? "DESIGN_SYSTEM_STYLES_FAILED"
          : "DESIGN_SYSTEM_TRUNCATED",
      severity: "WARNING",
      stage: lower.includes("variable")
        ? "VARIABLES"
        : lower.includes("style")
          ? "STYLES"
          : "NORMALIZATION",
      message: limitation,
      retryable: false,
      safeContext: {}
    });
  }

  if (input.catalog.components.length === 0) {
    diagnostics.push({
      code: "DESIGN_SYSTEM_NO_COMPONENTS",
      severity: "WARNING",
      stage: "COMPONENTS",
      message: "No reusable components were discovered.",
      retryable: false,
      safeContext: {}
    });
  }

  if (input.libraryStatus === "LOCAL_ONLY") {
    diagnostics.push({
      code: "DESIGN_SYSTEM_LOCAL_ONLY",
      severity: "WARNING",
      stage: "COMPONENTS",
      message: "The discovered library is local-only and cannot yet support linked cross-file instances.",
      retryable: false,
      safeContext: {}
    });
  }

  if (input.libraryStatus === "PARTIALLY_PUBLISHED") {
    diagnostics.push({
      code: "DESIGN_SYSTEM_PARTIALLY_PUBLISHED",
      severity: "WARNING",
      stage: "COMPONENTS",
      message: "Published and local-only components are mixed in the discovered library.",
      retryable: false,
      safeContext: {}
    });
  }

  if (input.catalog.catalogVersion.incomplete) {
    diagnostics.push({
      code: "DESIGN_SYSTEM_TRUNCATED",
      severity: "WARNING",
      stage: "NORMALIZATION",
      message: "The discovery result is partial because one or more bounded source requests were incomplete.",
      retryable: false,
      safeContext: {}
    });
  }

  if (
    input.scanResult.status === "PARTIALLY_COMPLETED" &&
    input.catalog.components.length > 0
  ) {
    const malformedRecordsSkipped =
      input.scanResult.loadingMetrics?.malformedRecordsSkipped ?? 0;
    const partiallyNormalizedRecords =
      input.scanResult.loadingMetrics?.partiallyNormalizedRecords ?? 0;
    diagnostics.push({
      code: "FIGMA_CATALOG_PARTIAL_SUCCESS",
      severity: "WARNING",
      stage: "NORMALIZATION",
      message:
        "Wyndrom found reusable Design System components. Some Design System metadata could not be interpreted, but Wyndrom continued with the usable components.",
      retryable: false,
      safeContext: {
        components: input.catalog.components.length,
        componentSets: input.catalog.componentSets.length,
        ...(malformedRecordsSkipped > 0
          ? { skippedRecords: malformedRecordsSkipped }
          : {}),
        ...(partiallyNormalizedRecords > 0
          ? { partiallyNormalizedRecords }
          : {})
      }
    });
  }

  if (
    input.catalog.components.length > 0 &&
    input.libraryStatus !== "NO_REUSABLE_COMPONENTS" &&
    input.libraryStatus !== "LOCAL_ONLY"
  ) {
    diagnostics.push({
      code: "FIGMA_CATALOG_REQUIRED_DATA_READY",
      severity: "INFO",
      stage: "COMPONENTS",
      message:
        "Required Design System component data is ready for matching.",
      retryable: false,
      safeContext: {}
    });
  }

  if ((input.scanResult.failedStages ?? []).some((stage) => stage.optional)) {
    diagnostics.push({
      code: "FIGMA_CATALOG_OPTIONAL_DATA_UNAVAILABLE",
      severity: "WARNING",
      stage: "NORMALIZATION",
      message:
        "Some optional Design System metadata is unavailable, but required component data remains usable.",
      retryable: false,
      safeContext: {}
    });
  }

  diagnostics.push({
    code: "DESIGN_SYSTEM_DISCOVERY_COMPLETED",
    severity: diagnostics.some((item) => item.severity === "WARNING") ? "WARNING" : "INFO",
    stage: "NORMALIZATION",
    message:
      diagnostics.some((item) => item.severity === "WARNING")
        ? "Design System discovery completed with warnings."
        : "Design System discovery completed.",
    retryable: false,
    safeContext: {
      components: input.catalog.components.length,
      componentSets: input.catalog.componentSets.length
    }
  });

  return diagnostics;
};

export const buildDesignSystemDiscoveryArtifact = (input: {
  runId: string;
  catalog: FigmaDesignSystemCatalog;
  audit: FigmaCatalogAuditSummary;
  scanResult: FigmaCatalogScanResult;
}): DesignSystemDiscoveryArtifact => {
  const componentSetById = new Map(
    input.catalog.componentSets.map((componentSet) => [componentSet.id, componentSet] as const)
  );
  const pageByFigmaId = new Map(
    input.catalog.pages.map((page) => [page.pageId, page] as const)
  );
  const library = inferLibraryStatus(input.catalog);
  const components = input.catalog.components.map((component) => {
    const componentSet = component.componentSetId
      ? componentSetById.get(component.componentSetId)
      : undefined;
    const page = component.pageId ? pageByFigmaId.get(component.pageId) : undefined;

    return {
      id: createDeterministicId(
        "design_system_component",
        input.catalog.fileReference.fileKey,
        component.figmaNodeId,
        component.key ?? component.name
      ),
      nodeId: component.figmaNodeId,
      ...(component.key ? { componentKey: component.key } : {}),
      name: component.name,
      ...(component.description ? { description: component.description } : {}),
      ...(page
        ? {
            pageId: createDeterministicId(
              "design_system_page",
              input.catalog.fileReference.fileKey,
              page.pageId
            ),
            pageName: page.name
          }
        : {}),
      ...(componentSet
        ? {
            componentSetId: createDeterministicId(
              "design_system_component_set",
              input.catalog.fileReference.fileKey,
              componentSet.nodeReference.nodeId,
              componentSet.key ?? componentSet.name
            ),
            ...(componentSet.key ? { componentSetKey: componentSet.key } : {}),
            componentSetName: componentSet.name
          }
        : {}),
      publicationStatus: toPublicationStatus({
        published: component.published,
        ...(component.key ? { key: component.key } : {}),
        ...(component.publicationEvidence
          ? { publicationEvidence: component.publicationEvidence }
          : {})
      }),
      ...(component.publicationEvidence
        ? { publicationEvidence: component.publicationEvidence }
        : {}),
      variantProperties: Object.fromEntries(
        component.variants.map((variant) => [variant.property, variant.value])
      ),
      propertyDefinitions: component.properties.map((property) => ({
        name: property.name,
        type:
          property.type === "variant"
            ? "VARIANT"
            : property.type === "text"
              ? "TEXT"
              : property.type === "boolean"
                ? "BOOLEAN"
                : property.type === "instance-swap"
                  ? "INSTANCE_SWAP"
                  : "UNKNOWN",
        ...(property.defaultValue !== undefined
          ? {
              defaultValue:
                property.defaultValue === "true"
                  ? true
                  : property.defaultValue === "false"
                    ? false
                    : property.defaultValue
            }
          : {}),
        options:
          property.type === "variant"
            ? component.variantAxes.find((axis) => axis.name === property.name)?.values ?? []
            : [],
        preferredValues: property.preferredValues.map((value) => ({
          componentName: value
        }))
      })),
      ...(component.dimensions ? { geometry: component.dimensions } : {}),
      ...(component.layout
        ? {
            layout: {
              mode:
                component.layout.layoutMode === "HORIZONTAL" ||
                component.layout.layoutMode === "VERTICAL"
                  ? component.layout.layoutMode
                  : component.layout.layoutMode === "NONE"
                    ? "NONE"
                    : "FREE",
              primaryAxisSizing: component.layout.sizingHorizontal,
              counterAxisSizing: component.layout.sizingVertical,
              itemSpacing: component.layout.itemSpacing,
              paddingTop: component.layout.paddingTop,
              paddingRight: component.layout.paddingRight,
              paddingBottom: component.layout.paddingBottom,
              paddingLeft: component.layout.paddingLeft
            }
          }
        : {}),
      textSlots: component.textSlots.map((slot) => ({
        nodeId: slot.nodeId,
        name: slot.name,
        ...(slot.defaultText ? { defaultText: slot.defaultText } : {}),
        ...(slot.propertyReference ? { propertyReference: slot.propertyReference } : {})
      })),
      nestedInstances: component.nestedComponents.map((instance) => ({
        nodeId: instance.instanceNodeId,
        name: instance.path[instance.path.length - 1] ?? "Nested instance",
        ...(instance.componentKey ? { componentKey: instance.componentKey } : {}),
        ...(instance.swapProperty ? { propertyReference: instance.swapProperty } : {})
      })),
      styleReferences: component.styleBindings,
      variableReferences: component.variableBindings,
      warnings: component.warnings,
      searchableText: [
        component.name,
        component.description ?? "",
        component.pageName ?? "",
        componentSet?.name ?? "",
        ...component.parentPath,
        ...component.variantAxes.map((axis) => `${axis.name}:${axis.values.join("|")}`)
      ]
        .filter(Boolean)
        .join(" ")
    };
  });

  const componentSets = input.catalog.componentSets.map((componentSet) => {
    const childComponents = components.filter(
      (component) =>
        component.componentSetId ===
        createDeterministicId(
          "design_system_component_set",
          input.catalog.fileReference.fileKey,
          componentSet.nodeReference.nodeId,
          componentSet.key ?? componentSet.name
        )
    );
    const page = componentSet.nodeReference.pageId
      ? pageByFigmaId.get(componentSet.nodeReference.pageId)
      : undefined;

    return {
      id: createDeterministicId(
        "design_system_component_set",
        input.catalog.fileReference.fileKey,
        componentSet.nodeReference.nodeId,
        componentSet.key ?? componentSet.name
      ),
      nodeId: componentSet.nodeReference.nodeId,
      ...(componentSet.key ? { componentSetKey: componentSet.key } : {}),
      name: componentSet.name,
      ...(componentSet.description ? { description: componentSet.description } : {}),
      ...(page
        ? {
            pageId: createDeterministicId(
              "design_system_page",
              input.catalog.fileReference.fileKey,
              page.pageId
            ),
            pageName: page.name
          }
        : {}),
      publicationStatus: componentSet.key ? "PUBLISHED" : "LOCAL_ONLY",
      ...(componentSet.key
        ? {
            publicationEvidence: {
              componentSetKey: componentSet.key,
              sourceFileKey: input.catalog.fileReference.fileKey,
              sourceKind: "PUBLISHED_COMPONENT_SET",
              publishedEvidence: {
                componentsEndpoint: false,
                componentSetsEndpoint: true
              },
              usableComponentKey: false,
              publicationStatus: "PUBLISHED",
              diagnostics: []
            }
          }
        : {}),
      variantAxes: componentSet.variantAxes.map((axis) => ({
        name: axis.name,
        options: axis.values,
        originalOptions: axis.originalNames
      })),
      propertyDefinitions: Array.from(
        new Map(
          childComponents
            .flatMap((component) => component.propertyDefinitions)
            .map((property) => [property.name, property] as const)
        ).values()
      ),
      componentIds: childComponents.map((component) => component.id),
      componentKeys: childComponents
        .map((component) => component.componentKey)
        .filter((value): value is string => typeof value === "string"),
      ...(childComponents[0]
        ? {
            defaultVariantId: childComponents[0].id,
            ...(childComponents[0].componentKey
              ? { defaultVariantKey: childComponents[0].componentKey }
              : {})
          }
        : {}),
      warnings: componentSet.warnings
    };
  });

  const pages = input.catalog.pages.map((page) => ({
    id: createDeterministicId(
      "design_system_page",
      input.catalog.fileReference.fileKey,
      page.pageId
    ),
    figmaPageId: page.pageId,
    name: page.name,
    componentCount: components.filter((component) => component.pageName === page.name).length,
    componentSetCount: componentSets.filter((componentSet) => componentSet.pageName === page.name).length,
    includedInDiscovery: true
  }));

  const variableCollections = input.catalog.variableCollections.map((collection) => ({
    id: createDeterministicId(
      "design_system_variable_collection",
      input.catalog.fileReference.fileKey,
      collection.id
    ),
    figmaCollectionId: collection.id,
    name: collection.name,
    modes: collection.modes.map((mode) => ({
      modeId: mode.id,
      name: mode.name
    })),
    ...(collection.defaultModeId ? { defaultModeId: collection.defaultModeId } : {})
  }));
  const variableCollectionIdByFigmaId = new Map(
    variableCollections.map((collection) => [collection.figmaCollectionId, collection.id] as const)
  );
  const variables = input.catalog.variables.map((variable) => ({
    id: createDeterministicId(
      "design_system_variable",
      input.catalog.fileReference.fileKey,
      variable.id
    ),
    figmaVariableId: variable.id,
    name: variable.name,
    collectionId:
      variableCollectionIdByFigmaId.get(variable.collectionId) ??
      createDeterministicId(
        "design_system_variable_collection",
        input.catalog.fileReference.fileKey,
        variable.collectionId
      ),
    resolvedType:
      variable.type === "color"
        ? "COLOR"
        : variable.type === "number"
          ? "FLOAT"
          : variable.type === "boolean"
            ? "BOOLEAN"
            : variable.type === "string"
              ? "STRING"
              : "UNKNOWN",
    scopes: variable.scopes,
    valuesByMode: variable.resolvedValuesByMode
  }));

  const styles = input.catalog.styles.map((style) => ({
    id: createDeterministicId(
      "design_system_style",
      input.catalog.fileReference.fileKey,
      style.id
    ),
    figmaStyleId: style.id,
    ...(style.key ? { key: style.key } : {}),
    ...(style.nodeReference ? { nodeId: style.nodeReference.nodeId } : {}),
    name: style.name,
    ...(style.description ? { description: style.description } : {}),
    styleType:
      style.styleType === "color"
        ? "PAINT"
        : style.styleType === "text"
          ? "TEXT"
          : style.styleType === "effect"
            ? "EFFECT"
            : style.styleType === "grid"
              ? "GRID"
              : "UNKNOWN",
    publicationStatus: style.key ? "PUBLISHED" : style.remote ? "UNKNOWN" : "LOCAL_ONLY"
  }));

  const variantAxisCount = componentSets.reduce(
    (sum, componentSet) => sum + componentSet.variantAxes.length,
    0
  );
  const variantOptionCount = componentSets.reduce(
    (sum, componentSet) =>
      sum +
      componentSet.variantAxes.reduce((axisSum, axis) => axisSum + axis.options.length, 0),
    0
  );
  const totalPropertyDefinitions = components.reduce(
    (sum, component) => sum + component.propertyDefinitions.length,
    0
  );
  const duplicateKeysRemoved =
    input.audit.componentCount - new Set(input.catalog.components.map((component) => component.key ?? component.figmaNodeId)).size;
  const malformedVariants = input.catalog.components.filter(
    (component) =>
      component.name.includes("=") &&
      component.variants.length === 0
  ).length;

  const diagnostics = createDiagnostics({
    catalog: input.catalog,
    audit: input.audit,
    scanResult: input.scanResult,
    libraryStatus: library.status
  });

  return DesignSystemDiscoveryArtifactSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createDeterministicId(
      "design_system",
      input.catalog.fileReference.fileKey,
      input.catalog.catalogVersion.fileVersion ?? input.catalog.catalogVersion.sourceFingerprint
    ),
    version: "1",
    runId: input.runId,
    generatedAt: input.scanResult.completedAt ?? input.catalog.catalogVersion.capturedAt,
    source: {
      fileKey: input.catalog.fileReference.fileKey,
      fileName: input.catalog.fileReference.fileName,
      normalizedUrl: `https://www.figma.com/design/${input.catalog.fileReference.fileKey}`,
      ...(input.catalog.fileReference.lastModified
        ? { lastModified: input.catalog.fileReference.lastModified }
        : {}),
      ...(input.catalog.fileReference.fileVersion
        ? { version: input.catalog.fileReference.fileVersion }
        : {})
    },
    library,
    pages,
    components,
    componentSets,
    variables,
    variableCollections,
    styles,
    summary: {
      pages: pages.length,
      totalComponents:
        input.scanResult.loadingMetrics?.indexedComponents ?? components.length,
      publishedComponents: library.publishedComponents,
      localOnlyComponents: library.localOnlyComponents,
      totalComponentSets: componentSets.length,
      publishedComponentSets: library.publishedComponentSets,
      totalVariantAxes: variantAxisCount,
      totalVariantOptions: variantOptionCount,
      totalComponentProperties: totalPropertyDefinitions,
      totalVariables: variables.length,
      totalVariableCollections: variableCollections.length,
      totalStyles: styles.length,
      componentsWithTextSlots: components.filter((component) => component.textSlots.length > 0).length,
      componentsWithNestedInstances: components.filter((component) => component.nestedInstances.length > 0).length,
      duplicateKeysRemoved: Math.max(0, duplicateKeysRemoved),
      malformedVariants,
      ...(input.scanResult.loadingMetrics
        ? {
            indexedComponents: input.scanResult.loadingMetrics.indexedComponents,
            rawIndexRecords: input.scanResult.loadingMetrics.rawIndexRecords,
            normalizedRecords: input.scanResult.loadingMetrics.normalizedRecords,
            partiallyNormalizedRecords:
              input.scanResult.loadingMetrics.partiallyNormalizedRecords,
            demandedSemanticRoles:
              input.scanResult.loadingMetrics.demandedSemanticRoles,
            prefilteredCandidates:
              input.scanResult.loadingMetrics.prefilteredCandidates,
            hydratedCandidates:
              input.scanResult.loadingMetrics.hydratedCandidates,
            eligibleCandidates:
              input.scanResult.loadingMetrics.eligibleCandidates,
            componentSetsHydrated:
              input.scanResult.loadingMetrics.componentSetsHydrated,
            skippedUnrelatedComponents:
              input.scanResult.loadingMetrics.skippedUnrelatedComponents,
            malformedRecordsSkipped:
              input.scanResult.loadingMetrics.malformedRecordsSkipped,
            normalizationWarnings:
              input.scanResult.loadingMetrics.normalizationWarnings,
            publicationEvidenceRetained:
              input.scanResult.loadingMetrics.publicationEvidenceRetained,
            hydrationMergeFallbacks:
              input.scanResult.loadingMetrics.hydrationMergeFallbacks,
            hydrationRequests:
              input.scanResult.loadingMetrics.hydrationRequests,
            largestHydrationBatch:
              input.scanResult.loadingMetrics.largestHydrationBatch,
            largestResponseBytes:
              input.scanResult.loadingMetrics.largestResponseBytes,
            sizeGuardTriggers:
              input.scanResult.loadingMetrics.sizeGuardTriggers,
            candidateBudgetReached:
              input.scanResult.loadingMetrics.candidateBudgetReached,
            cacheHits: input.scanResult.loadingMetrics.cacheHits,
            cacheMisses: input.scanResult.loadingMetrics.cacheMisses
          }
        : {}),
      truncated: input.catalog.catalogVersion.incomplete
    },
    diagnostics,
    sourceCatalogId: input.catalog.id,
    sourceScanId: input.scanResult.id,
    sourceAuditId: input.audit.id
  });
};
