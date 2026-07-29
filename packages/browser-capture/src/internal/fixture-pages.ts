import { createStableId, CURRENT_SCHEMA_VERSION, type ProductionPageCapture, type ProductionPageCaptureRequest, type RawCapturedElement } from "@wyndrom/shared-types";

import { buildSelectorBundle, createDeterministicElementIdSeed } from "./selectors.js";
import { redactTextValue } from "./redaction.js";

interface FixtureElementDefinition {
  tagName: string;
  role?: string;
  text?: string;
  visible?: boolean;
  visibilityState?: RawCapturedElement["visibilityState"];
  bounds: RawCapturedElement["bounds"];
  attributes?: Record<string, string>;
  classList?: string[];
  computedStyles?: Record<string, string>;
  namespace?: string;
  inputType?: string;
  pseudoElements?: RawCapturedElement["pseudoElements"];
  nodeType?: RawCapturedElement["nodeType"];
  shadowRootMode?: RawCapturedElement["shadowRootMode"];
  framePath?: string[];
  sourcePath: string[];
  warnings?: string[];
  childIndexes?: number[];
  interaction?: RawCapturedElement["interaction"];
  accessibility?: RawCapturedElement["accessibility"];
}

interface FixtureScenario {
  title: string;
  finalUrl: string;
  documentWidth: number;
  documentHeight: number;
  redirectHistory?: string[];
  warnings?: string[];
  failures?: ProductionPageCapture["failures"];
  elements: FixtureElementDefinition[];
  assets: ProductionPageCapture["assets"];
  stability: NonNullable<ProductionPageCapture["stability"]>;
}

const defaultInteraction = {
  clickable: false,
  focusable: false,
  keyboardReachable: false,
  formControl: false,
  link: false,
  expandable: false,
  selectable: false,
  draggable: false,
  scrollable: false,
  disabled: false,
  readOnly: false,
  hoverStyleDetected: false,
  eventListenerHints: []
} satisfies NonNullable<RawCapturedElement["interaction"]>;

const defaultAccessibility = {
  disabled: false,
  selected: false,
  expanded: false,
  checked: false,
  required: false,
  readOnly: false
} satisfies NonNullable<RawCapturedElement["accessibility"]>;

const viewportBounds = (x: number, y: number, width: number, height: number) => ({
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
  positionType: "static"
});

const SCENARIOS: Record<string, FixtureScenario> = {
  "/fixtures/form": {
    title: "Fixture Form",
    finalUrl: "https://fleet.example.com/fixtures/form",
    documentWidth: 1440,
    documentHeight: 1600,
    elements: [
      {
        tagName: "form",
        role: "form",
        bounds: viewportBounds(120, 100, 540, 420),
        sourcePath: ["html", "body", "main", "form"],
        computedStyles: { display: "flex", position: "static", "flex-direction": "column", gap: "16px" },
        childIndexes: [1, 2, 3, 4, 5]
      },
      {
        tagName: "label",
        text: "Email address",
        bounds: viewportBounds(140, 130, 160, 20),
        sourcePath: ["html", "body", "main", "form", "label:nth-of-type(1)"]
      },
      {
        tagName: "input",
        role: "textbox",
        inputType: "email",
        text: "user@example.com",
        bounds: viewportBounds(140, 158, 320, 40),
        sourcePath: ["html", "body", "main", "form", "input[name='email']"],
        attributes: { name: "email", placeholder: "name@example.com" },
        computedStyles: { display: "block", position: "static", color: "#111827", "font-size": "14px" },
        interaction: { ...defaultInteraction, clickable: true, focusable: true, keyboardReachable: true, formControl: true },
        accessibility: { ...defaultAccessibility, nativeRole: "textbox", accessibleName: "Email address" }
      },
      {
        tagName: "select",
        role: "combobox",
        bounds: viewportBounds(140, 220, 200, 40),
        sourcePath: ["html", "body", "main", "form", "select[name='role']"],
        attributes: { name: "role" },
        interaction: { ...defaultInteraction, clickable: true, focusable: true, keyboardReachable: true, formControl: true },
        accessibility: { ...defaultAccessibility, nativeRole: "combobox", accessibleName: "Role" }
      },
      {
        tagName: "input",
        role: "checkbox",
        inputType: "checkbox",
        bounds: viewportBounds(140, 278, 18, 18),
        sourcePath: ["html", "body", "main", "form", "input[name='active']"],
        attributes: { name: "active", checked: "true" },
        interaction: { ...defaultInteraction, clickable: true, focusable: true, keyboardReachable: true, formControl: true, selectable: true },
        accessibility: { ...defaultAccessibility, nativeRole: "checkbox", accessibleName: "Active", checked: true }
      },
      {
        tagName: "button",
        role: "button",
        text: "Save user",
        bounds: viewportBounds(140, 330, 120, 40),
        sourcePath: ["html", "body", "main", "form", "button[data-testid='save-user']"],
        attributes: { "data-testid": "save-user" },
        computedStyles: { display: "flex", position: "static", color: "#FFFFFF", "background-color": "#1D4ED8" },
        interaction: { ...defaultInteraction, clickable: true, focusable: true, keyboardReachable: true },
        accessibility: { ...defaultAccessibility, nativeRole: "button", accessibleName: "Save user" }
      }
    ],
    assets: [],
    stability: {
      stabilityStatus: "STABLE",
      observationDurationMs: 300,
      domMutationCount: 0,
      layoutShiftCount: 0,
      pendingImageCount: 0,
      activeAnimationCount: 0,
      captureWarnings: [],
      motionSuppressed: true
    }
  },
  "/fixtures/table": {
    title: "Fixture Table",
    finalUrl: "https://fleet.example.com/fixtures/table",
    documentWidth: 1440,
    documentHeight: 1800,
    warnings: ["Potential virtualized table detected."],
    elements: [
      {
        tagName: "div",
        role: "navigation",
        bounds: viewportBounds(0, 0, 1440, 64),
        sourcePath: ["html", "body", "header"],
        computedStyles: { display: "flex", position: "sticky" }
      },
      {
        tagName: "input",
        role: "searchbox",
        inputType: "search",
        bounds: viewportBounds(180, 110, 260, 40),
        sourcePath: ["html", "body", "main", "section.filters", "input[type='search']"],
        interaction: { ...defaultInteraction, clickable: true, focusable: true, keyboardReachable: true, formControl: true },
        accessibility: { ...defaultAccessibility, nativeRole: "searchbox", accessibleName: "Search users" }
      },
      {
        tagName: "table",
        role: "table",
        bounds: viewportBounds(180, 180, 980, 520),
        sourcePath: ["html", "body", "main", "section.table", "table"],
        computedStyles: { display: "table", position: "static", overflow: "auto" },
        warnings: ["Potential virtualized table detected."]
      },
      {
        tagName: "button",
        role: "button",
        text: "Edit",
        bounds: viewportBounds(1040, 240, 72, 32),
        sourcePath: ["html", "body", "main", "section.table", "table", "tbody", "tr:nth-of-type(1)", "button"],
        interaction: { ...defaultInteraction, clickable: true, focusable: true, keyboardReachable: true },
        accessibility: { ...defaultAccessibility, nativeRole: "button", accessibleName: "Edit" }
      },
      {
        tagName: "span",
        role: "status",
        text: "Active",
        bounds: viewportBounds(720, 240, 72, 24),
        sourcePath: ["html", "body", "main", "section.table", "table", "tbody", "tr:nth-of-type(1)", "span.badge"]
      }
    ],
    assets: [],
    stability: {
      stabilityStatus: "PARTIALLY_STABLE",
      observationDurationMs: 450,
      domMutationCount: 4,
      layoutShiftCount: 1,
      pendingImageCount: 0,
      activeAnimationCount: 0,
      captureWarnings: ["Captured before table virtualization fully settled."],
      motionSuppressed: true
    }
  },
  "/fixtures/complex": {
    title: "Fixture Complex",
    finalUrl: "https://fleet.example.com/fixtures/complex",
    documentWidth: 1440,
    documentHeight: 2200,
    warnings: ["Cross-origin iframe contents are inaccessible."],
    failures: [
      {
        code: "FRAME_INACCESSIBLE",
        message: "Cross-origin iframe could not be traversed.",
        retryable: false,
        stage: "iframe-extraction"
      }
    ],
    elements: [
      {
        tagName: "div",
        bounds: viewportBounds(180, 140, 320, 200),
        sourcePath: ["html", "body", "main", "div.card"],
        computedStyles: { display: "grid", position: "relative" },
        pseudoElements: [
          {
            pseudo: "::before",
            content: "\"\"",
            display: "block",
            color: "#1F2937",
            background: "#F3F4F6",
            width: 12,
            height: 12,
            position: "absolute",
            decorative: true
          }
        ]
      },
      {
        tagName: "svg",
        namespace: "http://www.w3.org/2000/svg",
        bounds: viewportBounds(200, 170, 24, 24),
        sourcePath: ["html", "body", "main", "div.card", "svg.icon"],
        nodeType: "svg"
      },
      {
        tagName: "custom-badge",
        bounds: viewportBounds(240, 170, 110, 32),
        sourcePath: ["html", "body", "main", "div.card", "custom-badge"],
        nodeType: "element",
        shadowRootMode: "open"
      },
      {
        tagName: "shadow-root",
        bounds: viewportBounds(242, 172, 106, 28),
        sourcePath: ["html", "body", "main", "div.card", "custom-badge", "#shadow-root"],
        nodeType: "shadow-root"
      },
      {
        tagName: "iframe",
        bounds: viewportBounds(180, 380, 640, 320),
        sourcePath: ["html", "body", "main", "iframe.analytics"],
        framePath: ["iframe.analytics"],
        warnings: ["Cross-origin iframe contents unavailable."]
      },
      {
        tagName: "div",
        text: "Hidden helper",
        visible: false,
        visibilityState: "HIDDEN",
        bounds: viewportBounds(0, 0, 0, 0),
        sourcePath: ["html", "body", "main", "div.helper"],
        computedStyles: { display: "none", position: "static" }
      }
    ],
    assets: [
      {
        id: createStableId("asset", "complexsvg"),
        kind: "svg",
        sourceUrl: "inline://svg/icon",
        mimeType: "image/svg+xml",
        dimensions: { width: 24, height: 24 },
        displayedBounds: viewportBounds(200, 170, 24, 24),
        accessStatus: "REFERENCED_ONLY"
      }
    ],
    stability: {
      stabilityStatus: "PARTIALLY_STABLE",
      observationDurationMs: 500,
      domMutationCount: 2,
      layoutShiftCount: 1,
      pendingImageCount: 0,
      activeAnimationCount: 1,
      captureWarnings: ["One animation remained active during capture."],
      motionSuppressed: true
    }
  },
  "/fixtures/privacy": {
    title: "Fixture Privacy",
    finalUrl: "https://fleet.example.com/fixtures/privacy",
    documentWidth: 1440,
    documentHeight: 1400,
    warnings: ["Text redaction applied."],
    elements: [
      {
        tagName: "p",
        text: "Email: ops@example.com",
        bounds: viewportBounds(160, 150, 240, 20),
        sourcePath: ["html", "body", "main", "p:nth-of-type(1)"]
      },
      {
        tagName: "p",
        text: "Phone: +1 555 222 3333",
        bounds: viewportBounds(160, 180, 240, 20),
        sourcePath: ["html", "body", "main", "p:nth-of-type(2)"]
      },
      {
        tagName: "p",
        text: "User ID: account-981245",
        bounds: viewportBounds(160, 210, 260, 20),
        sourcePath: ["html", "body", "main", "p:nth-of-type(3)"]
      }
    ],
    assets: [],
    stability: {
      stabilityStatus: "STABLE",
      observationDurationMs: 200,
      domMutationCount: 0,
      layoutShiftCount: 0,
      pendingImageCount: 0,
      activeAnimationCount: 0,
      captureWarnings: [],
      motionSuppressed: true
    }
  }
};

const ONE_PIXEL_PNG = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z6xkAAAAASUVORK5CYII=",
    "base64"
  )
);

export const getPlaceholderScreenshot = (): Uint8Array => ONE_PIXEL_PNG;

export const createFixtureCapture = (
  request: ProductionPageCaptureRequest
): ProductionPageCapture => {
  const url = new URL(request.targetUrl);
  const scenario = (SCENARIOS[url.pathname] ?? SCENARIOS["/fixtures/form"])!;
  const startedAt = new Date().toISOString();
  const completedAt = new Date(Date.now() + 400).toISOString();

  const elements = scenario.elements
    .filter((definition) =>
      request.includeHiddenStructuralElements ? true : definition.visible !== false
    )
    .slice(0, request.maxElementCount)
    .map((definition, index, array) => {
      const selectorBundle = buildSelectorBundle({
        tagName: definition.tagName,
        id: definition.attributes?.id,
        role: definition.role,
        text: definition.text,
        attributes: definition.attributes ?? {},
        classList: definition.classList ?? [],
        sourcePath: definition.sourcePath,
        framePath: definition.framePath ?? []
      });
      const elementId = createStableId(
        "element",
        createDeterministicElementIdSeed({
          tagName: definition.tagName,
          id: definition.attributes?.id,
          role: definition.role,
          text: definition.text,
          attributes: definition.attributes ?? {},
          classList: definition.classList ?? [],
          sourcePath: definition.sourcePath,
          framePath: definition.framePath ?? []
        })
      );
      const childIds =
        definition.childIndexes?.map((childIndex) =>
          createStableId(
            "element",
            createDeterministicElementIdSeed({
              tagName: array[childIndex]?.tagName ?? "div",
              id: array[childIndex]?.attributes?.id,
              role: array[childIndex]?.role,
              text: array[childIndex]?.text,
              attributes: array[childIndex]?.attributes ?? {},
              classList: array[childIndex]?.classList ?? [],
              sourcePath: array[childIndex]?.sourcePath ?? [],
              framePath: array[childIndex]?.framePath ?? []
            })
          )
        ) ?? [];

      return {
        id: elementId,
        selector: selectorBundle.primary.value,
        tagName: definition.tagName,
        nodeType: definition.nodeType ?? "element",
        ...(definition.namespace ? { namespace: definition.namespace } : {}),
        ...(definition.role ? { role: definition.role } : {}),
        ...(redactTextValue(definition.text, request)
          ? { textContent: redactTextValue(definition.text, request) }
          : {}),
        ...(definition.text ? { textContentLength: definition.text.length } : {}),
        visible: definition.visible ?? true,
        visibilityState: definition.visibilityState ?? "VISIBLE",
        bounds: definition.bounds,
        attributes: definition.attributes ?? {},
        computedStyles: definition.computedStyles ?? {},
        childElementIds: childIds,
        orderedChildIds: childIds,
        classList: definition.classList ?? [],
        ...(definition.inputType ? { inputType: definition.inputType } : {}),
        ariaAttributes: {},
        dataAttributes: Object.fromEntries(
          Object.entries(definition.attributes ?? {}).filter(([key]) =>
            key.startsWith("data-")
          )
        ),
        selectorBundle,
        cssVariables: [],
        pseudoElements: definition.pseudoElements ?? [],
        interaction: definition.interaction ?? defaultInteraction,
        accessibility: definition.accessibility ?? defaultAccessibility,
        assetReferenceIds: [],
        ...(definition.shadowRootMode ? { shadowRootMode: definition.shadowRootMode } : {}),
        framePath: definition.framePath ?? [],
        sourcePath: definition.sourcePath,
        warnings: definition.warnings ?? []
      };
    });

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: request.id.replace("capture_request", "capture") as ProductionPageCapture["id"],
    requestId: request.id,
    pageUrl: request.targetUrl,
    requestedUrl: request.targetUrl,
    finalUrl: scenario.finalUrl,
    viewport: request.viewport,
    startedAt,
    status:
      (scenario.failures?.length ?? 0) > 0 ||
      elements.length < scenario.elements.length
        ? "PARTIALLY_COMPLETED"
        : "COMPLETED",
    capturedAt: completedAt,
    completedAt,
    browserMetadata: {
      engine: "fixture-browser",
      engineVersion: "1.0.0",
      userAgent: request.viewport.userAgent ?? "fixture-agent"
    },
    pageMetadata: {
      title: scenario.title,
      requestedUrl: request.targetUrl,
      finalUrl: scenario.finalUrl,
      redirectHistory: scenario.redirectHistory ?? [],
      documentWidth: scenario.documentWidth,
      documentHeight: Math.min(scenario.documentHeight, request.maxPageHeight),
      scrollX: 0,
      scrollY: 0
    },
    rootElementIds: elements.length > 0 ? [elements[0]!.id] : [],
    artifacts: [],
    assets: scenario.assets,
    elements,
    failures: scenario.failures ?? [],
    diagnostics: [],
    warnings: [
      ...(scenario.warnings ?? []),
      ...(elements.length < scenario.elements.length
        ? ["Capture truncated by element limit."]
        : [])
    ],
    stability: scenario.stability,
    truncated: elements.length < scenario.elements.length,
    captureEngineVersion: "1.0.0"
  };
};
