import {
  createStableId,
  type ComponentResolutionArtifact,
  type DestinationReadinessArtifact,
  type PageStructureArtifact,
  type ReconstructionManifestDiagnostic,
  type ReconstructionManifestNode,
  type ReconstructionManifestNodeRecord,
  type ReconstructionManifestOptions
} from "@wyndrom/shared-types";

import { buildResolutionMaps, planNode } from "./planner.js";

export interface TreeBuildResult {
  root: ReconstructionManifestNode;
  flatNodes: ReconstructionManifestNodeRecord[];
}

export const buildManifestTree = (
  runId: string,
  pageStructure: PageStructureArtifact,
  componentResolution: ComponentResolutionArtifact,
  destinationReadiness: DestinationReadinessArtifact,
  options: ReconstructionManifestOptions,
  plannerVersion: string,
  diagnostics: ReconstructionManifestDiagnostic[]
): TreeBuildResult => {
  const nodesById = new Map(
    pageStructure.flatNodes.map((node) => [node.id, node] as const)
  );
  const { resolutionsByStructureId, eligibilityByResolutionId } = buildResolutionMaps(
    componentResolution,
    destinationReadiness
  );
  const flatNodes: ReconstructionManifestNodeRecord[] = [];

  const visit = (
    structureNodeId: string,
    parentManifestId: string | null,
    parentResolutionId: string | null,
    depth: number,
    order: number
  ): ReconstructionManifestNode => {
    const structureNode = nodesById.get(structureNodeId);
    if (!structureNode) {
      throw new Error(`Missing structure node ${structureNodeId}`);
    }

    const resolution = resolutionsByStructureId.get(structureNodeId);
    const eligibility = resolution
      ? eligibilityByResolutionId.get(resolution.id)
      : undefined;
    const parentResolution = parentResolutionId
      ? componentResolution.resolutions.find((item) => item.id === parentResolutionId)
      : undefined;
    const planned = planNode(
      {
        runId,
        node: structureNode,
        parentManifestId,
        order,
        plannerVersion,
        ...(resolution ? { resolution } : {}),
        ...(parentResolution ? { parentResolution } : {}),
        ...(eligibility ? { eligibility } : {}),
        options
      },
      diagnostics
    );

    if (depth >= options.maximumDepth) {
      diagnostics.push({
        code: "RECONSTRUCTION_MANIFEST_DEPTH_LIMIT_REACHED",
        severity: "WARNING",
        stage: "TREE_PLANNING",
        message: "Manifest tree depth was truncated to remain within configured bounds.",
        retryable: false,
        safeContext: {
          maxDepth: options.maximumDepth
        }
      });
      flatNodes.push(planned.record);
      return {
        ...planned.record,
        children: []
      };
    }

    const children = structureNode.childIds.map((childId, index) =>
      visit(childId, planned.record.id, resolution?.id ?? null, depth + 1, index)
    );
    const childIds = children.map((child) => child.id);
    const record = {
      ...planned.record,
      childIds
    };
    flatNodes.push(record);

    return {
      ...record,
      children
    };
  };

  const rootChildren = pageStructure.root.childIds.map((childId, index) =>
    visit(childId, null, null, 1, index)
  );
  const rootRecord: ReconstructionManifestNodeRecord = {
    id: createStableId(
      "reconstruction_manifest_node",
      `${runId.replace(/^analysis_/, "")}root`
    ),
    parentId: null,
    childIds: rootChildren.map((child) => child.id),
    sourceStructureNodeIds: [pageStructure.root.id],
    sourceResolutionIds: [],
    kind: "ROOT_FRAME",
    name: pageStructure.root.name,
    creationStrategy: "CREATE_PRIMITIVE",
    geometry: {
      x: pageStructure.root.geometry.x,
      y: pageStructure.root.geometry.y,
      width: pageStructure.root.geometry.width,
      height: pageStructure.root.geometry.height,
      widthBehavior: "FIXED",
      heightBehavior: "FIXED"
    },
    layout: {
      mode:
        pageStructure.root.layout.mode === "HORIZONTAL"
          ? "HORIZONTAL"
          : pageStructure.root.layout.mode === "VERTICAL"
            ? "VERTICAL"
            : "FREE",
      primaryAxisSizing: "FIXED",
      counterAxisSizing: "FIXED",
      ...(pageStructure.root.layout.gap ? { gap: pageStructure.root.layout.gap } : {}),
      ...(pageStructure.root.layout.padding
        ? { padding: pageStructure.root.layout.padding }
        : {}),
      ...(pageStructure.root.layout.alignment
        ? { alignment: pageStructure.root.layout.alignment }
        : {})
    },
    order: 0,
    confidence: pageStructure.root.confidence,
    warnings: []
  };

  flatNodes.unshift(rootRecord);

  return {
    root: {
      ...rootRecord,
      children: rootChildren
    },
    flatNodes
  };
};
