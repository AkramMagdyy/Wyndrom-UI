import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ProductionPageCaptureSchema, createFoundationFixtureBundle, createStableId } from "@wyndrom/shared-types";

import AnalysisWorkspace from "../apps/web/src/app/analysis/analysis-workspace";
import type { DashboardSnapshot } from "../apps/web/src/lib/analysis-dashboard";
import { buildPageStructure } from "../packages/page-structure/src/builder";

vi.mock("server-only", () => ({}));

const createElementId = (suffix: string): string =>
  createStableId("element", suffix.replace(/[^a-zA-Z0-9]/g, ""));

const createBounds = (x: number, y: number, width: number, height: number) => ({
  x,
  y,
  width,
  height,
  top: y,
  right: x + width,
  bottom: y + height,
  left: x,
  viewportRelativeBounds: { x, y, width, height },
  documentRelativeBounds: { x, y, width, height },
  scrollOffset: { x: 0, y: 0 },
  transformMatrix: [],
  zIndex: "0",
  positionType: "static" as const
});

const createElement = (input: {
  idSuffix: string;
  selector: string;
  tagName: string;
  x: number;
  y: number;
  width: number;
  height: number;
  childIds?: string[];
  orderedChildIds?: string[];
  parentElementId?: string;
  textContent?: string;
  role?: string;
  inputType?: string;
  attributes?: Record<string, string>;
  computedStyles?: Record<string, string>;
  visible?: boolean;
  interaction?: Record<string, unknown>;
  accessibility?: Record<string, unknown>;
}): ReturnType<typeof ProductionPageCaptureSchema.parse>["elements"][number] => {
  const id = createElementId(input.idSuffix);
  const childIds = input.childIds ?? [];

  return {
    id,
    selector: input.selector,
    tagName: input.tagName,
    ...(input.role ? { role: input.role } : {}),
    ...(input.inputType ? { inputType: input.inputType } : {}),
    ...(input.textContent ? { textContent: input.textContent } : {}),
    nodeType: "element",
    visible: input.visible ?? true,
    visibilityState: (input.visible ?? true) ? "VISIBLE" : "HIDDEN",
    bounds: createBounds(input.x, input.y, input.width, input.height),
    attributes: input.attributes ?? {},
    computedStyles: {
      display: "block",
      position: "static",
      ...(input.computedStyles ?? {})
    },
    childElementIds: childIds,
    orderedChildIds: input.orderedChildIds ?? childIds,
    ...(input.parentElementId ? { parentElementId: input.parentElementId } : {}),
    classList: [],
    ariaAttributes: {},
    dataAttributes: {},
    cssVariables: [],
    pseudoElements: [],
    interaction:
      (input.interaction as ReturnType<typeof ProductionPageCaptureSchema.parse>["elements"][number]["interaction"]) ??
      {
        clickable: input.tagName === "button" || input.tagName === "a",
        focusable: input.tagName === "button" || input.tagName === "a" || input.tagName === "input",
        keyboardReachable:
          input.tagName === "button" || input.tagName === "a" || input.tagName === "input",
        formControl: input.tagName === "input" || input.tagName === "select" || input.tagName === "textarea",
        link: input.tagName === "a",
        expandable: false,
        selectable: false,
        draggable: false,
        scrollable: false,
        disabled: false,
        readOnly: false,
        hoverStyleDetected: false,
        eventListenerHints: []
      },
    accessibility:
      (input.accessibility as ReturnType<typeof ProductionPageCaptureSchema.parse>["elements"][number]["accessibility"]) ??
      {
        disabled: false,
        selected: false,
        expanded: false,
        checked: false,
        required: false,
        readOnly: false,
        ...(input.role ? { nativeRole: input.role } : {}),
        ...(input.textContent ? { accessibleName: input.textContent } : {})
      },
    assetReferenceIds: [],
    framePath: [],
    sourcePath: ["html", "body", input.selector],
    warnings: []
  };
};

const createCapture = (input: {
  idSuffix: string;
  pageUrl: string;
  rootElementIds: string[];
  elements: ReturnType<typeof ProductionPageCaptureSchema.parse>["elements"];
  viewport?: { width: number; height: number };
  title?: string;
}) => {
  const fixtureBundle = createFoundationFixtureBundle();

  return ProductionPageCaptureSchema.parse({
    ...fixtureBundle.capture,
    id: createStableId("capture", input.idSuffix.replace(/[^a-zA-Z0-9]/g, "")),
    requestId: createStableId(
      "capture_request",
      input.idSuffix.replace(/[^a-zA-Z0-9]/g, "")
    ),
    pageUrl: input.pageUrl,
    finalUrl: input.pageUrl,
    rootElementIds: input.rootElementIds,
    elements: input.elements,
    viewport: {
      width: input.viewport?.width ?? 1440,
      height: input.viewport?.height ?? 900,
      deviceScaleFactor: 1
    },
    pageMetadata: {
      ...fixtureBundle.capture.pageMetadata,
      title: input.title ?? "Fixture page structure",
      documentHeight: Math.max(
        ...input.elements.map((element) => element.bounds.bottom),
        input.viewport?.height ?? 900
      )
    },
    warnings: [],
    failures: [],
    truncated: false,
    captureEngineVersion: "fixture"
  });
};

const renderWorkspace = async (props: React.ComponentProps<typeof AnalysisWorkspace>) =>
  renderToStaticMarkup(React.createElement(AnalysisWorkspace, props));

const toPageStructureSnapshot = (
  node: ReturnType<typeof buildPageStructure>["root"]
): NonNullable<DashboardSnapshot["pageStructure"]>["root"] => ({
  id: node.id,
  parentId: node.parentId,
  sourceNodeIds: node.sourceNodeIds,
  kind: node.kind,
  name: node.name,
  confidence: node.confidence,
  confidenceLabel:
    node.confidence >= 0.85 ? "High" : node.confidence >= 0.6 ? "Medium" : "Low",
  geometry: node.geometry,
  layout: {
    mode: node.layout.mode,
    ...(typeof node.layout.gap === "number" ? { gap: node.layout.gap } : {}),
    ...(node.layout.padding
      ? {
          padding: `${node.layout.padding.top}/${node.layout.padding.right}/${node.layout.padding.bottom}/${node.layout.padding.left}`
        }
      : {}),
    ...(node.layout.sizing
      ? {
          sizing: `${node.layout.sizing.width}/${node.layout.sizing.height}`
        }
      : {}),
    ...(typeof node.layout.columns === "number" ? { columns: node.layout.columns } : {})
  },
  evidence: node.evidence.map((item) => ({
    signal: item.signal,
    weight: item.weight,
    description: item.description
  })),
  childIds: node.childIds,
  children: node.children.map((child) => toPageStructureSnapshot(child))
});

const createWorkspaceSnapshot = (): DashboardSnapshot => {
  const fixtureBundle = createFoundationFixtureBundle();
  const structure = buildPageStructure({
    runId: "analysis_fixture",
    capture: fixtureBundle.capture
  });
  const viewport = fixtureBundle.capture.viewport ?? {
    width: 1440,
    height: 900
  };

  return {
    runId: "analysis_fixture",
    status: "REVIEW_REQUIRED",
    projectId: "project_fixture",
    productId: "product_fixture",
    productionUrl: fixtureBundle.capture.pageUrl,
    captureOverview: {
      requestedUrl: fixtureBundle.capture.pageUrl,
      finalUrl: fixtureBundle.capture.finalUrl,
      pageTitle: fixtureBundle.capture.pageMetadata?.title,
      viewport: {
        width: viewport.width,
        height: viewport.height
      },
      totalNodes: fixtureBundle.capture.elements.length,
      visibleNodes: fixtureBundle.capture.elements.filter((element) => element.visible).length,
      interactiveElements: fixtureBundle.capture.elements.filter(
        (element) => element.interaction?.clickable || element.interaction?.link
      ).length,
      formControls: fixtureBundle.capture.elements.filter(
        (element) => element.interaction?.formControl
      ).length,
      screenshot: {
        available: false,
        message: "Not generated for unit tests."
      },
      captureDurationMs: 24,
      truncated: false,
      diagnostics: []
    },
    pageStructure: {
      root: toPageStructureSnapshot(structure.root),
      totalNodes: structure.flatNodes.length,
      maximumDepth: structure.summary.maximumDepth,
      diagnostics: structure.diagnostics.map((item) => ({
        code: item.code,
        severity: item.severity,
        message: item.message,
        retryable: item.retryable
      })),
      summary: {
        totalStructureNodes: structure.summary.totalStructureNodes,
        forms: structure.summary.forms,
        fieldGroups: structure.summary.fieldGroups,
        inputs: structure.summary.inputs,
        buttons: structure.summary.buttons,
        cards: structure.summary.cards,
        tables: structure.summary.tables,
        repeatedGroups: structure.summary.repeatedGroups,
        lowConfidenceNodes: structure.summary.lowConfidenceNodes,
        truncated: structure.summary.truncated,
        pageRegions: Object.entries(structure.summary.regionCounts)
          .filter(([kind, count]) => count > 0 && ["HEADER", "FOOTER", "NAVIGATION", "SIDEBAR", "MAIN", "SECTION", "FORM", "TABLE", "OVERLAY", "MODAL"].includes(kind))
          .map(([kind]) => kind)
      }
    },
    stageStatuses: [
      { stage: "INPUT_VALIDATION", status: "PARTIALLY_COMPLETED", attempts: 1 },
      { stage: "PRODUCTION_CAPTURE", status: "COMPLETED", attempts: 1 },
      { stage: "PAGE_STRUCTURE_UNDERSTANDING", status: "COMPLETED", attempts: 1 },
      { stage: "UI_NORMALIZATION", status: "COMPLETED", attempts: 1 },
      { stage: "UI_CLASSIFICATION", status: "PARTIALLY_COMPLETED", attempts: 1 },
      { stage: "FIGMA_CATALOG_LOADING", status: "PARTIALLY_COMPLETED", attempts: 1 },
      { stage: "COMPONENT_MATCHING", status: "COMPLETED", attempts: 1 },
      { stage: "REPORT_GENERATION", status: "COMPLETED", attempts: 1 }
    ],
    exports: [],
    summary: {
      capturedElements: fixtureBundle.capture.elements.length,
      classifiedElements: fixtureBundle.capture.elements.length,
      reviewItems: 5,
      blockingIssues: 0,
      exactMatchRate: 0,
      structuralMatchRate: 0.17,
      designSystemGapCount: 5,
      durationMs: 24
    }
  };
};

describe("page structure builder", () => {
  it("builds deterministic structure IDs and summaries for the same capture", () => {
    const fixtureBundle = createFoundationFixtureBundle();
    const first = buildPageStructure({
      runId: "analysis_fixture",
      capture: fixtureBundle.capture
    });
    const second = buildPageStructure({
      runId: "analysis_fixture",
      capture: fixtureBundle.capture
    });

    expect(first.id).toBe(second.id);
    expect(first.root.id).toBe(second.root.id);
    expect(first.flatNodes.map((node) => node.id)).toEqual(
      second.flatNodes.map((node) => node.id)
    );
    expect(first.summary).toEqual(second.summary);
  });

  it("groups form controls into field groups without duplicating source controls", () => {
    const formId = createElementId("form");
    const labelNameId = createElementId("label-name");
    const inputNameId = createElementId("input-name");
    const labelEmailId = createElementId("label-email");
    const inputEmailId = createElementId("input-email");
    const checkboxId = createElementId("checkbox-terms");
    const submitId = createElementId("submit");
    const capture = createCapture({
      idSuffix: "form-structure",
      pageUrl: "https://fixture.example.com/form",
      rootElementIds: [formId],
      elements: [
        createElement({
          idSuffix: "form",
          selector: "form.profile",
          tagName: "form",
          x: 120,
          y: 120,
          width: 420,
          height: 320,
          childIds: [labelNameId, inputNameId, labelEmailId, inputEmailId, checkboxId, submitId],
          orderedChildIds: [
            labelNameId,
            inputNameId,
            labelEmailId,
            inputEmailId,
            checkboxId,
            submitId
          ],
          computedStyles: {
            display: "flex",
            "flex-direction": "column",
            gap: "12px"
          }
        }),
        createElement({
          idSuffix: "label-name",
          selector: "label[for='name']",
          tagName: "label",
          x: 136,
          y: 144,
          width: 180,
          height: 24,
          parentElementId: formId,
          textContent: "Full name"
        }),
        createElement({
          idSuffix: "input-name",
          selector: "input#name",
          tagName: "input",
          x: 136,
          y: 176,
          width: 388,
          height: 44,
          parentElementId: formId,
          inputType: "text",
          attributes: { type: "text", id: "name" }
        }),
        createElement({
          idSuffix: "label-email",
          selector: "label[for='email']",
          tagName: "label",
          x: 136,
          y: 236,
          width: 180,
          height: 24,
          parentElementId: formId,
          textContent: "Work email"
        }),
        createElement({
          idSuffix: "input-email",
          selector: "input#email",
          tagName: "input",
          x: 136,
          y: 268,
          width: 388,
          height: 44,
          parentElementId: formId,
          inputType: "email",
          attributes: { type: "email", id: "email" }
        }),
        createElement({
          idSuffix: "checkbox-terms",
          selector: "input#terms",
          tagName: "input",
          x: 136,
          y: 332,
          width: 18,
          height: 18,
          parentElementId: formId,
          inputType: "checkbox",
          attributes: { type: "checkbox", id: "terms" }
        }),
        createElement({
          idSuffix: "submit",
          selector: "button[type='submit']",
          tagName: "button",
          x: 136,
          y: 376,
          width: 148,
          height: 44,
          parentElementId: formId,
          textContent: "Save changes",
          computedStyles: {
            display: "flex",
            "background-color": "#1D4ED8",
            color: "#FFFFFF",
            "border-radius": "8px"
          }
        })
      ]
    });

    const structure = buildPageStructure({
      runId: "analysis_fixture",
      capture
    });

    expect(structure.summary.forms).toBe(1);
    expect(structure.summary.fieldGroups).toBe(3);
    expect(structure.summary.inputs).toBe(3);
    const fieldGroups = structure.flatNodes.filter((node) => node.kind === "FIELD_GROUP");
    expect(fieldGroups).toHaveLength(3);
    expect(new Set(fieldGroups.flatMap((node) => node.sourceNodeIds)).size).toBe(5);
  });

  it("infers header, navigation, sidebar, and main regions from page geometry", () => {
    const headerId = createElementId("header");
    const navId = createElementId("nav");
    const sidebarId = createElementId("sidebar");
    const sidebarLinkOneId = createElementId("sidebar-link-1");
    const sidebarLinkTwoId = createElementId("sidebar-link-2");
    const mainId = createElementId("main");
    const capture = createCapture({
      idSuffix: "regions",
      pageUrl: "https://fixture.example.com/regions",
      rootElementIds: [headerId, sidebarId, mainId],
      elements: [
        createElement({
          idSuffix: "header",
          selector: "header.app-header",
          tagName: "header",
          x: 0,
          y: 0,
          width: 1440,
          height: 96,
          childIds: [navId]
        }),
        createElement({
          idSuffix: "nav",
          selector: "nav.primary",
          tagName: "nav",
          x: 48,
          y: 24,
          width: 640,
          height: 48,
          parentElementId: headerId,
          childIds: [],
          computedStyles: {
            display: "flex",
            gap: "20px"
          }
        }),
        createElement({
          idSuffix: "sidebar",
          selector: "aside.sidebar",
          tagName: "aside",
          x: 0,
          y: 96,
          width: 280,
          height: 804,
          childIds: [sidebarLinkOneId, sidebarLinkTwoId],
          computedStyles: {
            display: "flex",
            "flex-direction": "column",
            gap: "16px"
          }
        }),
        createElement({
          idSuffix: "sidebar-link-1",
          selector: "a.sidebar-link:nth-of-type(1)",
          tagName: "a",
          x: 24,
          y: 136,
          width: 180,
          height: 32,
          parentElementId: sidebarId,
          textContent: "Overview"
        }),
        createElement({
          idSuffix: "sidebar-link-2",
          selector: "a.sidebar-link:nth-of-type(2)",
          tagName: "a",
          x: 24,
          y: 184,
          width: 180,
          height: 32,
          parentElementId: sidebarId,
          textContent: "Users"
        }),
        createElement({
          idSuffix: "main",
          selector: "main.content",
          tagName: "main",
          x: 320,
          y: 120,
          width: 1040,
          height: 720,
          computedStyles: {
            display: "block"
          }
        })
      ]
    });

    const structure = buildPageStructure({
      runId: "analysis_fixture",
      capture
    });

    expect(structure.summary.regionCounts.HEADER).toBeGreaterThanOrEqual(1);
    expect(structure.summary.regionCounts.NAVIGATION).toBeGreaterThanOrEqual(1);
    expect(structure.summary.regionCounts.SIDEBAR).toBeGreaterThanOrEqual(1);
    expect(structure.summary.regionCounts.MAIN).toBeGreaterThanOrEqual(1);
  });

  it("detects repeated card groups without collapsing the individual cards", () => {
    const rootId = createElementId("cards-root");
    const cardSuffixes = ["card1", "card2", "card3"];
    const cardIds = cardSuffixes.map((suffix) => createElementId(suffix));
    const capture = createCapture({
      idSuffix: "cards",
      pageUrl: "https://fixture.example.com/cards",
      rootElementIds: [rootId],
      elements: [
        createElement({
          idSuffix: "cards-root",
          selector: "section.cards",
          tagName: "section",
          x: 120,
          y: 160,
          width: 960,
          height: 320,
          childIds: cardIds,
          orderedChildIds: cardIds,
          computedStyles: {
            display: "grid"
          }
        }),
        ...cardSuffixes.map((suffix, index) =>
          createElement({
            idSuffix: suffix,
            selector: `article.card:nth-of-type(${index + 1})`,
            tagName: "article",
            x: 120 + index * 312,
            y: 160,
            width: 280,
            height: 220,
            parentElementId: rootId,
            textContent: `Metric ${index + 1}`,
            computedStyles: {
              display: "flex",
              "flex-direction": "column",
              "background-color": "#FFFFFF",
              "border-radius": "16px",
              "box-shadow": "0 8px 24px rgba(15, 23, 42, 0.12)"
            }
          })
        )
      ]
    });

    const structure = buildPageStructure({
      runId: "analysis_fixture",
      capture
    });

    expect(structure.summary.cards).toBeGreaterThanOrEqual(3);
    expect(structure.summary.repeatedGroups).toBeGreaterThanOrEqual(1);
    const repeatedGroup = structure.flatNodes.find((node) => node.kind === "REPEATED_GROUP");
    expect(repeatedGroup?.childIds).toHaveLength(3);
  });

  it("preserves semantic table hierarchies", () => {
    const tableId = createElementId("table");
    const headId = createElementId("thead");
    const headRowId = createElementId("thead-row");
    const headCellAId = createElementId("thead-cell-a");
    const headCellBId = createElementId("thead-cell-b");
    const bodyRowId = createElementId("tbody-row");
    const bodyCellAId = createElementId("tbody-cell-a");
    const bodyCellBId = createElementId("tbody-cell-b");
    const capture = createCapture({
      idSuffix: "table",
      pageUrl: "https://fixture.example.com/table",
      rootElementIds: [tableId],
      elements: [
        createElement({
          idSuffix: "table",
          selector: "table.metrics",
          tagName: "table",
          x: 160,
          y: 180,
          width: 560,
          height: 220,
          childIds: [headId, bodyRowId]
        }),
        createElement({
          idSuffix: "thead",
          selector: "thead",
          tagName: "thead",
          x: 160,
          y: 180,
          width: 560,
          height: 48,
          parentElementId: tableId,
          childIds: [headRowId]
        }),
        createElement({
          idSuffix: "thead-row",
          selector: "thead > tr",
          tagName: "tr",
          x: 160,
          y: 180,
          width: 560,
          height: 48,
          parentElementId: headId,
          childIds: [headCellAId, headCellBId]
        }),
        createElement({
          idSuffix: "thead-cell-a",
          selector: "th:nth-of-type(1)",
          tagName: "th",
          x: 160,
          y: 180,
          width: 280,
          height: 48,
          parentElementId: headRowId,
          textContent: "Name"
        }),
        createElement({
          idSuffix: "thead-cell-b",
          selector: "th:nth-of-type(2)",
          tagName: "th",
          x: 440,
          y: 180,
          width: 280,
          height: 48,
          parentElementId: headRowId,
          textContent: "Status"
        }),
        createElement({
          idSuffix: "tbody-row",
          selector: "tbody > tr",
          tagName: "tr",
          x: 160,
          y: 228,
          width: 560,
          height: 52,
          parentElementId: tableId,
          childIds: [bodyCellAId, bodyCellBId]
        }),
        createElement({
          idSuffix: "tbody-cell-a",
          selector: "td:nth-of-type(1)",
          tagName: "td",
          x: 160,
          y: 228,
          width: 280,
          height: 52,
          parentElementId: bodyRowId,
          textContent: "Invoices"
        }),
        createElement({
          idSuffix: "tbody-cell-b",
          selector: "td:nth-of-type(2)",
          tagName: "td",
          x: 440,
          y: 228,
          width: 280,
          height: 52,
          parentElementId: bodyRowId,
          textContent: "Ready"
        })
      ]
    });

    const structure = buildPageStructure({
      runId: "analysis_fixture",
      capture
    });

    expect(structure.summary.tables).toBe(1);
    expect(structure.summary.regionCounts.TABLE_HEADER).toBeGreaterThanOrEqual(1);
    expect(structure.summary.regionCounts.TABLE_ROW).toBeGreaterThanOrEqual(2);
    expect(structure.summary.regionCounts.TABLE_CELL).toBeGreaterThanOrEqual(4);
  });

  it("collapses single-child wrappers while preserving traceability", () => {
    const wrapperId = createElementId("wrapper");
    const buttonId = createElementId("button");
    const capture = createCapture({
      idSuffix: "wrapper",
      pageUrl: "https://fixture.example.com/wrapper",
      rootElementIds: [wrapperId],
      elements: [
        createElement({
          idSuffix: "wrapper",
          selector: "div.wrapper",
          tagName: "div",
          x: 120,
          y: 120,
          width: 160,
          height: 52,
          childIds: [buttonId],
          orderedChildIds: [buttonId]
        }),
        createElement({
          idSuffix: "button",
          selector: "button.primary",
          tagName: "button",
          x: 120,
          y: 120,
          width: 160,
          height: 52,
          parentElementId: wrapperId,
          textContent: "Continue",
          computedStyles: {
            display: "flex",
            "background-color": "#111827",
            color: "#FFFFFF",
            "border-radius": "10px"
          }
        })
      ]
    });

    const structure = buildPageStructure({
      runId: "analysis_fixture",
      capture
    });

    expect(structure.summary.collapsedWrappers).toBeGreaterThanOrEqual(1);
    const buttonNode = structure.flatNodes.find((node) => node.kind === "BUTTON");
    expect(buttonNode?.sourceNodeIds).toEqual(
      expect.arrayContaining([wrapperId, buttonId])
    );
  });

  it("distinguishes overlays from modal content", () => {
    const overlayId = createElementId("overlay");
    const modalId = createElementId("modal");
    const modalTitleId = createElementId("modal-title");
    const capture = createCapture({
      idSuffix: "overlay",
      pageUrl: "https://fixture.example.com/overlay",
      rootElementIds: [overlayId],
      elements: [
        createElement({
          idSuffix: "overlay",
          selector: "div.overlay",
          tagName: "div",
          x: 0,
          y: 0,
          width: 1440,
          height: 900,
          childIds: [modalId],
          computedStyles: {
            position: "fixed",
            display: "block",
            "background-color": "rgba(15, 23, 42, 0.4)"
          }
        }),
        createElement({
          idSuffix: "modal",
          selector: "section.dialog",
          tagName: "section",
          x: 420,
          y: 180,
          width: 600,
          height: 360,
          parentElementId: overlayId,
          childIds: [modalTitleId],
          computedStyles: {
            position: "absolute",
            "background-color": "#FFFFFF",
            "border-radius": "20px"
          }
        }),
        createElement({
          idSuffix: "modal-title",
          selector: "h2.dialog-title",
          tagName: "h2",
          x: 468,
          y: 228,
          width: 240,
          height: 32,
          parentElementId: modalId,
          textContent: "Invite teammate"
        })
      ]
    });

    const structure = buildPageStructure({
      runId: "analysis_fixture",
      capture
    });

    expect(structure.summary.regionCounts.OVERLAY).toBeGreaterThanOrEqual(1);
    expect(structure.summary.regionCounts.MODAL).toBeGreaterThanOrEqual(1);
  });
});

describe("page structure workspace tab", () => {
  it("renders the page structure explorer from fixture analysis", async () => {
    const snapshot = createWorkspaceSnapshot();
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "page-structure"
    });

    expect(markup).toContain("Page Structure");
    expect(markup).toContain("Structure summary");
    expect(markup).toContain("Select a structure node");
    expect(markup).toContain(
      "Choose a node from the tree to inspect its inferred evidence and layout properties."
    );
  });

  it("keeps a backward-compatible empty state when structure details are unavailable", async () => {
    const snapshot = createWorkspaceSnapshot();
    const legacySnapshot: DashboardSnapshot = {
      ...snapshot
    };

    delete legacySnapshot.pageStructure;

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: legacySnapshot,
      initialSelectedTab: "page-structure"
    });

    expect(markup).toContain("Structure artifact unavailable");
    expect(markup).toContain(
      "This response does not include a Page Structure artifact yet."
    );
  });
});
