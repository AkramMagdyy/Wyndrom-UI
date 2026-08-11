import { createHash } from "node:crypto";

import {
  CURRENT_SCHEMA_VERSION,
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
  type PageStructureKind,
  type PageStructureNodeRecord,
  type ResolvedComponentCandidate,
  type SemanticCoverageRecord,
  type SemanticInterfaceArtifact,
  type SemanticInterfaceElement,
  type UnresolvedStructureRecord
} from "@wyndrom/shared-types";

import {
  retrieveCandidates,
  type RetrievedCandidate
} from "./candidate-retrieval.js";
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
  semanticInterface: SemanticInterfaceArtifact;
  designSystem: DesignSystemDiscoveryArtifact;
  options?: Partial<ComponentResolverOptions>;
}

const RESOLVER_VERSION = "2.0.0";

const MATCHABLE_ROLES = new Set([
  "SEARCH_FIELD",
  "TEXT_FIELD",
  "TEXTAREA",
  "SELECT",
  "CHECKBOX",
  "RADIO",
  "SWITCH",
  "BUTTON",
  "ICON_BUTTON",
  "LINK",
  "TABS",
  "TAB",
  "PAGINATION",
  "DROPDOWN",
  "MENU",
  "MENU_ITEM",
  "AVATAR",
  "BADGE",
  "CHIP",
  "FORM",
  "FORM_GROUP",
  "NAVIGATION",
  "NAVIGATION_ITEM",
  "SIDEBAR",
  "CARD",
  "DATA_TABLE"
]);

const round = (value: number): number => Number(value.toFixed(4));

const hashString = (value: string): string =>
  createHash("sha256").update(value).digest("hex").slice(0, 16);

const roleToKind = (role: string): PageStructureKind => {
  switch (role) {
    case "HEADER":
      return "HEADER";
    case "SIDEBAR":
      return "SIDEBAR";
    case "NAVIGATION":
      return "NAVIGATION";
    case "NAVIGATION_ITEM":
    case "MENU_ITEM":
    case "TAB":
      return "LIST_ITEM";
    case "FORM":
      return "FORM";
    case "FORM_GROUP":
      return "FIELD_GROUP";
    case "SEARCH_FIELD":
    case "TEXT_FIELD":
      return "INPUT";
    case "TEXTAREA":
      return "TEXTAREA";
    case "SELECT":
    case "DROPDOWN":
      return "SELECT";
    case "CHECKBOX":
      return "CHECKBOX";
    case "RADIO":
      return "RADIO";
    case "BUTTON":
    case "ICON_BUTTON":
      return "BUTTON";
    case "LINK":
      return "LINK";
    case "CARD":
      return "CARD";
    case "DATA_TABLE":
      return "TABLE";
    case "PAGINATION":
      return "REPEATED_GROUP";
    case "MODAL":
    case "DRAWER":
      return "MODAL";
    case "IMAGE":
      return "IMAGE";
    case "ICON":
      return "ICON";
    case "HEADING":
    case "TEXT":
      return "TEXT";
    case "SECTION":
      return "SECTION";
    default:
      return "UNKNOWN";
  }
};

const toPseudoNode = (
  element: SemanticInterfaceElement,
  pageStructureNode: PageStructureNodeRecord | undefined
): PageStructureNodeRecord => ({
  id: element.primarySourceNodeId,
  parentId: pageStructureNode?.parentId ?? null,
  childIds: pageStructureNode?.childIds ?? [],
  sourceNodeIds: element.sourceNodeIds,
  kind: pageStructureNode?.kind ?? roleToKind(element.role),
  name: element.label ?? element.textSummary ?? element.role,
  confidence: element.confidence,
  geometry:
    element.geometry ??
    pageStructureNode?.geometry ?? {
      x: 0,
      y: 0,
      width: 0,
      height: 0
    },
  layout:
    pageStructureNode?.layout ?? {
      mode: "FREE",
      sizing: {
        width: "FIXED",
        height: "FIXED"
      }
    },
  evidence: pageStructureNode?.evidence ?? []
});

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
      ...(variant.component.publicationEvidence
        ? { publicationEvidence: variant.component.publicationEvidence }
        : {}),
      variantProperties: variant.component.variantProperties,
      availableVariantAxes: input.componentSet?.variantAxes ?? [],
      componentProperties: propertyResolution.componentProperties,
      textAssignments,
      instanceSwapAssignments: propertyResolution.instanceSwapAssignments,
      score: scoring.breakdown.final,
      scoreBreakdown: scoring.breakdown,
      evidence: [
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
        )
      ],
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

const createStructuralFallbackRecord = (input: {
  element: SemanticInterfaceElement;
  structureNode: PageStructureNodeRecord | undefined;
  reason: string;
}): ComponentResolutionRecord => ({
  id: createStableId(
    "component_resolution",
    hashString(`${input.element.semanticElementId}:${input.reason}`)
  ),
  structureNodeId: input.structureNode?.id ?? input.element.primarySourceNodeId,
  structureKind: input.structureNode?.kind ?? roleToKind(input.element.role),
  structureName:
    input.structureNode?.name ?? input.element.label ?? input.element.role,
  sourceCapturedNodeIds: input.element.sourceNodeIds,
  semanticElementId: input.element.semanticElementId,
  semanticRole: input.element.role,
  ...(input.element.repeatedPatternId
    ? { repeatedPatternId: input.element.repeatedPatternId }
    : {}),
  ...(input.element.parentSemanticElementId
    ? { parentSemanticElementId: input.element.parentSemanticElementId }
    : {}),
  ...(input.element.label ? { semanticLabel: input.element.label } : {}),
  generationPolicy: input.element.generationPolicy,
  reviewPolicy: input.element.reviewPolicy,
  status: "NOT_APPLICABLE",
  alternatives: [],
  confidence: input.element.confidence,
  evidence: [
    createEvidence(
      "STRUCTURE_SIGNATURE",
      0.82,
      input.reason
    )
  ],
  contradictions: [],
  warnings: [],
  coverage: {
    coveredStructureNodeIds: [input.structureNode?.id ?? input.element.primarySourceNodeId],
    unrepresentedStructureNodeIds: []
  }
});

const summarize = (
  records: ComponentResolutionRecord[],
  truncated: boolean
): ComponentResolutionArtifact["summary"] => {
  const eligible = records.filter((record) => record.status !== "NOT_APPLICABLE");
  const selectedCandidates = eligible
    .map((record) => record.selectedCandidate)
    .filter((candidate): candidate is NonNullable<ComponentResolutionRecord["selectedCandidate"]> =>
      Boolean(candidate)
    );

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
    componentFamiliesUsed: new Set(
      selectedCandidates.map((candidate) => normalizeName(candidate.componentName))
    ).size,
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
        candidate.componentProperties.filter((property) => property.propertyType === "BOOLEAN")
          .length,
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
    averageConfidence:
      eligible.length > 0
        ? round(
            eligible.reduce((total, record) => total + record.confidence, 0) /
              eligible.length
          )
        : 0,
    highConfidence: eligible.filter((record) => record.confidence >= 0.85).length,
    mediumConfidence: eligible.filter(
      (record) => record.confidence >= 0.65 && record.confidence < 0.85
    ).length,
    lowConfidence: eligible.filter((record) => record.confidence < 0.65).length,
    truncated
  };
};

export const resolveComponents = (
  input: ResolveComponentsInput
): ComponentResolutionArtifact => {
  const options = ComponentResolverOptionsSchema.parse(input.options ?? {});
  const diagnostics: ComponentResolutionDiagnostic[] = [
    createDiagnostic({
      code: "SEMANTIC_COMPONENT_RESOLUTION_STARTED",
      severity: "INFO",
      stage: "INPUT",
      message: "Semantic component resolution started.",
      safeContext: {
        semanticElements: input.semanticInterface.elements.length,
        designSystemComponents: input.designSystem.components.length
      }
    })
  ];
  const structuresById = new Map(
    input.pageStructure.flatNodes.map((node) => [node.id, node] as const)
  );
  const semanticCoverageByParent = new Map<string, SemanticCoverageRecord[]>();
  for (const coverage of input.semanticInterface.coverage) {
    const existing = semanticCoverageByParent.get(coverage.parentSemanticElementId) ?? [];
    existing.push(coverage);
    semanticCoverageByParent.set(coverage.parentSemanticElementId, existing);
  }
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

  const records: ComponentResolutionRecord[] = [];
  const unresolved: UnresolvedStructureRecord[] = [];
  const repeatedPatternCandidateCache = new Map<string, RetrievedCandidate[]>();
  const orderedElements = input.semanticInterface.elements
    .filter((element) => element.semanticElementId !== input.semanticInterface.rootSemanticElementId)
    .slice(0, options.maxStructureNodes);
  const truncated = input.semanticInterface.elements.length > options.maxStructureNodes;

  for (const element of orderedElements) {
    const structureNode = structuresById.get(element.primarySourceNodeId);

    if (!MATCHABLE_ROLES.has(element.role) || element.generationPolicy !== "MATCH_COMPONENT") {
      records.push(
        createStructuralFallbackRecord({
          element,
          structureNode,
          reason: "Semantic element uses a structural, text, or primitive fallback."
        })
      );
      continue;
    }

    const node = toPseudoNode(element, structureNode);
    const childNodes = element.childSemanticElementIds
      .map((childId) =>
        input.semanticInterface.elements.find((item) => item.semanticElementId === childId)
      )
      .filter((child): child is SemanticInterfaceElement => Boolean(child))
      .map((child) => toPseudoNode(child, structuresById.get(child.primarySourceNodeId)));
    const repeatedPatternCacheKey = element.repeatedPatternId
      ? `${element.repeatedPatternId}:${element.role}`
      : null;
    const retrieved =
      (repeatedPatternCacheKey
        ? repeatedPatternCandidateCache.get(repeatedPatternCacheKey)
        : undefined) ??
      retrieveCandidates({
        node,
        designSystem: input.designSystem,
        options
      });

    if (repeatedPatternCacheKey && !repeatedPatternCandidateCache.has(repeatedPatternCacheKey)) {
      repeatedPatternCandidateCache.set(repeatedPatternCacheKey, retrieved);
    }

    if (retrieved.length === 0) {
      if (element.reviewPolicy === "NO_REVIEW") {
        records.push(
          createStructuralFallbackRecord({
            element,
            structureNode,
            reason: "No eligible design-system candidate was required for this semantic fallback."
          })
        );
        continue;
      }

      const unresolvedRecord: ComponentResolutionRecord = {
        id: createStableId(
          "component_resolution",
          hashString(`${element.semanticElementId}:none`)
        ),
        structureNodeId: node.id,
        structureKind: node.kind,
        structureName: node.name,
        sourceCapturedNodeIds: element.sourceNodeIds,
        semanticElementId: element.semanticElementId,
        semanticRole: element.role,
        ...(element.repeatedPatternId ? { repeatedPatternId: element.repeatedPatternId } : {}),
        ...(element.parentSemanticElementId
          ? { parentSemanticElementId: element.parentSemanticElementId }
          : {}),
        ...(element.label ? { semanticLabel: element.label } : {}),
        generationPolicy: element.generationPolicy,
        reviewPolicy: element.reviewPolicy,
        status: "UNRESOLVED",
        alternatives: [],
        confidence: 0,
        evidence: [],
        contradictions: [],
        warnings: ["No semantic design-system candidate was retrieved."],
        coverage: {
          coveredStructureNodeIds: [node.id],
          unrepresentedStructureNodeIds: childNodes.map((child) => child.id)
        }
      };
      records.push(unresolvedRecord);
      unresolved.push({
        structureNodeId: node.id,
        structureKind: node.kind,
        structureName: node.name,
        semanticElementId: element.semanticElementId,
        semanticRole: element.role,
        ...(element.repeatedPatternId ? { repeatedPatternId: element.repeatedPatternId } : {}),
        reason: "NO_SEMANTIC_CANDIDATE",
        suggestedAction: "Review the design system for a compatible reusable component."
      });
      diagnostics.push(
        createDiagnostic({
          code: "SEMANTIC_COMPONENT_MATCH_NO_CANDIDATE",
          severity: "WARNING",
          stage: "CANDIDATE_RETRIEVAL",
          message: "No semantic candidates were retrieved for a semantic element.",
          safeContext: {
            semanticElementId: element.semanticElementId,
            semanticRole: element.role
          }
        })
      );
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

    const coverage = semanticCoverageByParent
      .get(element.semanticElementId)
      ?.reduce(
        (accumulator, item) => {
          accumulator.coveredStructureNodeIds.push(...item.coveredSourceNodeIds);
          return accumulator;
        },
        {
          coveredStructureNodeIds: [node.id],
          unrepresentedStructureNodeIds: [] as string[]
        }
      ) ?? {
      coveredStructureNodeIds: [node.id],
      unrepresentedStructureNodeIds: []
    };

    const alternatives = ranked
      .slice(1, options.maxAlternatives + 1)
      .map((item) => item.candidate);

    let status: ComponentResolutionRecord["status"] = "UNRESOLVED";
    if (selected.candidate.score >= options.automaticResolutionThreshold) {
      status =
        options.requirePublishedForAutomaticResolution &&
        !selected.candidate.crossFileInstanceEligible
          ? "REVIEW_REQUIRED"
          : "RESOLVED";
    } else if (
      selected.candidate.score >= options.reviewThreshold ||
      element.reviewPolicy === "REVIEW_IF_UNCERTAIN"
    ) {
      status = "REVIEW_REQUIRED";
    }

    const record: ComponentResolutionRecord = {
      id: createStableId(
        "component_resolution",
        hashString(`${element.semanticElementId}:${selected.candidate.discoveryComponentId}`)
      ),
      structureNodeId: node.id,
      structureKind: node.kind,
      structureName: node.name,
      sourceCapturedNodeIds: element.sourceNodeIds,
      semanticElementId: element.semanticElementId,
      semanticRole: element.role,
      ...(element.repeatedPatternId ? { repeatedPatternId: element.repeatedPatternId } : {}),
      ...(element.parentSemanticElementId
        ? { parentSemanticElementId: element.parentSemanticElementId }
        : {}),
      ...(element.label ? { semanticLabel: element.label } : {}),
      generationPolicy: element.generationPolicy,
      reviewPolicy: element.reviewPolicy,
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
      unresolved.push({
        structureNodeId: node.id,
        structureKind: node.kind,
        structureName: node.name,
        semanticElementId: element.semanticElementId,
        semanticRole: element.role,
        ...(element.repeatedPatternId ? { repeatedPatternId: element.repeatedPatternId } : {}),
        reason: selected.candidate.publicationStatus === "LOCAL_ONLY"
          ? "NO_PUBLISHED_COMPONENT"
          : selected.contradictions.length > 0
            ? "CONFLICTING_CANDIDATES"
            : "LOW_CONFIDENCE",
        bestCandidateId: selected.candidate.discoveryComponentId,
        bestScore: selected.candidate.score,
        suggestedAction:
          selected.candidate.publicationStatus === "LOCAL_ONLY"
            ? "Publish or promote the candidate component before using it for cross-file reconstruction."
            : "Review alternative component families or refine the semantic grouping."
      });
    }
  }

  diagnostics.push(
    createDiagnostic({
      code: "COMPONENT_RESOLUTION_COMPLETED",
      severity: "INFO",
      stage: "NORMALIZATION",
      message: "Semantic component resolution completed.",
      safeContext: {
        resolved: records.filter((record) => record.status === "RESOLVED").length,
        reviewRequired: records.filter((record) => record.status === "REVIEW_REQUIRED").length,
        unresolved: records.filter((record) => record.status === "UNRESOLVED").length
      }
    })
  );

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId(
      "component_resolution",
      input.runId.replace("analysis_", "")
    ),
    version: "1",
    runId: input.runId,
    pageStructureId: input.pageStructure.id,
    pageStructureVersion: input.pageStructure.version,
    semanticInterfaceId: input.semanticInterface.id,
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
  };
};
