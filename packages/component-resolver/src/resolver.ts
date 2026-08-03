import { createHash } from "node:crypto";

import {
  CURRENT_SCHEMA_VERSION,
  ComponentResolutionArtifactSchema,
  ComponentResolverOptionsSchema,
  createStableId,
  type ComponentResolutionArtifact,
  type ComponentResolutionDiagnostic,
  type ComponentResolutionRecord,
  type ComponentResolverOptions,
  type DesignSystemComponentRecord,
  type DesignSystemComponentSetRecord,
  type DesignSystemDiscoveryArtifact,
  type PageStructureArtifact,
  type PageStructureNodeRecord,
  type ResolvedComponentCandidate,
  type UnresolvedStructureRecord
} from "@wyndrom/shared-types";

import { retrieveCandidates } from "./candidate-retrieval.js";
import { createDiagnostic } from "./diagnostics.js";
import { createEvidence } from "./evidence.js";
import { resolveComponentProperties } from "./property-resolution.js";
import { scoreCandidate } from "./scoring.js";
import { normalizeName } from "./semantic-matching.js";
import { resolveTextAssignments } from "./text-resolution.js";
import { resolveVariantComponent } from "./variant-resolution.js";

export interface ResolveComponentsInput {
  runId: string;
  pageStructure: PageStructureArtifact;
  designSystem: DesignSystemDiscoveryArtifact;
  options?: Partial<ComponentResolverOptions>;
}

const RESOLVER_VERSION = "1.0.0";

const ELIGIBLE_KINDS = new Set([
  "HEADER",
  "NAVIGATION",
  "SIDEBAR",
  "SECTION",
  "FORM",
  "FIELD_GROUP",
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "CHECKBOX",
  "RADIO",
  "BUTTON",
  "CARD",
  "TABLE",
  "TABLE_ROW",
  "LIST_ITEM",
  "REPEATED_GROUP",
  "MODAL"
]);

const COMPOSITE_KINDS = new Set([
  "FORM",
  "FIELD_GROUP",
  "CARD",
  "SECTION",
  "TABLE",
  "TABLE_ROW",
  "LIST_ITEM",
  "REPEATED_GROUP",
  "MODAL"
]);

const round = (value: number): number => Number(value.toFixed(4));

const hashString = (value: string): string =>
  createHash("sha256").update(value).digest("hex").slice(0, 16);

const getNodeDepth = (nodeId: string, nodesById: Map<string, PageStructureNodeRecord>): number => {
  let depth = 0;
  let current = nodesById.get(nodeId);

  while (current?.parentId) {
    depth += 1;
    current = nodesById.get(current.parentId);
  }

  return depth;
};

const getChildNodes = (
  node: PageStructureNodeRecord,
  nodesById: Map<string, PageStructureNodeRecord>
): PageStructureNodeRecord[] =>
  node.childIds
    .map((childId) => nodesById.get(childId))
    .filter((child): child is PageStructureNodeRecord => Boolean(child));

const toCandidate = (input: {
  node: PageStructureNodeRecord;
  component: DesignSystemComponentRecord;
  componentSet: DesignSystemComponentSetRecord | undefined;
  childNodes: PageStructureNodeRecord[];
  allComponentsInSet: DesignSystemComponentRecord[];
}): {
  candidate: ResolvedComponentCandidate;
  contradictions: string[];
  warnings: string[];
} => {
  const variant = resolveVariantComponent({
    node: input.node,
    component: input.component,
    componentSet: input.componentSet,
    relatedComponents: input.allComponentsInSet
  });
  const textAssignments = resolveTextAssignments({
    node: input.node,
    component: variant.component,
    childNodes: input.childNodes
  });
  const propertyResolution = resolveComponentProperties({
    node: input.node,
    component: variant.component,
    textAssignments
  });
  const scoring = scoreCandidate({
    node: input.node,
    childNodes: input.childNodes,
    component: variant.component,
    componentSet: input.componentSet
  });
  const evidence = [
    createEvidence(
      "SEMANTIC_KIND",
      scoring.breakdown.semantic,
      `Semantic compatibility score: ${scoring.breakdown.semantic}.`
    ),
    createEvidence(
      "LAYOUT_COMPATIBILITY",
      scoring.breakdown.layout,
      `Layout compatibility score: ${scoring.breakdown.layout}.`
    ),
    createEvidence(
      "PUBLICATION_STATUS",
      scoring.breakdown.publicationReadiness,
      `Publication readiness score: ${scoring.breakdown.publicationReadiness}.`
    ),
    ...(textAssignments.length > 0
      ? [
          createEvidence(
            "TEXT_SLOT_COMPATIBILITY",
            0.82,
            `${textAssignments.length} text assignment${textAssignments.length === 1 ? "" : "s"} were resolved.`
          )
        ]
      : []),
    ...(propertyResolution.componentProperties.length > 0
      ? [
          createEvidence(
            "PROPERTY_COMPATIBILITY",
            0.78,
            `${propertyResolution.componentProperties.length} component propert${propertyResolution.componentProperties.length === 1 ? "y was" : "ies were"} assigned.`
          )
        ]
      : []),
    ...scoring.contradictions.map((detail) =>
      createEvidence(
        "CONTRADICTION",
        1,
        `Conflicting semantic signal: ${detail}.`
      )
    )
  ];

  return {
    candidate: {
      discoveryComponentId: variant.component.id,
      componentNodeId: variant.component.nodeId,
      ...(variant.component.componentKey ? { componentKey: variant.component.componentKey } : {}),
      ...(variant.component.componentSetId ? { componentSetId: variant.component.componentSetId } : {}),
      ...(variant.component.componentSetName ? { componentSetName: variant.component.componentSetName } : {}),
      ...(variant.component.componentSetKey ? { componentSetKey: variant.component.componentSetKey } : {}),
      ...(input.componentSet?.nodeId ? { componentSetNodeId: input.componentSet.nodeId } : {}),
      componentName: variant.component.name,
      publicationStatus: variant.component.publicationStatus,
      variantProperties: variant.component.variantProperties,
      availableVariantAxes: input.componentSet?.variantAxes ?? [],
      componentProperties: propertyResolution.componentProperties,
      textAssignments,
      instanceSwapAssignments: propertyResolution.instanceSwapAssignments,
      score: scoring.breakdown.final,
      scoreBreakdown: scoring.breakdown,
      evidence: evidence.slice(0, 10),
      ...(scoring.contradictions[0]
        ? { mainMismatchReason: `Contradiction: ${scoring.contradictions[0]}.` }
        : {}),
      crossFileInstanceEligible:
        variant.component.publicationStatus === "PUBLISHED" &&
        typeof variant.component.componentKey === "string" &&
        variant.component.componentKey.length > 0
    },
    contradictions: scoring.contradictions,
    warnings: variant.warnings
  };
};

const summarize = (records: ComponentResolutionRecord[], truncated: boolean) => {
  const eligible = records.filter((record) => record.status !== "NOT_APPLICABLE");
  const selectedCandidates = eligible
    .map((record) => record.selectedCandidate)
    .filter((candidate): candidate is NonNullable<ComponentResolutionRecord["selectedCandidate"]> =>
      Boolean(candidate)
    );
  const averageConfidence =
    eligible.length > 0
      ? round(
          eligible.reduce((total, record) => total + record.confidence, 0) / eligible.length
        )
      : 0;

  return {
    eligibleStructureNodes: eligible.length,
    notApplicableStructureNodes: records.filter((record) => record.status === "NOT_APPLICABLE").length,
    resolved: records.filter((record) => record.status === "RESOLVED").length,
    reviewRequired: records.filter((record) => record.status === "REVIEW_REQUIRED").length,
    unresolved: records.filter((record) => record.status === "UNRESOLVED").length,
    publishedResolved: records.filter(
      (record) =>
        record.status === "RESOLVED" &&
        record.selectedCandidate?.publicationStatus === "PUBLISHED"
    ).length,
    localOnlyMatches: selectedCandidates.filter(
      (candidate) => candidate.publicationStatus === "LOCAL_ONLY"
    ).length,
    crossFileEligible: selectedCandidates.filter(
      (candidate) => candidate.crossFileInstanceEligible
    ).length,
    componentFamiliesUsed: new Set(selectedCandidates.map((candidate) => normalizeName(candidate.componentName))).size,
    componentSetsUsed: new Set(
      selectedCandidates
        .map((candidate) => candidate.componentSetId)
        .filter((id): id is string => Boolean(id))
    ).size,
    variantAssignments: selectedCandidates.reduce(
      (total, candidate) => total + Object.keys(candidate.variantProperties).length,
      0
    ),
    textAssignments: selectedCandidates.reduce(
      (total, candidate) => total + candidate.textAssignments.length,
      0
    ),
    booleanAssignments: selectedCandidates.reduce(
      (total, candidate) =>
        total +
        candidate.componentProperties.filter((property) => property.propertyType === "BOOLEAN").length,
      0
    ),
    instanceSwapAssignments: selectedCandidates.reduce(
      (total, candidate) => total + candidate.instanceSwapAssignments.length,
      0
    ),
    compositeResolutions: records.filter(
      (record) => record.coverage.coveredStructureNodeIds.length > 1
    ).length,
    coveredChildNodes: records.reduce(
      (total, record) => total + record.coverage.coveredStructureNodeIds.length,
      0
    ),
    averageConfidence,
    highConfidence: eligible.filter((record) => record.confidence >= 0.85).length,
    mediumConfidence: eligible.filter(
      (record) => record.confidence >= 0.65 && record.confidence < 0.85
    ).length,
    lowConfidence: eligible.filter((record) => record.confidence < 0.65).length,
    truncated
  };
};

const deriveUnresolvedReason = (record: ComponentResolutionRecord): UnresolvedStructureRecord["reason"] => {
  if (record.selectedCandidate?.publicationStatus === "LOCAL_ONLY") {
    return "NO_PUBLISHED_COMPONENT";
  }

  if (record.contradictions.length > 0) {
    return "CONFLICTING_CANDIDATES";
  }

  if (record.warnings.some((warning) => warning.toLowerCase().includes("variant"))) {
    return "VARIANT_UNRESOLVED";
  }

  if (record.confidence < 0.2) {
    return "NO_SEMANTIC_CANDIDATE";
  }

  return "LOW_CONFIDENCE";
};

export const resolveComponents = (
  input: ResolveComponentsInput
): ComponentResolutionArtifact => {
  const options = ComponentResolverOptionsSchema.parse(input.options ?? {});
  const diagnostics: ComponentResolutionDiagnostic[] = [
    createDiagnostic({
      code: "COMPONENT_RESOLUTION_STARTED",
      severity: "INFO",
      stage: "INPUT",
      message: "Component instance resolution started.",
      safeContext: {
        structureNodes: input.pageStructure.flatNodes.length,
        designSystemComponents: input.designSystem.components.length
      }
    })
  ];

  if (input.pageStructure.flatNodes.length === 0) {
    diagnostics.push(
      createDiagnostic({
        code: "COMPONENT_RESOLUTION_STRUCTURE_EMPTY",
        severity: "WARNING",
        stage: "INPUT",
        message: "The page structure artifact did not contain resolvable nodes."
      })
    );
  }

  if (input.designSystem.components.length === 0) {
    diagnostics.push(
      createDiagnostic({
        code: "COMPONENT_RESOLUTION_CATALOG_EMPTY",
        severity: "WARNING",
        stage: "INPUT",
        message: "The design-system discovery artifact did not contain components."
      })
    );
  }

  const nodesById = new Map(
    input.pageStructure.flatNodes.map((node) => [node.id, node] as const)
  );
  const componentsBySetId = input.designSystem.components.reduce<Map<string, DesignSystemComponentRecord[]>>(
    (map, component) => {
      if (!component.componentSetId) {
        return map;
      }
      const existing = map.get(component.componentSetId) ?? [];
      existing.push(component);
      map.set(component.componentSetId, existing);
      return map;
    },
    new Map()
  );

  if (
    input.designSystem.components.every(
      (component) => component.publicationStatus !== "PUBLISHED" || !component.componentKey
    )
  ) {
    diagnostics.push(
      createDiagnostic({
        code: "COMPONENT_RESOLUTION_NO_PUBLISHED_COMPONENTS",
        severity: "WARNING",
        stage: "INDEXING",
        message: "No cross-file eligible published component keys were available in the discovery artifact."
      })
    );
  }

  const orderedNodes = [...input.pageStructure.flatNodes]
    .slice(0, options.maxStructureNodes)
    .sort((left, right) => {
      const leftComposite = COMPOSITE_KINDS.has(left.kind) ? 0 : 1;
      const rightComposite = COMPOSITE_KINDS.has(right.kind) ? 0 : 1;
      if (leftComposite !== rightComposite) {
        return leftComposite - rightComposite;
      }

      const leftDepth = getNodeDepth(left.id, nodesById);
      const rightDepth = getNodeDepth(right.id, nodesById);
      if (leftDepth !== rightDepth) {
        return leftDepth - rightDepth;
      }

      return left.id.localeCompare(right.id);
    });

  const coveredNodeIds = new Set<string>();
  const records: ComponentResolutionRecord[] = [];
  const unresolved: UnresolvedStructureRecord[] = [];
  let truncated = input.pageStructure.flatNodes.length > options.maxStructureNodes;

  for (const node of orderedNodes) {
    const childNodes = getChildNodes(node, nodesById);
    const structureSeed = `${input.runId}:${node.id}:${RESOLVER_VERSION}`;

    if (coveredNodeIds.has(node.id)) {
      records.push({
        id: createStableId("component_resolution", hashString(`${structureSeed}:covered`)),
        structureNodeId: node.id,
        structureKind: node.kind,
        structureName: node.name,
        sourceCapturedNodeIds: node.sourceNodeIds,
        status: "NOT_APPLICABLE",
        alternatives: [],
        confidence: 0,
        evidence: [
          createEvidence(
            "STRUCTURE_SIGNATURE",
            0.7,
            "This node is represented by a resolved parent composite."
          )
        ],
        contradictions: [],
        warnings: ["Covered by a parent composite resolution."],
        coverage: {
          coveredStructureNodeIds: [],
          unrepresentedStructureNodeIds: []
        }
      });
      continue;
    }

    if (!ELIGIBLE_KINDS.has(node.kind)) {
      records.push({
        id: createStableId("component_resolution", hashString(`${structureSeed}:na`)),
        structureNodeId: node.id,
        structureKind: node.kind,
        structureName: node.name,
        sourceCapturedNodeIds: node.sourceNodeIds,
        status: "NOT_APPLICABLE",
        alternatives: [],
        confidence: 0,
        evidence: [
          createEvidence(
            "SEMANTIC_KIND",
            0.6,
            "This structure kind is treated as a layout or primitive node in Phase 4."
          )
        ],
        contradictions: [],
        warnings: [],
        coverage: {
          coveredStructureNodeIds: [],
          unrepresentedStructureNodeIds: []
        }
      });
      continue;
    }

    const retrieved = retrieveCandidates({
      node,
      designSystem: input.designSystem,
      options
    });
    if (retrieved.length === options.maxCandidatesPerNode) {
      diagnostics.push(
        createDiagnostic({
          code: "COMPONENT_RESOLUTION_CANDIDATE_LIMIT_REACHED",
          severity: "WARNING",
          stage: "CANDIDATE_RETRIEVAL",
          message: "Candidate retrieval was truncated for one or more structure nodes.",
          safeContext: {
            nodeId: node.id,
            maxCandidatesPerNode: options.maxCandidatesPerNode
          }
        })
      );
    }

    if (retrieved.length === 0) {
      diagnostics.push(
        createDiagnostic({
          code: "COMPONENT_RESOLUTION_NO_CANDIDATE",
          severity: "WARNING",
          stage: "CANDIDATE_RETRIEVAL",
          message: "No semantic candidates were retrieved for a structure node.",
          safeContext: {
            nodeId: node.id,
            kind: node.kind
          }
        })
      );
      const record: ComponentResolutionRecord = {
        id: createStableId("component_resolution", hashString(`${structureSeed}:none`)),
        structureNodeId: node.id,
        structureKind: node.kind,
        structureName: node.name,
        sourceCapturedNodeIds: node.sourceNodeIds,
        status: "UNRESOLVED",
        alternatives: [],
        confidence: 0,
        evidence: [],
        contradictions: [],
        warnings: ["No semantic design-system candidate was retrieved."],
        coverage: {
          coveredStructureNodeIds: [],
          unrepresentedStructureNodeIds: node.childIds
        }
      };
      records.push(record);
      unresolved.push({
        structureNodeId: node.id,
        structureKind: node.kind,
        structureName: node.name,
        reason: "NO_SEMANTIC_CANDIDATE",
        suggestedAction: "Review the design system for a compatible reusable component."
      });
      continue;
    }

    const ranked = retrieved
      .map((retrievedCandidate) => {
        const allComponentsInSet = retrievedCandidate.component.componentSetId
          ? componentsBySetId.get(retrievedCandidate.component.componentSetId) ?? []
          : [];
        return toCandidate({
          node,
          component: retrievedCandidate.component,
          componentSet: retrievedCandidate.componentSet,
          childNodes,
          allComponentsInSet
        });
      })
      .sort((left, right) => {
        if (right.candidate.score !== left.candidate.score) {
          return right.candidate.score - left.candidate.score;
        }
        return left.candidate.discoveryComponentId.localeCompare(
          right.candidate.discoveryComponentId
        );
      });

    const selected = ranked[0];
    if (!selected) {
      continue;
    }
    const alternatives = ranked
      .slice(selected ? 1 : 0, options.maxAlternatives + (selected ? 1 : 0))
      .map((item) => item.candidate);

    let status: ComponentResolutionRecord["status"] = "UNRESOLVED";
    if (selected.candidate.score >= options.automaticResolutionThreshold) {
      status =
        options.requirePublishedForAutomaticResolution &&
        !selected.candidate.crossFileInstanceEligible
          ? "REVIEW_REQUIRED"
          : "RESOLVED";
    } else if (selected.candidate.score >= options.reviewThreshold) {
      status = "REVIEW_REQUIRED";
    }

    const coverage =
      options.enableCompositeResolution && COMPOSITE_KINDS.has(node.kind)
        ? {
            coveredStructureNodeIds: [node.id, ...childNodes.map((child) => child.id)],
            unrepresentedStructureNodeIds: []
          }
        : {
            coveredStructureNodeIds: [node.id],
            unrepresentedStructureNodeIds: childNodes.map((child) => child.id)
          };

    if (options.enableCompositeResolution && COMPOSITE_KINDS.has(node.kind) && status !== "UNRESOLVED") {
      for (const childId of childNodes.map((child) => child.id)) {
        coveredNodeIds.add(childId);
      }
    }

    const record: ComponentResolutionRecord = {
      id: createStableId("component_resolution", hashString(`${structureSeed}:${selected.candidate.discoveryComponentId}`)),
      structureNodeId: node.id,
      structureKind: node.kind,
      structureName: node.name,
      sourceCapturedNodeIds: node.sourceNodeIds,
      status,
      selectedCandidate: selected.candidate,
      alternatives,
      confidence: selected.candidate.score,
      evidence: selected.candidate.evidence.slice(0, options.maxEvidenceItems),
      contradictions: selected.contradictions,
      warnings: selected.warnings,
      coverage
    };

    records.push(record);

    if (status === "UNRESOLVED") {
      diagnostics.push(
        createDiagnostic({
          code: "COMPONENT_RESOLUTION_LOW_CONFIDENCE",
          severity: "WARNING",
          stage: "SCORING",
          message: "A structure node could not be resolved above the configured thresholds.",
          safeContext: {
            nodeId: node.id,
            score: selected.candidate.score
          }
        })
      );
      unresolved.push({
        structureNodeId: node.id,
        structureKind: node.kind,
        structureName: node.name,
        reason: deriveUnresolvedReason(record),
        bestCandidateId: selected.candidate.discoveryComponentId,
        bestScore: selected.candidate.score,
        suggestedAction:
          selected.candidate.publicationStatus === "LOCAL_ONLY"
            ? "Publish or promote the candidate component before using it for cross-file reconstruction."
            : "Review alternative component families or refine the structure semantics."
      });
    } else if (status === "REVIEW_REQUIRED" && selected.contradictions.length > 0) {
      diagnostics.push(
        createDiagnostic({
          code: "COMPONENT_RESOLUTION_CONFLICT",
          severity: "WARNING",
          stage: "SCORING",
          message: "A candidate was retained for review despite contradictory signals.",
          safeContext: {
            nodeId: node.id,
            contradictions: selected.contradictions.length
          }
        })
      );
    }
  }

  if (truncated) {
    diagnostics.push(
      createDiagnostic({
        code: "COMPONENT_RESOLUTION_NODE_LIMIT_REACHED",
        severity: "WARNING",
        stage: "INPUT",
        message: "The resolver truncated structure-node processing to remain within configured bounds.",
        safeContext: {
          maxStructureNodes: options.maxStructureNodes
        }
      })
    );
    diagnostics.push(
      createDiagnostic({
        code: "COMPONENT_RESOLUTION_TRUNCATED",
        severity: "WARNING",
        stage: "NORMALIZATION",
        message: "Component resolution completed with truncation."
      })
    );
  }

  diagnostics.push(
    createDiagnostic({
      code: "COMPONENT_RESOLUTION_COMPLETED",
      severity: truncated || unresolved.length > 0 ? "WARNING" : "INFO",
      stage: "NORMALIZATION",
      message:
        truncated || unresolved.length > 0
          ? "Component instance resolution completed with review or truncation warnings."
          : "Component instance resolution completed."
    })
  );

  return ComponentResolutionArtifactSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId(
      "component_resolution",
      hashString(`${input.runId}:${input.pageStructure.id}:${input.designSystem.id}:${RESOLVER_VERSION}`)
    ),
    version: "1",
    runId: input.runId,
    pageStructureId: input.pageStructure.id,
    pageStructureVersion: input.pageStructure.version,
    designSystemId: input.designSystem.id,
    designSystemDiscoveryVersion: input.designSystem.version,
    resolverVersion: RESOLVER_VERSION,
    options,
    generatedAt: new Date().toISOString(),
    resolutions: records,
    unresolved,
    summary: summarize(records, truncated),
    diagnostics,
    truncated
  });
};
