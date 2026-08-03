import {
  createStableId,
  type ComponentResolutionArtifact,
  type DestinationReadinessArtifact,
  type PageStructureArtifact,
  type SemanticInterfaceArtifact,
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
  semanticInterface: SemanticInterfaceArtifact,
  componentResolution: ComponentResolutionArtifact,
  destinationReadiness: DestinationReadinessArtifact,
  options: ReconstructionManifestOptions,
  plannerVersion: string,
  diagnostics: ReconstructionManifestDiagnostic[]
): TreeBuildResult => {
  const nodesById = new Map(pageStructure.flatNodes.map((node) => [node.id, node] as const));
  const semanticById = new Map(
    semanticInterface.elements.map((element) => [element.semanticElementId, element] as const)
  );
  const { resolutionsByStructureId, eligibilityByResolutionId } = buildResolutionMaps(
    componentResolution,
    destinationReadiness
  );
  const flatNodes: ReconstructionManifestNodeRecord[] = [];

  const visit = (
    semanticElementId: string,
    parentManifestId: string | null,
    parentResolutionId: string | null,
    depth: number,
    order: number
  ): ReconstructionManifestNode => {
    const semanticElement = semanticById.get(semanticElementId);
    if (!semanticElement) {
      throw new Error(`Missing semantic element ${semanticElementId}`);
    }
    const structureNode =
      nodesById.get(semanticElement.primarySourceNodeId) ??
      pageStructure.root;

    const resolution = resolutionsByStructureId.get(semanticElement.primarySourceNodeId);
    const eligibility = resolution
      ? eligibilityByResolutionId.get(resolution.id)
      : undefined;
    const parentResolution = parentResolutionId
      ? componentResolution.resolutions.find((item) => item.id === parentResolutionId)
      : undefined;
    const planned = planNode(
      {
        runId,
        node: {
          ...structureNode,
          id: semanticElement.primarySourceNodeId,
          sourceNodeIds: semanticElement.sourceNodeIds,
          name: semanticElement.label ?? structureNode.name,
          geometry: semanticElement.geometry ?? structureNode.geometry
        },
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

    const children = semanticElement.childSemanticElementIds.map((childId, index) =>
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

  const rootSemanticElement = semanticById.get(semanticInterface.rootSemanticElementId);
  const rootChildren =
    rootSemanticElement?.childSemanticElementIds.map((childId, index) =>
      visit(childId, null, null, 1, index)
    ) ?? [];
  const rootGeometry =
    rootSemanticElement?.geometry ?? pageStructure.root.geometry;
  const rootLayoutMode =
    pageStructure.root.layout.mode === "HORIZONTAL"
      ? "HORIZONTAL"
      : pageStructure.root.layout.mode === "VERTICAL"
        ? "VERTICAL"
        : "FREE";
  const rootName =
    rootSemanticElement?.label ?? pageStructure.root.name;
  const rootRecord: ReconstructionManifestNodeRecord = {
    id: createStableId(
      "reconstruction_manifest_node",
      `${runId.replace(/^analysis_/, "")}root`
    ),
    parentId: null,
    childIds: rootChildren.map((child) => child.id),
    sourceStructureNodeIds: [rootSemanticElement?.primarySourceNodeId ?? pageStructure.root.id],
    sourceResolutionIds: [],
    kind: "ROOT_FRAME",
    name: rootName,
    creationStrategy: "CREATE_PRIMITIVE",
    geometry: {
      x: rootGeometry.x,
      y: rootGeometry.y,
      width: rootGeometry.width,
      height: rootGeometry.height,
      widthBehavior: "FIXED",
      heightBehavior: "FIXED"
    },
    layout: {
      mode: rootLayoutMode,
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
