import {
  ReconstructionManifestArtifactSchema,
  createStableId,
  err,
  ok,
  type DestinationReadinessArtifact,
  type DomainError as DomainErrorType,
  type PageStructureArtifact,
  type SemanticInterfaceArtifact,
  type ReconstructionDestinationPlan,
  type ReconstructionManifestArtifact,
  type ReconstructionManifestDiagnostic,
  type ReconstructionManifestNodeRecord,
  type ReconstructionManifestOptions,
  type ReconstructionManifestSummary,
  type Result,
  type ComponentResolutionArtifact,
  DomainError
} from "@wyndrom/shared-types";

import { buildExecutionOperations } from "./execution-order.js";
import { createDiagnostic } from "./diagnostics.js";
import { buildManifestTree } from "./tree-builder.js";
import { createVerificationPlan } from "./verification-plan.js";

export const PLANNER_VERSION = "1.0.0";

export interface BuildReconstructionManifestInput {
  runId: string;
  pageStructure: PageStructureArtifact;
  semanticInterface: SemanticInterfaceArtifact;
  componentResolution: ComponentResolutionArtifact;
  destinationReadiness: DestinationReadinessArtifact;
  options?: ReconstructionManifestOptions;
}

export interface ReconstructionManifestBuilderService {
  build(
    input: BuildReconstructionManifestInput
  ): Promise<Result<ReconstructionManifestArtifact, DomainErrorType>>;
}

export const createDefaultReconstructionManifestOptions =
  (): ReconstructionManifestOptions => ({
    allowUnverifiedDestinationLibrary: true,
    allowReviewRequiredComponents: false,
    allowPrimitiveFallbacks: true,
    allowMeaningfulPlaceholders: true,
    maximumManifestNodes: 2000,
    maximumDepth: 30,
    maximumOperations: 10000,
    blockingUnresolvedThreshold: 1,
    reviewRequiredThreshold: 1
  });

const toDestinationPlan = (
  destinationReadiness: DestinationReadinessArtifact,
  runId: string
): ReconstructionDestinationPlan => {
  const safeName =
    destinationReadiness.destination.fileName ?? "Destination File";
  const safeRunReference = runId.replace("analysis_", "").slice(0, 12);
  const destinationStatus =
    destinationReadiness.summary.overallStatus === "READY"
      ? "READY"
      : destinationReadiness.summary.overallStatus === "READY_WITH_WARNINGS"
        ? "READY_WITH_WARNINGS"
        : destinationReadiness.summary.overallStatus === "BLOCKED"
          ? "BLOCKED"
          : "UNVERIFIED";

  return {
    destinationFileKeyReference: destinationReadiness.destination.fileKey,
    destinationFileName: safeName,
    proposedPageName: "Wyndrom Generated",
    proposedSectionName: `${safeName} — ${safeRunReference}`.slice(0, 120),
    proposedRootFrameName: `${safeName} / Desktop`.slice(0, 120),
    destinationReadiness: destinationStatus,
    generationAllowed:
      destinationReadiness.summary.overallStatus === "READY" ||
      destinationReadiness.summary.overallStatus === "READY_WITH_WARNINGS",
    blockingReasons: destinationReadiness.diagnostics
      .filter((diagnostic) => diagnostic.severity === "ERROR")
      .map((diagnostic) => diagnostic.message)
      .slice(0, 5),
    warnings: destinationReadiness.diagnostics
      .filter((diagnostic) => diagnostic.severity === "WARNING")
      .map((diagnostic) => diagnostic.message)
      .slice(0, 5)
  };
};

const getStatus = (
  nodes: ReconstructionManifestNodeRecord[],
  destinationReadiness: DestinationReadinessArtifact,
  options: ReconstructionManifestOptions
): ReconstructionManifestSummary["status"] => {
  if (destinationReadiness.summary.overallStatus === "NOT_CONFIGURED") {
    return "NOT_CONFIGURED";
  }

  const blockingNodes = nodes.filter(
    (node) =>
      node.creationStrategy === "BLOCKED" ||
      node.fallback?.decision === "BLOCKING"
  ).length;
  const reviewRequiredNodes = nodes.filter(
    (node) => node.fallback?.decision === "REVIEW_REQUIRED"
  ).length;
  const hasUnverifiedDestination =
    destinationReadiness.summary.overallStatus === "UNVERIFIED" ||
    destinationReadiness.summary.readyWithUnverifiedLibraryAccess > 0;

  if (
    destinationReadiness.summary.overallStatus === "BLOCKED" ||
    blockingNodes >= options.blockingUnresolvedThreshold
  ) {
    return "BLOCKED";
  }
  if (reviewRequiredNodes >= options.reviewRequiredThreshold) {
    return "REVIEW_REQUIRED";
  }
  if (hasUnverifiedDestination || destinationReadiness.summary.reviewRequired > 0) {
    return "READY_WITH_WARNINGS";
  }

  return "READY";
};

const createSummary = (
  nodes: ReconstructionManifestNodeRecord[],
  operations: ReturnType<typeof buildExecutionOperations>,
  destinationReadiness: DestinationReadinessArtifact,
  options: ReconstructionManifestOptions,
  truncated: boolean
): ReconstructionManifestSummary => {
  const maximumDepth = nodes.reduce((max, node) => {
    const depth = node.parentId ? 1 : 0;
    return Math.max(max, depth);
  }, 0);
  const status = getStatus(nodes, destinationReadiness, options);

  return {
    totalManifestNodes: nodes.length,
    maximumDepth,
    totalOperations: operations.length,
    rootFrames: nodes.filter((node) => node.kind === "ROOT_FRAME").length,
    structuralFrames: nodes.filter((node) => node.kind === "FRAME").length,
    autoLayoutFrames: nodes.filter((node) => node.kind === "AUTO_LAYOUT_FRAME").length,
    linkedComponentInstances: nodes.filter((node) => node.kind === "COMPONENT_INSTANCE").length,
    uniqueComponentKeys: new Set(
      nodes
        .map((node) => node.component?.componentKey)
        .filter((value): value is string => Boolean(value))
    ).size,
    variantAssignments: nodes.reduce(
      (total, node) => total + Object.keys(node.component?.variantAssignments ?? {}).length,
      0
    ),
    textPropertyAssignments: nodes.reduce(
      (total, node) =>
        total +
        (node.component?.propertyAssignments.filter(
          (assignment) => assignment.propertyType === "TEXT"
        ).length ?? 0),
      0
    ),
    booleanPropertyAssignments: nodes.reduce(
      (total, node) =>
        total +
        (node.component?.propertyAssignments.filter(
          (assignment) => assignment.propertyType === "BOOLEAN"
        ).length ?? 0),
      0
    ),
    instanceSwapAssignments: nodes.reduce(
      (total, node) => total + (node.component?.instanceSwapAssignments.length ?? 0),
      0
    ),
    standaloneTextNodes: nodes.filter((node) => node.kind === "TEXT").length,
    imageNodes: nodes.filter((node) => node.kind === "IMAGE").length,
    primitiveNodes: nodes.filter((node) => node.creationStrategy === "CREATE_PRIMITIVE").length,
    coveredByParentNodes: nodes.filter(
      (node) => node.creationStrategy === "SKIP_COVERED_BY_PARENT"
    ).length,
    unresolvedPlaceholders: nodes.filter((node) => node.kind === "PLACEHOLDER").length,
    reviewRequiredNodes: nodes.filter(
      (node) => node.fallback?.decision === "REVIEW_REQUIRED"
    ).length,
    blockingNodes: nodes.filter(
      (node) => node.creationStrategy === "BLOCKED" || node.fallback?.decision === "BLOCKING"
    ).length,
    skippedDecorativeNodes: nodes.filter(
      (node) => node.fallback?.decision === "SKIP_DECORATIVE"
    ).length,
    readyNodes: nodes.filter(
      (node) =>
        node.creationStrategy === "CREATE_LINKED_COMPONENT_INSTANCE" ||
        node.creationStrategy === "CREATE_PRIMITIVE" ||
        node.creationStrategy === "CREATE_TEXT_NODE" ||
        node.creationStrategy === "CREATE_IMAGE_NODE"
    ).length,
    warningNodes: nodes.filter((node) => node.warnings.length > 0).length,
    truncated,
    status
  };
};

export class DeterministicReconstructionManifestBuilder
  implements ReconstructionManifestBuilderService
{
  public async build(
    input: BuildReconstructionManifestInput
  ): Promise<Result<ReconstructionManifestArtifact, DomainErrorType>> {
    try {
      const diagnostics: ReconstructionManifestDiagnostic[] = [
        createDiagnostic({
          code: "RECONSTRUCTION_MANIFEST_STARTED",
          severity: "INFO",
          stage: "INPUT",
          message: "Reconstruction manifest planning started.",
          retryable: false,
          safeContext: {}
        })
      ];
      const options = input.options ?? createDefaultReconstructionManifestOptions();

      if (input.pageStructure.flatNodes.length === 0) {
        return err(
          new DomainError({
            code: "VALIDATION_ERROR",
            message: "Reconstruction manifest requires a non-empty page-structure artifact."
          })
        );
      }

      const tree = buildManifestTree(
        input.runId,
        input.pageStructure,
        input.semanticInterface,
        input.componentResolution,
        input.destinationReadiness,
        options,
        PLANNER_VERSION,
        diagnostics
      );
      const truncated = tree.flatNodes.length > options.maximumManifestNodes;
      const boundedNodes = truncated
        ? tree.flatNodes.slice(0, options.maximumManifestNodes)
        : tree.flatNodes;

      if (truncated) {
        diagnostics.push(
          createDiagnostic({
            code: "RECONSTRUCTION_MANIFEST_NODE_LIMIT_REACHED",
            severity: "WARNING",
            stage: "TREE_PLANNING",
            message:
              "Manifest node planning reached the configured maximum and was truncated.",
            retryable: false,
            safeContext: {
              maximumManifestNodes: options.maximumManifestNodes
            }
          })
        );
      }

      const destinationPlan = toDestinationPlan(input.destinationReadiness, input.runId);
      const operations = buildExecutionOperations(
        boundedNodes,
        destinationPlan.destinationReadiness
      ).slice(0, options.maximumOperations);
      if (operations.length >= options.maximumOperations) {
        diagnostics.push(
          createDiagnostic({
            code: "RECONSTRUCTION_MANIFEST_OPERATION_LIMIT_REACHED",
            severity: "WARNING",
            stage: "OPERATION_PLANNING",
            message:
              "Operation planning reached the configured maximum and was truncated.",
            retryable: false,
            safeContext: {
              maximumOperations: options.maximumOperations
            }
          })
        );
      }

      const verificationPlan = createVerificationPlan(boundedNodes, operations);
      const summary = createSummary(
        boundedNodes,
        operations,
        input.destinationReadiness,
        options,
        truncated || operations.length >= options.maximumOperations
      );
      diagnostics.push(
        createDiagnostic({
          code: summary.status === "BLOCKED"
            ? "RECONSTRUCTION_MANIFEST_BLOCKING_NODE"
            : summary.status === "REVIEW_REQUIRED"
              ? "RECONSTRUCTION_MANIFEST_REVIEW_REQUIRED"
              : "RECONSTRUCTION_MANIFEST_COMPLETED",
          severity:
            summary.status === "READY"
              ? "INFO"
              : summary.status === "BLOCKED"
                ? "ERROR"
                : "WARNING",
          stage: "NORMALIZATION",
          message: `Reconstruction manifest completed with status ${summary.status}.`,
          retryable: false,
          safeContext: {}
        })
      );

      return ok(
        ReconstructionManifestArtifactSchema.parse({
          schemaVersion: input.pageStructure.schemaVersion,
          id: createStableId(
            "reconstruction_manifest",
            input.runId.replace("analysis_", "")
          ),
          version: "1",
          plannerVersion: PLANNER_VERSION,
          runId: input.runId,
          generatedAt: new Date().toISOString(),
          sourceVersions: {
            pageStructureVersion: input.pageStructure.version,
            componentResolutionVersion: input.componentResolution.version,
            destinationReadinessVersion: input.destinationReadiness.version
          },
          options,
          destinationPlan,
          root: tree.root,
          flatNodes: boundedNodes,
          operations,
          verificationPlan,
          summary,
          diagnostics,
          truncated: summary.truncated
        })
      );
    } catch (error) {
      return err(
        new DomainError({
          code: "RECONSTRUCTION_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "Unexpected reconstruction manifest error."
        })
      );
    }
  }
}
