import type {
  ReconstructionManifestNodeRecord,
  ReconstructionOperation,
  ReconstructionVerificationPlan
} from "@wyndrom/shared-types";

export const createVerificationPlan = (
  nodes: ReconstructionManifestNodeRecord[],
  operations: ReconstructionOperation[]
): ReconstructionVerificationPlan => ({
  expectedRootFrames: nodes.filter((node) => node.kind === "ROOT_FRAME").length,
  expectedManifestNodes: nodes.length,
  expectedComponentInstances: nodes.filter((node) => node.kind === "COMPONENT_INSTANCE").length,
  expectedPrimitiveNodes: nodes.filter(
    (node) =>
      node.creationStrategy === "CREATE_PRIMITIVE" &&
      node.kind !== "ROOT_FRAME" &&
      node.kind !== "AUTO_LAYOUT_FRAME"
  ).length,
  expectedTextNodes: nodes.filter((node) => node.kind === "TEXT").length,
  expectedImageNodes: nodes.filter((node) => node.kind === "IMAGE").length,
  expectedPlaceholders: nodes.filter((node) => node.kind === "PLACEHOLDER").length,
  requiredLinkedComponentKeys: Array.from(
    new Set(
      nodes
        .map((node) => node.component?.componentKey)
        .filter((value): value is string => typeof value === "string" && value.length > 0)
    )
  ),
  requiredVariantAssignments: nodes.reduce(
    (total, node) => total + Object.keys(node.component?.variantAssignments ?? {}).length,
    0
  ),
  requiredPropertyAssignments: nodes.reduce(
    (total, node) => total + (node.component?.propertyAssignments.length ?? 0),
    0
  ),
  requiredTextAssignments: nodes.reduce(
    (total, node) =>
      total +
      (node.component?.textAssignments.length ?? 0) +
      (node.content?.text ? 1 : 0),
    0
  ),
  requiredManifestNodeIds: nodes
    .filter((node) => node.creationStrategy !== "SKIP_COVERED_BY_PARENT")
    .map((node) => node.id),
  allowedSkippedManifestNodeIds: nodes
    .filter((node) => node.creationStrategy === "SKIP_COVERED_BY_PARENT")
    .map((node) => node.id),
  requireNoDetachedInstances: true,
  requireRootFrame: nodes.some((node) => node.kind === "ROOT_FRAME"),
  requireChildOrderValidation: operations.some((operation) => operation.kind === "APPEND_CHILD")
});

