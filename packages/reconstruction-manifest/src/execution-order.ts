import { createStableId, type ReconstructionManifestNodeRecord, type ReconstructionOperation } from "@wyndrom/shared-types";

const pushOperation = (
  operations: ReconstructionOperation[],
  kind: ReconstructionOperation["kind"],
  order: number,
  dependencyOperationIds: string[],
  targetManifestNodeId?: string,
  safePayload: Record<string, unknown> = {},
  required = true
): ReconstructionOperation => {
  const operation: ReconstructionOperation = {
    id: createStableId(
      "reconstruction_operation",
      `${String(order + 1).padStart(4, "0")}${kind.toLowerCase().replace(/_/g, "")}`
    ),
    order,
    kind,
    dependencyOperationIds,
    required,
    retryable: false,
    safePayload,
    ...(targetManifestNodeId ? { targetManifestNodeId } : {})
  };
  operations.push(operation);
  return operation;
};

export const buildExecutionOperations = (
  nodes: ReconstructionManifestNodeRecord[],
  destinationStatus: "READY" | "READY_WITH_WARNINGS" | "UNVERIFIED" | "BLOCKED"
): ReconstructionOperation[] => {
  const operations: ReconstructionOperation[] = [];
  let order = 0;
  const createOps = new Map<string, ReconstructionOperation>();

  pushOperation(
    operations,
    "PREPARE_DESTINATION",
    order++,
    [],
    undefined,
    { destinationStatus }
  );
  pushOperation(operations, "ENSURE_GENERATED_PAGE", order++, [], undefined, {});
  pushOperation(operations, "CREATE_GENERATED_SECTION", order++, [], undefined, {});

  for (const node of nodes) {
    if (node.creationStrategy === "SKIP_COVERED_BY_PARENT") {
      continue;
    }

    const createKind =
      node.kind === "ROOT_FRAME"
        ? "CREATE_ROOT_FRAME"
        : node.kind === "COMPONENT_INSTANCE"
          ? "CREATE_COMPONENT_INSTANCE"
          : node.kind === "TEXT"
            ? "CREATE_FRAME"
            : node.kind === "IMAGE"
              ? "CREATE_FRAME"
              : "CREATE_FRAME";
    const dependencies =
      node.parentId && createOps.has(node.parentId)
        ? [createOps.get(node.parentId)!.id]
        : [];
    const createOp = pushOperation(
      operations,
      createKind,
      order++,
      dependencies,
      node.id,
      {
        name: node.name,
        strategy: node.creationStrategy
      },
      node.creationStrategy !== "BLOCKED"
    );
    createOps.set(node.id, createOp);

    pushOperation(
      operations,
      "SET_GEOMETRY",
      order++,
      [createOp.id],
      node.id,
      {
        width: node.geometry.width,
        height: node.geometry.height
      },
      node.creationStrategy !== "BLOCKED"
    );
    pushOperation(
      operations,
      "SET_LAYOUT",
      order++,
      [createOp.id],
      node.id,
      { mode: node.layout.mode },
      node.creationStrategy !== "BLOCKED"
    );

    if (node.component) {
      pushOperation(
        operations,
        "APPLY_VARIANTS",
        order++,
        [createOp.id],
        node.id,
        { assignments: node.component.variantAssignments }
      );
      pushOperation(
        operations,
        "APPLY_COMPONENT_PROPERTIES",
        order++,
        [createOp.id],
        node.id,
        { count: node.component.propertyAssignments.length }
      );
    }

    if (node.content?.text) {
      pushOperation(
        operations,
        "APPLY_TEXT",
        order++,
        [createOp.id],
        node.id,
        { strategy: node.content.text.strategy }
      );
    }

    if (node.content?.image) {
      pushOperation(
        operations,
        "APPLY_IMAGE",
        order++,
        [createOp.id],
        node.id,
        { sourceKind: node.content.image.sourceKind }
      );
    }

    if (node.parentId && createOps.has(node.parentId)) {
      pushOperation(
        operations,
        "APPEND_CHILD",
        order++,
        [createOps.get(node.parentId)!.id, createOp.id],
        node.id,
        { parentId: node.parentId }
      );
    }
  }

  for (const node of nodes) {
    if (node.creationStrategy === "SKIP_COVERED_BY_PARENT") {
      continue;
    }
    const createOp = createOps.get(node.id);
    if (!createOp) {
      continue;
    }
    pushOperation(
      operations,
      "VERIFY_NODE",
      order++,
      [createOp.id],
      node.id,
      { kind: node.kind },
      node.creationStrategy !== "BLOCKED"
    );
    if (node.component?.componentKey) {
      pushOperation(
        operations,
        "VERIFY_COMPONENT_LINK",
        order++,
        [createOp.id],
        node.id,
        { componentKey: node.component.componentKey }
      );
    }
  }

  pushOperation(operations, "FINALIZE_SECTION", order++, [], undefined, {});

  return operations;
};

