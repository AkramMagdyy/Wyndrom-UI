import { z } from "zod";

import { createStableId } from "./ids.js";
import { UnsupportedSchemaVersionError } from "./errors.js";
import { CURRENT_SCHEMA_VERSION } from "./versioning.js";

export const SchemaVersionSchema = z.literal(CURRENT_SCHEMA_VERSION);

export const StableIdSchema = z.string().regex(
  /^(project|product|capture_request|capture|asset|element|normalization_request|normalization|classification_request|classification_result|classification_review|classification_override|classification_conflict|gap|legacy|override|normalized_page|normalized_element|relationship|region|pattern|report|catalog|scan|page|search|match|analysis|export|review|review_decision|reconstruction|validation|job|audit|decision|page_structure|structure_node|design_system|semantic_interface|semantic_element|component_resolution|destination_readiness|reconstruction_manifest|reconstruction_manifest_node|reconstruction_operation|figma_design_generation|figma_generation_operation|design_system_component|design_system_component_set|design_system_page|design_system_variable|design_system_variable_collection|design_system_style)_[a-zA-Z0-9]+$/,
  "Invalid stable identifier."
);

export const ViewportConfigurationSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  deviceScaleFactor: z.number().positive().default(1),
  isMobile: z.boolean().default(false),
  hasTouch: z.boolean().default(false),
  userAgent: z.string().optional(),
  locale: z.string().default("en-US"),
  timezone: z.string().default("UTC"),
  colorScheme: z.enum(["light", "dark", "no-preference"]).default("light"),
  reducedMotion: z.enum(["reduce", "no-preference"]).default("reduce")
});

export const CaptureModeSchema = z.enum(["VIEWPORT", "FULL_PAGE", "SELECTED_REGION"]);

export const WaitStrategyTypeSchema = z.enum([
  "DOM_CONTENT_LOADED",
  "LOAD",
  "NETWORK_IDLE",
  "SELECTOR_VISIBLE",
  "SELECTOR_HIDDEN",
  "FIXED_DELAY",
  "CUSTOM_READY_SIGNAL"
]);

export const WaitConditionSchema = z.object({
  type: WaitStrategyTypeSchema,
  selector: z.string().optional(),
  timeoutMs: z.number().int().positive().optional(),
  delayMs: z.number().int().nonnegative().optional(),
  signalName: z.string().optional()
});

export const SensitiveDataPolicySchema = z.object({
  textPolicy: z.enum([
    "FULL_TEXT",
    "REDACTED_TEXT",
    "STRUCTURE_ONLY",
    "MASK_MATCHING_PATTERNS"
  ]),
  patterns: z.array(z.string()).default([]),
  maskSelectors: z.array(z.string()).default([]),
  redactQueryParams: z.boolean().default(true)
});

export const ArtifactRetentionPolicySchema = z.object({
  retentionDays: z.number().int().positive().default(7),
  deleteAfterCapture: z.boolean().default(false)
});

export const ScreenshotOptionsSchema = z.object({
  format: z.enum(["png", "jpeg"]).default("png"),
  quality: z.number().int().min(1).max(100).optional(),
  transparentBackground: z.boolean().default(false),
  fullPage: z.boolean().default(false)
});

export const CaptureAuthenticationReferenceSchema = z.object({
  type: z.enum([
    "NONE",
    "STORAGE_STATE_REFERENCE",
    "COOKIE_REFERENCE",
    "HEADER_REFERENCE",
    "SCRIPTED_LOGIN_REFERENCE",
    "MANUAL_SESSION_REFERENCE"
  ]),
  referenceId: z.string().min(1).optional(),
  description: z.string().optional(),
  expiresAt: z.string().datetime().optional()
});

export const DesignSystemSourceSchema = z.object({
  type: z.enum(["figma-file", "figma-library", "fixture"]),
  sourceId: z.string().min(1),
  description: z.string().optional()
});

export const WyndromProjectSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  name: z.literal("Wyndrom UI"),
  createdAt: z.string().datetime()
});

export const ProductContextSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  projectId: StableIdSchema,
  productName: z.string().min(1),
  productionEnvironment: z.object({
    name: z.enum(["production", "staging", "development"]),
    baseUrl: z.url()
  }),
  designSystemSource: DesignSystemSourceSchema,
  defaultViewport: ViewportConfigurationSchema,
  productTheme: z.string().min(1),
  captureConfiguration: z.object({
    waitStrategy: z.enum(["load", "domcontentloaded", "networkidle"]),
    timeoutMs: z.number().int().positive()
  }),
  authenticationReference: z
    .object({
      type: z.enum(["none", "local-profile", "secret-ref", "sso-session"]),
      referenceId: z.string().min(1).optional(),
      description: z.string().optional()
    })
    .optional()
});

export const CaptureArtifactSchema = z.object({
  id: StableIdSchema,
  kind: z.enum(["screenshot", "dom-snapshot", "computed-style-snapshot", "log"]),
  path: z.string().min(1).optional(),
  type: z
    .enum(["VIEWPORT_SCREENSHOT", "FULL_PAGE_SCREENSHOT", "RAW_CAPTURE_JSON", "HTML_SNAPSHOT", "CAPTURE_SUMMARY"])
    .default("RAW_CAPTURE_JSON"),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  deviceScaleFactor: z.number().positive().optional(),
  format: z.enum(["png", "jpeg", "json", "html", "txt"]).optional(),
  byteSize: z.number().int().nonnegative().optional(),
  storageReference: z.string().optional(),
  checksum: z.string().optional(),
  contentType: z.string().optional(),
  createdAt: z.string().datetime().optional()
});

export const CapturedAssetReferenceSchema = z.object({
  id: StableIdSchema,
  kind: z.enum(["image", "icon", "svg", "font", "canvas", "video", "background-image", "other"]),
  sourceUrl: z.string().optional(),
  contentHash: z.string().optional(),
  mimeType: z.string().optional(),
  displayedBounds: z
    .object({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number()
    })
    .optional(),
  dimensions: z
    .object({
      width: z.number().nonnegative(),
      height: z.number().nonnegative()
    })
    .optional(),
  storageReference: z.string().optional(),
  sourceElementId: StableIdSchema.optional(),
  accessStatus: z
    .enum(["CAPTURED", "REFERENCED_ONLY", "INACCESSIBLE", "REDACTED"])
    .default("REFERENCED_ONLY")
});

export const VisibilityStatusSchema = z.enum([
  "VISIBLE",
  "PARTIALLY_VISIBLE",
  "HIDDEN",
  "OUTSIDE_VIEWPORT",
  "CLIPPED",
  "UNKNOWN"
]);

export const PositionBoundsSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  top: z.number().optional(),
  right: z.number().optional(),
  bottom: z.number().optional(),
  left: z.number().optional(),
  viewportRelativeBounds: z
    .object({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number()
    })
    .optional(),
  documentRelativeBounds: z
    .object({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number()
    })
    .optional(),
  scrollOffset: z
    .object({
      x: z.number(),
      y: z.number()
    })
    .optional(),
  transformMatrix: z.array(z.number()).default([]),
  zIndex: z.string().optional(),
  positionType: z.string().optional()
});

export const SelectorCandidateSchema = z.object({
  strategy: z.enum([
    "id",
    "data-attribute",
    "role-name",
    "css-path",
    "dom-path",
    "frame-path",
    "shadow-path",
    "xpath"
  ]),
  value: z.string().min(1),
  confidence: z.number().min(0).max(1),
  evidence: z.array(z.string()).default([])
});

export const SelectorBundleSchema = z.object({
  primary: SelectorCandidateSchema,
  alternatives: z.array(SelectorCandidateSchema).default([])
});

export const CssVariableReferenceSchema = z.object({
  name: z.string().min(1),
  resolvedValue: z.string().optional(),
  inherited: z.boolean().default(false),
  scopeOrigin: z.string().optional(),
  fallbackValue: z.string().optional()
});

export const PseudoElementEvidenceSchema = z.object({
  pseudo: z.enum(["::before", "::after"]),
  content: z.string().optional(),
  display: z.string().optional(),
  color: z.string().optional(),
  background: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  position: z.string().optional(),
  decorative: z.boolean().default(false)
});

export const RawCapturedElementSchema = z.object({
  id: StableIdSchema,
  selector: z.string().min(1),
  tagName: z.string().min(1),
  nodeType: z.enum(["element", "text", "svg", "shadow-root", "iframe"]).default("element"),
  namespace: z.string().optional(),
  role: z.string().optional(),
  textContent: z.string().optional(),
  textContentLength: z.number().int().nonnegative().optional(),
  visible: z.boolean(),
  visibilityState: VisibilityStatusSchema.default("VISIBLE"),
  bounds: PositionBoundsSchema,
  attributes: z.record(z.string(), z.string()),
  computedStyles: z.record(z.string(), z.string()).default({}),
  childElementIds: z.array(StableIdSchema).default([]),
  parentElementId: StableIdSchema.optional(),
  orderedChildIds: z.array(StableIdSchema).default([]),
  classList: z.array(z.string()).default([]),
  nameAttribute: z.string().optional(),
  inputType: z.string().optional(),
  ariaAttributes: z.record(z.string(), z.string()).default({}),
  dataAttributes: z.record(z.string(), z.string()).default({}),
  selectorBundle: SelectorBundleSchema.optional(),
  cssVariables: z.array(CssVariableReferenceSchema).default([]),
  pseudoElements: z.array(PseudoElementEvidenceSchema).default([]),
  interaction: z
    .object({
      clickable: z.boolean().default(false),
      focusable: z.boolean().default(false),
      keyboardReachable: z.boolean().default(false),
      formControl: z.boolean().default(false),
      link: z.boolean().default(false),
      expandable: z.boolean().default(false),
      selectable: z.boolean().default(false),
      draggable: z.boolean().default(false),
      scrollable: z.boolean().default(false),
      disabled: z.boolean().default(false),
      readOnly: z.boolean().default(false),
      hoverStyleDetected: z.boolean().default(false),
      eventListenerHints: z.array(z.string()).default([])
    })
    .optional(),
  accessibility: z
    .object({
      nativeRole: z.string().optional(),
      explicitRole: z.string().optional(),
      accessibleName: z.string().optional(),
      label: z.string().optional(),
      headingLevel: z.number().int().positive().optional(),
      disabled: z.boolean().default(false),
      selected: z.boolean().default(false),
      expanded: z.boolean().default(false),
      checked: z.boolean().default(false),
      required: z.boolean().default(false),
      readOnly: z.boolean().default(false)
    })
    .optional(),
  assetReferenceIds: z.array(StableIdSchema).default([]),
  shadowRootMode: z.enum(["open", "closed"]).optional(),
  framePath: z.array(z.string()).default([]),
  sourcePath: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([])
});

export const CaptureStatusSchema = z.enum([
  "PENDING",
  "COMPLETED",
  "FAILED",
  "PARTIAL",
  "PARTIALLY_COMPLETED",
  "CANCELLED"
]);

export const CaptureFailureSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  retryable: z.boolean().default(false),
  stage: z.string().optional()
});

export const CaptureDiagnosticSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(["INFO", "WARNING", "ERROR"]),
  stage: z.enum([
    "PREFLIGHT",
    "BROWSER",
    "NAVIGATION",
    "WAIT",
    "EXTRACTION",
    "SCREENSHOT",
    "CLEANUP"
  ]),
  message: z.string().min(1),
  retryable: z.boolean().default(false),
  suggestedAction: z.string().optional(),
  safeContext: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({})
});

export const CaptureTimingSchema = z.object({
  browserLaunchMs: z.number().int().nonnegative().optional(),
  navigationMs: z.number().int().nonnegative().optional(),
  waitMs: z.number().int().nonnegative().optional(),
  extractionMs: z.number().int().nonnegative().optional(),
  screenshotMs: z.number().int().nonnegative().optional(),
  totalMs: z.number().int().nonnegative(),
  waitStrategy: z.string().min(1)
});

export const ProductionPageCaptureRequestSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  productContextId: StableIdSchema,
  targetUrl: z.url(),
  viewport: ViewportConfigurationSchema,
  timeoutMs: z.number().int().positive(),
  waitStrategy: z.enum(["load", "domcontentloaded", "networkidle"]),
  waitConditions: z.array(WaitConditionSchema).default([]),
  captureMode: CaptureModeSchema.default("VIEWPORT"),
  authenticationReference: z
    .union([ProductContextSchema.shape.authenticationReference, CaptureAuthenticationReferenceSchema])
    .optional(),
  includeSelectors: z.array(z.string()).default([]),
  excludeSelectors: z.array(z.string()).default([]),
  maskSelectors: z.array(z.string()).default([]),
  sensitiveDataPolicy: SensitiveDataPolicySchema.default({
    textPolicy: "FULL_TEXT",
    patterns: [],
    maskSelectors: [],
    redactQueryParams: true
  }),
  screenshotOptions: ScreenshotOptionsSchema.default({
    format: "png",
    transparentBackground: false,
    fullPage: false
  }),
  artifactRetentionPolicy: ArtifactRetentionPolicySchema.default({
    retentionDays: 7,
    deleteAfterCapture: false
  }),
  forceRefresh: z.boolean().default(false),
  visibleElementsOnly: z.boolean().default(true),
  includeHiddenStructuralElements: z.boolean().default(false),
  maxElementCount: z.number().int().positive().default(1500),
  maxPageHeight: z.number().int().positive().default(12000),
  maxArtifactSizeBytes: z.number().int().positive().default(10_000_000),
  captureTags: z.array(z.string()).default([]),
  correlationId: z.string().min(1).optional()
});

export const PageStabilityMetadataSchema = z.object({
  stabilityStatus: z.enum(["STABLE", "PARTIALLY_STABLE", "UNSTABLE"]),
  observationDurationMs: z.number().int().nonnegative(),
  domMutationCount: z.number().int().nonnegative(),
  layoutShiftCount: z.number().int().nonnegative(),
  pendingImageCount: z.number().int().nonnegative(),
  activeAnimationCount: z.number().int().nonnegative(),
  captureWarnings: z.array(z.string()).default([]),
  motionSuppressed: z.boolean().default(false)
});

export const BrowserMetadataSchema = z.object({
  engine: z.string().min(1),
  engineVersion: z.string().optional(),
  userAgent: z.string().optional()
});

export const PageMetadataSchema = z.object({
  title: z.string().optional(),
  requestedUrl: z.url().optional(),
  finalUrl: z.url().optional(),
  redirectHistory: z.array(z.url()).default([]),
  documentWidth: z.number().int().nonnegative().optional(),
  documentHeight: z.number().int().nonnegative().optional(),
  scrollX: z.number().default(0),
  scrollY: z.number().default(0)
});

export const CaptureSummarySchema = z.object({
  pageInformation: z.object({
    requestedUrl: z.url(),
    finalUrl: z.url(),
    pageTitle: z.string().optional(),
    viewport: ViewportConfigurationSchema,
    documentWidth: z.number().int().nonnegative().optional(),
    documentHeight: z.number().int().nonnegative().optional(),
    captureDurationMs: z.number().int().nonnegative(),
    captureStatus: CaptureStatusSchema
  }),
  structuralCoverage: z.object({
    totalDomElementsInspected: z.number().int().nonnegative(),
    totalElementsCaptured: z.number().int().nonnegative(),
    visibleElements: z.number().int().nonnegative(),
    hiddenStructuralElements: z.number().int().nonnegative(),
    textElements: z.number().int().nonnegative(),
    formControls: z.number().int().nonnegative(),
    images: z.number().int().nonnegative(),
    svgs: z.number().int().nonnegative(),
    iframes: z.number().int().nonnegative(),
    shadowRoots: z.number().int().nonnegative(),
    pseudoElements: z.number().int().nonnegative()
  }),
  layoutCoverage: z.object({
    flexContainers: z.number().int().nonnegative(),
    gridContainers: z.number().int().nonnegative(),
    absolutelyPositionedElements: z.number().int().nonnegative(),
    fixedElements: z.number().int().nonnegative(),
    stickyElements: z.number().int().nonnegative(),
    scrollContainers: z.number().int().nonnegative(),
    potentialVirtualizedContainers: z.number().int().nonnegative()
  }),
  semanticCoverage: z.object({
    buttons: z.number().int().nonnegative(),
    links: z.number().int().nonnegative(),
    inputs: z.number().int().nonnegative(),
    selects: z.number().int().nonnegative(),
    checkboxes: z.number().int().nonnegative(),
    radioControls: z.number().int().nonnegative(),
    tables: z.number().int().nonnegative(),
    headings: z.number().int().nonnegative(),
    navigationRegions: z.number().int().nonnegative(),
    landmarkRegions: z.number().int().nonnegative()
  }),
  captureWarnings: z.array(z.string()).default([])
});

export const ProductionPageCaptureSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  requestId: StableIdSchema,
  pageUrl: z.url(),
  requestedUrl: z.url().optional(),
  finalUrl: z.url().optional(),
  projectId: StableIdSchema.optional(),
  productId: StableIdSchema.optional(),
  viewport: ViewportConfigurationSchema.optional(),
  startedAt: z.string().datetime().optional(),
  status: CaptureStatusSchema,
  capturedAt: z.string().datetime(),
  completedAt: z.string().datetime().optional(),
  browserMetadata: BrowserMetadataSchema.optional(),
  pageMetadata: PageMetadataSchema.optional(),
  rootElementIds: z.array(StableIdSchema).default([]),
  artifacts: z.array(CaptureArtifactSchema),
  assets: z.array(CapturedAssetReferenceSchema),
  elements: z.array(RawCapturedElementSchema),
  failures: z.array(CaptureFailureSchema).default([]),
  diagnostics: z.array(CaptureDiagnosticSchema).default([]),
  warnings: z.array(z.string()).default([]),
  timing: CaptureTimingSchema.optional(),
  stability: PageStabilityMetadataSchema.optional(),
  summary: CaptureSummarySchema.optional(),
  truncated: z.boolean().default(false),
  captureEngineVersion: z.string().optional()
});

export const PageStructureKindSchema = z.enum([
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
]);

export const PageStructureLayoutModeSchema = z.enum([
  "HORIZONTAL",
  "VERTICAL",
  "GRID",
  "FREE",
  "NONE"
]);

export const PageStructureSizingBehaviorSchema = z.enum([
  "FIXED",
  "FILL",
  "HUG",
  "UNKNOWN"
]);

export const PageStructureEvidenceSignalSchema = z.enum([
  "SEMANTIC_TAG",
  "ARIA_ROLE",
  "DOM_HIERARCHY",
  "GEOMETRY",
  "LAYOUT_STYLE",
  "PROXIMITY",
  "ALIGNMENT",
  "REPETITION",
  "FORM_RELATION",
  "TEXT_RELATION",
  "INTERACTION",
  "VISUAL_GROUPING"
]);

export const PageStructureEvidenceSchema = z.object({
  signal: PageStructureEvidenceSignalSchema,
  weight: z.number().min(0).max(1),
  description: z.string().min(1).max(160),
  sourceNodeIds: z.array(StableIdSchema).default([])
});

export const PageStructureLayoutSchema = z.object({
  mode: PageStructureLayoutModeSchema,
  gap: z.number().nonnegative().optional(),
  padding: z
    .object({
      top: z.number().nonnegative(),
      right: z.number().nonnegative(),
      bottom: z.number().nonnegative(),
      left: z.number().nonnegative()
    })
    .optional(),
  alignment: z
    .object({
      primary: z.enum(["START", "CENTER", "END", "SPACE_BETWEEN"]).optional(),
      counter: z.enum(["START", "CENTER", "END", "STRETCH"]).optional()
    })
    .optional(),
  sizing: z
    .object({
      width: PageStructureSizingBehaviorSchema,
      height: PageStructureSizingBehaviorSchema
    })
    .optional(),
  columns: z.number().int().positive().optional()
});

interface PageStructureNodeShape {
  id: string;
  parentId: string | null;
  sourceNodeIds: string[];
  kind: z.infer<typeof PageStructureKindSchema>;
  name: string;
  confidence: number;
  evidence: Array<z.infer<typeof PageStructureEvidenceSchema>>;
  geometry: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  layout: z.infer<typeof PageStructureLayoutSchema>;
  childIds: string[];
  children: PageStructureNodeShape[];
}

export const PageStructureNodeSchema: z.ZodType<PageStructureNodeShape> = z.lazy(() =>
  z.object({
    id: StableIdSchema,
    parentId: StableIdSchema.nullable(),
    sourceNodeIds: z.array(StableIdSchema).default([]),
    kind: PageStructureKindSchema,
    name: z.string().min(1).max(120),
    confidence: z.number().min(0).max(1),
    evidence: z.array(PageStructureEvidenceSchema).default([]),
    geometry: z.object({
      x: z.number(),
      y: z.number(),
      width: z.number().nonnegative(),
      height: z.number().nonnegative()
    }),
    layout: PageStructureLayoutSchema,
    childIds: z.array(StableIdSchema).default([]),
    children: z.array(PageStructureNodeSchema).default([])
  })
);

export const PageStructureNodeRecordSchema = z.object({
  id: StableIdSchema,
  parentId: StableIdSchema.nullable(),
  childIds: z.array(StableIdSchema).default([]),
  sourceNodeIds: z.array(StableIdSchema).default([]),
  kind: PageStructureKindSchema,
  name: z.string().min(1).max(120),
  confidence: z.number().min(0).max(1),
  geometry: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number().nonnegative(),
    height: z.number().nonnegative()
  }),
  layout: PageStructureLayoutSchema,
  evidence: z.array(PageStructureEvidenceSchema).default([])
});

export const PageStructureSummarySchema = z.object({
  totalStructureNodes: z.number().int().nonnegative(),
  maximumDepth: z.number().int().nonnegative(),
  regionCounts: z
    .record(PageStructureKindSchema, z.number().int().nonnegative())
    .default(() =>
      Object.fromEntries(
        PageStructureKindSchema.options.map((kind) => [kind, 0])
      ) as Record<z.infer<typeof PageStructureKindSchema>, number>
    ),
  highConfidenceNodes: z.number().int().nonnegative(),
  mediumConfidenceNodes: z.number().int().nonnegative(),
  lowConfidenceNodes: z.number().int().nonnegative(),
  forms: z.number().int().nonnegative(),
  fieldGroups: z.number().int().nonnegative(),
  inputs: z.number().int().nonnegative(),
  buttons: z.number().int().nonnegative(),
  cards: z.number().int().nonnegative(),
  tables: z.number().int().nonnegative(),
  repeatedGroups: z.number().int().nonnegative(),
  collapsedWrappers: z.number().int().nonnegative(),
  unknownNodes: z.number().int().nonnegative(),
  truncated: z.boolean().default(false)
});

export const PageStructureDiagnosticSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(["INFO", "WARNING", "ERROR"]),
  message: z.string().min(1).max(200),
  retryable: z.boolean().default(false),
  suggestedAction: z.string().max(200).optional(),
  safeContext: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({})
});

export const PageStructureArtifactSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  version: z.literal("1"),
  id: StableIdSchema,
  runId: StableIdSchema,
  captureId: StableIdSchema,
  sourceCaptureVersion: SchemaVersionSchema,
  root: PageStructureNodeSchema,
  flatNodes: z.array(PageStructureNodeRecordSchema).default([]),
  summary: PageStructureSummarySchema,
  diagnostics: z.array(PageStructureDiagnosticSchema).default([]),
  generatedAt: z.string().datetime(),
  truncated: z.boolean().default(false)
});

export const NormalizedElementTypeSchema = z.enum([
  "page",
  "section",
  "container",
  "group",
  "text",
  "image",
  "icon",
  "vector",
  "control",
  "form-control",
  "list",
  "list-item",
  "overlay",
  "decorative",
  "button",
  "input",
  "select",
  "table",
  "table-row",
  "table-cell",
  "badge",
  "unknown"
]);

export const StructuralNormalizedTypeSchema = z.enum([
  "PAGE",
  "REGION",
  "CONTAINER",
  "GROUP",
  "TEXT",
  "ICON",
  "IMAGE",
  "VECTOR",
  "CONTROL",
  "FORM_CONTROL",
  "LIST",
  "LIST_ITEM",
  "TABLE_STRUCTURE",
  "ROW",
  "CELL",
  "OVERLAY",
  "DECORATIVE",
  "UNKNOWN"
]);

export const NormalizationStatusSchema = z.enum([
  "COMPLETED",
  "PARTIALLY_COMPLETED",
  "FAILED",
  "CANCELLED"
]);

export const TextGroupingPolicySchema = z.enum([
  "MERGE_COMPATIBLE_RUNS",
  "KEEP_SOURCE_GRANULARITY"
]);

export const DecorativeElementPolicySchema = z.enum([
  "PRESERVE_WHEN_VISIBLE",
  "FILTER_DECORATIVE_ONLY"
]);

export const NormalizationOptionsSchema = z.object({
  simplifyWrappers: z.boolean().default(true),
  includeHiddenStructuralElements: z.boolean().default(false),
  detectRepeatedPatterns: z.boolean().default(true),
  detectPageRegions: z.boolean().default(true),
  detectLayoutRelationships: z.boolean().default(true),
  preserveRawEvidence: z.boolean().default(true),
  maximumTreeDepth: z.number().int().positive().default(12),
  maximumElementCount: z.number().int().positive().default(1500),
  minimumVisibleArea: z.number().nonnegative().default(16),
  textGroupingPolicy: TextGroupingPolicySchema.default("MERGE_COMPATIBLE_RUNS"),
  decorativeElementPolicy: DecorativeElementPolicySchema.default("PRESERVE_WHEN_VISIBLE")
});

export const NormalizationRequestSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  normalizationId: StableIdSchema,
  captureId: StableIdSchema,
  projectId: StableIdSchema,
  productId: StableIdSchema,
  normalizationOptions: NormalizationOptionsSchema.default({
    simplifyWrappers: true,
    includeHiddenStructuralElements: false,
    detectRepeatedPatterns: true,
    detectPageRegions: true,
    detectLayoutRelationships: true,
    preserveRawEvidence: true,
    maximumTreeDepth: 12,
    maximumElementCount: 1500,
    minimumVisibleArea: 16,
    textGroupingPolicy: "MERGE_COMPATIBLE_RUNS" as const,
    decorativeElementPolicy: "PRESERVE_WHEN_VISIBLE" as const
  }),
  requestCorrelationId: z.string().min(1).optional(),
  forceRefresh: z.boolean().default(false)
});

export const NormalizationStatusRecordSchema = z.object({
  id: StableIdSchema,
  normalizationId: StableIdSchema,
  captureId: StableIdSchema,
  status: NormalizationStatusSchema,
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime().optional(),
  warningCount: z.number().int().nonnegative().default(0),
  errorMessage: z.string().optional()
});

export const ElementStyleSchema = z.object({
  color: z.string().optional(),
  backgroundColor: z.string().optional(),
  borderColor: z.string().optional(),
  borderWidth: z.number().optional(),
  borderRadius: z.number().optional(),
  boxShadow: z.string().optional(),
  opacity: z.number().optional()
});

export const TypographyStyleSchema = z.object({
  fontFamily: z.string().optional(),
  fontSize: z.number().optional(),
  fontWeight: z.number().optional(),
  lineHeight: z.number().nullable().optional(),
  letterSpacing: z.number().nullable().optional(),
  textAlign: z
    .enum(["left", "center", "right", "justify", "unknown"])
    .optional()
});

export const LayoutStyleSchema = z.object({
  direction: z.enum(["row", "column", "stack", "unknown"]).default("unknown"),
  gap: z.number().optional(),
  alignment: z.string().optional(),
  justification: z.string().optional()
});

export const SpacingValuesSchema = z.object({
  top: z.number().optional(),
  right: z.number().optional(),
  bottom: z.number().optional(),
  left: z.number().optional()
});

export const BorderStyleSchema = z.object({
  color: z.string().optional(),
  width: z.number().optional(),
  radius: z.number().optional()
});

export const ShadowStyleSchema = z.object({
  value: z.string().optional()
});

export const LayoutRelationshipSchema = z.object({
  parentId: StableIdSchema.optional(),
  childIds: z.array(StableIdSchema),
  order: z.number().int().nonnegative(),
  repeatedPatternKey: z.string().optional()
});

export const InteractionMetadataSchema = z.object({
  interactive: z.boolean(),
  disabled: z.boolean().default(false)
});

export const AccessibilityMetadataSchema = z.object({
  role: z.string().optional(),
  ariaLabel: z.string().optional()
});

export const SourceTraceabilitySchema = z.object({
  captureId: StableIdSchema,
  sourceElementId: StableIdSchema,
  selector: z.string(),
  pageUrl: z.url()
});

export const ElementContentSchema = z.object({
  text: z.string().optional(),
  iconName: z.string().optional(),
  redactedText: z.string().optional(),
  placeholderText: z.string().optional(),
  helperText: z.string().optional(),
  textRuns: z
    .array(
      z.object({
        text: z.string(),
        start: z.number().int().nonnegative(),
        end: z.number().int().nonnegative(),
        typographyFingerprint: z.string().optional()
      })
    )
    .default([]),
  lineCount: z.number().int().nonnegative().optional(),
  truncated: z.boolean().default(false),
  ellipsisDetected: z.boolean().default(false)
});

export const SemanticEvidenceSchema = z.object({
  inferredRole: z.string().optional(),
  verifiedRole: z.string().optional(),
  landmarkRole: z.string().optional(),
  labelText: z.string().optional(),
  helperText: z.string().optional(),
  placeholderText: z.string().optional(),
  evidence: z.array(z.string()).default([])
});

export const NormalizedGeometrySchema = z.object({
  documentBounds: PositionBoundsSchema,
  viewportBounds: PositionBoundsSchema.optional(),
  parentRelativeBounds: PositionBoundsSchema.optional(),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
  centerX: z.number(),
  centerY: z.number(),
  aspectRatio: z.number().nullable().default(null),
  rotation: z.number().default(0),
  scale: z.number().default(1),
  transform: z.array(z.number()).default([]),
  coordinateSpace: z
    .enum(["DOCUMENT_CSS_PIXELS", "VIEWPORT_CSS_PIXELS", "SCREENSHOT_PIXELS"])
    .default("DOCUMENT_CSS_PIXELS")
});

export const OverflowBehaviorSchema = z.object({
  x: z.enum(["visible", "hidden", "scroll", "auto", "clip", "unknown"]).default("unknown"),
  y: z.enum(["visible", "hidden", "scroll", "auto", "clip", "unknown"]).default("unknown")
});

export const NormalizedLayoutModeSchema = z.enum([
  "NONE",
  "BLOCK",
  "INLINE",
  "FLEX_ROW",
  "FLEX_COLUMN",
  "GRID",
  "ABSOLUTE",
  "OVERLAY",
  "FLOW",
  "UNKNOWN"
]);

export const NormalizedLayoutSchema = z.object({
  mode: NormalizedLayoutModeSchema.default("UNKNOWN"),
  direction: z.enum(["row", "column", "stack", "wrap", "unknown"]).default("unknown"),
  wrap: z.boolean().default(false),
  mainAxisAlignment: z.string().optional(),
  crossAxisAlignment: z.string().optional(),
  gap: z.number().nullable().default(null),
  rowGap: z.number().nullable().default(null),
  columnGap: z.number().nullable().default(null),
  padding: SpacingValuesSchema.default({}),
  sizingBehavior: z.string().optional(),
  positioning: z.string().optional(),
  overflow: OverflowBehaviorSchema.default({
    x: "unknown" as const,
    y: "unknown" as const
  }),
  scrollBehavior: z
    .object({
      scrollDirection: z.enum(["NONE", "VERTICAL", "HORIZONTAL", "BOTH"]).default("NONE"),
      viewportSize: z
        .object({
          width: z.number().nonnegative(),
          height: z.number().nonnegative()
        })
        .optional(),
      contentSize: z
        .object({
          width: z.number().nonnegative(),
          height: z.number().nonnegative()
        })
        .optional(),
      scrollPosition: z
        .object({
          x: z.number(),
          y: z.number()
        })
        .optional(),
      isVirtualizedCandidate: z.boolean().default(false)
    })
    .default({
      scrollDirection: "NONE" as const,
      isVirtualizedCandidate: false
    }),
  childAlignment: z.string().optional(),
  rawLayoutEvidence: z.array(z.string()).default([]),
  inferredLayout: NormalizedLayoutModeSchema.optional(),
  inferenceReason: z.string().optional(),
  autoLayout: z
    .object({
      suitable: z.boolean().default(false),
      suggestedDirection: z.enum(["row", "column", "unknown"]).default("unknown"),
      suggestedPadding: SpacingValuesSchema.default({}),
      suggestedGap: z.number().nullable().default(null),
      suggestedAlignment: z.string().optional(),
      suggestedChildSizing: z.string().optional(),
      suggestedWrapping: z.boolean().default(false),
      requiresAbsolutePositioning: z.boolean().default(false),
      overlappingChildren: z.boolean().default(false),
      reviewRequired: z.boolean().default(false)
    })
    .default({
      suitable: false,
      suggestedDirection: "unknown" as const,
      suggestedPadding: {},
      suggestedGap: null,
      suggestedWrapping: false,
      requiresAbsolutePositioning: false,
      overlappingChildren: false,
      reviewRequired: false
    })
});

export const ElementVisibilityMetadataSchema = z.object({
  visible: z.boolean(),
  visibilityState: VisibilityStatusSchema.default("UNKNOWN"),
  clipped: z.boolean().default(false),
  partiallyVisible: z.boolean().default(false),
  hiddenReason: z.string().optional()
});

export const SourceContributionSchema = z.object({
  sourceElementId: StableIdSchema,
  selector: z.string().optional(),
  role: z.string().optional(),
  tagName: z.string().optional(),
  contribution: z
    .enum(["DIRECT", "MERGED", "INFERRED_GROUP_MEMBER", "SIMPLIFIED_WRAPPER"])
    .default("DIRECT")
});

export const SourceTraceabilityDetailSchema = z.object({
  captureId: StableIdSchema,
  pageUrl: z.url(),
  primarySourceElementId: StableIdSchema.optional(),
  primarySelector: z.string().optional(),
  sourceElementIds: z.array(StableIdSchema).default([]),
  contributingSources: z.array(SourceContributionSchema).default([]),
  simplifiedSourceElementIds: z.array(StableIdSchema).default([]),
  simplificationReason: z.string().optional(),
  preservedRawEvidence: z.boolean().default(true)
});

export const ConfidenceLevelSchema = z.enum(["HIGH", "MEDIUM", "LOW", "UNKNOWN"]);

export const StructuralEvidenceSchema = z.object({
  kind: z.enum(["VERIFIED_EVIDENCE", "DETERMINISTIC_INFERENCE", "HEURISTIC_INFERENCE", "UNKNOWN"]),
  detail: z.string(),
  ruleIdentifier: z.string().optional()
});

export const StructuralConfidenceSchema = z.object({
  confidenceScore: z.number().min(0).max(1).default(0.5),
  confidenceLevel: ConfidenceLevelSchema.default("UNKNOWN"),
  evidenceItems: z.array(StructuralEvidenceSchema).default([]),
  ruleIdentifiers: z.array(z.string()).default([]),
  reviewRequired: z.boolean().default(false)
});

export const StructuralMetadataSchema = z.object({
  structuralFingerprint: z.string().optional(),
  wrapperDepth: z.number().int().nonnegative().default(0),
  simplifiedWrapper: z.boolean().default(false),
  mergedTextNodes: z.boolean().default(false),
  inferredContainer: z.boolean().default(false),
  tableLike: z.boolean().default(false),
  formLike: z.boolean().default(false),
  overlaps: z.array(StableIdSchema).default([]),
  sticky: z.boolean().default(false),
  fixed: z.boolean().default(false),
  clippedChildren: z.boolean().default(false)
});

export const StructuralWarningSeveritySchema = z.enum(["INFO", "WARNING", "ERROR"]);

export const StructuralWarningCodeSchema = z.enum([
  "INCOMPLETE_CAPTURE",
  "TRUNCATED_SOURCE",
  "UNSTABLE_LAYOUT",
  "AMBIGUOUS_CONTAINER",
  "AMBIGUOUS_LAYOUT",
  "OVERLAPPING_CONTENT",
  "UNRESOLVED_COORDINATE_SYSTEM",
  "INACCESSIBLE_IFRAME",
  "CLOSED_SHADOW_ROOT",
  "VIRTUALIZED_CONTENT",
  "RAW_WRAPPER_PRESERVED",
  "EXCESSIVE_TREE_DEPTH",
  "POSSIBLE_PORTAL_CONTENT",
  "POSSIBLE_DUPLICATE_STRUCTURE"
]);

export const StructuralWarningSchema = z.object({
  code: StructuralWarningCodeSchema,
  severity: StructuralWarningSeveritySchema,
  affectedElementIds: z.array(StableIdSchema).default([]),
  evidence: z.array(z.string()).default([]),
  impact: z.string(),
  reviewRequired: z.boolean().default(false)
});

export const NormalizedUIRelationshipSchema = z.object({
  id: StableIdSchema,
  sourceElementId: StableIdSchema,
  targetElementId: StableIdSchema,
  relationshipType: z.enum([
    "PARENT_OF",
    "CHILD_OF",
    "VISUALLY_CONTAINS",
    "ALIGNED_WITH",
    "REPEATS_STRUCTURE_OF",
    "LABELS",
    "DESCRIBES",
    "CONTROLS",
    "OVERLAPS",
    "ANCHOR_TO",
    "SCROLLS_WITHIN",
    "STICKY_TO",
    "GROUPED_WITH",
    "SOURCE_DERIVED_FROM"
  ]),
  evidence: z.array(z.string()).default([]),
  confidence: StructuralConfidenceSchema.default({
    confidenceScore: 0.5,
    confidenceLevel: "UNKNOWN" as const,
    evidenceItems: [],
    ruleIdentifiers: [],
    reviewRequired: false
  })
});

export const PageRegionTypeSchema = z.enum([
  "PAGE_HEADER",
  "SIDEBAR_REGION",
  "MAIN_CONTENT",
  "SECONDARY_CONTENT",
  "TOOLBAR_REGION",
  "FILTER_REGION",
  "CONTENT_REGION",
  "FOOTER_REGION",
  "OVERLAY_REGION",
  "UNKNOWN_REGION"
]);

export const NormalizedUIRegionSchema = z.object({
  id: StableIdSchema,
  type: PageRegionTypeSchema,
  name: z.string().min(1),
  elementIds: z.array(StableIdSchema).default([]),
  sourceElementIds: z.array(StableIdSchema).default([]),
  evidence: z.array(z.string()).default([]),
  confidence: StructuralConfidenceSchema.default({
    confidenceScore: 0.5,
    confidenceLevel: "UNKNOWN" as const,
    evidenceItems: [],
    ruleIdentifiers: [],
    reviewRequired: false
  })
});

export const RepeatedStructureSchema = z.object({
  id: StableIdSchema,
  patternId: StableIdSchema,
  memberElementIds: z.array(StableIdSchema).default([]),
  commonParentId: StableIdSchema.optional(),
  structuralFingerprint: z.string(),
  variationSummary: z.array(z.string()).default([]),
  confidence: StructuralConfidenceSchema.default({
    confidenceScore: 0.5,
    confidenceLevel: "UNKNOWN" as const,
    evidenceItems: [],
    ruleIdentifiers: [],
    reviewRequired: false
  }),
  minimumOccurrenceCount: z.number().int().positive().default(2)
});

export const NormalizedUIElementSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  type: NormalizedElementTypeSchema,
  normalizedType: StructuralNormalizedTypeSchema.default("UNKNOWN"),
  name: z.string().min(1),
  sourceElementIds: z.array(StableIdSchema).default([]),
  parentId: StableIdSchema.optional(),
  childIds: z.array(StableIdSchema).default([]),
  order: z.number().int().nonnegative().default(0),
  visible: z.boolean(),
  bounds: PositionBoundsSchema,
  content: ElementContentSchema,
  style: ElementStyleSchema,
  typography: TypographyStyleSchema,
  layoutStyle: LayoutStyleSchema,
  spacing: SpacingValuesSchema,
  border: BorderStyleSchema,
  shadow: ShadowStyleSchema,
  layoutRelationship: LayoutRelationshipSchema,
  interaction: InteractionMetadataSchema,
  accessibility: AccessibilityMetadataSchema,
  assetReferences: z.array(CapturedAssetReferenceSchema),
  traceability: SourceTraceabilitySchema,
  semanticEvidence: SemanticEvidenceSchema.default({ evidence: [] }),
  geometry: NormalizedGeometrySchema,
  layout: NormalizedLayoutSchema.default({
    mode: "UNKNOWN" as const,
    direction: "unknown" as const,
    wrap: false,
    gap: null,
    rowGap: null,
    columnGap: null,
    padding: {},
    overflow: {
      x: "unknown" as const,
      y: "unknown" as const
    },
    scrollBehavior: {
      scrollDirection: "NONE" as const,
      isVirtualizedCandidate: false
    },
    rawLayoutEvidence: [],
    autoLayout: {
      suitable: false,
      suggestedDirection: "unknown" as const,
      suggestedPadding: {},
      suggestedGap: null,
      suggestedWrapping: false,
      requiresAbsolutePositioning: false,
      overlappingChildren: false,
      reviewRequired: false
    }
  }),
  assets: z.array(StableIdSchema).default([]),
  visibility: ElementVisibilityMetadataSchema,
  sourceTraceability: SourceTraceabilityDetailSchema,
  structuralMetadata: StructuralMetadataSchema.default({
    wrapperDepth: 0,
    simplifiedWrapper: false,
    mergedTextNodes: false,
    inferredContainer: false,
    tableLike: false,
    formLike: false,
    overlaps: [],
    sticky: false,
    fixed: false,
    clippedChildren: false
  }),
  confidence: StructuralConfidenceSchema.default({
    confidenceScore: 0.5,
    confidenceLevel: "UNKNOWN" as const,
    evidenceItems: [],
    ruleIdentifiers: [],
    reviewRequired: false
  }),
  warnings: z.array(StructuralWarningSchema).default([])
});

export const NormalizationStatisticsSchema = z.object({
  sourceElementCount: z.number().int().nonnegative().default(0),
  normalizedElementCount: z.number().int().nonnegative().default(0),
  filteredElementCount: z.number().int().nonnegative().default(0),
  simplifiedWrapperCount: z.number().int().nonnegative().default(0),
  mergedElementCount: z.number().int().nonnegative().default(0),
  inferredGroupCount: z.number().int().nonnegative().default(0),
  flexRowContainers: z.number().int().nonnegative().default(0),
  flexColumnContainers: z.number().int().nonnegative().default(0),
  gridContainers: z.number().int().nonnegative().default(0),
  flowContainers: z.number().int().nonnegative().default(0),
  absoluteLayoutGroups: z.number().int().nonnegative().default(0),
  overlapGroups: z.number().int().nonnegative().default(0),
  scrollContainers: z.number().int().nonnegative().default(0),
  stickyElements: z.number().int().nonnegative().default(0),
  fixedElements: z.number().int().nonnegative().default(0),
  tableLikeStructures: z.number().int().nonnegative().default(0),
  formLikeStructures: z.number().int().nonnegative().default(0),
  overlayStructures: z.number().int().nonnegative().default(0)
});

export const StageDurationSchema = z.object({
  stage: z.string().min(1),
  durationMs: z.number().nonnegative()
});

export const StructuralAnalysisReportSchema = z.object({
  id: StableIdSchema,
  captureId: StableIdSchema,
  normalizationId: StableIdSchema,
  sourceStatus: CaptureStatusSchema,
  sourceCoverage: z.object({
    sourceElementCount: z.number().int().nonnegative(),
    normalizedElementCount: z.number().int().nonnegative(),
    filteredElementCount: z.number().int().nonnegative(),
    simplifiedWrapperCount: z.number().int().nonnegative(),
    mergedElementCount: z.number().int().nonnegative(),
    inferredGroupCount: z.number().int().nonnegative()
  }),
  layoutSummary: z.object({
    flexRowContainers: z.number().int().nonnegative(),
    flexColumnContainers: z.number().int().nonnegative(),
    gridContainers: z.number().int().nonnegative(),
    flowContainers: z.number().int().nonnegative(),
    absoluteLayoutGroups: z.number().int().nonnegative(),
    overlapGroups: z.number().int().nonnegative(),
    scrollContainers: z.number().int().nonnegative(),
    stickyElements: z.number().int().nonnegative(),
    fixedElements: z.number().int().nonnegative()
  }),
  structuralSummary: z.object({
    rootRegions: z.number().int().nonnegative(),
    containers: z.number().int().nonnegative(),
    groups: z.number().int().nonnegative(),
    textElements: z.number().int().nonnegative(),
    assetElements: z.number().int().nonnegative(),
    repeatedPatterns: z.number().int().nonnegative(),
    tableLikeStructures: z.number().int().nonnegative(),
    formLikeStructures: z.number().int().nonnegative(),
    overlayStructures: z.number().int().nonnegative()
  }),
  qualitySummary: z.object({
    ambiguousLayouts: z.number().int().nonnegative(),
    lowConfidenceGroups: z.number().int().nonnegative(),
    incompleteSections: z.number().int().nonnegative(),
    virtualizedContent: z.number().int().nonnegative(),
    excessiveWrapperDepth: z.number().int().nonnegative(),
    unsupportedEvidence: z.number().int().nonnegative(),
    reviewRequiredElements: z.number().int().nonnegative()
  }),
  stageDurations: z.array(StageDurationSchema).default([]),
  evidenceBreakdown: z.object({
    verifiedEvidence: z.number().int().nonnegative(),
    deterministicInference: z.number().int().nonnegative(),
    heuristicInference: z.number().int().nonnegative(),
    unknown: z.number().int().nonnegative()
  })
});

export const NormalizedPageMetadataSchema = z.object({
  pageUrl: z.url(),
  finalUrl: z.url().optional(),
  title: z.string().optional(),
  sourceStatus: CaptureStatusSchema,
  captureWarnings: z.array(z.string()).default([]),
  truncated: z.boolean().default(false)
});

export const NormalizedUIPageSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  normalizationId: StableIdSchema,
  captureId: StableIdSchema,
  projectId: StableIdSchema.optional(),
  productId: StableIdSchema.optional(),
  productContextId: StableIdSchema,
  pageMetadata: NormalizedPageMetadataSchema,
  viewport: ViewportConfigurationSchema,
  documentBounds: PositionBoundsSchema,
  rootElementIds: z.array(StableIdSchema).default([]),
  elements: z.array(NormalizedUIElementSchema),
  relationships: z.array(NormalizedUIRelationshipSchema).default([]),
  regions: z.array(NormalizedUIRegionSchema).default([]),
  repeatedPatterns: z.array(RepeatedStructureSchema).default([]),
  assets: z.array(CapturedAssetReferenceSchema).default([]),
  warnings: z.array(StructuralWarningSchema).default([]),
  statistics: NormalizationStatisticsSchema.default({
    sourceElementCount: 0,
    normalizedElementCount: 0,
    filteredElementCount: 0,
    simplifiedWrapperCount: 0,
    mergedElementCount: 0,
    inferredGroupCount: 0,
    flexRowContainers: 0,
    flexColumnContainers: 0,
    gridContainers: 0,
    flowContainers: 0,
    absoluteLayoutGroups: 0,
    overlapGroups: 0,
    scrollContainers: 0,
    stickyElements: 0,
    fixedElements: 0,
    tableLikeStructures: 0,
    formLikeStructures: 0,
    overlayStructures: 0
  }),
  report: StructuralAnalysisReportSchema.optional(),
  normalizationEngineVersion: z.string().min(1),
  createdAt: z.string().datetime(),
  status: NormalizationStatusSchema
});

export const ClassificationStatusSchema = z.enum([
  "COMPLETED",
  "PARTIALLY_COMPLETED",
  "FAILED",
  "CANCELLED"
]);

export const ClassificationConfidenceLevelSchema = z.enum([
  "HIGH",
  "MEDIUM",
  "LOW",
  "UNKNOWN"
]);

export const ClassificationUnknownCategoryPolicySchema = z.enum([
  "ALLOW_UNKNOWN",
  "REQUIRE_REVIEW"
]);

export const ClassificationOptionsSchema = z.object({
  minimumConfidence: z.number().min(0).max(1).default(0.45),
  includeAlternativeCandidates: z.boolean().default(true),
  maximumCandidatesPerElement: z.number().int().positive().default(3),
  enableCompoundDetection: z.boolean().default(true),
  enableRepeatedPatternContext: z.boolean().default(true),
  enableHeuristicRules: z.boolean().default(true),
  enableAIReview: z.boolean().default(false),
  reviewThreshold: z.number().min(0).max(1).default(0.65),
  unknownCategoryPolicy: ClassificationUnknownCategoryPolicySchema.default("REQUIRE_REVIEW")
});

export const UIClassificationRequestSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  classificationId: StableIdSchema,
  normalizationId: StableIdSchema,
  captureId: StableIdSchema,
  projectId: StableIdSchema,
  productId: StableIdSchema,
  classificationOptions: ClassificationOptionsSchema.default({
    minimumConfidence: 0.45,
    includeAlternativeCandidates: true,
    maximumCandidatesPerElement: 3,
    enableCompoundDetection: true,
    enableRepeatedPatternContext: true,
    enableHeuristicRules: true,
    enableAIReview: false,
    reviewThreshold: 0.65,
    unknownCategoryPolicy: "REQUIRE_REVIEW"
  }),
  ruleSetVersion: z.string().min(1).default("1.0.0"),
  requestCorrelationId: z.string().min(1).optional(),
  forceRefresh: z.boolean().default(false)
});

export const UIClassificationGroupSchema = z.enum([
  "ACTIONS",
  "FORM_CONTROLS",
  "NAVIGATION",
  "DATA_DISPLAY",
  "CONTAINERS",
  "TABLES",
  "FEEDBACK",
  "OVERLAYS",
  "PRODUCT_SPECIFIC",
  "UNKNOWN"
]);

export const UIClassificationCategorySchema = z.enum([
  "BUTTON",
  "PRIMARY_BUTTON",
  "SECONDARY_BUTTON",
  "TERTIARY_BUTTON",
  "GHOST_BUTTON",
  "DANGER_BUTTON",
  "ICON_BUTTON",
  "SPLIT_BUTTON",
  "TOGGLE_BUTTON",
  "FLOATING_ACTION_BUTTON",
  "LINK",
  "ACTION_LINK",
  "INPUT",
  "TEXT_INPUT",
  "PASSWORD_INPUT",
  "NUMBER_INPUT",
  "SEARCH_INPUT",
  "DATE_INPUT",
  "TIME_INPUT",
  "DATE_TIME_INPUT",
  "FILE_INPUT",
  "TEXT_AREA",
  "SELECT",
  "COMBOBOX",
  "AUTOCOMPLETE",
  "CHECKBOX",
  "RADIO",
  "SWITCH",
  "SLIDER",
  "RANGE_CONTROL",
  "FORM_FIELD",
  "FIELD_LABEL",
  "HELPER_TEXT",
  "VALIDATION_MESSAGE",
  "ERROR_MESSAGE",
  "NAVIGATION",
  "NAVIGATION_ITEM",
  "SIDEBAR",
  "SIDEBAR_ITEM",
  "TOP_NAVIGATION",
  "BREADCRUMB",
  "BREADCRUMB_ITEM",
  "TAB_LIST",
  "TAB",
  "MENU",
  "MENU_ITEM",
  "DROPDOWN_MENU",
  "PAGINATION",
  "PAGINATION_ITEM",
  "STEP_INDICATOR",
  "TEXT",
  "HEADING",
  "PARAGRAPH",
  "LABEL",
  "CAPTION",
  "ICON",
  "IMAGE",
  "AVATAR",
  "BADGE",
  "STATUS_BADGE",
  "TAG",
  "CHIP",
  "TOOLTIP",
  "KEY_VALUE",
  "STATISTIC",
  "PROGRESS_BAR",
  "PROGRESS_INDICATOR",
  "DIVIDER",
  "CARD",
  "PANEL",
  "SECTION",
  "TOOLBAR",
  "FILTER_BAR",
  "ACTION_GROUP",
  "FORM_GROUP",
  "FIELD_GROUP",
  "LIST",
  "LIST_ITEM",
  "ACCORDION",
  "ACCORDION_ITEM",
  "TABLE",
  "TABLE_HEADER",
  "TABLE_BODY",
  "TABLE_ROW",
  "TABLE_HEADER_ROW",
  "TABLE_CELL",
  "TABLE_HEADER_CELL",
  "TABLE_SELECTION_CELL",
  "TABLE_STATUS_CELL",
  "TABLE_ACTION_CELL",
  "DATA_GRID",
  "DATA_GRID_ROW",
  "DATA_GRID_CELL",
  "ALERT",
  "NOTIFICATION",
  "TOAST",
  "EMPTY_STATE",
  "LOADING_STATE",
  "SKELETON",
  "ERROR_STATE",
  "SUCCESS_STATE",
  "WARNING_STATE",
  "INFO_STATE",
  "MODAL",
  "DIALOG",
  "DRAWER",
  "POPOVER",
  "DROPDOWN",
  "CONTEXT_MENU",
  "OVERLAY",
  "BACKDROP",
  "PRODUCT_SPECIFIC_COMPONENT",
  "COMPOUND_COMPONENT",
  "DECORATIVE_ELEMENT",
  "UNKNOWN",
  "UNCLASSIFIED"
]);

export const ClassificationEvidenceSourceSchema = z.enum([
  "VERIFIED_SEMANTIC",
  "ACCESSIBILITY",
  "INTERACTION",
  "STRUCTURAL",
  "VISUAL",
  "TEXTUAL",
  "CONTEXTUAL",
  "REPEATED_PATTERN",
  "HEURISTIC",
  "AI_RECOMMENDATION",
  "HUMAN_OVERRIDE"
]);

export const RulePriorityBucketSchema = z.enum([
  "VERIFIED_SEMANTIC",
  "ACCESSIBILITY",
  "INTERACTION",
  "COMPOUND_PATTERN",
  "REPEATED_PATTERN",
  "REGION_CONTEXT",
  "VISUAL",
  "TEXTUAL",
  "WEAK_HEURISTIC"
]);

export const ClassificationRuleDefinitionSchema = z.object({
  ruleId: z.string().min(1),
  ruleVersion: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  priority: z.number().int().nonnegative(),
  priorityBucket: RulePriorityBucketSchema,
  supportedInputTypes: z.array(z.string()).default([]),
  candidateCategory: UIClassificationCategorySchema,
  confidenceContribution: z.number().min(0).max(1),
  reviewPolicy: z.enum(["NONE", "WHEN_LOW_CONFIDENCE", "ALWAYS"]).default("NONE")
});

export const ClassificationEvidenceSchema = z.object({
  source: ClassificationEvidenceSourceSchema,
  detail: z.string().min(1),
  ruleId: z.string().optional(),
  relatedElementIds: z.array(StableIdSchema).default([])
});

export const ClassificationCandidateSchema = z.object({
  categoryGroup: UIClassificationGroupSchema,
  category: UIClassificationCategorySchema,
  subcategory: UIClassificationCategorySchema.optional(),
  roleTags: z.array(z.string()).default([]),
  domainTags: z.array(z.string()).default([]),
  confidenceScore: z.number().min(0).max(1),
  confidenceLevel: ClassificationConfidenceLevelSchema,
  supportingRuleIds: z.array(z.string()).default([]),
  positiveEvidence: z.array(ClassificationEvidenceSchema).default([]),
  negativeEvidence: z.array(ClassificationEvidenceSchema).default([]),
  missingEvidence: z.array(z.string()).default([]),
  reviewRequired: z.boolean().default(false)
});

export const ClassifiedElementResultSchema = z.object({
  id: StableIdSchema,
  elementId: StableIdSchema,
  normalizationId: StableIdSchema,
  sourceElementIds: z.array(StableIdSchema).default([]),
  categoryGroup: UIClassificationGroupSchema,
  category: UIClassificationCategorySchema,
  subcategory: UIClassificationCategorySchema.optional(),
  roleTags: z.array(z.string()).default([]),
  domainTags: z.array(z.string()).default([]),
  confidenceScore: z.number().min(0).max(1),
  confidenceLevel: ClassificationConfidenceLevelSchema,
  finalCandidate: ClassificationCandidateSchema,
  alternativeCandidates: z.array(ClassificationCandidateSchema).default([]),
  positiveEvidence: z.array(ClassificationEvidenceSchema).default([]),
  negativeEvidence: z.array(ClassificationEvidenceSchema).default([]),
  unresolvedEvidence: z.array(ClassificationEvidenceSchema).default([]),
  supportingRuleIds: z.array(z.string()).default([]),
  reviewRequired: z.boolean().default(false),
  traceability: SourceTraceabilityDetailSchema
});

export const CompoundSubcomponentRoleSchema = z.enum([
  "FIELD_LABEL",
  "CONTROL",
  "LEADING_ICON",
  "TRAILING_ICON",
  "HELPER_TEXT",
  "VALIDATION_MESSAGE",
  "REQUIRED_MARKER",
  "CARD_HEADER",
  "CARD_TITLE",
  "CARD_SUBTITLE",
  "CARD_BODY",
  "CARD_MEDIA",
  "CARD_ACTIONS",
  "CARD_FOOTER",
  "TABLE_HEADER",
  "TABLE_HEADER_ROW",
  "TABLE_BODY",
  "TABLE_ROW",
  "TABLE_CELL",
  "TABLE_ACTION_CELL",
  "TABLE_STATUS_CELL"
]);

export const CompoundClassificationSchema = z.object({
  id: StableIdSchema,
  compoundId: StableIdSchema,
  rootElementId: StableIdSchema,
  memberElementIds: z.array(StableIdSchema).default([]),
  categoryGroup: UIClassificationGroupSchema,
  category: UIClassificationCategorySchema,
  subcategory: UIClassificationCategorySchema.optional(),
  subcomponentRoles: z
    .array(
      z.object({
        elementId: StableIdSchema,
        role: CompoundSubcomponentRoleSchema
      })
    )
    .default([]),
  candidateAlternatives: z.array(ClassificationCandidateSchema).default([]),
  evidence: z.array(ClassificationEvidenceSchema).default([]),
  confidenceScore: z.number().min(0).max(1),
  confidenceLevel: ClassificationConfidenceLevelSchema,
  reviewRequired: z.boolean().default(false)
});

export const PatternClassificationSchema = z.object({
  id: StableIdSchema,
  patternId: StableIdSchema,
  categoryGroup: UIClassificationGroupSchema,
  category: UIClassificationCategorySchema,
  subcategory: UIClassificationCategorySchema.optional(),
  memberElementIds: z.array(StableIdSchema).default([]),
  evidence: z.array(ClassificationEvidenceSchema).default([]),
  confidenceScore: z.number().min(0).max(1),
  confidenceLevel: ClassificationConfidenceLevelSchema,
  supportingRuleIds: z.array(z.string()).default([]),
  reviewRequired: z.boolean().default(false)
});

export const ClassificationReviewItemSchema = z.object({
  reviewId: StableIdSchema,
  elementIds: z.array(StableIdSchema).default([]),
  candidateCategories: z.array(UIClassificationCategorySchema).default([]),
  recommendedCategory: UIClassificationCategorySchema.optional(),
  reason: z.string().min(1),
  evidence: z.array(ClassificationEvidenceSchema).default([]),
  impact: z.string().min(1),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("MEDIUM"),
  status: z.enum(["PENDING", "APPROVED", "CHANGED", "REJECTED", "DEFERRED"]).default("PENDING")
});

export const ClassificationConflictSchema = z.object({
  conflictId: StableIdSchema,
  elementIds: z.array(StableIdSchema).default([]),
  classificationCandidates: z.array(UIClassificationCategorySchema).default([]),
  conflictingEvidence: z.array(ClassificationEvidenceSchema).default([]),
  severity: z.enum(["INFO", "WARNING", "ERROR", "BLOCKING"]).default("WARNING"),
  resolution: z.string().min(1),
  reviewRequired: z.boolean().default(true)
});

export const ClassificationOverrideSchema = z.object({
  overrideId: StableIdSchema,
  classificationId: StableIdSchema,
  elementIds: z.array(StableIdSchema).default([]),
  originalCategory: UIClassificationCategorySchema,
  approvedCategory: UIClassificationCategorySchema,
  reason: z.string().min(1),
  reviewerReference: z.string().min(1).optional(),
  createdAt: z.string().datetime(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).default("PENDING")
});

export const ClassificationWarningSchema = z.object({
  code: z.enum([
    "INCOMPLETE_SOURCE",
    "LOW_CONFIDENCE_CLASSIFICATION",
    "AMBIGUOUS_CLASSIFICATION",
    "UNSUPPORTED_PATTERN",
    "PRODUCT_SPECIFIC_PATTERN",
    "RULE_CONFLICT",
    "AI_REVIEW_DISABLED",
    "OVERRIDE_PENDING"
  ]),
  severity: z.enum(["INFO", "WARNING", "ERROR"]).default("WARNING"),
  affectedElementIds: z.array(StableIdSchema).default([]),
  message: z.string().min(1),
  reviewRequired: z.boolean().default(false)
});

export const ClassificationStatisticsSchema = z.object({
  totalNormalizedElements: z.number().int().nonnegative().default(0),
  classifiableElements: z.number().int().nonnegative().default(0),
  classifiedElements: z.number().int().nonnegative().default(0),
  unclassifiedElements: z.number().int().nonnegative().default(0),
  unknownElements: z.number().int().nonnegative().default(0),
  compoundComponents: z.number().int().nonnegative().default(0),
  productSpecificComponents: z.number().int().nonnegative().default(0),
  reviewRequiredElements: z.number().int().nonnegative().default(0),
  highConfidenceCount: z.number().int().nonnegative().default(0),
  mediumConfidenceCount: z.number().int().nonnegative().default(0),
  lowConfidenceCount: z.number().int().nonnegative().default(0),
  unknownConfidenceCount: z.number().int().nonnegative().default(0),
  categoryDistribution: z.record(z.string(), z.number().int().nonnegative()).default({}),
  compoundDistribution: z.record(z.string(), z.number().int().nonnegative()).default({})
});

export const ClassificationReportSchema = z.object({
  id: StableIdSchema,
  classificationId: StableIdSchema,
  normalizationId: StableIdSchema,
  captureId: StableIdSchema,
  coverage: z.object({
    totalNormalizedElements: z.number().int().nonnegative(),
    classifiableElements: z.number().int().nonnegative(),
    classifiedElements: z.number().int().nonnegative(),
    unclassifiedElements: z.number().int().nonnegative(),
    unknownElements: z.number().int().nonnegative(),
    compoundComponents: z.number().int().nonnegative(),
    productSpecificComponents: z.number().int().nonnegative(),
    reviewRequiredElements: z.number().int().nonnegative()
  }),
  confidence: z.object({
    highConfidenceCount: z.number().int().nonnegative(),
    mediumConfidenceCount: z.number().int().nonnegative(),
    lowConfidenceCount: z.number().int().nonnegative(),
    unknownConfidenceCount: z.number().int().nonnegative()
  }),
  categoryDistribution: z.record(z.string(), z.number().int().nonnegative()).default({}),
  compoundCoverage: z.record(z.string(), z.number().int().nonnegative()).default({}),
  qualityFindings: z.object({
    conflicts: z.number().int().nonnegative(),
    missingEvidence: z.number().int().nonnegative(),
    incompleteSourceSections: z.number().int().nonnegative(),
    ruleAmbiguities: z.number().int().nonnegative(),
    unresolvedProductSpecificPatterns: z.number().int().nonnegative(),
    humanReviewItems: z.number().int().nonnegative()
  }),
  evidenceBreakdown: z.object({
    verifiedSemanticClassification: z.number().int().nonnegative(),
    deterministicStructuralClassification: z.number().int().nonnegative(),
    heuristicClassification: z.number().int().nonnegative(),
    aiAssistedRecommendation: z.number().int().nonnegative(),
    humanOverride: z.number().int().nonnegative(),
    unknown: z.number().int().nonnegative()
  }),
  stageDurations: z.array(StageDurationSchema).default([])
});

export const UIClassificationResultSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  classificationId: StableIdSchema,
  normalizationId: StableIdSchema,
  captureId: StableIdSchema,
  projectId: StableIdSchema,
  productId: StableIdSchema,
  elementClassifications: z.array(ClassifiedElementResultSchema).default([]),
  compoundClassifications: z.array(CompoundClassificationSchema).default([]),
  patternClassifications: z.array(PatternClassificationSchema).default([]),
  reviewItems: z.array(ClassificationReviewItemSchema).default([]),
  conflicts: z.array(ClassificationConflictSchema).default([]),
  overrides: z.array(ClassificationOverrideSchema).default([]),
  statistics: ClassificationStatisticsSchema,
  warnings: z.array(ClassificationWarningSchema).default([]),
  ruleSetVersion: z.string().min(1),
  ruleVersionsUsed: z.array(z.string()).default([]),
  classificationEngineVersion: z.string().min(1),
  report: ClassificationReportSchema.optional(),
  createdAt: z.string().datetime(),
  status: ClassificationStatusSchema
});

export const ClassificationStatusRecordSchema = z.object({
  id: StableIdSchema,
  classificationId: StableIdSchema,
  normalizationId: StableIdSchema,
  captureId: StableIdSchema,
  status: ClassificationStatusSchema,
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime().optional(),
  warningCount: z.number().int().nonnegative().default(0),
  errorMessage: z.string().optional()
});

export const FigmaScanModeSchema = z.enum([
  "FULL_FILE",
  "SELECTED_PAGES",
  "SELECTED_NODES",
  "FOUNDATIONS_ONLY",
  "COMPONENTS_ONLY",
  "INCREMENTAL"
]);

export const FigmaScanStatusSchema = z.enum([
  "COMPLETED",
  "PARTIALLY_COMPLETED",
  "FAILED",
  "CANCELLED"
]);

export const FigmaFileReferenceSchema = z.object({
  fileKey: z.string().min(1),
  sourceType: z.enum(["figma-file", "figma-library", "fixture"]),
  fileName: z.string().optional(),
  fileVersion: z.string().optional(),
  lastModified: z.string().datetime().optional(),
  editorType: z.enum(["figma", "figjam", "slides"]).optional()
});

export const FigmaPageReferenceSchema = z.object({
  id: StableIdSchema,
  pageId: z.string().min(1),
  name: z.string().min(1),
  nodePath: z.array(z.string()).default([])
});

export const FigmaNodeReferenceSchema = z.object({
  nodeId: z.string().min(1),
  nodeName: z.string().min(1),
  nodeType: z.string().optional(),
  pageId: z.string().optional(),
  path: z.array(z.string()).default([])
});

export const FigmaComponentCategorySchema = z.enum([
  "BUTTON",
  "ICON_BUTTON",
  "INPUT",
  "TEXT_AREA",
  "SELECT",
  "CHECKBOX",
  "RADIO",
  "SWITCH",
  "TAB",
  "BADGE",
  "CARD",
  "TABLE",
  "TABLE_HEADER",
  "TABLE_ROW",
  "TABLE_CELL",
  "PAGINATION",
  "FILTER",
  "SEARCH",
  "NAVIGATION",
  "SIDEBAR",
  "HEADER",
  "MODAL",
  "DRAWER",
  "TOOLTIP",
  "EMPTY_STATE",
  "STATUS_INDICATOR",
  "ICON",
  "FOUNDATION",
  "PRODUCT_SPECIFIC",
  "UNKNOWN"
]);

export const FigmaCategoryInferenceSchema = z.object({
  category: FigmaComponentCategorySchema,
  evidence: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  reviewRecommended: z.boolean().default(false)
});

export const FigmaComponentPropertySchema = z.object({
  name: z.string().min(1),
  type: z.enum(["boolean", "text", "instance-swap", "variant", "unknown"]),
  defaultValue: z.string().optional(),
  preferredValues: z.array(z.string()).default([]),
  nodeId: z.string().optional()
});

export const FigmaVariantDefinitionSchema = z.object({
  property: z.string().min(1),
  value: z.string().min(1),
  originalValue: z.string().optional()
});

export const FigmaVariantAxisSchema = z.object({
  name: z.string().min(1),
  values: z.array(z.string()),
  originalNames: z.array(z.string()).default([])
});

export const FigmaNestedComponentReferenceSchema = z.object({
  instanceNodeId: z.string().min(1),
  componentId: z.string().optional(),
  componentKey: z.string().optional(),
  role: z.string().optional(),
  swapProperty: z.string().optional(),
  overrideSummary: z.array(z.string()).default([]),
  depth: z.number().int().nonnegative(),
  path: z.array(z.string()),
  missingComponent: z.boolean().default(false)
});

export const FigmaLayoutSummarySchema = z.object({
  layoutMode: z.enum(["NONE", "HORIZONTAL", "VERTICAL"]).optional(),
  paddingTop: z.number().optional(),
  paddingRight: z.number().optional(),
  paddingBottom: z.number().optional(),
  paddingLeft: z.number().optional(),
  itemSpacing: z.number().optional(),
  primaryAxisAlignItems: z.string().optional(),
  counterAxisAlignItems: z.string().optional(),
  sizingHorizontal: z.string().optional(),
  sizingVertical: z.string().optional()
});

export const FigmaTextSummarySchema = z.object({
  hasTextNodes: z.boolean().default(false),
  fontFamilies: z.array(z.string()).default([]),
  fontSizes: z.array(z.number()).default([]),
  textStyleIds: z.array(z.string()).default([]),
  variableBindingIds: z.array(z.string()).default([])
});

export const FigmaTextSlotSchema = z.object({
  nodeId: z.string().min(1),
  name: z.string().min(1),
  defaultText: z.string().optional(),
  propertyReference: z.string().optional()
});

export const FigmaVisualSignatureSchema = z.object({
  width: z.number().optional(),
  height: z.number().optional(),
  aspectRatio: z.number().optional(),
  fillCategories: z.array(z.string()).default([]),
  hasBorder: z.boolean().default(false),
  radius: z.number().nullable().default(null),
  paddingDensity: z.enum(["compact", "comfortable", "spacious", "unknown"]).default("unknown"),
  hasIcon: z.boolean().default(false),
  hasShadow: z.boolean().default(false),
  typographySummary: z.string().optional()
});

export const FigmaComponentDefinitionSchema = z.object({
  id: z.string().min(1),
  key: z.string().optional(),
  figmaNodeId: z.string().min(1),
  name: z.string().min(1),
  originalName: z.string().min(1),
  description: z.string().optional(),
  pageId: z.string().optional(),
  pageName: z.string().optional(),
  parentPath: z.array(z.string()).default([]),
  source: z.enum(["local", "library", "fixture"]),
  published: z.boolean().default(false),
  remote: z.boolean().default(false),
  publicationEvidence: z.lazy(() => FigmaComponentPublicationEvidenceSchema).optional(),
  componentSetId: z.string().optional(),
  properties: z.array(FigmaComponentPropertySchema),
  variantAxes: z.array(FigmaVariantAxisSchema).default([]),
  variants: z.array(FigmaVariantDefinitionSchema),
  nestedComponents: z.array(FigmaNestedComponentReferenceSchema),
  supportedElementTypes: z.array(NormalizedElementTypeSchema),
  inferredCategory: FigmaCategoryInferenceSchema,
  dimensions: z
    .object({
      width: z.number().nonnegative(),
      height: z.number().nonnegative()
    })
    .optional(),
  layout: FigmaLayoutSummarySchema.optional(),
  visible: z.boolean().default(true),
  opacity: z.number().min(0).max(1).optional(),
  cornerRadius: z.number().optional(),
  strokes: z.array(z.string()).default([]),
  fills: z.array(z.string()).default([]),
  effects: z.array(z.string()).default([]),
  variableBindings: z.array(z.string()).default([]),
  styleBindings: z.array(z.string()).default([]),
  exportSettings: z.array(z.string()).default([]),
  documentationLinks: z.array(z.string()).default([]),
  deprecated: z.boolean().default(false),
  productMetadata: z.record(z.string(), z.string()).default({}),
  structuralFingerprint: z.string().min(1),
  visualSignature: FigmaVisualSignatureSchema,
  textSummary: FigmaTextSummarySchema,
  textSlots: z.array(FigmaTextSlotSchema).default([]),
  warnings: z.array(z.string()).default([]),
  nodeReference: FigmaNodeReferenceSchema
});

export const FigmaComponentSetDefinitionSchema = z.object({
  id: z.string().min(1),
  key: z.string().optional(),
  name: z.string().min(1),
  description: z.string().optional(),
  nodeReference: FigmaNodeReferenceSchema,
  componentIds: z.array(z.string().min(1)),
  variantAxes: z.array(FigmaVariantAxisSchema).default([]),
  missingVariantCombinations: z.array(z.string()).default([]),
  defaultVariant: z.record(z.string(), z.string()).optional(),
  structuralDivergence: z.boolean().default(false),
  warnings: z.array(z.string()).default([])
});

export const FigmaVariableModeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1)
});

export const FigmaVariableCollectionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  defaultModeId: z.string().optional(),
  remote: z.boolean().default(false),
  hidden: z.boolean().default(false),
  description: z.string().optional(),
  modes: z.array(FigmaVariableModeSchema)
});

const FigmaVariablePrimitiveValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null()
]);

export const FigmaVariableDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  collectionId: z.string().min(1),
  modeId: z.string().min(1).optional(),
  type: z.enum(["color", "number", "string", "boolean"]),
  valuesByMode: z.record(z.string(), FigmaVariablePrimitiveValueSchema).default({}),
  resolvedValuesByMode: z
    .record(z.string(), FigmaVariablePrimitiveValueSchema)
    .default({}),
  aliasToVariableId: z.string().optional(),
  aliasPath: z.array(z.string()).default([]),
  scopes: z.array(z.string()).default([]),
  description: z.string().optional(),
  remote: z.boolean().default(false),
  hidden: z.boolean().default(false),
  warnings: z.array(z.string()).default([])
});

export const FigmaStyleDefinitionSchema = z.object({
  id: z.string().min(1),
  key: z.string().optional(),
  name: z.string().min(1),
  description: z.string().optional(),
  styleType: z.enum(["text", "color", "effect", "grid"]),
  remote: z.boolean().default(false),
  appliedProperties: z.record(z.string(), z.string()).default({}),
  nodeReference: FigmaNodeReferenceSchema.optional()
});

export const FigmaCatalogWarningSchema = z.object({
  id: StableIdSchema,
  classification: z.enum([
    "VERIFIED_FINDING",
    "HEURISTIC_FINDING",
    "RECOMMENDATION",
    "UNKNOWN"
  ]),
  message: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().optional()
});

export const FigmaSearchIndexEntrySchema = z.object({
  id: StableIdSchema,
  itemType: z.enum(["component", "component-set", "variable", "style"]),
  itemId: z.string().min(1),
  text: z.string().min(1),
  sourceReference: FigmaNodeReferenceSchema.optional(),
  pageName: z.string().optional(),
  componentSetId: z.string().optional(),
  componentCategory: FigmaComponentCategorySchema.optional(),
  local: z.boolean().optional(),
  remote: z.boolean().optional(),
  published: z.boolean().optional(),
  deprecated: z.boolean().optional(),
  nestedComponentKeys: z.array(z.string()).default([]),
  variableCollectionIds: z.array(z.string()).default([])
});

export const FigmaCatalogVersionSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  capturedAt: z.string().datetime(),
  sourceFingerprint: z.string().min(1),
  scannerVersion: z.string().min(1),
  fileVersion: z.string().optional(),
  lastModified: z.string().datetime().optional(),
  incomplete: z.boolean().default(false)
});

export const FigmaDesignSystemCatalogSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  fileReference: FigmaFileReferenceSchema,
  pages: z.array(FigmaPageReferenceSchema).default([]),
  components: z.array(FigmaComponentDefinitionSchema),
  componentSets: z.array(FigmaComponentSetDefinitionSchema),
  variableCollections: z.array(FigmaVariableCollectionSchema),
  variables: z.array(FigmaVariableDefinitionSchema),
  styles: z.array(FigmaStyleDefinitionSchema),
  nestedRelationships: z.array(FigmaNestedComponentReferenceSchema).default([]),
  searchIndex: z.array(FigmaSearchIndexEntrySchema).default([]),
  warnings: z.array(FigmaCatalogWarningSchema).default([]),
  catalogVersion: FigmaCatalogVersionSchema
});

export const FigmaCatalogScanRequestSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  fileKey: z.string().min(1),
  targetPageIds: z.array(z.string()).default([]),
  targetNodeIds: z.array(z.string()).default([]),
  libraryKeys: z.array(z.string()).default([]),
  scanMode: FigmaScanModeSchema,
  productContextId: StableIdSchema.optional(),
  includeFilters: z.array(z.string()).default([]),
  excludeFilters: z.array(z.string()).default([]),
  correlationId: z.string().min(1).optional(),
  allowCached: z.boolean().default(true),
  forceRefresh: z.boolean().default(false)
});

export const FigmaCatalogStageFailureSchema = z.object({
  stage: z.string().min(1),
  retryable: z.boolean(),
  message: z.string().min(1),
  endpoint: z
    .enum([
      "FILE",
      "COMPONENTS",
      "COMPONENT_SETS",
      "DETAILS",
      "STYLES",
      "VARIABLES"
    ])
    .optional(),
  code: z.string().min(1).optional(),
  category: z
    .enum([
      "AUTHENTICATION",
      "AUTHORIZATION",
      "BAD_REQUEST",
      "NOT_FOUND",
      "RATE_LIMIT",
      "REMOTE_SERVICE",
      "NETWORK",
      "PARSE",
      "UNKNOWN"
    ])
    .optional(),
  httpStatus: z.number().int().positive().optional(),
  optional: z.boolean().optional(),
  pathCategory: z.string().min(1).optional(),
  requestedIdCount: z.number().int().nonnegative().optional(),
  responseBytes: z.number().int().nonnegative().optional(),
  elapsedMs: z.number().int().nonnegative().optional(),
  safeSizeGuardTriggered: z.boolean().optional(),
  parsingSucceeded: z.boolean().optional(),
  parsedRecordCount: z.number().int().nonnegative().optional(),
  required: z.boolean().optional()
});

export const FigmaCatalogEndpointErrorSchema = z.object({
  code: z.string().min(1),
  category: z.enum([
    "AUTHENTICATION",
    "AUTHORIZATION",
    "BAD_REQUEST",
    "NOT_FOUND",
    "RATE_LIMIT",
    "REMOTE_SERVICE",
    "NETWORK",
    "PARSE",
    "UNKNOWN"
  ]),
  message: z.string().min(1),
  retryable: z.boolean()
});

export const FigmaCatalogEndpointResultSchema = z.object({
  endpoint: z.enum([
    "FILE",
    "COMPONENTS",
    "COMPONENT_SETS",
    "DETAILS",
    "STYLES",
    "VARIABLES"
  ]),
  status: z.enum(["SUCCESS", "WARNING", "FAILED"]),
  httpStatus: z.number().int().positive().optional(),
  pathCategory: z.string().min(1).optional(),
  requestedIdCount: z.number().int().nonnegative().optional(),
  responseBytes: z.number().int().nonnegative().optional(),
  elapsedMs: z.number().int().nonnegative().optional(),
  safeSizeGuardTriggered: z.boolean().optional(),
  parsingSucceeded: z.boolean().optional(),
  parsedRecordCount: z.number().int().nonnegative().optional(),
  required: z.boolean().optional(),
  error: FigmaCatalogEndpointErrorSchema.optional()
});

export const FigmaCatalogLoadingMetricsSchema = z.object({
  publishedComponents: z.number().int().nonnegative(),
  indexedComponents: z.number().int().nonnegative(),
  rawIndexRecords: z.number().int().nonnegative().default(0),
  normalizedRecords: z.number().int().nonnegative().default(0),
  partiallyNormalizedRecords: z.number().int().nonnegative().default(0),
  demandedSemanticRoles: z.number().int().nonnegative(),
  prefilteredCandidates: z.number().int().nonnegative(),
  hydratedCandidates: z.number().int().nonnegative(),
  eligibleCandidates: z.number().int().nonnegative(),
  componentSetsHydrated: z.number().int().nonnegative(),
  skippedUnrelatedComponents: z.number().int().nonnegative(),
  malformedRecordsSkipped: z.number().int().nonnegative().default(0),
  normalizationWarnings: z.number().int().nonnegative().default(0),
  publicationEvidenceRetained: z.number().int().nonnegative().default(0),
  hydrationMergeFallbacks: z.number().int().nonnegative().default(0),
  detailRequestsPlanned: z.number().int().nonnegative().default(0),
  detailRequestsStarted: z.number().int().nonnegative().default(0),
  detailRequestsCompleted: z.number().int().nonnegative().default(0),
  detailRequestsDeduplicated: z.number().int().nonnegative().default(0),
  detailRequestsSkippedByEarlyStop: z.number().int().nonnegative().default(0),
  metadataOnlyMatches: z.number().int().nonnegative().default(0),
  hydrationCacheHits: z.number().int().nonnegative().default(0),
  hydrationCacheMisses: z.number().int().nonnegative().default(0),
  rateLimitResponses: z.number().int().nonnegative().default(0),
  retryCount: z.number().int().nonnegative().default(0),
  cooldownMs: z.number().int().nonnegative().default(0),
  finalConcurrency: z.number().int().nonnegative().default(0),
  hydrationBudgetUsed: z.number().int().nonnegative().default(0),
  hydrationBudgetRemaining: z.number().int().nonnegative().default(0),
  semanticRolesResolvedWithoutHydration: z.number().int().nonnegative().default(0),
  hydrationRequests: z.number().int().nonnegative().default(0),
  largestHydrationBatch: z.number().int().nonnegative().default(0),
  largestResponseBytes: z.number().int().nonnegative().default(0),
  sizeGuardTriggers: z.number().int().nonnegative().default(0),
  candidateBudgetReached: z.boolean().default(false),
  cacheHits: z.number().int().nonnegative().default(0),
  cacheMisses: z.number().int().nonnegative().default(0)
});

export const FigmaCatalogAuditSummarySchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  catalogId: StableIdSchema,
  pagesScanned: z.number().int().nonnegative(),
  componentCount: z.number().int().nonnegative(),
  componentSetCount: z.number().int().nonnegative(),
  variantCount: z.number().int().nonnegative(),
  localComponentCount: z.number().int().nonnegative(),
  remoteComponentCount: z.number().int().nonnegative(),
  variableCollectionCount: z.number().int().nonnegative(),
  variableCount: z.number().int().nonnegative(),
  styleCount: z.number().int().nonnegative(),
  nestedRelationshipCount: z.number().int().nonnegative(),
  categoryCounts: z.record(z.string(), z.number().int().nonnegative()),
  findings: z.array(FigmaCatalogWarningSchema),
  limitations: z.array(z.string()).default([])
});

export const FigmaCatalogScanResultSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  requestId: StableIdSchema,
  catalogId: StableIdSchema.optional(),
  auditId: StableIdSchema.optional(),
  status: FigmaScanStatusSchema,
  fromCache: z.boolean().default(false),
  failedStages: z.array(FigmaCatalogStageFailureSchema).default([]),
  endpointResults: z.array(FigmaCatalogEndpointResultSchema).default([]),
  loadingMetrics: FigmaCatalogLoadingMetricsSchema.optional(),
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime().optional()
});

export const DesignSystemLibraryStatusSchema = z.enum([
  "PUBLISHED_READY",
  "PARTIALLY_PUBLISHED",
  "LOCAL_ONLY",
  "NO_REUSABLE_COMPONENTS",
  "ACCESS_UNKNOWN"
]);

export const DesignSystemPublicationStatusSchema = z.enum([
  "PUBLISHED",
  "LOCAL_ONLY",
  "UNVERIFIED",
  "INVALID",
  "UNKNOWN"
]);

export const FigmaPublicationSourceKindSchema = z.enum([
  "LOCAL_MAIN_COMPONENT",
  "PUBLISHED_COMPONENT",
  "PUBLISHED_COMPONENT_SET"
]);

export const FigmaPublicationEvidenceDiagnosticSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1).max(240),
  retryable: z.boolean().default(false)
});

export const FigmaComponentPublicationEvidenceSchema = z.object({
  componentKey: z.string().min(1).optional(),
  componentSetKey: z.string().min(1).optional(),
  sourceFileKey: z.string().min(1),
  sourceKind: FigmaPublicationSourceKindSchema,
  publishedEvidence: z.object({
    componentsEndpoint: z.boolean().default(false),
    componentSetsEndpoint: z.boolean().default(false),
    componentDetailEndpoint: z.boolean().optional()
  }),
  usableComponentKey: z.boolean().default(false),
  remoteMetadata: z.boolean().optional(),
  publicationStatus: z.enum(["LOCAL_ONLY", "PUBLISHED", "UNVERIFIED", "INVALID"]),
  diagnostics: z.array(FigmaPublicationEvidenceDiagnosticSchema).default([])
});

export const DesignSystemVariantAxisSchema = z.object({
  name: z.string().min(1),
  options: z.array(z.string()).default([]),
  originalOptions: z.array(z.string()).default([])
});

export const DesignSystemPropertyPreferredValueSchema = z.object({
  componentKey: z.string().optional(),
  componentName: z.string().optional()
});

export const DesignSystemPropertyDefinitionSchema = z.object({
  name: z.string().min(1),
  type: z.enum(["VARIANT", "TEXT", "BOOLEAN", "INSTANCE_SWAP", "UNKNOWN"]),
  defaultValue: z.union([z.string(), z.boolean()]).optional(),
  options: z.array(z.string()).default([]),
  preferredValues: z.array(DesignSystemPropertyPreferredValueSchema).default([])
});

export const DesignSystemTextSlotSchema = z.object({
  nodeId: z.string().min(1),
  name: z.string().min(1),
  defaultText: z.string().optional(),
  propertyReference: z.string().optional()
});

export const DesignSystemNestedInstanceReferenceSchema = z.object({
  nodeId: z.string().min(1),
  name: z.string().min(1),
  componentKey: z.string().optional(),
  componentName: z.string().optional(),
  propertyReference: z.string().optional()
});

export const DesignSystemPageRecordSchema = z.object({
  id: StableIdSchema,
  figmaPageId: z.string().min(1),
  name: z.string().min(1),
  componentCount: z.number().int().nonnegative(),
  componentSetCount: z.number().int().nonnegative(),
  includedInDiscovery: z.boolean().default(true)
});

export const DesignSystemComponentRecordSchema = z.object({
  id: StableIdSchema,
  nodeId: z.string().min(1),
  componentKey: z.string().optional(),
  name: z.string().min(1),
  description: z.string().optional(),
  pageId: StableIdSchema.optional(),
  pageName: z.string().optional(),
  componentSetId: StableIdSchema.optional(),
  componentSetKey: z.string().optional(),
  componentSetName: z.string().optional(),
  publicationStatus: DesignSystemPublicationStatusSchema,
  publicationEvidence: FigmaComponentPublicationEvidenceSchema.optional(),
  variantProperties: z.record(z.string(), z.string()).default({}),
  propertyDefinitions: z.array(DesignSystemPropertyDefinitionSchema).default([]),
  geometry: z
    .object({
      width: z.number().nonnegative(),
      height: z.number().nonnegative()
    })
    .optional(),
  layout: z
    .object({
      mode: z.enum(["HORIZONTAL", "VERTICAL", "GRID", "FREE", "NONE"]).optional(),
      primaryAxisSizing: z.string().optional(),
      counterAxisSizing: z.string().optional(),
      itemSpacing: z.number().optional(),
      paddingTop: z.number().optional(),
      paddingRight: z.number().optional(),
      paddingBottom: z.number().optional(),
      paddingLeft: z.number().optional()
    })
    .optional(),
  textSlots: z.array(DesignSystemTextSlotSchema).default([]),
  nestedInstances: z.array(DesignSystemNestedInstanceReferenceSchema).default([]),
  styleReferences: z.array(z.string()).default([]),
  variableReferences: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
  searchableText: z.string().min(1)
});

export const DesignSystemComponentSetRecordSchema = z.object({
  id: StableIdSchema,
  nodeId: z.string().min(1),
  componentSetKey: z.string().optional(),
  name: z.string().min(1),
  description: z.string().optional(),
  pageId: StableIdSchema.optional(),
  pageName: z.string().optional(),
  publicationStatus: DesignSystemPublicationStatusSchema,
  publicationEvidence: FigmaComponentPublicationEvidenceSchema.optional(),
  variantAxes: z.array(DesignSystemVariantAxisSchema).default([]),
  propertyDefinitions: z.array(DesignSystemPropertyDefinitionSchema).default([]),
  componentIds: z.array(StableIdSchema).default([]),
  componentKeys: z.array(z.string()).default([]),
  defaultVariantId: StableIdSchema.optional(),
  defaultVariantKey: z.string().optional(),
  warnings: z.array(z.string()).default([])
});

export const DesignSystemVariableCollectionRecordSchema = z.object({
  id: StableIdSchema,
  figmaCollectionId: z.string().min(1),
  key: z.string().optional(),
  name: z.string().min(1),
  modes: z.array(
    z.object({
      modeId: z.string().min(1),
      name: z.string().min(1)
    })
  ),
  defaultModeId: z.string().optional()
});

export const DesignSystemVariableRecordSchema = z.object({
  id: StableIdSchema,
  figmaVariableId: z.string().min(1),
  key: z.string().optional(),
  name: z.string().min(1),
  collectionId: StableIdSchema,
  resolvedType: z.enum(["COLOR", "FLOAT", "STRING", "BOOLEAN", "UNKNOWN"]),
  scopes: z.array(z.string()).default([]),
  valuesByMode: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).default({})
});

export const DesignSystemStyleRecordSchema = z.object({
  id: StableIdSchema,
  figmaStyleId: z.string().min(1),
  key: z.string().optional(),
  nodeId: z.string().optional(),
  name: z.string().min(1),
  description: z.string().optional(),
  styleType: z.enum(["PAINT", "TEXT", "EFFECT", "GRID", "UNKNOWN"]),
  publicationStatus: DesignSystemPublicationStatusSchema
});

export const DesignSystemDiscoverySummarySchema = z.object({
  pages: z.number().int().nonnegative(),
  totalComponents: z.number().int().nonnegative(),
  publishedComponents: z.number().int().nonnegative(),
  localOnlyComponents: z.number().int().nonnegative(),
  totalComponentSets: z.number().int().nonnegative(),
  publishedComponentSets: z.number().int().nonnegative(),
  totalVariantAxes: z.number().int().nonnegative(),
  totalVariantOptions: z.number().int().nonnegative(),
  totalComponentProperties: z.number().int().nonnegative(),
  totalVariables: z.number().int().nonnegative(),
  totalVariableCollections: z.number().int().nonnegative(),
  totalStyles: z.number().int().nonnegative(),
  componentsWithTextSlots: z.number().int().nonnegative(),
  componentsWithNestedInstances: z.number().int().nonnegative(),
  duplicateKeysRemoved: z.number().int().nonnegative(),
  malformedVariants: z.number().int().nonnegative(),
  indexedComponents: z.number().int().nonnegative().optional(),
  rawIndexRecords: z.number().int().nonnegative().optional(),
  normalizedRecords: z.number().int().nonnegative().optional(),
  partiallyNormalizedRecords: z.number().int().nonnegative().optional(),
  demandedSemanticRoles: z.number().int().nonnegative().optional(),
  prefilteredCandidates: z.number().int().nonnegative().optional(),
  hydratedCandidates: z.number().int().nonnegative().optional(),
  eligibleCandidates: z.number().int().nonnegative().optional(),
  componentSetsHydrated: z.number().int().nonnegative().optional(),
  skippedUnrelatedComponents: z.number().int().nonnegative().optional(),
  malformedRecordsSkipped: z.number().int().nonnegative().optional(),
  normalizationWarnings: z.number().int().nonnegative().optional(),
  publicationEvidenceRetained: z.number().int().nonnegative().optional(),
  hydrationMergeFallbacks: z.number().int().nonnegative().optional(),
  detailRequestsPlanned: z.number().int().nonnegative().optional(),
  detailRequestsStarted: z.number().int().nonnegative().optional(),
  detailRequestsCompleted: z.number().int().nonnegative().optional(),
  detailRequestsDeduplicated: z.number().int().nonnegative().optional(),
  detailRequestsSkippedByEarlyStop: z.number().int().nonnegative().optional(),
  metadataOnlyMatches: z.number().int().nonnegative().optional(),
  hydrationCacheHits: z.number().int().nonnegative().optional(),
  hydrationCacheMisses: z.number().int().nonnegative().optional(),
  rateLimitResponses: z.number().int().nonnegative().optional(),
  retryCount: z.number().int().nonnegative().optional(),
  cooldownMs: z.number().int().nonnegative().optional(),
  finalConcurrency: z.number().int().nonnegative().optional(),
  hydrationBudgetUsed: z.number().int().nonnegative().optional(),
  hydrationBudgetRemaining: z.number().int().nonnegative().optional(),
  semanticRolesResolvedWithoutHydration: z.number().int().nonnegative().optional(),
  hydrationRequests: z.number().int().nonnegative().optional(),
  largestHydrationBatch: z.number().int().nonnegative().optional(),
  largestResponseBytes: z.number().int().nonnegative().optional(),
  sizeGuardTriggers: z.number().int().nonnegative().optional(),
  candidateBudgetReached: z.boolean().optional(),
  cacheHits: z.number().int().nonnegative().optional(),
  cacheMisses: z.number().int().nonnegative().optional(),
  truncated: z.boolean().default(false)
});

export const DesignSystemDiagnosticSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(["INFO", "WARNING", "ERROR"]),
  stage: z.enum([
    "VALIDATION",
    "AUTHENTICATION",
    "FILE_METADATA",
    "COMPONENTS",
    "COMPONENT_SETS",
    "DETAILS",
    "VARIABLES",
    "STYLES",
    "NORMALIZATION"
  ]),
  message: z.string().min(1),
  retryable: z.boolean().default(false),
  suggestedAction: z.string().optional(),
  safeContext: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .default({})
});

export const DesignSystemDiscoveryArtifactSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  version: z.literal("1"),
  runId: StableIdSchema,
  generatedAt: z.string().datetime(),
  source: z.object({
    fileKey: z.string().min(1),
    fileName: z.string().min(1),
    normalizedUrl: z.url(),
    lastModified: z.string().datetime().optional(),
    version: z.string().optional()
  }),
  library: z.object({
    status: DesignSystemLibraryStatusSchema,
    crossFileInstanceReady: z.boolean().default(false),
    publishedComponents: z.number().int().nonnegative(),
    publishedComponentSets: z.number().int().nonnegative(),
    localOnlyComponents: z.number().int().nonnegative(),
    explanation: z.string().min(1)
  }),
  pages: z.array(DesignSystemPageRecordSchema).default([]),
  components: z.array(DesignSystemComponentRecordSchema).default([]),
  componentSets: z.array(DesignSystemComponentSetRecordSchema).default([]),
  variables: z.array(DesignSystemVariableRecordSchema).default([]),
  variableCollections: z.array(DesignSystemVariableCollectionRecordSchema).default([]),
  styles: z.array(DesignSystemStyleRecordSchema).default([]),
  summary: DesignSystemDiscoverySummarySchema,
  diagnostics: z.array(DesignSystemDiagnosticSchema).default([]),
  sourceCatalogId: StableIdSchema.optional(),
  sourceScanId: StableIdSchema.optional(),
  sourceAuditId: StableIdSchema.optional()
});

export const ComponentResolutionStatusSchema = z.enum([
  "RESOLVED",
  "REVIEW_REQUIRED",
  "UNRESOLVED",
  "NOT_APPLICABLE"
]);

export const ComponentResolutionPropertyTypeSchema = z.enum([
  "TEXT",
  "BOOLEAN",
  "VARIANT",
  "INSTANCE_SWAP",
  "UNKNOWN"
]);

export const ComponentResolutionUnresolvedReasonSchema = z.enum([
  "NO_SEMANTIC_CANDIDATE",
  "LOW_CONFIDENCE",
  "CONFLICTING_CANDIDATES",
  "NO_PUBLISHED_COMPONENT",
  "UNSUPPORTED_STRUCTURE_KIND",
  "INSUFFICIENT_EVIDENCE",
  "VARIANT_UNRESOLVED",
  "PROPERTY_CONFLICT"
]);

export const ComponentResolutionEvidenceSchema = z.object({
  signal: z.enum([
    "SEMANTIC_KIND",
    "NORMALIZED_NAME",
    "INTERACTION_TYPE",
    "INPUT_TYPE",
    "STRUCTURE_SIGNATURE",
    "LAYOUT_COMPATIBILITY",
    "DIMENSION_COMPATIBILITY",
    "TEXT_SLOT_COMPATIBILITY",
    "PROPERTY_COMPATIBILITY",
    "VARIANT_COMPATIBILITY",
    "PUBLICATION_STATUS",
    "NESTED_INSTANCE_COMPATIBILITY",
    "CONTRADICTION"
  ]),
  weight: z.number().min(0).max(1),
  description: z.string().min(1).max(200)
});

export const ComponentScoreBreakdownSchema = z.object({
  semantic: z.number().min(0).max(1),
  name: z.number().min(0).max(1),
  structure: z.number().min(0).max(1),
  interaction: z.number().min(0).max(1),
  layout: z.number().min(0).max(1),
  content: z.number().min(0).max(1),
  propertyCompatibility: z.number().min(0).max(1),
  publicationReadiness: z.number().min(0).max(1),
  penalties: z.number().min(0).max(1),
  final: z.number().min(0).max(1)
});

export const ResolvedComponentPropertySchema = z.object({
  propertyName: z.string().min(1),
  propertyType: ComponentResolutionPropertyTypeSchema,
  value: z.union([z.string(), z.boolean()]),
  confidence: z.number().min(0).max(1)
});

export const ResolvedTextAssignmentSchema = z.object({
  targetName: z.string().min(1),
  propertyName: z.string().min(1).optional(),
  text: z.string().min(0).max(160),
  confidence: z.number().min(0).max(1)
});

export const ResolvedInstanceSwapAssignmentSchema = z.object({
  propertyName: z.string().min(1),
  preferredComponentId: StableIdSchema.optional(),
  preferredComponentName: z.string().min(1).optional(),
  preferredComponentKey: z.string().min(1).optional(),
  confidence: z.number().min(0).max(1),
  warning: z.string().min(1).max(160).optional()
});

export const SemanticGenerationPolicySchema = z.enum([
  "MATCH_COMPONENT",
  "CREATE_EDITABLE_FRAME",
  "CREATE_TEXT",
  "CREATE_PRIMITIVE",
  "COVERED_BY_PARENT",
  "IGNORE_NON_VISUAL"
]);

export const SemanticReviewPolicySchema = z.enum([
  "AUTO_ACCEPT",
  "REVIEW_IF_UNCERTAIN",
  "REVIEW_REQUIRED",
  "NO_REVIEW"
]);

export const SemanticInterfaceElementSchema = z.object({
  semanticElementId: StableIdSchema,
  runId: StableIdSchema,
  role: z.string().min(1).max(64),
  primarySourceNodeId: StableIdSchema,
  sourceNodeIds: z.array(StableIdSchema).default([]),
  parentSemanticElementId: StableIdSchema.optional(),
  childSemanticElementIds: z.array(StableIdSchema).default([]),
  label: z.string().min(1).max(160).optional(),
  textSummary: z.string().min(1).max(240).optional(),
  geometry: z
    .object({
      x: z.number(),
      y: z.number(),
      width: z.number().nonnegative(),
      height: z.number().nonnegative()
    })
    .optional(),
  interaction: z.object({
    interactive: z.boolean().default(false),
    actionType: z.string().min(1).max(80).optional()
  }),
  evidence: z.array(SemanticEvidenceSchema).default([]),
  confidence: z.number().min(0).max(1),
  repeatedPatternId: StableIdSchema.optional(),
  generationPolicy: SemanticGenerationPolicySchema,
  reviewPolicy: SemanticReviewPolicySchema
});

export const SemanticRepeatedPatternSchema = z.object({
  patternId: StableIdSchema,
  role: z.string().min(1).max(64),
  representativeElementId: StableIdSchema,
  memberElementIds: z.array(StableIdSchema).default([]),
  itemCount: z.number().int().nonnegative(),
  structuralSignature: z.string().min(1).max(160),
  contentVariance: z.array(z.string().min(1).max(120)).default([]),
  geometryPattern: z.string().min(1).max(120).optional()
});

export const SemanticCoverageRecordSchema = z.object({
  parentSemanticElementId: StableIdSchema,
  coveredSourceNodeIds: z.array(StableIdSchema).default([]),
  coveredSemanticElementIds: z.array(StableIdSchema).default([]),
  coverageType: z.enum([
    "COMPONENT_INTERNAL",
    "TEXT_PROPERTY",
    "ICON_PROPERTY",
    "INSTANCE_SWAP",
    "COMPOSITE_CHILD",
    "STRUCTURAL_ABSORPTION"
  ])
});

export const SemanticInterfaceDiagnosticSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(["INFO", "WARNING", "ERROR"]),
  message: z.string().min(1).max(240),
  retryable: z.boolean().default(false),
  safeContext: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .default({})
});

export const SemanticInterfaceArtifactSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  version: z.literal("1"),
  runId: StableIdSchema,
  createdAt: z.string().datetime(),
  source: z.object({
    captureArtifactId: StableIdSchema,
    pageStructureArtifactId: StableIdSchema,
    classificationArtifactId: StableIdSchema
  }),
  compatibilityMode: z.boolean().default(false),
  rootSemanticElementId: StableIdSchema,
  elements: z.array(SemanticInterfaceElementSchema).default([]),
  repeatedPatterns: z.array(SemanticRepeatedPatternSchema).default([]),
  coverage: z.array(SemanticCoverageRecordSchema).default([]),
  metrics: z.object({
    rawCapturedNodes: z.number().int().nonnegative(),
    classifiedNodes: z.number().int().nonnegative(),
    semanticElements: z.number().int().nonnegative(),
    suppressedRawNodes: z.number().int().nonnegative(),
    coveredChildNodes: z.number().int().nonnegative(),
    repeatedPatterns: z.number().int().nonnegative(),
    meaningfulInteractiveElements: z.number().int().nonnegative(),
    structuralElements: z.number().int().nonnegative(),
    ignoredNonVisualNodes: z.number().int().nonnegative()
  }),
  diagnostics: z.array(SemanticInterfaceDiagnosticSchema).default([])
});

export const ComponentResolutionCoverageSchema = z.object({
  coveredStructureNodeIds: z.array(StableIdSchema).default([]),
  unrepresentedStructureNodeIds: z.array(StableIdSchema).default([])
});

export const ResolvedComponentCandidateSchema = z.object({
  discoveryComponentId: StableIdSchema,
  componentNodeId: z.string().min(1),
  componentKey: z.string().min(1).optional(),
  componentSetId: StableIdSchema.optional(),
  componentSetNodeId: z.string().min(1).optional(),
  componentSetKey: z.string().min(1).optional(),
  componentName: z.string().min(1),
  componentSetName: z.string().min(1).optional(),
  publicationStatus: DesignSystemPublicationStatusSchema,
  publicationEvidence: FigmaComponentPublicationEvidenceSchema.optional(),
  variantProperties: z.record(z.string(), z.string()).default({}),
  availableVariantAxes: z.array(DesignSystemVariantAxisSchema).default([]),
  componentProperties: z.array(ResolvedComponentPropertySchema).default([]),
  textAssignments: z.array(ResolvedTextAssignmentSchema).default([]),
  instanceSwapAssignments: z.array(ResolvedInstanceSwapAssignmentSchema).default([]),
  score: z.number().min(0).max(1),
  scoreBreakdown: ComponentScoreBreakdownSchema,
  evidence: z.array(ComponentResolutionEvidenceSchema).default([]),
  mainMismatchReason: z.string().min(1).max(160).optional(),
  crossFileInstanceEligible: z.boolean().default(false)
});

export const ComponentResolutionRecordSchema = z.object({
  id: StableIdSchema,
  structureNodeId: StableIdSchema,
  structureKind: PageStructureKindSchema,
  structureName: z.string().min(1),
  sourceCapturedNodeIds: z.array(StableIdSchema).default([]),
  semanticElementId: StableIdSchema.optional(),
  semanticRole: z.string().min(1).max(64).optional(),
  repeatedPatternId: StableIdSchema.optional(),
  parentSemanticElementId: StableIdSchema.optional(),
  semanticLabel: z.string().min(1).max(160).optional(),
  generationPolicy: SemanticGenerationPolicySchema.optional(),
  reviewPolicy: SemanticReviewPolicySchema.optional(),
  status: ComponentResolutionStatusSchema,
  selectedCandidate: ResolvedComponentCandidateSchema.optional(),
  alternatives: z.array(ResolvedComponentCandidateSchema).default([]),
  confidence: z.number().min(0).max(1),
  evidence: z.array(ComponentResolutionEvidenceSchema).default([]),
  contradictions: z.array(z.string().min(1).max(160)).default([]),
  warnings: z.array(z.string().min(1).max(160)).default([]),
  coverage: ComponentResolutionCoverageSchema.default({
    coveredStructureNodeIds: [],
    unrepresentedStructureNodeIds: []
  })
});

export const UnresolvedStructureRecordSchema = z.object({
  structureNodeId: StableIdSchema,
  structureKind: PageStructureKindSchema,
  structureName: z.string().min(1),
  semanticElementId: StableIdSchema.optional(),
  semanticRole: z.string().min(1).max(64).optional(),
  repeatedPatternId: StableIdSchema.optional(),
  reason: ComponentResolutionUnresolvedReasonSchema,
  bestCandidateId: StableIdSchema.optional(),
  bestScore: z.number().min(0).max(1).optional(),
  suggestedAction: z.string().min(1).max(200)
});

export const ComponentResolutionSummarySchema = z.object({
  eligibleStructureNodes: z.number().int().nonnegative(),
  notApplicableStructureNodes: z.number().int().nonnegative(),
  resolved: z.number().int().nonnegative(),
  reviewRequired: z.number().int().nonnegative(),
  unresolved: z.number().int().nonnegative(),
  publishedResolved: z.number().int().nonnegative(),
  localOnlyMatches: z.number().int().nonnegative(),
  crossFileEligible: z.number().int().nonnegative(),
  componentFamiliesUsed: z.number().int().nonnegative(),
  componentSetsUsed: z.number().int().nonnegative(),
  variantAssignments: z.number().int().nonnegative(),
  textAssignments: z.number().int().nonnegative(),
  booleanAssignments: z.number().int().nonnegative(),
  instanceSwapAssignments: z.number().int().nonnegative(),
  compositeResolutions: z.number().int().nonnegative(),
  coveredChildNodes: z.number().int().nonnegative(),
  averageConfidence: z.number().min(0).max(1),
  highConfidence: z.number().int().nonnegative(),
  mediumConfidence: z.number().int().nonnegative(),
  lowConfidence: z.number().int().nonnegative(),
  truncated: z.boolean().default(false)
});

export const ComponentResolverOptionsSchema = z.object({
  maxStructureNodes: z.number().int().positive().default(1500),
  maxCandidatesPerNode: z.number().int().positive().default(20),
  maxAlternatives: z.number().int().positive().default(5),
  automaticResolutionThreshold: z.number().min(0).max(1).default(0.85),
  reviewThreshold: z.number().min(0).max(1).default(0.65),
  maxEvidenceItems: z.number().int().positive().default(10),
  maxCompositeDepth: z.number().int().positive().default(5),
  enableCompositeResolution: z.boolean().default(true),
  requirePublishedForAutomaticResolution: z.boolean().default(true)
});

export const ComponentResolutionDiagnosticSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(["INFO", "WARNING", "ERROR"]),
  stage: z.enum([
    "INPUT",
    "INDEXING",
    "CANDIDATE_RETRIEVAL",
    "SCORING",
    "VARIANT_RESOLUTION",
    "PROPERTY_RESOLUTION",
    "COMPOSITE_RESOLUTION",
    "NORMALIZATION"
  ]),
  message: z.string().min(1).max(200),
  retryable: z.boolean().default(false),
  suggestedAction: z.string().max(200).optional(),
  safeContext: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .default({})
});

export const ComponentResolutionArtifactSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  version: z.literal("1"),
  runId: StableIdSchema,
  pageStructureId: StableIdSchema,
  pageStructureVersion: z.string().min(1),
  semanticInterfaceId: StableIdSchema.optional(),
  designSystemId: StableIdSchema,
  designSystemDiscoveryVersion: z.string().min(1),
  resolverVersion: z.string().min(1),
  options: ComponentResolverOptionsSchema,
  generatedAt: z.string().datetime(),
  resolutions: z.array(ComponentResolutionRecordSchema).default([]),
  unresolved: z.array(UnresolvedStructureRecordSchema).default([]),
  summary: ComponentResolutionSummarySchema,
  diagnostics: z.array(ComponentResolutionDiagnosticSchema).default([]),
  truncated: z.boolean().default(false)
});

export const DestinationAccessStatusSchema = z.enum([
  "READABLE",
  "NOT_FOUND",
  "PERMISSION_DENIED",
  "AUTHENTICATION_FAILED",
  "RATE_LIMITED",
  "TIMEOUT",
  "UNAVAILABLE",
  "UNKNOWN"
]);

export const DestinationWriteReadinessSchema = z.enum([
  "VERIFIED",
  "UNVERIFIED",
  "NOT_AVAILABLE",
  "UNKNOWN"
]);

export const DestinationLibraryAvailabilityStatusSchema = z.enum([
  "VERIFIED_AVAILABLE",
  "VERIFIED_UNAVAILABLE",
  "POTENTIALLY_AVAILABLE",
  "UNVERIFIED",
  "NOT_APPLICABLE",
  "UNKNOWN"
]);

export const DestinationComponentGenerationEligibilitySchema = z.enum([
  "READY",
  "READY_WITH_UNVERIFIED_DESTINATION",
  "REVIEW_REQUIRED",
  "BLOCKED_LOCAL_ONLY",
  "BLOCKED_MISSING_KEY",
  "BLOCKED_DESTINATION_UNAVAILABLE",
  "BLOCKED_RESOLUTION_UNRESOLVED",
  "NOT_APPLICABLE"
]);

export const DestinationComponentEligibilityStatusSchema = z.enum([
  "READY",
  "READY_WITH_UNVERIFIED_LIBRARY_ACCESS",
  "REVIEW_REQUIRED",
  "BLOCKED_LOCAL_ONLY",
  "BLOCKED_MISSING_COMPONENT_KEY",
  "BLOCKED_LIBRARY_UNAVAILABLE",
  "BLOCKED_RESOLUTION_UNRESOLVED",
  "NOT_APPLICABLE"
]);

export const DestinationOverallReadinessStatusSchema = z.enum([
  "READY",
  "READY_WITH_WARNINGS",
  "BLOCKED",
  "UNVERIFIED",
  "NOT_CONFIGURED"
]);

export const DestinationReadinessPolicySchema = z.object({
  requireReadableDestination: z.boolean().default(true),
  requireDifferentSourceAndDestination: z.boolean().default(true),
  requirePublishedComponentKeys: z.boolean().default(true),
  requireVerifiedLibraryAvailability: z.boolean().default(false),
  allowUnverifiedLibraryAvailability: z.boolean().default(true),
  unresolvedBlockingThreshold: z.number().int().nonnegative().default(1),
  reviewRequiredBlockingThreshold: z.number().int().nonnegative().default(2)
});

export const DestinationComponentEligibilityRecordSchema = z.object({
  resolutionId: StableIdSchema,
  structureNodeId: StableIdSchema,
  semanticElementId: StableIdSchema.optional(),
  semanticRole: z.string().min(1).max(64).optional(),
  componentName: z.string().min(1).optional(),
  componentSetName: z.string().min(1).optional(),
  componentKey: z.string().min(1).optional(),
  componentSetKey: z.string().min(1).optional(),
  componentKeyAvailable: z.boolean().default(false),
  publicationStatus: DesignSystemPublicationStatusSchema,
  publicationEvidence: FigmaComponentPublicationEvidenceSchema.optional(),
  phase4CrossFileEligible: z.boolean().default(false),
  destinationAvailability: DestinationLibraryAvailabilityStatusSchema,
  generationEligibility: DestinationComponentGenerationEligibilitySchema,
  destinationStatus: DestinationComponentEligibilityStatusSchema,
  blockingReasons: z.array(z.string().min(1).max(200)).default([]),
  warnings: z.array(z.string().min(1).max(200)).default([])
});

export const DestinationReadinessDiagnosticSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(["INFO", "WARNING", "ERROR"]),
  stage: z.enum([
    "URL_VALIDATION",
    "AUTHENTICATION",
    "FILE_METADATA",
    "SOURCE_DESTINATION_CHECK",
    "SOURCE_LIBRARY",
    "DESTINATION_LIBRARY",
    "WRITE_READINESS",
    "COMPONENT_ELIGIBILITY",
    "NORMALIZATION"
  ]),
  message: z.string().min(1).max(240),
  retryable: z.boolean().default(false),
  suggestedAction: z.string().max(240).optional(),
  safeContext: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .default({})
});

export const DestinationReadinessSummarySchema = z.object({
  overallStatus: DestinationOverallReadinessStatusSchema,
  readyComponents: z.number().int().nonnegative(),
  readyWithUnverifiedLibraryAccess: z.number().int().nonnegative(),
  blockedLocalOnly: z.number().int().nonnegative(),
  blockedMissingComponentKey: z.number().int().nonnegative(),
  blockedLibraryUnavailable: z.number().int().nonnegative(),
  reviewRequired: z.number().int().nonnegative(),
  unresolved: z.number().int().nonnegative(),
  notApplicable: z.number().int().nonnegative(),
  eligibleResolutionCount: z.number().int().nonnegative(),
  readableDestination: z.boolean().default(false),
  sameAsDesignSystem: z.boolean().default(false),
  sourcePublishedComponents: z.number().int().nonnegative(),
  sourcePublishedComponentSets: z.number().int().nonnegative(),
  crossFilePotential: z.boolean().default(false),
  truncated: z.boolean().default(false)
});

export const DestinationReadinessArtifactSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  version: z.literal("1"),
  runId: StableIdSchema,
  generatedAt: z.string().datetime(),
  designSystemId: StableIdSchema.optional(),
  componentResolutionId: StableIdSchema.optional(),
  policy: DestinationReadinessPolicySchema,
  destination: z.object({
    normalizedUrl: z.url(),
    fileKey: z.string().min(1),
    fileName: z.string().min(1).optional(),
    branchKey: z.string().min(1).optional(),
    nodeId: z.string().min(1).optional(),
    accessStatus: DestinationAccessStatusSchema,
    writeReadiness: DestinationWriteReadinessSchema,
    readable: z.boolean().default(false),
    sameAsDesignSystem: z.boolean().default(false),
    lastModified: z.string().datetime().optional(),
    version: z.string().min(1).optional()
  }),
  sourceLibrary: z.object({
    designSystemFileKey: z.string().min(1),
    publicationStatus: DesignSystemLibraryStatusSchema,
    publishedComponents: z.number().int().nonnegative(),
    publishedComponentSets: z.number().int().nonnegative(),
    crossFilePotential: z.boolean().default(false)
  }),
  libraryAvailability: z.object({
    status: DestinationLibraryAvailabilityStatusSchema,
    verified: z.boolean().default(false),
    explanation: z.string().min(1).max(240)
  }),
  componentEligibility: z.array(DestinationComponentEligibilityRecordSchema).default([]),
  summary: DestinationReadinessSummarySchema,
  diagnostics: z.array(DestinationReadinessDiagnosticSchema).default([]),
  truncated: z.boolean().default(false)
});

export const FigmaCatalogSearchQuerySchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  catalogId: StableIdSchema,
  textQuery: z.string().optional(),
  componentCategory: FigmaComponentCategorySchema.optional(),
  componentSetId: z.string().optional(),
  variantProperty: z.string().optional(),
  propertyType: z
    .enum(["boolean", "text", "instance-swap", "variant", "unknown"])
    .optional(),
  pageName: z.string().optional(),
  localOnly: z.boolean().optional(),
  publishedOnly: z.boolean().optional(),
  deprecatedOnly: z.boolean().optional(),
  nestedComponentKey: z.string().optional(),
  variableCollectionId: z.string().optional(),
  productExtensionOnly: z.boolean().optional()
});

export const FigmaCatalogSearchResultSchema = z.object({
  itemType: z.enum(["component", "component-set", "variable", "style"]),
  itemId: z.string().min(1),
  matchReason: z.string().min(1),
  matchedFields: z.array(z.string()),
  relevanceScore: z.number().min(0).max(1),
  sourceReference: FigmaNodeReferenceSchema.optional()
});

export const ComponentMatchStatusSchema = z.enum([
  "EXACT_MATCH",
  "STRUCTURAL_MATCH",
  "PARTIAL_MATCH",
  "NEAR_MATCH",
  "NO_MATCH",
  "LEGACY_PRODUCTION_PATTERN",
  "REQUIRES_HUMAN_REVIEW"
]);

export const AdaptationTypeSchema = z.enum([
  "USE_EXISTING_VARIANT",
  "CHANGE_COMPONENT_PROPERTIES",
  "APPLY_EXISTING_VARIABLE_MODE",
  "APPLY_VARIABLE_OVERRIDES",
  "ADD_VARIABLE_MODE",
  "ADD_COMPONENT_VARIANT",
  "COMPOSE_FROM_EXISTING_COMPONENTS",
  "CREATE_PRODUCT_EXTENSION",
  "CREATE_CANDIDATE_COMPONENT",
  "NORMALIZE_TO_EXISTING_DESIGN_SYSTEM",
  "PRESERVE_PRODUCTION_DIFFERENCE",
  "REQUIRES_DESIGN_REVIEW"
]);

export const VisualDifferenceSeveritySchema = z.enum([
  "NEGLIGIBLE",
  "CONFIGURABLE",
  "MODERATE",
  "MAJOR",
  "INCOMPATIBLE",
  "UNKNOWN"
]);

export const MatchingEvidenceSchema = z.object({
  source: z.enum([
    "SEMANTIC",
    "STRUCTURAL",
    "BEHAVIORAL",
    "PROPERTY",
    "VARIANT",
    "VISUAL",
    "CONTEXT",
    "GOVERNANCE",
    "HEURISTIC",
    "AI_REVIEW"
  ]),
  detail: z.string().min(1),
  relatedProductionElementIds: z.array(StableIdSchema).default([]),
  relatedFigmaComponentIds: z.array(z.string()).default([]),
  ruleId: z.string().optional()
});

export const MatchDifferenceSchema = z.object({
  field: z.string().min(1),
  productionValue: z.string().optional(),
  designSystemValue: z.string().optional(),
  severity: VisualDifferenceSeveritySchema.default("UNKNOWN"),
  note: z.string().optional()
});

export const MatchDimensionScoreBreakdownSchema = z.object({
  semanticCompatibility: z.number().min(0).max(1),
  structuralCompatibility: z.number().min(0).max(1),
  behavioralCompatibility: z.number().min(0).max(1),
  propertyCompatibility: z.number().min(0).max(1),
  variantCompatibility: z.number().min(0).max(1),
  visualCompatibility: z.number().min(0).max(1),
  contextCompatibility: z.number().min(0).max(1),
  governanceCompatibility: z.number().min(0).max(1)
});

export const MatchDimensionWeightSchema = z.object({
  semanticCompatibility: z.number().min(0).max(1).default(0.25),
  structuralCompatibility: z.number().min(0).max(1).default(0.25),
  behavioralCompatibility: z.number().min(0).max(1).default(0.15),
  propertyCompatibility: z.number().min(0).max(1).default(0.15),
  variantCompatibility: z.number().min(0).max(1).default(0.05),
  visualCompatibility: z.number().min(0).max(1).default(0.1),
  contextCompatibility: z.number().min(0).max(1).default(0.03),
  governanceCompatibility: z.number().min(0).max(1).default(0.02)
});

export const MatchScoreSchema = z.object({
  overall: z.number().min(0).max(1),
  confidenceLevel: ClassificationConfidenceLevelSchema,
  breakdown: MatchDimensionScoreBreakdownSchema,
  weights: MatchDimensionWeightSchema
});

export const MatchingCandidateSchema = z.object({
  candidateId: StableIdSchema,
  productionElementId: StableIdSchema,
  figmaComponentId: z.string().min(1),
  figmaComponentKey: z.string().optional(),
  figmaComponentSetId: z.string().optional(),
  candidateCategory: FigmaComponentCategorySchema,
  retrievalReasons: z.array(z.string()).default([]),
  retrievalStage: z.enum([
    "CATEGORY_FILTER",
    "SEMANTIC_FILTER",
    "STRUCTURAL_RETRIEVAL",
    "VISUAL_RETRIEVAL",
    "TEXT_SEARCH"
  ]),
  preliminaryScore: z.number().min(0).max(1),
  sourceCatalogVersion: z.string().min(1),
  supportedProperties: z.array(z.string()).default([]),
  missingProperties: z.array(z.string()).default([]),
  extraProperties: z.array(z.string()).default([]),
  compatibleOverrides: z.array(z.string()).default([]),
  unsupportedRequirements: z.array(z.string()).default([])
});

export const MatchCandidateEvaluationSchema = z.object({
  candidate: MatchingCandidateSchema,
  status: ComponentMatchStatusSchema,
  score: MatchScoreSchema,
  positiveEvidence: z.array(MatchingEvidenceSchema).default([]),
  negativeEvidence: z.array(MatchingEvidenceSchema).default([]),
  contradictoryEvidence: z.array(MatchingEvidenceSchema).default([]),
  missingEvidence: z.array(z.string()).default([]),
  differences: z.array(MatchDifferenceSchema).default([]),
  reviewRequired: z.boolean().default(false)
});

export const AdaptationRecommendationSchema = z.object({
  adaptationId: StableIdSchema,
  type: AdaptationTypeSchema,
  reason: z.string().min(1),
  affectedProductionElements: z.array(StableIdSchema).default([]),
  targetFigmaComponents: z.array(z.string()).default([]),
  requiredProperties: z.array(z.string()).default([]),
  requiredVariables: z.array(z.string()).default([]),
  requiredVariants: z.array(z.string()).default([]),
  expectedVisualImpact: VisualDifferenceSeveritySchema.default("UNKNOWN"),
  governanceImpact: z.enum(["LOW", "MEDIUM", "HIGH"]).default("LOW"),
  reviewRequired: z.boolean().default(false),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("MEDIUM")
});

export const ComponentMatchRequestSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  matchingId: StableIdSchema,
  classificationId: StableIdSchema,
  normalizationId: StableIdSchema,
  captureId: StableIdSchema,
  figmaCatalogId: StableIdSchema,
  figmaCatalogVersion: z.string().min(1),
  projectId: StableIdSchema,
  productId: StableIdSchema,
  matchingOptions: z.object({
    minimumCandidateScore: z.number().min(0).max(1).default(0.45),
    maximumCandidatesPerElement: z.number().int().positive().default(5),
    includeAlternativeCandidates: z.boolean().default(true),
    enableVisualComparison: z.boolean().default(true),
    enableCompoundMatching: z.boolean().default(true),
    enableProductSpecificMatching: z.boolean().default(true),
    enableLegacyDetection: z.boolean().default(true),
    enableHeuristicMatching: z.boolean().default(true),
    enableAIReview: z.boolean().default(false),
    humanReviewThreshold: z.number().min(0).max(1).default(0.7),
    preferredProductTheme: z.string().optional(),
    allowedComponentScopes: z.array(z.enum(["core", "product", "local", "deprecated"])).default([
      "core",
      "product",
      "local"
    ]),
    excludedComponentScopes: z.array(z.enum(["core", "product", "local", "deprecated"])).default([])
  }),
  matchingRuleSetVersion: z.string().min(1).default("1.0.0"),
  requestCorrelationId: z.string().min(1).optional(),
  forceRefresh: z.boolean().default(false)
});

export const ElementMatchResultSchema = z.object({
  id: StableIdSchema,
  productionElementId: StableIdSchema,
  classificationElementId: StableIdSchema,
  sourceElementIds: z.array(StableIdSchema).default([]),
  status: ComponentMatchStatusSchema,
  bestCandidate: MatchCandidateEvaluationSchema.optional(),
  alternativeCandidates: z.array(MatchCandidateEvaluationSchema).default([]),
  adaptationRecommendations: z.array(AdaptationRecommendationSchema).default([]),
  traceability: SourceTraceabilityDetailSchema,
  reviewRequired: z.boolean().default(false)
});

export const CompoundMatchResultSchema = z.object({
  id: StableIdSchema,
  compoundId: StableIdSchema,
  rootElementId: StableIdSchema,
  memberElementIds: z.array(StableIdSchema).default([]),
  status: ComponentMatchStatusSchema,
  matchedComponentIds: z.array(z.string()).default([]),
  evidence: z.array(MatchingEvidenceSchema).default([]),
  adaptationRecommendations: z.array(AdaptationRecommendationSchema).default([]),
  reviewRequired: z.boolean().default(false)
});

export const PatternMatchResultSchema = z.object({
  id: StableIdSchema,
  patternId: StableIdSchema,
  status: ComponentMatchStatusSchema,
  matchedComponentIds: z.array(z.string()).default([]),
  consistencyNotes: z.array(z.string()).default([]),
  evidence: z.array(MatchingEvidenceSchema).default([]),
  reviewRequired: z.boolean().default(false)
});

export const ComponentMatchSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  matchingId: StableIdSchema,
  classificationId: StableIdSchema,
  normalizationId: StableIdSchema,
  captureId: StableIdSchema,
  figmaCatalogId: StableIdSchema,
  figmaCatalogVersion: z.string().min(1),
  projectId: StableIdSchema,
  productId: StableIdSchema,
  elementMatches: z.array(ElementMatchResultSchema).default([]),
  compoundMatches: z.array(CompoundMatchResultSchema).default([]),
  patternMatches: z.array(PatternMatchResultSchema).default([]),
  designSystemGaps: z.array(z.lazy(() => DesignSystemGapSchema)).default([]),
  legacyFindings: z.array(z.lazy(() => LegacyFindingSchema)).default([]),
  reviewItems: z.array(z.lazy(() => MatchReviewItemSchema)).default([]),
  overrides: z.array(z.lazy(() => MatchOverrideSchema)).default([]),
  statistics: z.object({
    totalClassifiedProductionElements: z.number().int().nonnegative(),
    matchableElements: z.number().int().nonnegative(),
    exactMatches: z.number().int().nonnegative(),
    structuralMatches: z.number().int().nonnegative(),
    partialMatches: z.number().int().nonnegative(),
    nearMatches: z.number().int().nonnegative(),
    noMatches: z.number().int().nonnegative(),
    legacyProductionPatterns: z.number().int().nonnegative(),
    reviewRequiredElements: z.number().int().nonnegative(),
    existingComponentReuseRate: z.number().min(0).max(1),
    existingComponentAdaptationRate: z.number().min(0).max(1),
    composedComponentRate: z.number().min(0).max(1),
    candidateComponentRate: z.number().min(0).max(1),
    unresolvedRate: z.number().min(0).max(1),
    highConfidenceMatches: z.number().int().nonnegative(),
    mediumConfidenceMatches: z.number().int().nonnegative(),
    lowConfidenceMatches: z.number().int().nonnegative(),
    unknownConfidenceMatches: z.number().int().nonnegative()
  }),
  warnings: z.array(z.string()).default([]),
  matchingRuleSetVersion: z.string().min(1),
  matchingRulesUsed: z.array(z.string()).default([]),
  matchingEngineVersion: z.string().min(1),
  classificationRuleSetVersion: z.string().min(1),
  reportId: StableIdSchema.optional(),
  createdAt: z.string().datetime(),
  status: ClassificationStatusSchema
});

export const DesignSystemGapTypeSchema = z.enum([
  "MISSING_COMPONENT",
  "MISSING_VARIANT",
  "MISSING_PROPERTY",
  "MISSING_STATE",
  "MISSING_VARIABLE",
  "MISSING_VARIABLE_MODE",
  "MISSING_PRODUCT_EXTENSION",
  "INCOMPLETE_COMPONENT_SET",
  "STRUCTURAL_INCOMPATIBILITY",
  "BEHAVIORAL_INCOMPATIBILITY",
  "VISUAL_THEME_GAP",
  "DEPRECATED_ONLY_MATCH",
  "UNKNOWN_GAP"
]);

export const DesignSystemGapSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  type: DesignSystemGapTypeSchema,
  productionElementIds: z.array(StableIdSchema).default([]),
  relatedFigmaComponentIds: z.array(z.string()).default([]),
  description: z.string().min(1),
  evidence: z.array(MatchingEvidenceSchema).default([]),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("MEDIUM"),
  recommendedAction: z.string().min(1),
  governanceImpact: z.enum(["LOW", "MEDIUM", "HIGH"]).default("LOW"),
  reviewRequired: z.boolean().default(false)
});

export const LegacyFindingSchema = z.object({
  id: StableIdSchema,
  legacyFindingId: StableIdSchema,
  productionElementIds: z.array(StableIdSchema).default([]),
  recommendedFigmaComponent: z.string().optional(),
  observedDifferences: z.array(MatchDifferenceSchema).default([]),
  evidence: z.array(MatchingEvidenceSchema).default([]),
  confidence: ClassificationConfidenceLevelSchema,
  normalizationRecommendation: z.string().min(1),
  visualFidelityImpact: VisualDifferenceSeveritySchema.default("UNKNOWN"),
  reviewRequired: z.boolean().default(true)
});

export const MatchReviewItemSchema = z.object({
  reviewId: StableIdSchema,
  productionElementIds: z.array(StableIdSchema).default([]),
  candidateMatches: z.array(z.string()).default([]),
  recommendedMatch: z.string().optional(),
  reason: z.string().min(1),
  evidence: z.array(MatchingEvidenceSchema).default([]),
  impact: z.string().min(1),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("MEDIUM"),
  status: z.enum(["PENDING", "APPROVED", "CHANGED", "REJECTED", "DEFERRED"]).default("PENDING")
});

export const MatchOverrideSchema = z.object({
  overrideId: StableIdSchema,
  matchingId: StableIdSchema,
  productionElementIds: z.array(StableIdSchema).default([]),
  originalMatch: z.string().optional(),
  approvedFigmaComponentId: z.string().optional(),
  approvedStatus: ComponentMatchStatusSchema.optional(),
  approvedAdaptation: AdaptationRecommendationSchema.optional(),
  reason: z.string().min(1),
  reviewerReference: z.string().min(1).optional(),
  createdAt: z.string().datetime(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).default("PENDING")
});

export const ComponentMatchReportSchema = z.object({
  id: StableIdSchema,
  matchingId: StableIdSchema,
  classificationId: StableIdSchema,
  figmaCatalogId: StableIdSchema,
  figmaCatalogVersion: z.string().min(1),
  overallCoverage: z.object({
    totalClassifiedProductionElements: z.number().int().nonnegative(),
    matchableElements: z.number().int().nonnegative(),
    exactMatches: z.number().int().nonnegative(),
    structuralMatches: z.number().int().nonnegative(),
    partialMatches: z.number().int().nonnegative(),
    nearMatches: z.number().int().nonnegative(),
    noMatches: z.number().int().nonnegative(),
    legacyProductionPatterns: z.number().int().nonnegative(),
    reviewRequiredElements: z.number().int().nonnegative()
  }),
  designSystemReuse: z.object({
    existingComponentReuseRate: z.number().min(0).max(1),
    existingComponentAdaptationRate: z.number().min(0).max(1),
    composedComponentRate: z.number().min(0).max(1),
    candidateComponentRate: z.number().min(0).max(1),
    unresolvedRate: z.number().min(0).max(1)
  }),
  matchConfidence: z.object({
    highConfidenceMatches: z.number().int().nonnegative(),
    mediumConfidenceMatches: z.number().int().nonnegative(),
    lowConfidenceMatches: z.number().int().nonnegative(),
    unknownConfidenceMatches: z.number().int().nonnegative()
  }),
  adaptationRequirements: z.record(z.string(), z.number().int().nonnegative()).default({}),
  designSystemGaps: z.record(z.string(), z.number().int().nonnegative()).default({}),
  legacyFindings: z.object({
    likelyImplementationInconsistencies: z.number().int().nonnegative(),
    deprecatedProductionPatterns: z.number().int().nonnegative(),
    rawValuesBypassingSystem: z.number().int().nonnegative(),
    missingAccessibilityBehavior: z.number().int().nonnegative(),
    outdatedComponentStructures: z.number().int().nonnegative()
  }),
  humanReview: z.object({
    totalReviewItems: z.number().int().nonnegative(),
    highPriorityDecisions: z.number().int().nonnegative(),
    blockedMatches: z.number().int().nonnegative(),
    productSpecificDecisions: z.number().int().nonnegative(),
    governanceImpactingDecisions: z.number().int().nonnegative()
  }),
  stageDurations: z.array(StageDurationSchema).default([])
});

export const AnalysisRunStatusSchema = z.enum([
  "DRAFT",
  "VALIDATING",
  "READY",
  "QUEUED",
  "RUNNING",
  "PARTIALLY_COMPLETED",
  "REVIEW_REQUIRED",
  "COMPLETED",
  "FAILED",
  "CANCELLED"
]);

export const AnalysisRunStageTypeSchema = z.enum([
  "INPUT_VALIDATION",
  "PRODUCTION_CAPTURE",
  "PAGE_STRUCTURE_UNDERSTANDING",
  "SEMANTIC_INTERFACE_GROUPING",
  "DESIGN_SYSTEM_DISCOVERY",
  "COMPONENT_INSTANCE_RESOLUTION",
  "DESTINATION_FIGMA_READINESS",
  "RECONSTRUCTION_MANIFEST",
  "FIGMA_DESIGN_GENERATION",
  "UI_NORMALIZATION",
  "UI_CLASSIFICATION",
  "FIGMA_CATALOG_LOADING",
  "COMPONENT_MATCHING",
  "REPORT_GENERATION"
]);

export const AnalysisRunStageStatusSchema = z.enum([
  "PENDING",
  "QUEUED",
  "RUNNING",
  "COMPLETED",
  "PARTIALLY_COMPLETED",
  "FAILED",
  "SKIPPED",
  "CANCELLED"
]);

export const AnalysisRunModeSchema = z.enum(["FIXTURE", "REAL"]);

export const AnalysisRunFailureSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  retryable: z.boolean().default(false),
  stageType: AnalysisRunStageTypeSchema,
  occurredAt: z.string().datetime(),
  details: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).default({})
});

export const AnalysisRunArtifactReferenceSchema = z.object({
  id: StableIdSchema,
  artifactType: z.enum([
    "CAPTURE_SUMMARY",
    "VIEWPORT_SCREENSHOT",
    "FULL_PAGE_SCREENSHOT",
    "RAW_CAPTURE_JSON",
    "HTML_SNAPSHOT",
    "PAGE_STRUCTURE_ARTIFACT",
    "SEMANTIC_INTERFACE_ARTIFACT",
    "DESIGN_SYSTEM_DISCOVERY_ARTIFACT",
    "COMPONENT_RESOLUTION_ARTIFACT",
    "DESTINATION_READINESS_ARTIFACT",
    "RECONSTRUCTION_MANIFEST_ARTIFACT",
    "FIGMA_DESIGN_GENERATION_ARTIFACT",
    "NORMALIZED_UI_TREE",
    "CLASSIFICATION_RESULT",
    "MATCHING_RESULT",
    "ANALYSIS_JSON_EXPORT",
    "ANALYSIS_MARKDOWN_REPORT",
    "ANALYSIS_SUMMARY"
  ]),
  referenceId: z.string().min(1),
  label: z.string().min(1),
  contentType: z.string().min(1),
  path: z.string().optional(),
  createdAt: z.string().datetime()
});

export const FigmaSourceConfigurationSchema = z.object({
  sourceType: z.enum(["fixture", "file-key", "cached-catalog"]),
  fileKey: z.string().optional(),
  catalogId: StableIdSchema.optional(),
  allowCachedCatalog: z.boolean().default(true),
  forceRefresh: z.boolean().default(false),
  originalUrl: z.url().optional(),
  fileName: z.string().min(1).optional()
});

export const DestinationFigmaSourceConfigurationSchema = z.object({
  normalizedUrl: z.url(),
  fileKey: z.string().min(1),
  fileLabel: z.string().min(1).optional(),
  branchKey: z.string().min(1).optional(),
  nodeId: z.string().min(1).optional()
});

export const RealAnalysisSourceReferenceSchema = z.object({
  originalUrl: z.url(),
  fileKey: z.string().min(1),
  fileName: z.string().min(1).optional()
});

export const RealAnalysisSourceBindingSchema = z.object({
  version: z.literal("1"),
  runId: StableIdSchema,
  productionUrl: z.url(),
  designSystem: RealAnalysisSourceReferenceSchema,
  destination: RealAnalysisSourceReferenceSchema.optional(),
  source: z.enum(["USER_SUBMITTED", "DEVELOPMENT_DEFAULT"])
});

export const AnalysisRunConfigurationSchema = z.object({
  mode: AnalysisRunModeSchema.default("FIXTURE"),
  projectId: StableIdSchema,
  productId: StableIdSchema,
  productionUrl: z.url(),
  viewport: ViewportConfigurationSchema,
  authenticationReference: CaptureAuthenticationReferenceSchema.optional(),
  figmaSource: FigmaSourceConfigurationSchema,
  destinationFigma: DestinationFigmaSourceConfigurationSchema.optional(),
  realSourceBinding: RealAnalysisSourceBindingSchema.optional(),
  captureConfiguration: z.object({
    captureMode: CaptureModeSchema.default("VIEWPORT"),
    waitStrategy: z.enum(["load", "domcontentloaded", "networkidle"]).default(
      "domcontentloaded"
    ),
    timeoutMs: z.number().int().positive().default(45000),
    fixedDelayMs: z.number().int().nonnegative().default(2000),
    readySelector: z.string().min(1).optional(),
    targetSelectors: z.array(z.string()).default([]),
    excludedSelectors: z.array(z.string()).default([]),
    maskedSelectors: z.array(z.string()).default([]),
    textPrivacyPolicy: SensitiveDataPolicySchema.default({
      textPolicy: "REDACTED_TEXT",
      patterns: [],
      maskSelectors: [],
      redactQueryParams: true
    }),
    diagnosticMode: z.boolean().default(false)
  }),
  normalizationConfiguration: z.object({
    simplifyWrappers: z.boolean().default(true),
    detectRepeatedPatterns: z.boolean().default(true),
    detectPageRegions: z.boolean().default(true),
    preserveRawEvidence: z.boolean().default(true)
  }),
  classificationConfiguration: z.object({
    minimumConfidence: z.number().min(0).max(1).default(0.45),
    reviewThreshold: z.number().min(0).max(1).default(0.65),
    includeAlternativeCandidates: z.boolean().default(true)
  }),
  matchingConfiguration: z.object({
    minimumCandidateScore: z.number().min(0).max(1).default(0.45),
    maximumCandidatesPerElement: z.number().int().positive().default(5),
    forceCatalogRefresh: z.boolean().default(false),
    productTheme: z.string().optional(),
    diagnosticMode: z.boolean().default(false)
  })
});

export const AnalysisRunRequestSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  analysisRunId: StableIdSchema,
  configuration: AnalysisRunConfigurationSchema,
  createdByReference: z.string().min(1).default("system"),
  requestCorrelationId: z.string().min(1).optional(),
  pipelineVersion: z.string().min(1).default("1.0.0")
});

export const AnalysisRunStageSchema = z.object({
  stageId: StableIdSchema,
  stageType: AnalysisRunStageTypeSchema,
  status: AnalysisRunStageStatusSchema,
  progress: z.number().min(0).max(1).nullable().default(null),
  startedAt: z.string().datetime().optional(),
  completedAt: z.string().datetime().optional(),
  durationMs: z.number().int().nonnegative().optional(),
  inputReferences: z.array(z.string()).default([]),
  outputReferences: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
  failures: z.array(AnalysisRunFailureSchema).default([]),
  retryable: z.boolean().default(false),
  attemptCount: z.number().int().positive().default(1)
});

export const AnalysisRunProgressSchema = z.object({
  analysisRunId: StableIdSchema,
  status: AnalysisRunStatusSchema,
  currentStage: AnalysisRunStageTypeSchema.optional(),
  completedStageCount: z.number().int().nonnegative().default(0),
  totalStageCount: z.number().int().positive().default(13),
  warningCount: z.number().int().nonnegative().default(0),
  blockingIssueCount: z.number().int().nonnegative().default(0),
  reviewItemCount: z.number().int().nonnegative().default(0),
  progressRatio: z.number().min(0).max(1).default(0)
});

export const AnalysisRunSummarySchema = z.object({
  analysisRunId: StableIdSchema,
  projectId: StableIdSchema,
  productId: StableIdSchema,
  productionUrl: z.url(),
  viewport: ViewportConfigurationSchema,
  figmaSource: FigmaSourceConfigurationSchema,
  realSourceBinding: RealAnalysisSourceBindingSchema.optional(),
  captureCoverage: z.object({
    capturedElementCount: z.number().int().nonnegative().default(0),
    visibleElementCount: z.number().int().nonnegative().default(0),
    truncatedElementCount: z.number().int().nonnegative().default(0),
    warningCount: z.number().int().nonnegative().default(0)
  }),
  classificationCoverage: z.object({
    classifiedElementCount: z.number().int().nonnegative().default(0),
    classificationCoverageRate: z.number().min(0).max(1).default(0),
    unknownRate: z.number().min(0).max(1).default(0),
    lowConfidenceRate: z.number().min(0).max(1).default(0),
    compoundComponentCount: z.number().int().nonnegative().default(0)
  }),
  matchingCoverage: z.object({
    exactMatchRate: z.number().min(0).max(1).default(0),
    structuralMatchRate: z.number().min(0).max(1).default(0),
    partialMatchRate: z.number().min(0).max(1).default(0),
    nearMatchRate: z.number().min(0).max(1).default(0),
    noMatchRate: z.number().min(0).max(1).default(0),
    reviewRequiredRate: z.number().min(0).max(1).default(0)
  }),
  designSystemMetrics: z.object({
    existingComponentReuseRate: z.number().min(0).max(1).default(0),
    existingComponentAdaptationRate: z.number().min(0).max(1).default(0),
    composedComponentRate: z.number().min(0).max(1).default(0),
    candidateComponentRate: z.number().min(0).max(1).default(0),
    legacyFindingCount: z.number().int().nonnegative().default(0),
    designSystemGapCount: z.number().int().nonnegative().default(0)
  }),
  warningCount: z.number().int().nonnegative().default(0),
  blockingIssueCount: z.number().int().nonnegative().default(0),
  reviewItemCount: z.number().int().nonnegative().default(0),
  durationMs: z.number().int().nonnegative().default(0)
});

export const AnalysisExportSchema = z.object({
  id: StableIdSchema,
  analysisRunId: StableIdSchema,
  format: z.enum(["json", "markdown"]),
  path: z.string().min(1),
  contentType: z.string().min(1),
  createdAt: z.string().datetime(),
  redacted: z.boolean().default(true)
});

export const ReviewDecisionActionSchema = z.enum([
  "APPROVE_RECOMMENDATION",
  "SELECT_ALTERNATIVE",
  "MARK_AS_NO_MATCH",
  "DEFER",
  "REJECT_RECOMMENDATION"
]);

export const AnalysisReviewDecisionSchema = z.object({
  id: StableIdSchema,
  analysisRunId: StableIdSchema,
  reviewItemId: StableIdSchema,
  action: ReviewDecisionActionSchema,
  rationale: z.string().min(1),
  selectedCandidateId: z.string().optional(),
  createdByReference: z.string().min(1).default("reviewer"),
  createdAt: z.string().datetime()
});

export const AnalysisRunReportSchema = z.object({
  id: StableIdSchema,
  analysisRunId: StableIdSchema,
  summary: AnalysisRunSummarySchema,
  executiveSummary: z.object({
    verifiedData: z.array(z.string()).default([]),
    deterministicInference: z.array(z.string()).default([]),
    heuristicRecommendation: z.array(z.string()).default([]),
    humanDecision: z.array(z.string()).default([]),
    unknowns: z.array(z.string()).default([])
  }),
  generatedAt: z.string().datetime(),
  stageDurations: z.array(StageDurationSchema).default([])
});

export const AnalysisRunSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  analysisRunId: StableIdSchema,
  projectId: StableIdSchema,
  productId: StableIdSchema,
  productionUrl: z.url(),
  viewport: ViewportConfigurationSchema,
  authenticationReference: CaptureAuthenticationReferenceSchema.optional(),
  figmaSource: FigmaSourceConfigurationSchema,
  destinationFigma: DestinationFigmaSourceConfigurationSchema.optional(),
  realSourceBinding: RealAnalysisSourceBindingSchema.optional(),
  captureConfiguration: AnalysisRunConfigurationSchema.shape.captureConfiguration,
  normalizationConfiguration: AnalysisRunConfigurationSchema.shape.normalizationConfiguration,
  classificationConfiguration: AnalysisRunConfigurationSchema.shape.classificationConfiguration,
  matchingConfiguration: AnalysisRunConfigurationSchema.shape.matchingConfiguration,
  mode: AnalysisRunModeSchema.default("FIXTURE"),
  status: AnalysisRunStatusSchema,
  currentStage: AnalysisRunStageTypeSchema.optional(),
  stages: z.array(AnalysisRunStageSchema).default([]),
  artifactReferences: z.array(AnalysisRunArtifactReferenceSchema).default([]),
  createdAt: z.string().datetime(),
  startedAt: z.string().datetime().optional(),
  completedAt: z.string().datetime().optional(),
  createdByReference: z.string().min(1),
  schemaVersionTag: SchemaVersionSchema.optional(),
  pipelineVersion: z.string().min(1),
  requestCorrelationId: z.string().min(1).optional(),
  captureId: StableIdSchema.optional(),
  structureId: StableIdSchema.optional(),
  semanticInterfaceId: StableIdSchema.optional(),
  designSystemId: StableIdSchema.optional(),
  componentResolutionId: StableIdSchema.optional(),
  destinationReadinessId: StableIdSchema.optional(),
  reconstructionManifestId: StableIdSchema.optional(),
  figmaDesignGenerationId: StableIdSchema.optional(),
  normalizationId: StableIdSchema.optional(),
  classificationId: StableIdSchema.optional(),
  catalogId: StableIdSchema.optional(),
  matchId: StableIdSchema.optional(),
  reportId: StableIdSchema.optional(),
  exports: z.array(AnalysisExportSchema).default([]),
  reviewDecisionIds: z.array(StableIdSchema).default([])
});

export const GovernanceDecisionStatusSchema = z.enum([
  "PENDING_REVIEW",
  "APPROVED",
  "APPROVED_WITH_CHANGES",
  "REJECTED",
  "DEFERRED",
  "SUPERSEDED"
]);

export const ReviewCommentSchema = z.object({
  id: StableIdSchema,
  author: z.string().min(1),
  message: z.string().min(1),
  createdAt: z.string().datetime()
});

export const AuditEntrySchema = z.object({
  id: StableIdSchema,
  action: z.string().min(1),
  actor: z.string().min(1),
  createdAt: z.string().datetime()
});

export const GovernanceDecisionSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  gapId: StableIdSchema,
  status: GovernanceDecisionStatusSchema,
  comments: z.array(ReviewCommentSchema),
  auditTrail: z.array(AuditEntrySchema)
});

export const ReconstructionManifestStatusSchema = z.enum([
  "READY",
  "READY_WITH_WARNINGS",
  "REVIEW_REQUIRED",
  "BLOCKED",
  "NOT_CONFIGURED"
]);

export const ReconstructionManifestNodeKindSchema = z.enum([
  "ROOT_FRAME",
  "FRAME",
  "AUTO_LAYOUT_FRAME",
  "COMPONENT_INSTANCE",
  "TEXT",
  "IMAGE",
  "RECTANGLE",
  "DIVIDER",
  "PLACEHOLDER",
  "SKIP"
]);

export const ReconstructionCreationStrategySchema = z.enum([
  "CREATE_PRIMITIVE",
  "CREATE_LINKED_COMPONENT_INSTANCE",
  "CREATE_TEXT_NODE",
  "CREATE_IMAGE_NODE",
  "CREATE_PLACEHOLDER",
  "SKIP_COVERED_BY_PARENT",
  "BLOCKED"
]);

export const ReconstructionManifestDiagnosticSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(["INFO", "WARNING", "ERROR"]),
  stage: z.enum([
    "INPUT",
    "TREE_PLANNING",
    "COMPONENT_PLANNING",
    "LAYOUT_PLANNING",
    "CONTENT_PLANNING",
    "FALLBACK_PLANNING",
    "OPERATION_PLANNING",
    "VERIFICATION_PLANNING",
    "NORMALIZATION"
  ]),
  message: z.string().min(1).max(240),
  retryable: z.boolean().default(false),
  suggestedAction: z.string().max(240).optional(),
  safeContext: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .default({})
});

export const ReconstructionManifestOptionsSchema = z.object({
  allowUnverifiedDestinationLibrary: z.boolean().default(true),
  allowReviewRequiredComponents: z.boolean().default(false),
  allowPrimitiveFallbacks: z.boolean().default(true),
  allowMeaningfulPlaceholders: z.boolean().default(true),
  maximumManifestNodes: z.number().int().positive().default(2000),
  maximumDepth: z.number().int().positive().default(30),
  maximumOperations: z.number().int().positive().default(10000),
  blockingUnresolvedThreshold: z.number().int().nonnegative().default(1),
  reviewRequiredThreshold: z.number().int().nonnegative().default(1)
});

export const ReconstructionDestinationPlanSchema = z.object({
  destinationFileKeyReference: z.string().min(1),
  destinationFileName: z.string().min(1).optional(),
  proposedPageName: z.string().min(1).max(120),
  proposedSectionName: z.string().min(1).max(120),
  proposedRootFrameName: z.string().min(1).max(120),
  destinationReadiness: z.enum([
    "READY",
    "READY_WITH_WARNINGS",
    "UNVERIFIED",
    "BLOCKED"
  ]),
  generationAllowed: z.boolean().default(false),
  blockingReasons: z.array(z.string().min(1).max(160)).default([]),
  warnings: z.array(z.string().min(1).max(160)).default([])
});

export const ReconstructionGeometryPlanSchema = z.object({
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
  widthBehavior: z.enum(["FIXED", "HUG", "FILL", "UNKNOWN"]).default("UNKNOWN"),
  heightBehavior: z.enum(["FIXED", "HUG", "FILL", "UNKNOWN"]).default("UNKNOWN"),
  minWidth: z.number().nonnegative().optional(),
  maxWidth: z.number().nonnegative().optional(),
  minHeight: z.number().nonnegative().optional(),
  maxHeight: z.number().nonnegative().optional(),
  aspectRatio: z.number().positive().optional()
});

export const ReconstructionPaddingSchema = z.object({
  top: z.number().nonnegative(),
  right: z.number().nonnegative(),
  bottom: z.number().nonnegative(),
  left: z.number().nonnegative()
});

export const ReconstructionAlignmentSchema = z.object({
  primary: z.enum(["START", "CENTER", "END", "SPACE_BETWEEN"]).optional(),
  counter: z.enum(["START", "CENTER", "END", "STRETCH"]).optional()
});

export const ReconstructionLayoutPlanSchema = z.object({
  mode: z.enum(["HORIZONTAL", "VERTICAL", "FREE", "NONE"]).default("NONE"),
  primaryAxisSizing: z.enum(["FIXED", "HUG", "FILL", "UNKNOWN"]).default("UNKNOWN"),
  counterAxisSizing: z.enum(["FIXED", "HUG", "FILL", "UNKNOWN"]).default("UNKNOWN"),
  gap: z.number().nonnegative().optional(),
  padding: ReconstructionPaddingSchema.optional(),
  alignment: ReconstructionAlignmentSchema.optional(),
  wrap: z.boolean().optional(),
  clipContent: z.boolean().optional(),
  absolutePositioning: z.boolean().optional(),
  x: z.number().optional(),
  y: z.number().optional()
});

export const ReconstructionAppearancePlanSchema = z.object({
  background: z.string().min(1).max(80).optional(),
  borderColor: z.string().min(1).max(80).optional(),
  borderWidth: z.number().nonnegative().optional(),
  borderRadius: z.number().nonnegative().optional(),
  opacity: z.number().min(0).max(1).optional(),
  shadow: z
    .object({
      x: z.number(),
      y: z.number(),
      blur: z.number().nonnegative(),
      spread: z.number().optional(),
      opacity: z.number().min(0).max(1)
    })
    .optional(),
  clipContent: z.boolean().optional()
});

export const ReconstructionPropertyAssignmentSchema = z.object({
  propertyName: z.string().min(1),
  propertyType: z.enum(["TEXT", "BOOLEAN", "VARIANT", "INSTANCE_SWAP"]),
  value: z.union([z.string(), z.boolean()]),
  confidence: z.number().min(0).max(1),
  sourceStructureNodeIds: z.array(StableIdSchema).default([]),
  required: z.boolean().default(false)
});

export const ReconstructionTextAssignmentSchema = z.object({
  targetName: z.string().min(1),
  value: z.string().min(0).max(160),
  targetPropertyName: z.string().min(1).optional(),
  targetNodeReference: z.string().min(1).optional(),
  confidence: z.number().min(0).max(1),
  redacted: z.boolean().default(false)
});

export const ReconstructionInstanceSwapAssignmentSchema = z.object({
  propertyName: z.string().min(1),
  preferredComponentId: StableIdSchema.optional(),
  preferredComponentName: z.string().min(1).optional(),
  preferredComponentKey: z.string().min(1).optional(),
  confidence: z.number().min(0).max(1),
  warning: z.string().min(1).max(160).optional()
});

export const ReconstructionComponentPlanSchema = z.object({
  discoveryComponentId: StableIdSchema,
  resolutionId: StableIdSchema,
  componentKey: z.string().min(1),
  componentNodeId: z.string().min(1).optional(),
  componentSetKey: z.string().min(1).optional(),
  componentSetNodeId: z.string().min(1).optional(),
  componentName: z.string().min(1),
  componentSetName: z.string().min(1).optional(),
  publicationStatus: z.literal("PUBLISHED"),
  variantAssignments: z.record(z.string(), z.string()).default({}),
  propertyAssignments: z.array(ReconstructionPropertyAssignmentSchema).default([]),
  textAssignments: z.array(ReconstructionTextAssignmentSchema).default([]),
  instanceSwapAssignments: z
    .array(ReconstructionInstanceSwapAssignmentSchema)
    .default([]),
  crossFileEligibility: z.enum([
    "READY",
    "READY_WITH_UNVERIFIED_LIBRARY_ACCESS"
  ]),
  verificationRequirements: z.object({
    requireLinkedInstance: z.boolean().default(true),
    requireComponentKeyMatch: z.boolean().default(true),
    requireNoDetach: z.boolean().default(true)
  })
});

export const ReconstructionTextPlanSchema = z.object({
  value: z.string().min(0).max(160),
  sourceStructureNodeIds: z.array(StableIdSchema).default([]),
  strategy: z.enum([
    "COMPONENT_PROPERTY",
    "TEXT_SLOT",
    "NESTED_OVERRIDE",
    "STANDALONE_TEXT"
  ]),
  targetPropertyName: z.string().min(1).optional(),
  targetNodeReference: z.string().min(1).optional(),
  alignment: z.string().min(1).max(40).optional(),
  wrapping: z.enum(["AUTO_WIDTH", "AUTO_HEIGHT", "FIXED"]).optional(),
  maxLines: z.number().int().positive().optional(),
  redacted: z.boolean().default(false)
});

export const ReconstructionImagePlanSchema = z.object({
  sourceReference: z.string().min(1).optional(),
  sourceKind: z.enum([
    "CAPTURED_SAFE_REFERENCE",
    "DATA_REFERENCE",
    "PLACEHOLDER"
  ]),
  fit: z.enum(["FILL", "FIT", "CROP", "TILE"]).default("FIT"),
  preserveAspectRatio: z.boolean().default(true),
  placeholderRequired: z.boolean().default(false),
  altText: z.string().min(1).max(120).optional()
});

export const ReconstructionFallbackDecisionSchema = z.enum([
  "PRIMITIVE_ALLOWED",
  "PLACEHOLDER_REQUIRED",
  "REVIEW_REQUIRED",
  "BLOCKING",
  "SKIP_DECORATIVE"
]);

export const ReconstructionFallbackPlanSchema = z.object({
  decision: ReconstructionFallbackDecisionSchema,
  placeholderLabel: z.string().min(1).max(80).optional(),
  reason: z.string().min(1).max(160),
  blocking: z.boolean().default(false)
});

export const ReconstructionContentPlanSchema = z.object({
  text: ReconstructionTextPlanSchema.optional(),
  image: ReconstructionImagePlanSchema.optional()
});

export const ReconstructionManifestNodeRecordSchema = z.object({
  id: StableIdSchema,
  parentId: StableIdSchema.nullable(),
  childIds: z.array(StableIdSchema).default([]),
  sourceStructureNodeIds: z.array(StableIdSchema).default([]),
  sourceResolutionIds: z.array(StableIdSchema).default([]),
  kind: ReconstructionManifestNodeKindSchema,
  name: z.string().min(1).max(120),
  creationStrategy: ReconstructionCreationStrategySchema,
  geometry: ReconstructionGeometryPlanSchema,
  layout: ReconstructionLayoutPlanSchema,
  appearance: ReconstructionAppearancePlanSchema.optional(),
  component: ReconstructionComponentPlanSchema.optional(),
  content: ReconstructionContentPlanSchema.optional(),
  fallback: ReconstructionFallbackPlanSchema.optional(),
  order: z.number().int().nonnegative(),
  confidence: z.number().min(0).max(1),
  warnings: z.array(z.string().min(1).max(160)).default([])
});

interface ReconstructionManifestNodeShape
  extends z.infer<typeof ReconstructionManifestNodeRecordSchema> {
  children: ReconstructionManifestNodeShape[];
}

export const ReconstructionManifestNodeSchema: z.ZodType<ReconstructionManifestNodeShape> =
  z.lazy(() =>
    ReconstructionManifestNodeRecordSchema.extend({
      children: z.array(ReconstructionManifestNodeSchema).default([])
    })
  );

export const ReconstructionOperationKindSchema = z.enum([
  "PREPARE_DESTINATION",
  "ENSURE_GENERATED_PAGE",
  "CREATE_GENERATED_SECTION",
  "CREATE_ROOT_FRAME",
  "CREATE_FRAME",
  "CREATE_COMPONENT_INSTANCE",
  "APPLY_VARIANTS",
  "APPLY_COMPONENT_PROPERTIES",
  "APPLY_TEXT",
  "APPLY_IMAGE",
  "SET_LAYOUT",
  "SET_GEOMETRY",
  "SET_APPEARANCE",
  "APPEND_CHILD",
  "VERIFY_NODE",
  "VERIFY_COMPONENT_LINK",
  "FINALIZE_SECTION"
]);

export const ReconstructionOperationSchema = z.object({
  id: StableIdSchema,
  order: z.number().int().nonnegative(),
  kind: ReconstructionOperationKindSchema,
  targetManifestNodeId: StableIdSchema.optional(),
  dependencyOperationIds: z.array(StableIdSchema).default([]),
  required: z.boolean().default(true),
  retryable: z.boolean().default(false),
  safePayload: z.record(z.string(), z.unknown()).default({})
});

export const ReconstructionVerificationPlanSchema = z.object({
  expectedRootFrames: z.number().int().nonnegative(),
  expectedManifestNodes: z.number().int().nonnegative(),
  expectedComponentInstances: z.number().int().nonnegative(),
  expectedPrimitiveNodes: z.number().int().nonnegative(),
  expectedTextNodes: z.number().int().nonnegative(),
  expectedImageNodes: z.number().int().nonnegative(),
  expectedPlaceholders: z.number().int().nonnegative(),
  requiredLinkedComponentKeys: z.array(z.string().min(1)).default([]),
  requiredVariantAssignments: z.number().int().nonnegative(),
  requiredPropertyAssignments: z.number().int().nonnegative(),
  requiredTextAssignments: z.number().int().nonnegative(),
  requiredManifestNodeIds: z.array(StableIdSchema).default([]),
  allowedSkippedManifestNodeIds: z.array(StableIdSchema).default([]),
  requireNoDetachedInstances: z.boolean().default(true),
  requireRootFrame: z.boolean().default(true),
  requireChildOrderValidation: z.boolean().default(true)
});

export const ReconstructionManifestSummarySchema = z.object({
  totalManifestNodes: z.number().int().nonnegative(),
  maximumDepth: z.number().int().nonnegative(),
  totalOperations: z.number().int().nonnegative(),
  rootFrames: z.number().int().nonnegative(),
  structuralFrames: z.number().int().nonnegative(),
  autoLayoutFrames: z.number().int().nonnegative(),
  linkedComponentInstances: z.number().int().nonnegative(),
  uniqueComponentKeys: z.number().int().nonnegative(),
  variantAssignments: z.number().int().nonnegative(),
  textPropertyAssignments: z.number().int().nonnegative(),
  booleanPropertyAssignments: z.number().int().nonnegative(),
  instanceSwapAssignments: z.number().int().nonnegative(),
  standaloneTextNodes: z.number().int().nonnegative(),
  imageNodes: z.number().int().nonnegative(),
  primitiveNodes: z.number().int().nonnegative(),
  coveredByParentNodes: z.number().int().nonnegative(),
  unresolvedPlaceholders: z.number().int().nonnegative(),
  reviewRequiredNodes: z.number().int().nonnegative(),
  blockingNodes: z.number().int().nonnegative(),
  skippedDecorativeNodes: z.number().int().nonnegative(),
  readyNodes: z.number().int().nonnegative(),
  warningNodes: z.number().int().nonnegative(),
  truncated: z.boolean().default(false),
  status: ReconstructionManifestStatusSchema
});

export const ReconstructionManifestArtifactSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  version: z.literal("1"),
  plannerVersion: z.string().min(1),
  runId: StableIdSchema,
  generatedAt: z.string().datetime(),
  sourceVersions: z.object({
    pageStructureVersion: z.string().min(1),
    componentResolutionVersion: z.string().min(1),
    destinationReadinessVersion: z.string().min(1)
  }),
  options: ReconstructionManifestOptionsSchema,
  destinationPlan: ReconstructionDestinationPlanSchema,
  root: ReconstructionManifestNodeSchema,
  flatNodes: z.array(ReconstructionManifestNodeRecordSchema).default([]),
  operations: z.array(ReconstructionOperationSchema).default([]),
  verificationPlan: ReconstructionVerificationPlanSchema,
  summary: ReconstructionManifestSummarySchema,
  diagnostics: z.array(ReconstructionManifestDiagnosticSchema).default([]),
  truncated: z.boolean().default(false)
});

export const FigmaDesignGenerationStatusSchema = z.enum([
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "COMPLETED_WITH_WARNINGS",
  "PARTIALLY_GENERATED",
  "FAILED",
  "ROLLED_BACK"
]);

export const FigmaDesignGenerationRegenerationPolicySchema = z.enum([
  "RETURN_EXISTING",
  "CREATE_NEW_VERSION",
  "REPLACE_PREVIOUS_WYNDROM_SECTION"
]);

export const FigmaDesignGenerationOptionsSchema = z.object({
  generatedPageName: z.string().min(1).max(120).default("Wyndrom Generated"),
  createNewSectionPerRun: z.boolean().default(true),
  allowReadyWithWarnings: z.boolean().default(true),
  allowUnverifiedLibraryAccess: z.boolean().default(true),
  allowNonBlockingPlaceholders: z.boolean().default(true),
  maxNodesCreated: z.number().int().positive().default(2000),
  maxComponentImports: z.number().int().positive().default(250),
  maxImageTransfers: z.number().int().positive().default(50),
  maxConcurrentOperations: z.number().int().positive().default(1),
  maxRetriesPerOperation: z.number().int().nonnegative().default(1),
  operationTimeoutMs: z.number().int().positive().default(15000),
  regenerationPolicy: FigmaDesignGenerationRegenerationPolicySchema.default(
    "CREATE_NEW_VERSION"
  ),
  dryRun: z.boolean().default(false)
});

export const FigmaDesignGenerationDiagnosticSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(["INFO", "WARNING", "ERROR"]),
  stage: z.enum([
    "PREREQUISITES",
    "DESTINATION",
    "PAGE_SETUP",
    "SECTION_SETUP",
    "OPERATION_EXECUTION",
    "VERIFICATION",
    "ROLLBACK",
    "ADAPTER"
  ]),
  message: z.string().min(1).max(240),
  retryable: z.boolean().default(false),
  suggestedAction: z.string().max(240).optional(),
  safeContext: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .default({})
});

export const FigmaGenerationOperationResultSchema = z.object({
  id: StableIdSchema,
  operationId: StableIdSchema,
  operationKind: ReconstructionOperationKindSchema,
  manifestNodeId: StableIdSchema.optional(),
  status: z.enum(["COMPLETED", "WARNING", "FAILED", "SKIPPED", "BLOCKED"]),
  retryable: z.boolean().default(false),
  attempts: z.number().int().positive().default(1),
  warnings: z.array(z.string().min(1).max(160)).default([]),
  diagnostics: z.array(FigmaDesignGenerationDiagnosticSchema).default([]),
  createdNodeId: z.string().min(1).optional(),
  linkedComponentKeyVerified: z.boolean().optional(),
  durationMs: z.number().int().nonnegative().optional()
});

export const GeneratedFigmaNodeReferenceSchema = z.object({
  manifestNodeId: StableIdSchema,
  operationId: StableIdSchema,
  nodeId: z.string().min(1),
  nodeType: z.string().min(1).max(60),
  nodeName: z.string().min(1).max(160),
  parentNodeId: z.string().min(1).optional(),
  pageId: z.string().min(1).optional(),
  sectionId: z.string().min(1).optional(),
  rootFrameId: z.string().min(1).optional(),
  visibleInResult: z.boolean().default(true)
});

export const GeneratedComponentInstanceReferenceSchema = z.object({
  manifestNodeId: StableIdSchema,
  resolutionId: StableIdSchema,
  instanceNodeId: z.string().min(1),
  componentKey: z.string().min(1),
  componentSetKey: z.string().min(1).optional(),
  linked: z.boolean().default(false),
  detached: z.boolean().default(false),
  componentKeyVerified: z.boolean().default(false),
  variantAssignmentsVerified: z.boolean().default(false),
  propertyAssignmentsVerified: z.boolean().default(false),
  warnings: z.array(z.string().min(1).max(160)).default([])
});

export const GeneratedFallbackReferenceSchema = z.object({
  manifestNodeId: StableIdSchema,
  nodeId: z.string().min(1).optional(),
  kind: z.enum(["PLACEHOLDER", "PRIMITIVE", "SKIPPED"]),
  reason: z.string().min(1).max(160),
  blocking: z.boolean().default(false)
});

export const FigmaDesignGenerationVerificationSchema = z.object({
  rootFrameCreated: z.boolean().default(false),
  sectionCreated: z.boolean().default(false),
  pagePrepared: z.boolean().default(false),
  manifestNodeCoverageRate: z.number().min(0).max(1).default(0),
  requiredOperationsSucceeded: z.boolean().default(false),
  linkedInstanceVerificationRate: z.number().min(0).max(1).default(0),
  detachedInstanceCount: z.number().int().nonnegative().default(0),
  missingRequiredNodeCount: z.number().int().nonnegative().default(0),
  verificationWarnings: z.array(z.string().min(1).max(160)).default([])
});

export const FigmaDesignGenerationSummarySchema = z.object({
  status: FigmaDesignGenerationStatusSchema,
  totalOperations: z.number().int().nonnegative().default(0),
  completedOperations: z.number().int().nonnegative().default(0),
  warningOperations: z.number().int().nonnegative().default(0),
  failedOperations: z.number().int().nonnegative().default(0),
  skippedOperations: z.number().int().nonnegative().default(0),
  blockedOperations: z.number().int().nonnegative().default(0),
  createdNodeCount: z.number().int().nonnegative().default(0),
  linkedInstanceCount: z.number().int().nonnegative().default(0),
  placeholderCount: z.number().int().nonnegative().default(0),
  componentImportRequests: z.number().int().nonnegative().default(0),
  componentImportSuccesses: z.number().int().nonnegative().default(0),
  componentImportFailures: z.number().int().nonnegative().default(0),
  componentImportCacheHits: z.number().int().nonnegative().default(0),
  dryRun: z.boolean().default(false)
});

export const FigmaDesignGenerationArtifactSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  version: z.literal("1"),
  generatorVersion: z.string().min(1),
  runId: StableIdSchema,
  generatedAt: z.string().datetime(),
  sourceVersions: z.object({
    reconstructionManifestVersion: z.string().min(1),
    destinationReadinessVersion: z.string().min(1)
  }),
  options: FigmaDesignGenerationOptionsSchema,
  destination: z.object({
    fileReference: z.string().min(1),
    fileName: z.string().min(1).optional(),
    pageId: z.string().min(1).optional(),
    pageName: z.string().min(1).optional(),
    sectionId: z.string().min(1).optional(),
    sectionName: z.string().min(1).optional(),
    rootFrameId: z.string().min(1).optional(),
    rootFrameName: z.string().min(1).optional(),
    resultUrl: z.url().optional()
  }),
  status: FigmaDesignGenerationStatusSchema,
  operationResults: z.array(FigmaGenerationOperationResultSchema).default([]),
  createdNodes: z.array(GeneratedFigmaNodeReferenceSchema).default([]),
  componentInstances: z
    .array(GeneratedComponentInstanceReferenceSchema)
    .default([]),
  fallbacks: z.array(GeneratedFallbackReferenceSchema).default([]),
  verification: FigmaDesignGenerationVerificationSchema,
  summary: FigmaDesignGenerationSummarySchema,
  diagnostics: z.array(FigmaDesignGenerationDiagnosticSchema).default([])
});

export const ReconstructionNodeTypeSchema = z.enum([
  "frame",
  "component-instance",
  "text-layer",
  "raw-layer",
  "review-marker"
]);

export const ComponentInstancePlanSchema = z.object({
  componentId: z.string().min(1),
  appliedVariants: z.record(z.string(), z.string())
});

export const VariableBindingPlanSchema = z.object({
  variableId: z.string().min(1),
  targetProperty: z.string().min(1)
});

export const AutoLayoutPlanSchema = z.object({
  direction: z.enum(["row", "column"]),
  gap: z.number().nonnegative()
});

export const TextLayerPlanSchema = z.object({
  text: z.string().min(1)
});

export const RawLayerPlanSchema = z.object({
  purpose: z.string().min(1)
});

export const ReviewMarkerPlanSchema = z.object({
  note: z.string().min(1)
});

export const ReconstructionNodeSchema = z.object({
  id: StableIdSchema,
  type: ReconstructionNodeTypeSchema,
  sourceMatchId: StableIdSchema.optional(),
  componentInstance: ComponentInstancePlanSchema.optional(),
  variableBindings: z.array(VariableBindingPlanSchema).default([]),
  autoLayout: AutoLayoutPlanSchema.optional(),
  textLayer: TextLayerPlanSchema.optional(),
  rawLayer: RawLayerPlanSchema.optional(),
  reviewMarker: ReviewMarkerPlanSchema.optional()
});

export const ReconstructionStatusSchema = z.enum([
  "PLANNED",
  "READY_FOR_REVIEW",
  "BLOCKED"
]);

export const FigmaReconstructionPlanSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  productContextId: StableIdSchema,
  normalizedPageId: StableIdSchema,
  status: ReconstructionStatusSchema,
  nodes: z.array(ReconstructionNodeSchema)
});

export const ValidationFindingTypeSchema = z.enum([
  "missing-element",
  "extra-element",
  "layout-difference",
  "style-difference",
  "review-required"
]);

export const ValidationSeveritySchema = z.enum([
  "INFO",
  "WARNING",
  "ERROR",
  "BLOCKING"
]);

export const ValidationFindingSchema = z.object({
  id: StableIdSchema,
  type: ValidationFindingTypeSchema,
  severity: ValidationSeveritySchema,
  message: z.string().min(1),
  relatedNodeId: StableIdSchema.optional()
});

export const ValidationMetricSchema = z.object({
  name: z.string().min(1),
  value: z.number(),
  unit: z.string().min(1)
});

export const ValidationReportSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  reconstructionPlanId: StableIdSchema,
  findings: z.array(ValidationFindingSchema),
  metrics: z.array(ValidationMetricSchema)
});

export type WyndromProject = z.infer<typeof WyndromProjectSchema>;
export type ProductContext = z.infer<typeof ProductContextSchema>;
export type ProductionPageCaptureRequest = z.infer<typeof ProductionPageCaptureRequestSchema>;
export type ProductionPageCapture = z.infer<typeof ProductionPageCaptureSchema>;
export type CaptureSummary = z.infer<typeof CaptureSummarySchema>;
export type PageStructureKind = z.infer<typeof PageStructureKindSchema>;
export type PageStructureEvidenceSignal = z.infer<typeof PageStructureEvidenceSignalSchema>;
export type PageStructureEvidence = z.infer<typeof PageStructureEvidenceSchema>;
export type PageStructureLayout = z.infer<typeof PageStructureLayoutSchema>;
export type PageStructureNode = z.infer<typeof PageStructureNodeSchema>;
export type PageStructureNodeRecord = z.infer<typeof PageStructureNodeRecordSchema>;
export type PageStructureSummary = z.infer<typeof PageStructureSummarySchema>;
export type PageStructureDiagnostic = z.infer<typeof PageStructureDiagnosticSchema>;
export type PageStructureArtifact = z.infer<typeof PageStructureArtifactSchema>;
export type RawCapturedElement = z.infer<typeof RawCapturedElementSchema>;
export type NormalizationRequest = z.infer<typeof NormalizationRequestSchema>;
export type NormalizationOptions = z.infer<typeof NormalizationOptionsSchema>;
export type NormalizationStatusRecord = z.infer<typeof NormalizationStatusRecordSchema>;
export type NormalizedUIPage = z.infer<typeof NormalizedUIPageSchema>;
export type NormalizedUIElement = z.infer<typeof NormalizedUIElementSchema>;
export type NormalizedUIRelationship = z.infer<typeof NormalizedUIRelationshipSchema>;
export type NormalizedUIRegion = z.infer<typeof NormalizedUIRegionSchema>;
export type RepeatedStructure = z.infer<typeof RepeatedStructureSchema>;
export type StructuralWarning = z.infer<typeof StructuralWarningSchema>;
export type StructuralAnalysisReport = z.infer<typeof StructuralAnalysisReportSchema>;
export type UIClassificationRequest = z.infer<typeof UIClassificationRequestSchema>;
export type ClassificationOptions = z.infer<typeof ClassificationOptionsSchema>;
export type UIClassificationResult = z.infer<typeof UIClassificationResultSchema>;
export type ClassifiedElementResult = z.infer<typeof ClassifiedElementResultSchema>;
export type ClassificationCandidate = z.infer<typeof ClassificationCandidateSchema>;
export type ClassificationRuleDefinition = z.infer<typeof ClassificationRuleDefinitionSchema>;
export type ClassificationEvidence = z.infer<typeof ClassificationEvidenceSchema>;
export type CompoundClassification = z.infer<typeof CompoundClassificationSchema>;
export type PatternClassification = z.infer<typeof PatternClassificationSchema>;
export type ClassificationReviewItem = z.infer<typeof ClassificationReviewItemSchema>;
export type ClassificationConflict = z.infer<typeof ClassificationConflictSchema>;
export type ClassificationOverride = z.infer<typeof ClassificationOverrideSchema>;
export type ClassificationStatistics = z.infer<typeof ClassificationStatisticsSchema>;
export type ClassificationReport = z.infer<typeof ClassificationReportSchema>;
export type ClassificationStatusRecord = z.infer<typeof ClassificationStatusRecordSchema>;
export type UIClassificationCategory = z.infer<typeof UIClassificationCategorySchema>;
export type UIClassificationGroup = z.infer<typeof UIClassificationGroupSchema>;
export type FigmaCatalogScanRequest = z.infer<typeof FigmaCatalogScanRequestSchema>;
export type FigmaCatalogScanResult = z.infer<typeof FigmaCatalogScanResultSchema>;
export type FigmaCatalogAuditSummary = z.infer<typeof FigmaCatalogAuditSummarySchema>;
export type DesignSystemDiscoveryArtifact = z.infer<typeof DesignSystemDiscoveryArtifactSchema>;
export type DesignSystemDiagnostic = z.infer<typeof DesignSystemDiagnosticSchema>;
export type DesignSystemPublicationStatus = z.infer<typeof DesignSystemPublicationStatusSchema>;
export type DesignSystemVariantAxis = z.infer<typeof DesignSystemVariantAxisSchema>;
export type DesignSystemPropertyDefinition = z.infer<
  typeof DesignSystemPropertyDefinitionSchema
>;
export type DesignSystemTextSlot = z.infer<typeof DesignSystemTextSlotSchema>;
export type DesignSystemNestedInstanceReference = z.infer<
  typeof DesignSystemNestedInstanceReferenceSchema
>;
export type DesignSystemComponentRecord = z.infer<typeof DesignSystemComponentRecordSchema>;
export type DesignSystemComponentSetRecord = z.infer<
  typeof DesignSystemComponentSetRecordSchema
>;
export type ComponentResolutionStatus = z.infer<typeof ComponentResolutionStatusSchema>;
export type ComponentResolutionPropertyType = z.infer<
  typeof ComponentResolutionPropertyTypeSchema
>;
export type ComponentResolutionUnresolvedReason = z.infer<
  typeof ComponentResolutionUnresolvedReasonSchema
>;
export type ComponentResolutionEvidence = z.infer<
  typeof ComponentResolutionEvidenceSchema
>;
export type ComponentScoreBreakdown = z.infer<typeof ComponentScoreBreakdownSchema>;
export type ResolvedComponentProperty = z.infer<typeof ResolvedComponentPropertySchema>;
export type ResolvedTextAssignment = z.infer<typeof ResolvedTextAssignmentSchema>;
export type ResolvedInstanceSwapAssignment = z.infer<
  typeof ResolvedInstanceSwapAssignmentSchema
>;
export type SemanticGenerationPolicy = z.infer<
  typeof SemanticGenerationPolicySchema
>;
export type SemanticReviewPolicy = z.infer<typeof SemanticReviewPolicySchema>;
export type SemanticInterfaceElement = z.infer<
  typeof SemanticInterfaceElementSchema
>;
export type SemanticRepeatedPattern = z.infer<
  typeof SemanticRepeatedPatternSchema
>;
export type SemanticCoverageRecord = z.infer<
  typeof SemanticCoverageRecordSchema
>;
export type SemanticInterfaceArtifact = z.infer<
  typeof SemanticInterfaceArtifactSchema
>;
export type ComponentResolutionCoverage = z.infer<typeof ComponentResolutionCoverageSchema>;
export type ResolvedComponentCandidate = z.infer<typeof ResolvedComponentCandidateSchema>;
export type ComponentResolutionRecord = z.infer<typeof ComponentResolutionRecordSchema>;
export type UnresolvedStructureRecord = z.infer<typeof UnresolvedStructureRecordSchema>;
export type ComponentResolutionSummary = z.infer<typeof ComponentResolutionSummarySchema>;
export type ComponentResolverOptions = z.infer<typeof ComponentResolverOptionsSchema>;
export type ComponentResolutionDiagnostic = z.infer<
  typeof ComponentResolutionDiagnosticSchema
>;
export type ComponentResolutionArtifact = z.infer<
  typeof ComponentResolutionArtifactSchema
>;
export type DestinationAccessStatus = z.infer<typeof DestinationAccessStatusSchema>;
export type DestinationWriteReadiness = z.infer<
  typeof DestinationWriteReadinessSchema
>;
export type DestinationLibraryAvailabilityStatus = z.infer<
  typeof DestinationLibraryAvailabilityStatusSchema
>;
export type DestinationComponentEligibilityStatus = z.infer<
  typeof DestinationComponentEligibilityStatusSchema
>;
export type DestinationOverallReadinessStatus = z.infer<
  typeof DestinationOverallReadinessStatusSchema
>;
export type DestinationReadinessPolicy = z.infer<
  typeof DestinationReadinessPolicySchema
>;
export type DestinationComponentEligibilityRecord = z.infer<
  typeof DestinationComponentEligibilityRecordSchema
>;
export type DestinationReadinessDiagnostic = z.infer<
  typeof DestinationReadinessDiagnosticSchema
>;
export type DestinationReadinessSummary = z.infer<
  typeof DestinationReadinessSummarySchema
>;
export type DestinationReadinessArtifact = z.infer<
  typeof DestinationReadinessArtifactSchema
>;
export type FigmaCatalogSearchQuery = z.infer<typeof FigmaCatalogSearchQuerySchema>;
export type FigmaCatalogSearchResult = z.infer<typeof FigmaCatalogSearchResultSchema>;
export type FigmaDesignSystemCatalog = z.infer<typeof FigmaDesignSystemCatalogSchema>;
export type FigmaCatalogWarning = z.infer<typeof FigmaCatalogWarningSchema>;
export type ComponentMatchRequest = z.infer<typeof ComponentMatchRequestSchema>;
export type ComponentMatch = z.infer<typeof ComponentMatchSchema>;
export type RealAnalysisSourceReference = z.infer<
  typeof RealAnalysisSourceReferenceSchema
>;
export type RealAnalysisSourceBinding = z.infer<
  typeof RealAnalysisSourceBindingSchema
>;
export type DestinationFigmaSourceConfiguration = z.infer<
  typeof DestinationFigmaSourceConfigurationSchema
>;
export type AnalysisRunConfiguration = z.infer<typeof AnalysisRunConfigurationSchema>;
export type AnalysisRunRequest = z.infer<typeof AnalysisRunRequestSchema>;
export type AnalysisRunStage = z.infer<typeof AnalysisRunStageSchema>;
export type AnalysisRunProgress = z.infer<typeof AnalysisRunProgressSchema>;
export type AnalysisRunFailure = z.infer<typeof AnalysisRunFailureSchema>;
export type AnalysisRunSummary = z.infer<typeof AnalysisRunSummarySchema>;
export type AnalysisExport = z.infer<typeof AnalysisExportSchema>;
export type AnalysisReviewDecision = z.infer<typeof AnalysisReviewDecisionSchema>;
export type AnalysisRunReport = z.infer<typeof AnalysisRunReportSchema>;
export type AnalysisRun = z.infer<typeof AnalysisRunSchema>;
export type DesignSystemGap = z.infer<typeof DesignSystemGapSchema>;
export type MatchingCandidate = z.infer<typeof MatchingCandidateSchema>;
export type MatchCandidateEvaluation = z.infer<typeof MatchCandidateEvaluationSchema>;
export type ElementMatchResult = z.infer<typeof ElementMatchResultSchema>;
export type CompoundMatchResult = z.infer<typeof CompoundMatchResultSchema>;
export type PatternMatchResult = z.infer<typeof PatternMatchResultSchema>;
export type LegacyFinding = z.infer<typeof LegacyFindingSchema>;
export type MatchReviewItem = z.infer<typeof MatchReviewItemSchema>;
export type MatchOverride = z.infer<typeof MatchOverrideSchema>;
export type ComponentMatchReport = z.infer<typeof ComponentMatchReportSchema>;
export type GovernanceDecision = z.infer<typeof GovernanceDecisionSchema>;
export type ReconstructionManifestStatus = z.infer<
  typeof ReconstructionManifestStatusSchema
>;
export type ReconstructionManifestNodeKind = z.infer<
  typeof ReconstructionManifestNodeKindSchema
>;
export type ReconstructionCreationStrategy = z.infer<
  typeof ReconstructionCreationStrategySchema
>;
export type ReconstructionManifestDiagnostic = z.infer<
  typeof ReconstructionManifestDiagnosticSchema
>;
export type ReconstructionManifestOptions = z.infer<
  typeof ReconstructionManifestOptionsSchema
>;
export type ReconstructionDestinationPlan = z.infer<
  typeof ReconstructionDestinationPlanSchema
>;
export type ReconstructionGeometryPlan = z.infer<
  typeof ReconstructionGeometryPlanSchema
>;
export type ReconstructionLayoutPlan = z.infer<
  typeof ReconstructionLayoutPlanSchema
>;
export type ReconstructionAppearancePlan = z.infer<
  typeof ReconstructionAppearancePlanSchema
>;
export type ReconstructionPropertyAssignment = z.infer<
  typeof ReconstructionPropertyAssignmentSchema
>;
export type ReconstructionTextAssignment = z.infer<
  typeof ReconstructionTextAssignmentSchema
>;
export type ReconstructionInstanceSwapAssignment = z.infer<
  typeof ReconstructionInstanceSwapAssignmentSchema
>;
export type ReconstructionComponentPlan = z.infer<
  typeof ReconstructionComponentPlanSchema
>;
export type ReconstructionTextPlan = z.infer<
  typeof ReconstructionTextPlanSchema
>;
export type ReconstructionImagePlan = z.infer<
  typeof ReconstructionImagePlanSchema
>;
export type ReconstructionFallbackDecision = z.infer<
  typeof ReconstructionFallbackDecisionSchema
>;
export type ReconstructionFallbackPlan = z.infer<
  typeof ReconstructionFallbackPlanSchema
>;
export type ReconstructionContentPlan = z.infer<
  typeof ReconstructionContentPlanSchema
>;
export type ReconstructionManifestNodeRecord = z.infer<
  typeof ReconstructionManifestNodeRecordSchema
>;
export type ReconstructionManifestNode = z.infer<
  typeof ReconstructionManifestNodeSchema
>;
export type ReconstructionOperationKind = z.infer<
  typeof ReconstructionOperationKindSchema
>;
export type ReconstructionOperation = z.infer<
  typeof ReconstructionOperationSchema
>;
export type ReconstructionVerificationPlan = z.infer<
  typeof ReconstructionVerificationPlanSchema
>;
export type ReconstructionManifestSummary = z.infer<
  typeof ReconstructionManifestSummarySchema
>;
export type ReconstructionManifestArtifact = z.infer<
  typeof ReconstructionManifestArtifactSchema
>;
export type FigmaDesignGenerationStatus = z.infer<
  typeof FigmaDesignGenerationStatusSchema
>;
export type FigmaDesignGenerationRegenerationPolicy = z.infer<
  typeof FigmaDesignGenerationRegenerationPolicySchema
>;
export type FigmaDesignGenerationOptions = z.infer<
  typeof FigmaDesignGenerationOptionsSchema
>;
export type FigmaDesignGenerationDiagnostic = z.infer<
  typeof FigmaDesignGenerationDiagnosticSchema
>;
export type FigmaGenerationOperationResult = z.infer<
  typeof FigmaGenerationOperationResultSchema
>;
export type GeneratedFigmaNodeReference = z.infer<
  typeof GeneratedFigmaNodeReferenceSchema
>;
export type GeneratedComponentInstanceReference = z.infer<
  typeof GeneratedComponentInstanceReferenceSchema
>;
export type GeneratedFallbackReference = z.infer<
  typeof GeneratedFallbackReferenceSchema
>;
export type FigmaDesignGenerationVerification = z.infer<
  typeof FigmaDesignGenerationVerificationSchema
>;
export type FigmaDesignGenerationSummary = z.infer<
  typeof FigmaDesignGenerationSummarySchema
>;
export type FigmaDesignGenerationArtifact = z.infer<
  typeof FigmaDesignGenerationArtifactSchema
>;
export type FigmaReconstructionPlan = z.infer<typeof FigmaReconstructionPlanSchema>;
export type ValidationReport = z.infer<typeof ValidationReportSchema>;
export type CaptureArtifact = z.infer<typeof CaptureArtifactSchema>;
export type CapturedAssetReference = z.infer<typeof CapturedAssetReferenceSchema>;
export type MatchScore = z.infer<typeof MatchScoreSchema>;
export type MatchEvidence = z.infer<typeof MatchingEvidenceSchema>;
export type AdaptationRecommendation = z.infer<typeof AdaptationRecommendationSchema>;
export type FigmaComponentCategory = z.infer<typeof FigmaComponentCategorySchema>;

export const assertSupportedSchemaVersion = (value: { schemaVersion: string }): void => {
  if (value.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    throw new UnsupportedSchemaVersionError(
      value.schemaVersion,
      CURRENT_SCHEMA_VERSION
    );
  }
};

export const createWyndromProject = (): WyndromProject => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  id: createStableId("project"),
  name: "Wyndrom UI",
  createdAt: new Date().toISOString()
});
