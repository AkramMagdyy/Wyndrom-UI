import {
  CURRENT_SCHEMA_VERSION,
  PageStructureArtifactSchema,
  createStableId,
  type PageStructureArtifact,
  type PageStructureDiagnostic,
  type PageStructureEvidence,
  type PageStructureKind,
  type PageStructureNode,
  type PageStructureNodeRecord,
  type ProductionPageCapture,
  type RawCapturedElement
} from "@wyndrom/shared-types";

import { createEvidence, createStructureDiagnostic } from "./evidence.js";
import { inferKind, isCollapsibleWrapper } from "./inference.js";
import { inferLayout } from "./layout.js";
import { findRepeatedGroups } from "./repetition.js";

export interface PageStructureBuilderOptions {
  maximumStructureNodes: number;
  maximumOutputDepth: number;
  maximumEvidenceItemsPerNode: number;
  maximumRepeatedGroupCandidatesPerParent: number;
}

export interface BuildPageStructureInput {
  runId: string;
  capture: ProductionPageCapture;
  options?: Partial<PageStructureBuilderOptions>;
}

interface BuildContext {
  runId: string;
  capture: ProductionPageCapture;
  options: PageStructureBuilderOptions;
  rawById: Map<string, RawCapturedElement>;
  diagnostics: PageStructureDiagnostic[];
  flatNodes: PageStructureNodeRecord[];
  occurrenceByParent: Map<string, number>;
  collapsedWrappers: number;
  truncated: boolean;
  nodeCount: number;
}

const DEFAULT_OPTIONS: PageStructureBuilderOptions = {
  maximumStructureNodes: 1500,
  maximumOutputDepth: 25,
  maximumEvidenceItemsPerNode: 8,
  maximumRepeatedGroupCandidatesPerParent: 8
};

const round = (value: number, precision = 3): number =>
  Number(value.toFixed(precision));

const hashString = (value: string): string => {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  return hash.toString(36);
};

const sortRawElements = (elements: RawCapturedElement[]): RawCapturedElement[] =>
  [...elements].sort((left, right) => {
    if (left.bounds.y !== right.bounds.y) {
      return left.bounds.y - right.bounds.y;
    }

    if (left.bounds.x !== right.bounds.x) {
      return left.bounds.x - right.bounds.x;
    }

    return left.id.localeCompare(right.id);
  });

const confidenceFromEvidence = (
  kind: PageStructureKind,
  evidence: PageStructureEvidence[]
): number => {
  const base =
    kind === "PAGE"
      ? 1
      : kind === "UNKNOWN"
        ? 0.25
        : kind === "CONTAINER"
          ? 0.4
          : 0.5;

  const score = evidence.reduce((sum, item) => sum + item.weight, base);

  return Math.min(1, round(score / Math.max(1, evidence.length + 1), 3));
};

const makeStructureId = (
  parentId: string | null,
  kind: PageStructureKind,
  sourceNodeIds: string[],
  occurrence: number
): string =>
  createStableId(
    "structure_node",
    hashString(
      JSON.stringify({
        parentId,
        kind,
        sourceNodeIds: [...sourceNodeIds].sort(),
        occurrence
      })
    )
  );

const summarizeKindCounts = (records: PageStructureNodeRecord[]): Record<PageStructureKind, number> => {
  const counts = Object.fromEntries(
    [
      "PAGE",
      "HEADER",
      "FOOTER",
      "NAVIGATION",
      "SIDEBAR",
      "MAIN",
      "SECTION",
      "CONTAINER",
      "FORM",
      "FIELD_GROUP",
      "LABEL",
      "INPUT",
      "TEXTAREA",
      "SELECT",
      "CHECKBOX",
      "RADIO",
      "BUTTON",
      "LINK",
      "CARD",
      "TABLE",
      "TABLE_HEADER",
      "TABLE_ROW",
      "TABLE_CELL",
      "LIST",
      "LIST_ITEM",
      "REPEATED_GROUP",
      "TEXT_GROUP",
      "TEXT",
      "IMAGE",
      "ICON",
      "OVERLAY",
      "MODAL",
      "UNKNOWN"
    ].map((kind) => [kind, 0])
  ) as Record<PageStructureKind, number>;

  for (const record of records) {
    counts[record.kind] += 1;
  }

  return counts;
};

const computeMaximumDepth = (node: PageStructureNode, depth = 0): number =>
  node.children.length === 0
    ? depth
    : Math.max(...node.children.map((child) => computeMaximumDepth(child, depth + 1)));

const createNodeRecord = (node: PageStructureNode): PageStructureNodeRecord => ({
  id: node.id,
  parentId: node.parentId,
  childIds: node.childIds,
  sourceNodeIds: node.sourceNodeIds,
  kind: node.kind,
  name: node.name,
  confidence: node.confidence,
  geometry: node.geometry,
  layout: node.layout,
  evidence: node.evidence
});

const flattenStructureNodes = (node: PageStructureNode): PageStructureNodeRecord[] => [
  createNodeRecord(node),
  ...node.children.flatMap((child) => flattenStructureNodes(child))
];

const previewChildKinds = (
  context: BuildContext,
  rawElement: RawCapturedElement,
  parentKind: PageStructureKind
): PageStructureKind[] => {
  const childRawElements = sortRawElements(
    (rawElement.orderedChildIds.length > 0
      ? rawElement.orderedChildIds
      : rawElement.childElementIds)
      .map((id) => context.rawById.get(id))
      .filter((item): item is RawCapturedElement => Boolean(item))
      .filter((item) => item.visible)
  );

  return childRawElements.map((child) => {
    const grandChildKinds = previewChildKinds(context, child, "CONTAINER");

    return inferKind({
      element: child,
      parentKind,
      childKinds: grandChildKinds,
      viewport: {
        width: context.capture.viewport?.width ?? child.bounds.width,
        height: context.capture.viewport?.height ?? child.bounds.height
      }
    }).kind;
  });
};

const buildFieldGroups = (
  context: BuildContext,
  parent: PageStructureNode
): PageStructureNode => {
  if (parent.kind !== "FORM" || parent.children.length === 0) {
    return parent;
  }

  const nextChildren: PageStructureNode[] = [];
  let index = 0;

  while (index < parent.children.length) {
    const current = parent.children[index]!;
    const next = parent.children[index + 1];
    const shouldPair =
      current.kind === "LABEL" &&
      next &&
      ["INPUT", "TEXTAREA", "SELECT", "CHECKBOX", "RADIO"].includes(next.kind);
    const standaloneControl =
      current.kind === "CHECKBOX" || current.kind === "RADIO";

    if (shouldPair || standaloneControl) {
      const members = shouldPair ? [current, next!] : [current];
      const sourceNodeIds = [...new Set(members.flatMap((item) => item.sourceNodeIds))];
      const occurrence =
        (context.occurrenceByParent.get(parent.id) ?? 0) + 1;
      context.occurrenceByParent.set(parent.id, occurrence);
      const fieldGroupId = makeStructureId(
        parent.id,
        "FIELD_GROUP",
        sourceNodeIds,
        occurrence
      );
      const geometry = {
        x: Math.min(...members.map((item) => item.geometry.x)),
        y: Math.min(...members.map((item) => item.geometry.y)),
        width:
          Math.max(...members.map((item) => item.geometry.x + item.geometry.width)) -
          Math.min(...members.map((item) => item.geometry.x)),
        height:
          Math.max(...members.map((item) => item.geometry.y + item.geometry.height)) -
          Math.min(...members.map((item) => item.geometry.y))
      };
      const evidence = [
        createEvidence(
          "FORM_RELATION",
          0.88,
          shouldPair
            ? "Adjacent label and control were grouped into a field group."
            : "Standalone boolean control was grouped into a field group.",
          sourceNodeIds
        )
      ];
      const fieldGroup: PageStructureNode = {
        id: fieldGroupId,
        parentId: parent.id,
        sourceNodeIds,
        kind: "FIELD_GROUP",
        name: shouldPair ? "Field group" : "Boolean field group",
        confidence: confidenceFromEvidence("FIELD_GROUP", evidence),
        evidence,
        geometry,
        layout: {
          mode: "VERTICAL",
          gap: 8,
          sizing: {
            width: "FILL",
            height: "HUG"
          }
        },
        childIds: members.map((item) => item.id),
        children: members.map((item) => ({
          ...item,
          parentId: fieldGroupId
        }))
      };
      nextChildren.push(fieldGroup);
      index += shouldPair ? 2 : 1;
      continue;
    }

    nextChildren.push(current);
    index += 1;
  }

  return {
    ...parent,
    children: nextChildren,
    childIds: nextChildren.map((child) => child.id)
  };
};

const wrapRepeatedGroups = (
  context: BuildContext,
  parent: PageStructureNode
): PageStructureNode => {
  if (parent.children.length < 2) {
    return parent;
  }

  const groups = findRepeatedGroups(parent.children).slice(
    0,
    context.options.maximumRepeatedGroupCandidatesPerParent
  );

  if (groups.length === 0) {
    return parent;
  }

  const childById = new Map(parent.children.map((child) => [child.id, child]));
  const used = new Set<string>();
  const nextChildren: PageStructureNode[] = [];

  for (const child of parent.children) {
    if (used.has(child.id)) {
      continue;
    }

    const repeated = groups.find((group) => group.memberIds.includes(child.id));

    if (!repeated) {
      nextChildren.push(child);
      continue;
    }

    const members = repeated.memberIds
      .map((id) => childById.get(id))
      .filter((item): item is PageStructureNode => Boolean(item));
    members.forEach((item) => used.add(item.id));
    const sourceNodeIds = [...new Set(members.flatMap((item) => item.sourceNodeIds))];
    const occurrence = (context.occurrenceByParent.get(parent.id) ?? 0) + 1;
    context.occurrenceByParent.set(parent.id, occurrence);
    const repeatedId = makeStructureId(
      parent.id,
      "REPEATED_GROUP",
      sourceNodeIds,
      occurrence
    );
    const geometry = {
      x: Math.min(...members.map((item) => item.geometry.x)),
      y: Math.min(...members.map((item) => item.geometry.y)),
      width:
        Math.max(...members.map((item) => item.geometry.x + item.geometry.width)) -
        Math.min(...members.map((item) => item.geometry.x)),
      height:
        Math.max(...members.map((item) => item.geometry.y + item.geometry.height)) -
        Math.min(...members.map((item) => item.geometry.y))
    };
    const evidence = [
      createEvidence(
        "REPETITION",
        0.82,
        "Sibling structures repeat a deterministic signature.",
        sourceNodeIds
      )
    ];
    nextChildren.push({
      id: repeatedId,
      parentId: parent.id,
      sourceNodeIds,
      kind: "REPEATED_GROUP",
      name: "Repeated group",
      confidence: confidenceFromEvidence("REPEATED_GROUP", evidence),
      evidence,
      geometry,
      layout: {
        mode: parent.layout.mode === "GRID" ? "GRID" : "VERTICAL",
        ...(parent.layout.gap !== undefined ? { gap: parent.layout.gap } : {}),
        ...(parent.layout.columns ? { columns: parent.layout.columns } : {}),
        sizing: {
          width: "FILL",
          height: "HUG"
        }
      },
      childIds: members.map((item) => item.id),
      children: members.map((item) => ({
        ...item,
        parentId: repeatedId
      }))
    });
  }

  return {
    ...parent,
    children: nextChildren,
    childIds: nextChildren.map((child) => child.id)
  };
};

const buildStructureNode = (
  context: BuildContext,
  rawElement: RawCapturedElement,
  parentId: string,
  parentKind: PageStructureKind,
  depth: number,
  collapsedSourceNodeIds: string[] = []
): PageStructureNode | undefined => {
  if (context.nodeCount >= context.options.maximumStructureNodes) {
    context.truncated = true;
    return undefined;
  }

  if (depth > context.options.maximumOutputDepth) {
    context.truncated = true;
    return undefined;
  }

  const childRawElements = sortRawElements(
    (rawElement.orderedChildIds.length > 0
      ? rawElement.orderedChildIds
      : rawElement.childElementIds)
      .map((id) => context.rawById.get(id))
      .filter((item): item is RawCapturedElement => Boolean(item))
      .filter((item) => item.visible)
  );

  if (isCollapsibleWrapper(rawElement, childRawElements.length)) {
    const child = childRawElements[0];

    if (child) {
      context.collapsedWrappers += 1;
      return buildStructureNode(
        context,
        child,
        parentId,
        parentKind,
        depth,
        [...collapsedSourceNodeIds, rawElement.id]
      );
    }
  }

  const childKinds = previewChildKinds(context, rawElement, parentKind);
  const inferred = inferKind({
    element: rawElement,
    parentKind,
    childKinds,
    viewport: {
      width: context.capture.viewport?.width ?? rawElement.bounds.width,
      height: context.capture.viewport?.height ?? rawElement.bounds.height
    }
  });
  const sourceNodeIds = [...new Set([...collapsedSourceNodeIds, rawElement.id])];
  const occurrence = (context.occurrenceByParent.get(parentId) ?? 0) + 1;
  context.occurrenceByParent.set(parentId, occurrence);
  const id = makeStructureId(parentId, inferred.kind, sourceNodeIds, occurrence);
  const children = childRawElements
    .map((child) => buildStructureNode(context, child, id, inferred.kind, depth + 1))
    .filter((item): item is PageStructureNode => Boolean(item));
  const layout = inferLayout(rawElement, childRawElements);
  const evidence = inferred.evidence.slice(0, context.options.maximumEvidenceItemsPerNode);
  const name =
    rawElement.accessibility?.accessibleName ??
    rawElement.textContent?.slice(0, 40) ??
    `${inferred.kind.toLowerCase().replace(/_/g, " ")} node`;
  let node: PageStructureNode = {
    id,
    parentId,
    sourceNodeIds,
    kind: inferred.kind,
    name,
    confidence: confidenceFromEvidence(inferred.kind, evidence),
    evidence,
    geometry: {
      x: rawElement.bounds.x,
      y: rawElement.bounds.y,
      width: rawElement.bounds.width,
      height: rawElement.bounds.height
    },
    layout,
    childIds: children.map((child) => child.id),
    children
  };

  node = buildFieldGroups(context, node);
  node = wrapRepeatedGroups(context, node);

  context.nodeCount += 1;

  return node;
};

export const buildPageStructure = (
  input: BuildPageStructureInput
): PageStructureArtifact => {
  const options: PageStructureBuilderOptions = {
    ...DEFAULT_OPTIONS,
    ...input.options
  };
  const rawElements = sortRawElements(input.capture.elements.filter((element) => element.visible));
  const rawById = new Map(rawElements.map((element) => [element.id, element]));
  const context: BuildContext = {
    runId: input.runId,
    capture: input.capture,
    options,
    rawById,
    diagnostics: [
      createStructureDiagnostic({
        code: "STRUCTURE_BUILD_STARTED",
        severity: "INFO",
        message: "Page structure building started.",
        safeContext: {
          sourceNodes: rawElements.length
        }
      })
    ],
    flatNodes: [],
    occurrenceByParent: new Map<string, number>(),
    collapsedWrappers: 0,
    truncated: false,
    nodeCount: 0
  };

  if (rawElements.length === 0) {
    const emptyRoot: PageStructureNode = {
      id: createStableId("structure_node", "emptyroot"),
      parentId: null,
      sourceNodeIds: [],
      kind: "PAGE",
      name: "Page",
      confidence: 1,
      evidence: [],
      geometry: {
        x: 0,
        y: 0,
        width: 0,
        height: 0
      },
      layout: {
        mode: "NONE"
      },
      childIds: [],
      children: []
    };

    context.diagnostics.push(
      createStructureDiagnostic({
        code: "STRUCTURE_EMPTY_CAPTURE",
        severity: "WARNING",
        message: "No visible captured nodes were available to structure."
      })
    );

    return PageStructureArtifactSchema.parse({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      version: "1",
      id: createStableId("page_structure", hashString(`${input.runId}:${input.capture.id}:empty`)),
      runId: input.runId,
      captureId: input.capture.id,
      sourceCaptureVersion: input.capture.schemaVersion,
      root: emptyRoot,
      flatNodes: [createNodeRecord(emptyRoot)],
      summary: {
        totalStructureNodes: 1,
        maximumDepth: 0,
        regionCounts: summarizeKindCounts([createNodeRecord(emptyRoot)]),
        highConfidenceNodes: 1,
        mediumConfidenceNodes: 0,
        lowConfidenceNodes: 0,
        forms: 0,
        fieldGroups: 0,
        inputs: 0,
        buttons: 0,
        cards: 0,
        tables: 0,
        repeatedGroups: 0,
        collapsedWrappers: 0,
        unknownNodes: 0,
        truncated: false
      },
      diagnostics: context.diagnostics,
      generatedAt: new Date().toISOString(),
      truncated: false
    });
  }

  const rootId = createStableId(
    "structure_node",
    hashString(`${input.runId}:${input.capture.id}:page`)
  );
  const rootChildren = sortRawElements(
    (input.capture.rootElementIds.length > 0
      ? input.capture.rootElementIds
          .map((id) => rawById.get(id))
          .filter((item): item is RawCapturedElement => Boolean(item))
      : rawElements.filter((element) => !element.parentElementId || !rawById.has(element.parentElementId)))
  )
    .map((element) => buildStructureNode(context, element, rootId, "PAGE", 1))
    .filter((item): item is PageStructureNode => Boolean(item));
  const rootEvidence = [
    createEvidence(
      "DOM_HIERARCHY",
      1,
      "The root page structure was built from the captured visible roots.",
      rootChildren.flatMap((child) => child.sourceNodeIds).slice(0, 24)
    )
  ];
  const root: PageStructureNode = {
    id: rootId,
    parentId: null,
    sourceNodeIds: [...new Set(rootChildren.flatMap((child) => child.sourceNodeIds))],
    kind: "PAGE",
    name: input.capture.pageMetadata?.title ?? "Page",
    confidence: 1,
    evidence: rootEvidence,
    geometry: {
      x: 0,
      y: 0,
      width: input.capture.viewport?.width ?? Math.max(...rawElements.map((element) => element.bounds.width)),
      height:
        input.capture.pageMetadata?.documentHeight ??
        Math.max(...rawElements.map((element) => element.bounds.y + element.bounds.height))
    },
    layout: {
      mode: "VERTICAL",
      sizing: {
        width: "FIXED",
        height: "FIXED"
      }
    },
    childIds: rootChildren.map((child) => child.id),
    children: rootChildren.map((child) => ({
      ...child,
      parentId: rootId
    }))
  };

  context.flatNodes = flattenStructureNodes(root);

  if (context.truncated) {
    context.diagnostics.push(
      createStructureDiagnostic({
        code: "STRUCTURE_NODE_LIMIT_REACHED",
        severity: "WARNING",
        message: "The page structure was truncated to stay within the configured bounds.",
        retryable: true,
        safeContext: {
          maximumStructureNodes: options.maximumStructureNodes,
          maximumDepth: options.maximumOutputDepth
        }
      })
    );
  }

  const lowConfidenceNodes = context.flatNodes.filter((node) => node.confidence < 0.6).length;

  if (lowConfidenceNodes > 0) {
    context.diagnostics.push(
      createStructureDiagnostic({
        code: "STRUCTURE_LOW_CONFIDENCE",
        severity: "WARNING",
        message: "Some structure nodes were inferred with low confidence.",
        safeContext: {
          lowConfidenceNodes
        }
      })
    );
  }

  context.diagnostics.push(
    createStructureDiagnostic({
      code: "STRUCTURE_BUILD_COMPLETED",
      severity: context.truncated ? "WARNING" : "INFO",
      message: context.truncated
        ? "Page structure building completed with truncation warnings."
        : "Page structure building completed.",
      safeContext: {
        totalStructureNodes: context.flatNodes.length
      }
    })
  );

  const regionCounts = summarizeKindCounts(context.flatNodes);
  const summary = {
    totalStructureNodes: context.flatNodes.length,
    maximumDepth: computeMaximumDepth(root),
    regionCounts,
    highConfidenceNodes: context.flatNodes.filter((node) => node.confidence >= 0.85).length,
    mediumConfidenceNodes: context.flatNodes.filter(
      (node) => node.confidence >= 0.6 && node.confidence < 0.85
    ).length,
    lowConfidenceNodes,
    forms: regionCounts.FORM,
    fieldGroups: regionCounts.FIELD_GROUP,
    inputs:
      (regionCounts.INPUT ?? 0) +
      (regionCounts.TEXTAREA ?? 0) +
      (regionCounts.SELECT ?? 0) +
      (regionCounts.CHECKBOX ?? 0) +
      (regionCounts.RADIO ?? 0),
    buttons: regionCounts.BUTTON ?? 0,
    cards: regionCounts.CARD ?? 0,
    tables: regionCounts.TABLE ?? 0,
    repeatedGroups: regionCounts.REPEATED_GROUP ?? 0,
    collapsedWrappers: context.collapsedWrappers,
    unknownNodes: regionCounts.UNKNOWN ?? 0,
    truncated: context.truncated
  };

  return PageStructureArtifactSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    version: "1",
    id: createStableId(
      "page_structure",
      hashString(`${input.runId}:${input.capture.id}:${context.flatNodes.length}`)
    ),
    runId: input.runId,
    captureId: input.capture.id,
    sourceCaptureVersion: input.capture.schemaVersion,
    root,
    flatNodes: context.flatNodes,
    summary,
    diagnostics: context.diagnostics,
    generatedAt: new Date().toISOString(),
    truncated: context.truncated
  });
};
