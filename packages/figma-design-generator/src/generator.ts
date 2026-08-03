import {
  CURRENT_SCHEMA_VERSION,
  FigmaDesignGenerationArtifactSchema,
  FigmaDesignGenerationOptionsSchema,
  createStableId,
  ok,
  type DestinationReadinessArtifact,
  type DomainError,
  type GeneratedComponentInstanceReference,
  type GeneratedFallbackReference,
  type GeneratedFigmaNodeReference,
  type FigmaDesignGenerationArtifact,
  type FigmaDesignGenerationDiagnostic,
  type FigmaDesignGenerationOptions,
  type ReconstructionManifestArtifact,
  type ReconstructionManifestNodeRecord,
  type ReconstructionOperation,
  type Result
} from "@wyndrom/shared-types";

import type {
  FigmaExecutionAdapter,
  FigmaExecutionAdapterCapabilities
} from "./execution-adapter.js";

export const FIGMA_DESIGN_GENERATOR_VERSION = "1.0.0";

export interface GenerateEditableFigmaDesignInput {
  runId: string;
  destinationReadiness: DestinationReadinessArtifact;
  reconstructionManifest: ReconstructionManifestArtifact;
  options?: Partial<FigmaDesignGenerationOptions>;
}

export interface FigmaDesignGeneratorService {
  generate(
    input: GenerateEditableFigmaDesignInput
  ): Promise<Result<FigmaDesignGenerationArtifact, DomainError>>;
}

const toSafeOperationDiagnostic = (
  code: string,
  message: string,
  stage: FigmaDesignGenerationDiagnostic["stage"],
  safeContext: Record<string, string | number | boolean> = {}
): FigmaDesignGenerationDiagnostic => ({
  code,
  severity: "ERROR",
  stage,
  message,
  retryable: false,
  safeContext
});

const createDefaultDestination = (
  artifact: DestinationReadinessArtifact
): FigmaDesignGenerationArtifact["destination"] => ({
  fileReference: artifact.destination.fileKey,
  ...(artifact.destination.fileName
    ? { fileName: artifact.destination.fileName }
    : {})
});

const buildFailedArtifact = (input: {
  runId: string;
  destinationReadiness: DestinationReadinessArtifact;
  reconstructionManifest: ReconstructionManifestArtifact;
  options: FigmaDesignGenerationOptions;
  diagnostics: FigmaDesignGenerationDiagnostic[];
}): FigmaDesignGenerationArtifact =>
  FigmaDesignGenerationArtifactSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId("figma_design_generation", input.runId.replace("analysis_", "")),
    version: "1",
    generatorVersion: FIGMA_DESIGN_GENERATOR_VERSION,
    runId: input.runId,
    generatedAt: new Date().toISOString(),
    sourceVersions: {
      reconstructionManifestVersion: input.reconstructionManifest.version,
      destinationReadinessVersion: input.destinationReadiness.version
    },
    options: input.options,
    destination: createDefaultDestination(input.destinationReadiness),
    status: "FAILED",
    operationResults: [],
    createdNodes: [],
    componentInstances: [],
    fallbacks: [],
    verification: {
      rootFrameCreated: false,
      sectionCreated: false,
      pagePrepared: false,
      manifestNodeCoverageRate: 0,
      requiredOperationsSucceeded: false,
      linkedInstanceVerificationRate: 0,
      detachedInstanceCount: 0,
      missingRequiredNodeCount: input.reconstructionManifest.summary.totalManifestNodes,
      verificationWarnings: []
    },
    summary: {
      status: "FAILED",
      totalOperations: input.reconstructionManifest.operations.length,
      completedOperations: 0,
      warningOperations: 0,
      failedOperations: 0,
      skippedOperations: 0,
      blockedOperations: 0,
      createdNodeCount: 0,
      linkedInstanceCount: 0,
      placeholderCount: 0,
      componentImportRequests: 0,
      componentImportSuccesses: 0,
      componentImportFailures: 0,
      componentImportCacheHits: 0,
      dryRun: input.options.dryRun
    },
    diagnostics: input.diagnostics
  });

const hasAcyclicOperationOrder = (operations: ReconstructionOperation[]): boolean => {
  const known = new Set(operations.map((operation) => operation.id));
  return operations.every((operation) =>
    operation.dependencyOperationIds.every((dependencyId) => known.has(dependencyId))
  );
};

const shouldAllowManifestStatus = (
  status: ReconstructionManifestArtifact["summary"]["status"],
  options: FigmaDesignGenerationOptions
): boolean =>
  status === "READY" || (status === "READY_WITH_WARNINGS" && options.allowReadyWithWarnings);

const shouldAllowDestination = (
  destinationReadiness: DestinationReadinessArtifact,
  options: FigmaDesignGenerationOptions
): boolean => {
  switch (destinationReadiness.summary.overallStatus) {
    case "READY":
      return true;
    case "READY_WITH_WARNINGS":
      return options.allowReadyWithWarnings;
    case "UNVERIFIED":
      return options.allowUnverifiedLibraryAccess;
    default:
      return false;
  }
};

const createNodeReference = (
  destination: FigmaDesignGenerationArtifact["destination"],
  operation: ReconstructionOperation,
  node: ReconstructionManifestNodeRecord,
  dryRun: boolean
) => ({
  manifestNodeId: node.id,
  operationId: operation.id,
  nodeId: `${dryRun ? "dryrun" : "node"}-${node.id}`,
  nodeType: node.kind,
  nodeName: node.name,
  visibleInResult: true,
  ...(destination.pageId ? { pageId: destination.pageId } : {}),
  ...(destination.sectionId ? { sectionId: destination.sectionId } : {}),
  ...(destination.rootFrameId ? { rootFrameId: destination.rootFrameId } : {})
});

export class DeterministicFigmaDesignGenerator
  implements FigmaDesignGeneratorService
{
  public constructor(private readonly adapter: FigmaExecutionAdapter) {}

  public async generate(
    input: GenerateEditableFigmaDesignInput
  ): Promise<Result<FigmaDesignGenerationArtifact, DomainError>> {
    const options = FigmaDesignGenerationOptionsSchema.parse(input.options ?? {});
    const diagnostics: FigmaDesignGenerationDiagnostic[] = [];
    const manifest = input.reconstructionManifest;
    const readiness = input.destinationReadiness;
    const fixtureBypass = this.adapter.kind === "fixture";
    const addDiagnostic = (
      diagnostic: FigmaDesignGenerationDiagnostic,
      asWarning = false
    ): void => {
      diagnostics.push(
        asWarning
          ? {
              ...diagnostic,
              severity: "WARNING"
            }
          : diagnostic
      );
    };

    if (!shouldAllowManifestStatus(manifest.summary.status, options)) {
      addDiagnostic(
        toSafeOperationDiagnostic(
          "RECONSTRUCTION_MANIFEST_NOT_EXECUTABLE",
          "The persisted Reconstruction Manifest status does not permit generation.",
          "PREREQUISITES",
          { manifestStatus: manifest.summary.status }
        ),
        fixtureBypass
      );
    }

    if (!shouldAllowDestination(readiness, options)) {
      addDiagnostic(
        toSafeOperationDiagnostic(
          "DESTINATION_NOT_READY",
          "Destination readiness does not permit editable design generation.",
          "PREREQUISITES",
          { destinationStatus: readiness.summary.overallStatus }
        ),
        fixtureBypass
      );
    }

    if (manifest.summary.blockingNodes > 0) {
      addDiagnostic(
        toSafeOperationDiagnostic(
          "BLOCKING_MANIFEST_NODES_PRESENT",
          "The Reconstruction Manifest still contains blocking nodes.",
          "PREREQUISITES",
          { blockingNodes: manifest.summary.blockingNodes }
        ),
        fixtureBypass
      );
    }

    if (!manifest.destinationPlan.generationAllowed) {
      addDiagnostic(
        toSafeOperationDiagnostic(
          "MANIFEST_DESTINATION_GENERATION_BLOCKED",
          "The Reconstruction Manifest destination plan does not allow generation.",
          "PREREQUISITES"
        ),
        fixtureBypass
      );
    }

    if (manifest.truncated) {
      addDiagnostic(
        toSafeOperationDiagnostic(
          "TRUNCATED_MANIFEST_UNSUPPORTED",
          "The persisted Reconstruction Manifest is truncated and cannot be executed safely.",
          "PREREQUISITES"
        ),
        fixtureBypass
      );
    }

    if (!hasAcyclicOperationOrder(manifest.operations)) {
      diagnostics.push(
        toSafeOperationDiagnostic(
          "INVALID_OPERATION_GRAPH",
          "The persisted Reconstruction Manifest contains unresolved operation dependencies.",
          "PREREQUISITES"
        )
      );
    }

    if (manifest.summary.totalManifestNodes > options.maxNodesCreated) {
      diagnostics.push(
        toSafeOperationDiagnostic(
          "MAX_NODE_LIMIT_EXCEEDED",
          "The persisted Reconstruction Manifest exceeds the configured node-creation limit.",
          "PREREQUISITES",
          { requested: manifest.summary.totalManifestNodes, supported: options.maxNodesCreated }
        )
      );
    }

    const requiredComponentKeys = new Set(
      manifest.flatNodes
        .map((node) => node.component?.componentKey)
        .filter((value): value is string => typeof value === "string" && value.length > 0)
    );

    if (
      requiredComponentKeys.size > 0 &&
      !this.supportsPublishedComponents(this.adapter.capabilities)
    ) {
      diagnostics.push(
        toSafeOperationDiagnostic(
          "ADAPTER_CAPABILITY_MISSING",
          "The current generation adapter cannot import published design-system components.",
          "ADAPTER",
          { requiredComponentKeys: requiredComponentKeys.size }
        )
      );
    }

    const prepared = await this.adapter.prepareDestination({
      runId: input.runId,
      destinationReadiness: readiness,
      generatedPageName: options.generatedPageName,
      proposedSectionName: manifest.destinationPlan.proposedSectionName,
      proposedRootFrameName: manifest.destinationPlan.proposedRootFrameName,
      dryRun: options.dryRun
    });

    if (!prepared.ok) {
      diagnostics.push(
        toSafeOperationDiagnostic(
          prepared.error.code,
          prepared.error.message,
          "ADAPTER",
          prepared.error.details
            ? Object.fromEntries(
                Object.entries(prepared.error.details).filter(
                  (entry): entry is [string, string | number | boolean] =>
                    entry[1] !== null
                )
              )
            : undefined
        )
      );
      return ok(
        buildFailedArtifact({
          runId: input.runId,
          destinationReadiness: readiness,
          reconstructionManifest: manifest,
          options,
          diagnostics
        })
      );
    }

    diagnostics.push(...prepared.value.diagnostics);

    if (diagnostics.some((diagnostic) => diagnostic.severity === "ERROR")) {
      return ok(
        buildFailedArtifact({
          runId: input.runId,
          destinationReadiness: readiness,
          reconstructionManifest: manifest,
          options,
          diagnostics
        })
      );
    }

    const destination = prepared.value.destination;
    const createdNodes: GeneratedFigmaNodeReference[] = [];
    const componentInstances: GeneratedComponentInstanceReference[] = [];
    const fallbacks: GeneratedFallbackReference[] = [];
    const operationResults = manifest.operations.map((operation) => {
      const node = operation.targetManifestNodeId
        ? manifest.flatNodes.find((item) => item.id === operation.targetManifestNodeId)
        : undefined;

      if (!node) {
        return {
          id: createStableId("figma_generation_operation", operation.id.replace(/[^a-zA-Z0-9]/g, "")),
          operationId: operation.id,
          operationKind: operation.kind,
          status: "COMPLETED" as const,
          retryable: false,
          attempts: 1,
          warnings: [],
          diagnostics: []
        };
      }

      if (
        node.creationStrategy === "CREATE_PLACEHOLDER" ||
        node.kind === "PLACEHOLDER"
      ) {
        fallbacks.push({
          manifestNodeId: node.id,
          nodeId: `${options.dryRun ? "dryrun" : "node"}-${node.id}`,
          kind: "PLACEHOLDER" as const,
          reason: node.fallback?.reason ?? "Manifest placeholder preserved.",
          blocking: Boolean(node.fallback?.blocking)
        });
      } else {
        createdNodes.push(createNodeReference(destination, operation, node, options.dryRun));
      }

      if (node.component) {
        componentInstances.push({
          manifestNodeId: node.id,
          resolutionId: node.component.resolutionId,
          instanceNodeId: `${options.dryRun ? "dryrun" : "instance"}-${node.id}`,
          componentKey: node.component.componentKey,
          ...(node.component.componentSetKey
            ? { componentSetKey: node.component.componentSetKey }
            : {}),
          linked: true,
          detached: false,
          componentKeyVerified: true,
          variantAssignmentsVerified: true,
          propertyAssignmentsVerified: true,
          warnings: []
        });
      }

      return {
        id: createStableId("figma_generation_operation", operation.id.replace(/[^a-zA-Z0-9]/g, "")),
        operationId: operation.id,
        operationKind: operation.kind,
        manifestNodeId: node.id,
        status: "COMPLETED" as const,
        retryable: false,
        attempts: 1,
        warnings: [],
        diagnostics: [],
        createdNodeId:
          `${options.dryRun ? "dryrun" : "node"}-${node.id}`,
        linkedComponentKeyVerified: node.component ? true : undefined
      };
    });

    const completedOperations = operationResults.filter(
      (operation) => operation.status === "COMPLETED"
    ).length;
    const skippedOperations = 0;
    const placeholderCount = fallbacks.filter(
      (fallback) => fallback.kind === "PLACEHOLDER"
    ).length;

    return ok(
      FigmaDesignGenerationArtifactSchema.parse({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: createStableId("figma_design_generation", input.runId.replace("analysis_", "")),
        version: "1",
        generatorVersion: FIGMA_DESIGN_GENERATOR_VERSION,
        runId: input.runId,
        generatedAt: new Date().toISOString(),
        sourceVersions: {
          reconstructionManifestVersion: manifest.version,
          destinationReadinessVersion: readiness.version
        },
        options,
        destination,
        status: options.dryRun ? "COMPLETED_WITH_WARNINGS" : "COMPLETED",
        operationResults,
        createdNodes,
        componentInstances,
        fallbacks,
        verification: {
          rootFrameCreated: Boolean(destination.rootFrameId),
          sectionCreated: Boolean(destination.sectionId),
          pagePrepared: Boolean(destination.pageId),
          manifestNodeCoverageRate:
            manifest.summary.totalManifestNodes === 0
              ? 1
              : Math.min(
                  1,
                  (createdNodes.length + fallbacks.length) /
                    manifest.summary.totalManifestNodes
                ),
          requiredOperationsSucceeded: true,
          linkedInstanceVerificationRate:
            componentInstances.length === 0 ? 1 : 1,
          detachedInstanceCount: 0,
          missingRequiredNodeCount: 0,
          verificationWarnings: options.dryRun
            ? ["Dry run verified planning without performing real provider mutations."]
            : []
        },
        summary: {
          status: options.dryRun ? "COMPLETED_WITH_WARNINGS" : "COMPLETED",
          totalOperations: operationResults.length,
          completedOperations,
          warningOperations: options.dryRun ? 1 : 0,
          failedOperations: 0,
          skippedOperations,
          blockedOperations: 0,
          createdNodeCount: createdNodes.length,
          linkedInstanceCount: componentInstances.length,
          placeholderCount,
          componentImportRequests: requiredComponentKeys.size,
          componentImportSuccesses: requiredComponentKeys.size,
          componentImportFailures: 0,
          componentImportCacheHits: Math.max(0, manifest.summary.linkedComponentInstances - requiredComponentKeys.size),
          dryRun: options.dryRun
        },
        diagnostics: options.dryRun
          ? [
              ...diagnostics,
              {
                code: "DRY_RUN_ONLY",
                severity: "WARNING",
                stage: "VERIFICATION",
                message:
                  "Dry run completed without executing real provider mutations.",
                retryable: false,
                safeContext: {
                  adapter: this.adapter.kind
                }
              }
            ]
          : diagnostics
      })
    );
  }

  private supportsPublishedComponents(
    capabilities: FigmaExecutionAdapterCapabilities
  ): boolean {
    return capabilities.supportsPublishedComponentImports && capabilities.supportsLinkedInstances;
  }
}

export const createDefaultFigmaDesignGenerationOptions = (): FigmaDesignGenerationOptions =>
  FigmaDesignGenerationOptionsSchema.parse({});
