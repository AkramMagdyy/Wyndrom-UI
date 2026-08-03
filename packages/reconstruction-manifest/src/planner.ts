import { createStableId, type ComponentResolutionArtifact, type ComponentResolutionRecord, type DestinationComponentEligibilityRecord, type DestinationReadinessArtifact, type PageStructureNodeRecord, type ReconstructionManifestDiagnostic, type ReconstructionManifestNodeRecord, type ReconstructionManifestOptions } from "@wyndrom/shared-types";
import { createHash } from "node:crypto";

import { planComponent } from "./component-planner.js";
import { planContent } from "./content-planner.js";
import { createDiagnostic } from "./diagnostics.js";
import { planFallback } from "./fallback-planner.js";
import { planGeometry, planLayout } from "./layout-planner.js";

const STRUCTURAL_KINDS = new Set([
  "PAGE",
  "MAIN",
  "SECTION",
  "CONTAINER",
  "FORM",
  "LIST",
  "LIST_ITEM",
  "TABLE",
  "TABLE_ROW",
  "TABLE_CELL",
  "CARD",
  "TEXT_GROUP",
  "REPEATED_GROUP"
]);

const hashSeed = (value: string): string =>
  createHash("sha256").update(value).digest("hex").slice(0, 20);

const isCoveredByParent = (
  node: PageStructureNodeRecord,
  parentResolution: ComponentResolutionRecord | undefined
): boolean =>
  Boolean(
    parentResolution &&
      parentResolution.selectedCandidate &&
      parentResolution.coverage.coveredStructureNodeIds.includes(node.id) &&
      parentResolution.structureNodeId !== node.id
  );

const getNodeKind = (
  node: PageStructureNodeRecord,
  resolution: ComponentResolutionRecord | undefined,
  eligibility: DestinationComponentEligibilityRecord | undefined,
  coveredByParent: boolean
): ReconstructionManifestNodeRecord["kind"] => {
  if (coveredByParent) {
    return "SKIP";
  }

  if (
    resolution?.selectedCandidate?.componentKey &&
    resolution.selectedCandidate.publicationStatus === "PUBLISHED" &&
    (eligibility?.destinationStatus === "READY" ||
      eligibility?.destinationStatus === "READY_WITH_UNVERIFIED_LIBRARY_ACCESS")
  ) {
    return "COMPONENT_INSTANCE";
  }

  if (node.kind === "TEXT" || node.kind === "LABEL") {
    return "TEXT";
  }

  if (node.kind === "IMAGE") {
    return "IMAGE";
  }

  if (STRUCTURAL_KINDS.has(node.kind)) {
    return node.layout.mode === "HORIZONTAL" || node.layout.mode === "VERTICAL"
      ? "AUTO_LAYOUT_FRAME"
      : "FRAME";
  }

  if (eligibility?.destinationStatus === "REVIEW_REQUIRED") {
    return "PLACEHOLDER";
  }

  if (eligibility?.destinationStatus.startsWith("BLOCKED")) {
    return "PLACEHOLDER";
  }

  return "FRAME";
};

const getCreationStrategy = (
  kind: ReconstructionManifestNodeRecord["kind"],
  fallbackDecision: ReconstructionManifestNodeRecord["fallback"]
): ReconstructionManifestNodeRecord["creationStrategy"] => {
  if (kind === "SKIP") {
    return "SKIP_COVERED_BY_PARENT";
  }
  if (kind === "COMPONENT_INSTANCE") {
    return "CREATE_LINKED_COMPONENT_INSTANCE";
  }
  if (kind === "TEXT") {
    return "CREATE_TEXT_NODE";
  }
  if (kind === "IMAGE") {
    return "CREATE_IMAGE_NODE";
  }
  if (kind === "PLACEHOLDER") {
    return fallbackDecision?.decision === "BLOCKING"
      ? "BLOCKED"
      : "CREATE_PLACEHOLDER";
  }

  return "CREATE_PRIMITIVE";
};

export interface PlannedNodeContext {
  record: ReconstructionManifestNodeRecord;
  resolution: ComponentResolutionRecord | undefined;
  eligibility: DestinationComponentEligibilityRecord | undefined;
}

export const planNode = (
  input: {
    runId: string;
    node: PageStructureNodeRecord;
    parentManifestId: string | null;
    order: number;
    plannerVersion: string;
    resolution?: ComponentResolutionRecord;
    parentResolution?: ComponentResolutionRecord;
    eligibility?: DestinationComponentEligibilityRecord;
    options: ReconstructionManifestOptions;
  },
  diagnostics: ReconstructionManifestDiagnostic[]
): PlannedNodeContext => {
  const coveredByParent = isCoveredByParent(input.node, input.parentResolution);
  const fallback = planFallback(input.node, input.eligibility, input.options);
  const kind = getNodeKind(
    input.node,
    input.resolution,
    input.eligibility,
    coveredByParent
  );
  const component = planComponent(
    input.resolution?.selectedCandidate,
    input.eligibility,
    [input.node.id]
  );
  const creationStrategy = getCreationStrategy(kind, fallback);
  const content =
    kind === "TEXT"
      ? planContent(input.node, "STANDALONE_TEXT")
      : kind === "IMAGE"
        ? planContent(input.node, "IMAGE")
        : kind === "PLACEHOLDER"
          ? planContent(input.node, "STANDALONE_TEXT")
          : undefined;

  const warnings = [
    ...input.resolution?.warnings ?? [],
    ...input.eligibility?.warnings ?? [],
    ...(fallback?.decision === "REVIEW_REQUIRED"
      ? ["This node requires review before automatic generation."]
      : [])
  ].slice(0, 8);

  if (fallback?.decision === "BLOCKING") {
    diagnostics.push(
      createDiagnostic({
        code: "RECONSTRUCTION_MANIFEST_BLOCKING_NODE",
        severity: "ERROR",
        stage: "FALLBACK_PLANNING",
        message: `A required node is blocked for reconstruction: ${input.node.name}.`,
        retryable: false,
        safeContext: {
          structureNodeId: input.node.id
        }
      })
    );
  } else if (fallback?.decision === "PLACEHOLDER_REQUIRED") {
    diagnostics.push(
      createDiagnostic({
        code: "RECONSTRUCTION_MANIFEST_PLACEHOLDER_REQUIRED",
        severity: "WARNING",
        stage: "FALLBACK_PLANNING",
        message: `A placeholder is required for ${input.node.name}.`,
        retryable: false,
        safeContext: {
          structureNodeId: input.node.id
        }
      })
    );
  }

  return {
    resolution: input.resolution,
    eligibility: input.eligibility,
    record: {
      id: createStableId(
        "reconstruction_manifest_node",
        hashSeed(
          `${input.runId}:${input.plannerVersion}:${input.parentManifestId ?? "root"}:${input.node.id}:${input.order}:${kind}`
        )
      ),
      parentId: input.parentManifestId,
      childIds: [],
      sourceStructureNodeIds: [input.node.id],
      sourceResolutionIds: input.resolution ? [input.resolution.id] : [],
      kind,
      name: input.node.name,
      creationStrategy,
      geometry: planGeometry(input.node),
      layout: planLayout(input.node),
      ...(component ? { component } : {}),
      ...(content ? { content } : {}),
      ...(fallback ? { fallback } : {}),
      order: input.order,
      confidence: input.resolution?.confidence ?? input.node.confidence,
      warnings
    }
  };
};

export const buildResolutionMaps = (
  componentResolution: ComponentResolutionArtifact,
  destinationReadiness: DestinationReadinessArtifact
): {
  resolutionsByStructureId: Map<string, ComponentResolutionRecord>;
  eligibilityByResolutionId: Map<string, DestinationComponentEligibilityRecord>;
} => ({
  resolutionsByStructureId: new Map(
    componentResolution.resolutions.map((resolution) => [
      resolution.structureNodeId,
      resolution
    ])
  ),
  eligibilityByResolutionId: new Map(
    destinationReadiness.componentEligibility.map((eligibility) => [
      eligibility.resolutionId,
      eligibility
    ])
  )
});
