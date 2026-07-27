import { z } from "zod";

import { createStableId } from "./ids.js";
import { UnsupportedSchemaVersionError } from "./errors.js";
import { CURRENT_SCHEMA_VERSION } from "./versioning.js";

export const SchemaVersionSchema = z.literal(CURRENT_SCHEMA_VERSION);

export const StableIdSchema = z.string().regex(
  /^(project|product|capture_request|capture|asset|element|normalized_page|normalized_element|catalog|match|review|reconstruction|validation|job|audit|decision)_[a-zA-Z0-9]+$/,
  "Invalid stable identifier."
);

export const ViewportConfigurationSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  deviceScaleFactor: z.number().positive().default(1)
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
  path: z.string().min(1)
});

export const CapturedAssetReferenceSchema = z.object({
  id: StableIdSchema,
  kind: z.enum(["image", "icon", "svg", "font", "other"]),
  sourceUrl: z.string().optional(),
  contentHash: z.string().optional()
});

export const RawCapturedElementSchema = z.object({
  id: StableIdSchema,
  selector: z.string().min(1),
  tagName: z.string().min(1),
  role: z.string().optional(),
  textContent: z.string().optional(),
  visible: z.boolean(),
  bounds: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number()
  }),
  attributes: z.record(z.string(), z.string()),
  computedStyles: z.record(z.string(), z.string()).default({}),
  childElementIds: z.array(StableIdSchema).default([])
});

export const CaptureStatusSchema = z.enum([
  "PENDING",
  "COMPLETED",
  "FAILED",
  "PARTIAL"
]);

export const CaptureFailureSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  retryable: z.boolean().default(false)
});

export const ProductionPageCaptureRequestSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  productContextId: StableIdSchema,
  targetUrl: z.url(),
  viewport: ViewportConfigurationSchema,
  timeoutMs: z.number().int().positive(),
  waitStrategy: z.enum(["load", "domcontentloaded", "networkidle"]),
  authenticationReference: ProductContextSchema.shape.authenticationReference,
  captureTags: z.array(z.string()).default([]),
  correlationId: z.string().min(1).optional()
});

export const ProductionPageCaptureSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  requestId: StableIdSchema,
  pageUrl: z.url(),
  status: CaptureStatusSchema,
  capturedAt: z.string().datetime(),
  artifacts: z.array(CaptureArtifactSchema),
  assets: z.array(CapturedAssetReferenceSchema),
  elements: z.array(RawCapturedElementSchema),
  failures: z.array(CaptureFailureSchema).default([])
});

export const NormalizedElementTypeSchema = z.enum([
  "page",
  "section",
  "container",
  "text",
  "button",
  "input",
  "select",
  "table",
  "table-row",
  "table-cell",
  "badge",
  "unknown"
]);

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

export const PositionBoundsSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number()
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
  iconName: z.string().optional()
});

export const NormalizedUIElementSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  type: NormalizedElementTypeSchema,
  name: z.string().min(1),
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
  traceability: SourceTraceabilitySchema
});

export const NormalizedUIPageSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  captureId: StableIdSchema,
  productContextId: StableIdSchema,
  viewport: ViewportConfigurationSchema,
  elements: z.array(NormalizedUIElementSchema)
});

export const FigmaFileReferenceSchema = z.object({
  fileKey: z.string().min(1),
  sourceType: z.enum(["figma-file", "figma-library", "fixture"])
});

export const FigmaNodeReferenceSchema = z.object({
  nodeId: z.string().min(1),
  nodeName: z.string().min(1)
});

export const FigmaComponentPropertySchema = z.object({
  name: z.string().min(1),
  type: z.enum(["boolean", "text", "instance-swap", "variant"]),
  defaultValue: z.string().optional()
});

export const FigmaVariantDefinitionSchema = z.object({
  property: z.string().min(1),
  value: z.string().min(1)
});

export const FigmaNestedComponentReferenceSchema = z.object({
  componentId: z.string().min(1),
  role: z.string().optional()
});

export const FigmaComponentDefinitionSchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1),
  name: z.string().min(1),
  source: z.enum(["local", "library", "fixture"]),
  properties: z.array(FigmaComponentPropertySchema),
  variants: z.array(FigmaVariantDefinitionSchema),
  nestedComponents: z.array(FigmaNestedComponentReferenceSchema),
  supportedElementTypes: z.array(NormalizedElementTypeSchema),
  deprecated: z.boolean().default(false)
});

export const FigmaComponentSetDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  componentIds: z.array(z.string().min(1))
});

export const FigmaVariableModeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1)
});

export const FigmaVariableCollectionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  modes: z.array(FigmaVariableModeSchema)
});

export const FigmaVariableDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  collectionId: z.string().min(1),
  modeId: z.string().min(1).optional(),
  type: z.enum(["color", "number", "string", "boolean"])
});

export const FigmaStyleDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  styleType: z.enum(["text", "color", "effect", "grid"])
});

export const FigmaCatalogVersionSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  capturedAt: z.string().datetime()
});

export const FigmaDesignSystemCatalogSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  fileReference: FigmaFileReferenceSchema,
  components: z.array(FigmaComponentDefinitionSchema),
  componentSets: z.array(FigmaComponentSetDefinitionSchema),
  variableCollections: z.array(FigmaVariableCollectionSchema),
  variables: z.array(FigmaVariableDefinitionSchema),
  styles: z.array(FigmaStyleDefinitionSchema),
  catalogVersion: FigmaCatalogVersionSchema
});

export const MatchScoreBreakdownSchema = z.object({
  semanticCompatibility: z.number().min(0).max(1),
  structuralCompatibility: z.number().min(0).max(1),
  behavioralCompatibility: z.number().min(0).max(1),
  propertyCompatibility: z.number().min(0).max(1),
  visualCompatibility: z.number().min(0).max(1)
});

export const MatchScoreSchema = z.object({
  overall: z.number().min(0).max(1),
  breakdown: MatchScoreBreakdownSchema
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

export const MatchEvidenceSchema = z.object({
  semantic: z.array(z.string()),
  structural: z.array(z.string()),
  behavioral: z.array(z.string()),
  property: z.array(z.string()),
  visual: z.array(z.string())
});

export const MatchDifferenceSchema = z.object({
  field: z.string().min(1),
  productionValue: z.string().optional(),
  designSystemValue: z.string().optional(),
  note: z.string().optional()
});

export const AdaptationTypeSchema = z.enum([
  "reuse-existing-variant",
  "reuse-with-properties",
  "reuse-with-variables",
  "reuse-with-mode",
  "candidate-mode",
  "candidate-variant",
  "compose-new-component",
  "candidate-component",
  "raw-layers-last-resort"
]);

export const AdaptationRecommendationSchema = z.object({
  type: AdaptationTypeSchema,
  rationale: z.string().min(1),
  requiresReview: z.boolean()
});

export const HumanReviewRequirementSchema = z.object({
  required: z.boolean(),
  reasons: z.array(z.string())
});

export const ComponentCandidateSchema = z.object({
  componentId: z.string().min(1),
  componentName: z.string().min(1)
});

export const ComponentMatchRequestSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  elementId: StableIdSchema,
  catalogId: StableIdSchema
});

export const ComponentMatchSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  requestId: StableIdSchema,
  normalizedElementId: StableIdSchema,
  status: ComponentMatchStatusSchema,
  candidate: ComponentCandidateSchema.optional(),
  score: MatchScoreSchema,
  evidence: MatchEvidenceSchema,
  differences: z.array(MatchDifferenceSchema),
  adaptation: AdaptationRecommendationSchema,
  humanReview: HumanReviewRequirementSchema
});

export const DesignSystemGapTypeSchema = z.enum([
  "missing-component",
  "missing-variant",
  "missing-variable",
  "missing-mode",
  "legacy-inconsistency",
  "review-required"
]);

export const DesignSystemGapSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  id: StableIdSchema,
  type: DesignSystemGapTypeSchema,
  normalizedElementId: StableIdSchema,
  summary: z.string().min(1),
  severity: z.enum(["low", "medium", "high"])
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
export type RawCapturedElement = z.infer<typeof RawCapturedElementSchema>;
export type NormalizedUIPage = z.infer<typeof NormalizedUIPageSchema>;
export type NormalizedUIElement = z.infer<typeof NormalizedUIElementSchema>;
export type FigmaDesignSystemCatalog = z.infer<typeof FigmaDesignSystemCatalogSchema>;
export type ComponentMatchRequest = z.infer<typeof ComponentMatchRequestSchema>;
export type ComponentMatch = z.infer<typeof ComponentMatchSchema>;
export type DesignSystemGap = z.infer<typeof DesignSystemGapSchema>;
export type GovernanceDecision = z.infer<typeof GovernanceDecisionSchema>;
export type FigmaReconstructionPlan = z.infer<typeof FigmaReconstructionPlanSchema>;
export type ValidationReport = z.infer<typeof ValidationReportSchema>;
export type CaptureArtifact = z.infer<typeof CaptureArtifactSchema>;
export type CapturedAssetReference = z.infer<typeof CapturedAssetReferenceSchema>;
export type MatchScore = z.infer<typeof MatchScoreSchema>;
export type MatchEvidence = z.infer<typeof MatchEvidenceSchema>;
export type AdaptationRecommendation = z.infer<typeof AdaptationRecommendationSchema>;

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
