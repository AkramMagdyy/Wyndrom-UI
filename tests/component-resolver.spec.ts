import { describe, expect, it } from "vitest";

import { resolveComponents } from "../packages/component-resolver/src/index.js";
import {
  CURRENT_SCHEMA_VERSION,
  createStableId,
  type DesignSystemDiscoveryArtifact,
  type PageStructureArtifact,
  type SemanticInterfaceArtifact
} from "@wyndrom/shared-types";

const createStructure = (): PageStructureArtifact => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  version: "1",
  id: createStableId("page_structure", "resolverfixture"),
  runId: createStableId("analysis", "resolverfixture"),
  captureId: createStableId("capture", "resolverfixture"),
  sourceCaptureVersion: CURRENT_SCHEMA_VERSION,
  root: {
    id: createStableId("structure_node", "root"),
    parentId: null,
    sourceNodeIds: [],
    kind: "PAGE",
    name: "Fixture Page",
    confidence: 1,
    evidence: [],
    geometry: { x: 0, y: 0, width: 1440, height: 900 },
    layout: { mode: "VERTICAL" },
    childIds: [
      createStableId("structure_node", "primarybutton"),
      createStableId("structure_node", "fieldgroup"),
      createStableId("structure_node", "textnode")
    ],
    children: []
  },
  flatNodes: [
    {
      id: createStableId("structure_node", "root"),
      parentId: null,
      childIds: [
        createStableId("structure_node", "primarybutton"),
        createStableId("structure_node", "fieldgroup"),
        createStableId("structure_node", "textnode")
      ],
      sourceNodeIds: [],
      kind: "PAGE",
      name: "Fixture Page",
      confidence: 1,
      geometry: { x: 0, y: 0, width: 1440, height: 900 },
      layout: { mode: "VERTICAL" },
      evidence: []
    },
    {
      id: createStableId("structure_node", "primarybutton"),
      parentId: createStableId("structure_node", "root"),
      childIds: [],
      sourceNodeIds: [createStableId("element", "button")],
      kind: "BUTTON",
      name: "Primary Save Button",
      confidence: 0.94,
      geometry: { x: 24, y: 24, width: 160, height: 40 },
      layout: { mode: "HORIZONTAL", gap: 8 },
      evidence: []
    },
    {
      id: createStableId("structure_node", "fieldgroup"),
      parentId: createStableId("structure_node", "root"),
      childIds: [
        createStableId("structure_node", "fieldlabel"),
        createStableId("structure_node", "fieldinput"),
        createStableId("structure_node", "fieldhelper")
      ],
      sourceNodeIds: [createStableId("element", "fieldgroup")],
      kind: "FIELD_GROUP",
      name: "Email Field Group",
      confidence: 0.9,
      geometry: { x: 24, y: 96, width: 320, height: 88 },
      layout: { mode: "VERTICAL", gap: 8 },
      evidence: []
    },
    {
      id: createStableId("structure_node", "fieldlabel"),
      parentId: createStableId("structure_node", "fieldgroup"),
      childIds: [],
      sourceNodeIds: [createStableId("element", "fieldlabel")],
      kind: "LABEL",
      name: "Email address",
      confidence: 0.9,
      geometry: { x: 24, y: 96, width: 120, height: 20 },
      layout: { mode: "NONE" },
      evidence: []
    },
    {
      id: createStableId("structure_node", "fieldinput"),
      parentId: createStableId("structure_node", "fieldgroup"),
      childIds: [],
      sourceNodeIds: [createStableId("element", "fieldinput")],
      kind: "INPUT",
      name: "Email Input",
      confidence: 0.9,
      geometry: { x: 24, y: 124, width: 320, height: 40 },
      layout: { mode: "NONE" },
      evidence: []
    },
    {
      id: createStableId("structure_node", "fieldhelper"),
      parentId: createStableId("structure_node", "fieldgroup"),
      childIds: [],
      sourceNodeIds: [createStableId("element", "fieldhelper")],
      kind: "TEXT",
      name: "We will never share your email.",
      confidence: 0.84,
      geometry: { x: 24, y: 172, width: 240, height: 18 },
      layout: { mode: "NONE" },
      evidence: []
    },
    {
      id: createStableId("structure_node", "textnode"),
      parentId: createStableId("structure_node", "root"),
      childIds: [],
      sourceNodeIds: [createStableId("element", "text")],
      kind: "TEXT",
      name: "Decorative caption",
      confidence: 0.8,
      geometry: { x: 24, y: 220, width: 180, height: 20 },
      layout: { mode: "NONE" },
      evidence: []
    }
  ],
  summary: {
    totalStructureNodes: 7,
    maximumDepth: 2,
    regionCounts: {
      PAGE: 1,
      HEADER: 0,
      FOOTER: 0,
      NAVIGATION: 0,
      SIDEBAR: 0,
      MAIN: 0,
      SECTION: 0,
      CONTAINER: 0,
      FORM: 0,
      FIELD_GROUP: 1,
      LABEL: 1,
      INPUT: 1,
      TEXTAREA: 0,
      SELECT: 0,
      CHECKBOX: 0,
      RADIO: 0,
      BUTTON: 1,
      LINK: 0,
      CARD: 0,
      TABLE: 0,
      TABLE_HEADER: 0,
      TABLE_ROW: 0,
      TABLE_CELL: 0,
      LIST: 0,
      LIST_ITEM: 0,
      REPEATED_GROUP: 0,
      TEXT_GROUP: 0,
      TEXT: 1,
      IMAGE: 0,
      ICON: 0,
      OVERLAY: 0,
      MODAL: 0,
      UNKNOWN: 0
    },
    highConfidenceNodes: 5,
    mediumConfidenceNodes: 2,
    lowConfidenceNodes: 0,
    forms: 0,
    fieldGroups: 1,
    inputs: 1,
    buttons: 1,
    cards: 0,
    tables: 0,
    repeatedGroups: 0,
    collapsedWrappers: 0,
    unknownNodes: 0,
    truncated: false
  },
  diagnostics: [],
  generatedAt: "2026-07-29T09:00:00.000Z",
  truncated: false
});

const createDesignSystem = (): DesignSystemDiscoveryArtifact => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  id: createStableId("design_system", "resolverfixture"),
  version: "1",
  runId: createStableId("analysis", "resolverfixture"),
  generatedAt: "2026-07-29T09:01:00.000Z",
  source: {
    fileKey: "fixture-key",
    fileName: "Fixture Design System",
    normalizedUrl: "https://www.figma.com/design/fixture"
  },
  library: {
    status: "PUBLISHED_READY",
    crossFileInstanceReady: true,
    publishedComponents: 3,
    publishedComponentSets: 1,
    localOnlyComponents: 1,
    explanation: "Fixture library"
  },
  pages: [],
  components: [
    {
      id: createStableId("design_system_component", "buttonprimary"),
      nodeId: "10:1",
      componentKey: "button-primary-key",
      name: "Button / Primary",
      pageName: "Controls",
      componentSetId: createStableId("design_system_component_set", "buttonset"),
      componentSetKey: "button-set-key",
      componentSetName: "Button",
      publicationStatus: "PUBLISHED",
      publicationEvidence: {
        componentKey: "button-primary-key",
        componentSetKey: "button-set-key",
        sourceFileKey: "fixture-key",
        sourceKind: "PUBLISHED_COMPONENT",
        publishedEvidence: {
          componentsEndpoint: true,
          componentSetsEndpoint: true,
          componentDetailEndpoint: true
        },
        usableComponentKey: true,
        remoteMetadata: true,
        publicationStatus: "PUBLISHED",
        diagnostics: []
      },
      variantProperties: {
        Type: "Primary",
        State: "Default",
        Size: "Medium"
      },
      propertyDefinitions: [
        {
          name: "Label",
          type: "TEXT",
          options: [],
          preferredValues: []
        },
        {
          name: "Show leading icon",
          type: "BOOLEAN",
          options: [],
          preferredValues: []
        }
      ],
      geometry: { width: 160, height: 40 },
      layout: { mode: "HORIZONTAL", itemSpacing: 8 },
      textSlots: [
        {
          nodeId: "10:2",
          name: "Label",
          propertyReference: "Label"
        }
      ],
      nestedInstances: [],
      styleReferences: [],
      variableReferences: [],
      warnings: [],
      searchableText: "button primary save action"
    },
    {
      id: createStableId("design_system_component", "buttonsecondary"),
      nodeId: "10:3",
      componentKey: "button-secondary-key",
      name: "Button / Secondary",
      pageName: "Controls",
      componentSetId: createStableId("design_system_component_set", "buttonset"),
      componentSetKey: "button-set-key",
      componentSetName: "Button",
      publicationStatus: "PUBLISHED",
      variantProperties: {
        Type: "Secondary",
        State: "Default",
        Size: "Medium"
      },
      propertyDefinitions: [],
      geometry: { width: 160, height: 40 },
      layout: { mode: "HORIZONTAL", itemSpacing: 8 },
      textSlots: [],
      nestedInstances: [],
      styleReferences: [],
      variableReferences: [],
      warnings: [],
      searchableText: "button secondary action"
    },
    {
      id: createStableId("design_system_component", "formfield"),
      nodeId: "20:1",
      componentKey: "form-field-key",
      name: "Form Field",
      pageName: "Forms",
      componentSetName: "Form Field",
      publicationStatus: "PUBLISHED",
      variantProperties: {
        Type: "Text"
      },
      propertyDefinitions: [
        {
          name: "Label",
          type: "TEXT",
          options: [],
          preferredValues: []
        },
        {
          name: "Helper text",
          type: "TEXT",
          options: [],
          preferredValues: []
        }
      ],
      geometry: { width: 320, height: 88 },
      layout: { mode: "VERTICAL", itemSpacing: 8 },
      textSlots: [
        {
          nodeId: "20:2",
          name: "Label",
          propertyReference: "Label"
        },
        {
          nodeId: "20:3",
          name: "Helper text",
          propertyReference: "Helper text"
        }
      ],
      nestedInstances: [
        {
          nodeId: "20:4",
          name: "Input control"
        }
      ],
      styleReferences: [],
      variableReferences: [],
      warnings: [],
      searchableText: "form field input label helper text"
    },
    {
      id: createStableId("design_system_component", "captionlocal"),
      nodeId: "30:1",
      name: "Caption",
      pageName: "Typography",
      publicationStatus: "LOCAL_ONLY",
      variantProperties: {},
      propertyDefinitions: [],
      textSlots: [],
      nestedInstances: [],
      styleReferences: [],
      variableReferences: [],
      warnings: [],
      searchableText: "caption text helper"
    }
  ],
  componentSets: [
    {
      id: createStableId("design_system_component_set", "buttonset"),
      nodeId: "10:0",
      componentSetKey: "button-set-key",
      name: "Button",
      publicationStatus: "PUBLISHED",
      variantAxes: [
        {
          name: "Type",
          options: ["Primary", "Secondary"],
          originalOptions: ["Primary", "Secondary"]
        },
        {
          name: "State",
          options: ["Default"],
          originalOptions: ["Default"]
        }
      ],
      propertyDefinitions: [],
      componentIds: [
        createStableId("design_system_component", "buttonprimary"),
        createStableId("design_system_component", "buttonsecondary")
      ],
      componentKeys: ["button-primary-key", "button-secondary-key"],
      warnings: []
    }
  ],
  variables: [],
  variableCollections: [],
  styles: [],
  summary: {
    pages: 1,
    totalComponents: 4,
    publishedComponents: 3,
    localOnlyComponents: 1,
    totalComponentSets: 1,
    publishedComponentSets: 1,
    totalVariantAxes: 2,
    totalVariantOptions: 3,
    totalComponentProperties: 4,
    totalVariables: 0,
    totalVariableCollections: 0,
    totalStyles: 0,
    componentsWithTextSlots: 2,
    componentsWithNestedInstances: 1,
    duplicateKeysRemoved: 0,
    malformedVariants: 0,
    truncated: false
  },
  diagnostics: [],
  sourceCatalogId: createStableId("catalog", "resolverfixture")
});

const createSemanticInterface = (): SemanticInterfaceArtifact => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  id: createStableId("semantic_interface", "resolverfixture"),
  version: "1",
  runId: createStableId("analysis", "resolverfixture"),
  createdAt: "2026-07-29T09:00:00.000Z",
  source: {
    captureArtifactId: createStableId("capture", "resolverfixture"),
    pageStructureArtifactId: createStableId("page_structure", "resolverfixture"),
    classificationArtifactId: createStableId("classification_result", "resolverfixture")
  },
  compatibilityMode: false,
  rootSemanticElementId: createStableId("semantic_element", "root"),
  elements: [
    {
      semanticElementId: createStableId("semantic_element", "root"),
      runId: createStableId("analysis", "resolverfixture"),
      role: "PAGE",
      primarySourceNodeId: createStableId("structure_node", "root"),
      sourceNodeIds: [],
      childSemanticElementIds: [
        createStableId("semantic_element", "button"),
        createStableId("semantic_element", "fieldgroup"),
        createStableId("semantic_element", "text")
      ],
      interaction: { interactive: false },
      evidence: [],
      confidence: 1,
      generationPolicy: "GENERATE_FRAME",
      reviewPolicy: "NO_REVIEW"
    },
    {
      semanticElementId: createStableId("semantic_element", "button"),
      runId: createStableId("analysis", "resolverfixture"),
      role: "BUTTON",
      primarySourceNodeId: createStableId("structure_node", "primarybutton"),
      sourceNodeIds: [createStableId("element", "button")],
      label: "Save",
      childSemanticElementIds: [],
      interaction: { interactive: true, actionType: "submit" },
      evidence: [],
      confidence: 0.94,
      generationPolicy: "MATCH_COMPONENT",
      reviewPolicy: "REVIEW_IF_UNCERTAIN"
    },
    {
      semanticElementId: createStableId("semantic_element", "fieldgroup"),
      runId: createStableId("analysis", "resolverfixture"),
      role: "FORM_GROUP",
      primarySourceNodeId: createStableId("structure_node", "fieldgroup"),
      sourceNodeIds: [createStableId("element", "fieldgroup")],
      label: "Email address",
      childSemanticElementIds: [
        createStableId("semantic_element", "fieldlabel"),
        createStableId("semantic_element", "fieldinput"),
        createStableId("semantic_element", "fieldhelper")
      ],
      interaction: { interactive: true, actionType: "input" },
      evidence: [],
      confidence: 0.9,
      generationPolicy: "MATCH_COMPONENT",
      reviewPolicy: "REVIEW_IF_UNCERTAIN"
    },
    {
      semanticElementId: createStableId("semantic_element", "fieldlabel"),
      runId: createStableId("analysis", "resolverfixture"),
      role: "TEXT",
      primarySourceNodeId: createStableId("structure_node", "fieldlabel"),
      sourceNodeIds: [createStableId("element", "fieldlabel")],
      textSummary: "Email address",
      childSemanticElementIds: [],
      interaction: { interactive: false },
      evidence: [],
      confidence: 0.9,
      generationPolicy: "COVERED_BY_PARENT",
      reviewPolicy: "NO_REVIEW"
    },
    {
      semanticElementId: createStableId("semantic_element", "fieldinput"),
      runId: createStableId("analysis", "resolverfixture"),
      role: "TEXT_FIELD",
      primarySourceNodeId: createStableId("structure_node", "fieldinput"),
      sourceNodeIds: [createStableId("element", "fieldinput")],
      label: "Email",
      childSemanticElementIds: [],
      interaction: { interactive: true, actionType: "input" },
      evidence: [],
      confidence: 0.9,
      generationPolicy: "MATCH_COMPONENT",
      reviewPolicy: "REVIEW_IF_UNCERTAIN"
    },
    {
      semanticElementId: createStableId("semantic_element", "fieldhelper"),
      runId: createStableId("analysis", "resolverfixture"),
      role: "TEXT",
      primarySourceNodeId: createStableId("structure_node", "fieldhelper"),
      sourceNodeIds: [createStableId("element", "fieldhelper")],
      textSummary: "We will never share your email.",
      childSemanticElementIds: [],
      interaction: { interactive: false },
      evidence: [],
      confidence: 0.84,
      generationPolicy: "COVERED_BY_PARENT",
      reviewPolicy: "NO_REVIEW"
    },
    {
      semanticElementId: createStableId("semantic_element", "text"),
      runId: createStableId("analysis", "resolverfixture"),
      role: "TEXT",
      primarySourceNodeId: createStableId("structure_node", "textnode"),
      sourceNodeIds: [createStableId("element", "text")],
      textSummary: "Decorative caption",
      childSemanticElementIds: [],
      interaction: { interactive: false },
      evidence: [],
      confidence: 0.8,
      generationPolicy: "IGNORE_NON_VISUAL",
      reviewPolicy: "NO_REVIEW"
    }
  ],
  repeatedPatterns: [],
  coverage: [
    {
      parentSemanticElementId: createStableId("semantic_element", "fieldgroup"),
      coveredSourceNodeIds: [
        createStableId("structure_node", "fieldlabel"),
        createStableId("structure_node", "fieldhelper")
      ],
      coveredSemanticElementIds: [
        createStableId("semantic_element", "fieldlabel"),
        createStableId("semantic_element", "fieldhelper")
      ],
      coverageType: "TEXT_PROPERTY"
    }
  ],
  metrics: {
    rawCapturedNodes: 7,
    classifiedNodes: 6,
    semanticElements: 7,
    suppressedRawNodes: 0,
    coveredChildNodes: 2,
    repeatedPatterns: 0,
    meaningfulInteractiveElements: 3,
    structuralElements: 3,
    ignoredNonVisualNodes: 1
  },
  diagnostics: []
});

describe("component instance resolver", () => {
  it("builds a deterministic artifact with resolved, covered, and not-applicable records", () => {
    const structure = createStructure();
    const designSystem = createDesignSystem();
    const first = resolveComponents({
      runId: structure.runId,
      pageStructure: structure,
      semanticInterface: createSemanticInterface(),
      designSystem
    });
    const second = resolveComponents({
      runId: structure.runId,
      pageStructure: structure,
      semanticInterface: createSemanticInterface(),
      designSystem
    });

    expect(first.id).toBe(second.id);
    expect(first.summary.eligibleStructureNodes).toBeGreaterThan(0);
    expect(first.summary.resolved).toBeGreaterThan(0);
    expect(
      first.resolutions.some((record) => record.status === "NOT_APPLICABLE")
    ).toBe(true);
    expect(
      first.resolutions.some(
        (record) =>
          record.structureKind === "FIELD_GROUP" &&
          record.coverage.coveredStructureNodeIds.length > 1
      )
    ).toBe(true);
  });

  it("preserves published-key eligibility, text assignments, and local-only ineligibility", () => {
    const result = resolveComponents({
      runId: createStructure().runId,
      pageStructure: createStructure(),
      semanticInterface: createSemanticInterface(),
      designSystem: createDesignSystem()
    });
    const button = result.resolutions.find(
      (record) => record.structureKind === "BUTTON"
    );
    const fieldGroup = result.resolutions.find(
      (record) => record.structureKind === "FIELD_GROUP"
    );
    const textNode = result.resolutions.find(
      (record) => record.structureKind === "TEXT"
    );

    expect(button?.selectedCandidate?.crossFileInstanceEligible).toBe(true);
    expect(button?.selectedCandidate?.publicationEvidence?.publicationStatus).toBe(
      "PUBLISHED"
    );
    expect(button?.selectedCandidate?.publicationEvidence?.usableComponentKey).toBe(
      true
    );
    expect(button?.selectedCandidate?.variantProperties.Type).toBe("Primary");
    expect(
      fieldGroup?.selectedCandidate?.textAssignments.some((assignment) =>
        assignment.text.toLowerCase().includes("email")
      )
    ).toBe(true);
    expect(textNode?.status).toBe("NOT_APPLICABLE");
  });

  it("bounds alternatives and keeps diagnostics safe", () => {
    const result = resolveComponents({
      runId: createStructure().runId,
      pageStructure: createStructure(),
      semanticInterface: createSemanticInterface(),
      designSystem: createDesignSystem(),
      options: {
        maxAlternatives: 2
      }
    });
    const serialized = JSON.stringify(result);

    expect(
      result.resolutions.every((record) => record.alternatives.length <= 2)
    ).toBe(true);
    expect(
      result.diagnostics.some(
        (diagnostic) => diagnostic.code === "COMPONENT_RESOLUTION_COMPLETED"
      )
    ).toBe(true);
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
    expect(serialized).not.toContain("token");
  });
});
