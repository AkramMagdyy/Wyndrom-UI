# Wyndrom UI

Date: 2026-07-27

## A. Repository Assessment

### Technology stack

- No application technology stack is present yet.
- No package manager has been initialized.
- No build tooling, runtime, linting, formatting, or test framework is configured.

### Repository structure

- Verified repository contents:
  - `.git/`
  - `docs/`
  - `docs/project-initialization-and-architecture-assessment.md`
- No `apps/`, `packages/`, `src/`, `package.json`, `pnpm-workspace.yaml`, `tsconfig.json`, or CI files currently exist.

### Existing architecture

- No application architecture exists yet.
- The repository is greenfield and currently holds planning documentation only.
- Git is configured locally with:
  - branch: `feature/project-initialization-assessment`
  - remote: `origin -> https://github.com/AkramMagdyy/Wyndrom-UI.git`

### Relevant applications and packages

- No applications or packages are currently implemented.
- No browser automation code exists.
- No Figma client or design-system integration exists.
- No AI or agent orchestration code exists.
- No persistence, authentication, logging, or configuration modules exist.

### Existing integrations

- Verified GitHub remote:
  - [AkramMagdyy/Wyndrom-UI.git](https://github.com/AkramMagdyy/Wyndrom-UI.git)
- No verified external service integrations are implemented in code.

### Existing reusable foundations

- Current reusable foundation is limited to project documentation and branching conventions.
- The documented delivery rule is one feature per branch with isolated commits and pushes.

### Missing foundations

- Workspace/package initialization.
- Shared TypeScript configuration and package management.
- Browser capture layer.
- Production normalization pipeline.
- UI classification engine.
- Figma API client and design-system scanner.
- Component matching engine.
- Governance and review workflow.
- Reconstruction engine.
- Validation and reporting pipeline.
- Shared domain contracts.
- Persistence model.
- Testing strategy and fixtures.
- Configuration and secret-handling conventions.

## B. Product Understanding

Wyndrom UI is a recovery platform for transforming an already implemented production screen into an editable, governed Figma screen so designers can continue product work without manually rebuilding legacy UI first.

### The core problem

- Production products exist, but corresponding Figma files are often missing, outdated, or structurally unusable.
- Designers lose time recreating the current UI before they can apply new requirements.
- This slows delivery and weakens traceability between implementation and design.

### The target users

- Product designers who need an editable starting point for existing screens.
- Design-system owners who need governed reuse instead of design drift.
- Frontend teams who benefit from accurate design artifacts and clearer handoff.

### The primary business outcome

- Enable designers to begin changes immediately on a production-accurate, editable Figma reconstruction.

### The role of production

- Production is the evidence of the currently shipped user experience.
- It provides DOM, layout, styling, assets, and visible behavior clues.
- It is not automatically the correct long-term design-system standard.

### The role of the existing design system

- The existing Figma design system is the preferred reusable architecture.
- It supplies components, variants, variables, naming conventions, and accessibility-aware patterns.
- Wyndrom UI should reuse and adapt this system whenever safe instead of rebuilding everything with raw layers.

### The importance of human review

- Significant design-system changes must remain governed.
- The system should recommend candidate variants, modes, themes, or components, but not silently publish them.
- Human review is especially important when production inconsistencies could otherwise become permanent rules.

## C. Proposed Architecture

### Major modules

#### 1. `apps/analyzer`

- Primary operator-facing entry point for analysis runs.
- Accepts a production URL, viewport settings, capture options, and catalog source configuration.
- Orchestrates analysis-only workflows and report generation.

#### 2. `packages/browser-capture`

- Loads a page with browser automation.
- Captures screenshot, visible DOM, computed styles, element bounds, and source metadata.
- Keeps browser concerns isolated from classification and matching logic.

#### 3. `packages/production-model`

- Converts raw browser output into a stable, framework-independent normalized representation.
- Stores page, section, container, asset, style, and layout relationships.

#### 4. `packages/ui-classifier`

- Classifies normalized elements into UI categories using deterministic rules first.
- Uses semantic HTML, ARIA roles, children, visual structure, and dimensions.

#### 5. `packages/figma-client`

- Encapsulates Figma API access and authentication boundaries.
- Handles file retrieval, pagination, retries, rate limiting, and data redaction concerns.

#### 6. `packages/figma-catalog`

- Builds a searchable internal design-system catalog from Figma data.
- Understands components, variants, variables, properties, styles, and structural signatures.

#### 7. `packages/component-matcher`

- Retrieves candidate components from the catalog.
- Scores semantic, structural, and visual compatibility.
- Produces explainable match results and adaptation recommendations.

#### 8. `packages/design-system-governance`

- Distinguishes safe reuse from change-requiring recommendations.
- Tracks candidate variants, themes, modes, and candidate components.
- Enforces review gates before design-system-affecting actions.

#### 9. `packages/reconstruction-engine`

- Reserved for later Figma generation.
- Builds frames, places component instances, applies variables, and records node traceability.

#### 10. `packages/validation-engine`

- Reserved for post-generation comparison between production capture and Figma output.
- Produces measurable fidelity and reuse findings.

#### 11. `packages/shared-types`

- Central location for typed domain contracts and serialization-safe DTOs.

#### 12. `packages/persistence`

- Persists captures, catalog snapshots, match results, reports, and review decisions.
- Can begin file-based, then evolve to database-backed storage if needed.

### Module responsibilities and boundaries

- Capture should not know how matching works.
- Figma client should not own business matching rules.
- Classification should consume normalized data, not raw browser handles.
- Governance should interpret results, not perform raw capture or Figma API calls.
- Reconstruction should depend on approved mappings and typed contracts, not ad hoc strings.

### Data flow

`URL + viewport -> browser capture -> normalized production model -> UI classification -> Figma catalog scan -> candidate retrieval -> component matching -> governance findings -> report`

Later extension:

`approved mappings -> Figma reconstruction -> validation -> final generation report`

### External integrations

- Browser automation:
  - Recommended initial choice: Playwright.
- Figma access:
  - Recommended through a dedicated Figma client package and typed adapters.
- GitHub:
  - Used for branch-per-feature delivery, review, and traceable changes.

### Storage requirements

- Capture snapshots.
- Screenshots.
- Normalized production JSON.
- Figma catalog snapshots.
- Match reports.
- Governance findings.
- Review decisions.
- Later: reconstruction outputs and validation reports.

### Background processing requirements

- Initial MVP can run synchronously from a CLI or worker command for one page at a time.
- A later worker process becomes useful for:
  - longer captures
  - catalog indexing
  - queued validation jobs
  - scheduled re-analysis

### Security boundaries

- Never persist secrets in plain text.
- Avoid logging tokens, cookies, passwords, or sensitive production content.
- Redact sensitive text and attributes where feasible.
- Keep production capture, Figma access, and reporting boundaries explicit.
- Require explicit governance approval for design-system-changing operations.

## D. Proposed Data Contracts

These should be implemented in the repository’s initial shared TypeScript package.

```ts
export interface Viewport {
  width: number;
  height: number;
  deviceScaleFactor?: number;
}

export interface ElementStyle {
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  boxShadow?: string;
  opacity?: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number | null;
  letterSpacing?: number | null;
  textAlign?: "left" | "center" | "right" | "justify" | "unknown";
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  gap?: number;
}

export interface LayoutRelationship {
  parentId?: string;
  childIds: string[];
  direction?: "row" | "column" | "stack" | "unknown";
  alignment?: string;
  justification?: string;
}

export interface AssetReference {
  id: string;
  kind: "image" | "icon" | "svg" | "font" | "other";
  sourceUrl?: string;
  contentHash?: string;
  alt?: string;
}

export interface ProductionElement {
  id: string;
  selector: string;
  tagName: string;
  role?: string;
  text?: string;
  visible: boolean;
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  style: ElementStyle;
  attributes: Record<string, string>;
  layout: LayoutRelationship;
  assetRefs: string[];
}

export interface NormalizedUIElement {
  id: string;
  sourceElementId: string;
  kind:
    | "page"
    | "section"
    | "container"
    | "text"
    | "button"
    | "input"
    | "select"
    | "table"
    | "table-row"
    | "table-cell"
    | "badge"
    | "unknown";
  name: string;
  textContent?: string;
  style: ElementStyle;
  layout: LayoutRelationship;
  trace: {
    pageUrl: string;
    captureId: string;
    selector: string;
    capturedAt: string;
  };
}

export interface ProductionPageCapture {
  id: string;
  pageUrl: string;
  viewport: Viewport;
  screenshotPath?: string;
  assets: AssetReference[];
  elements: ProductionElement[];
  capturedAt: string;
  schemaVersion: string;
}

export interface FigmaVariantDefinition {
  property: string;
  value: string;
}

export interface FigmaVariableDefinition {
  id: string;
  collection: string;
  mode?: string;
  name: string;
  type: "color" | "number" | "string" | "boolean";
  valuePreview?: string | number | boolean;
}

export interface FigmaComponentDefinition {
  id: string;
  key: string;
  name: string;
  description?: string;
  supportedKinds: string[];
  variants: FigmaVariantDefinition[];
  variableBindings: string[];
  childStructureSignature: string[];
  textPropertyNames: string[];
  booleanPropertyNames: string[];
  instanceSwapPropertyNames: string[];
}

export interface FigmaDesignSystemCatalog {
  id: string;
  sourceFileKey: string;
  components: FigmaComponentDefinition[];
  variables: FigmaVariableDefinition[];
  capturedAt: string;
  schemaVersion: string;
}

export type MatchStatus =
  | "EXACT_MATCH"
  | "STRUCTURAL_MATCH"
  | "PARTIAL_MATCH"
  | "NEAR_MATCH"
  | "NO_MATCH"
  | "LEGACY_PRODUCTION_PATTERN"
  | "REQUIRES_HUMAN_REVIEW";

export interface MatchEvidence {
  semantic: string[];
  structural: string[];
  visual: string[];
  unsupported: string[];
}

export interface ComponentMatch {
  id: string;
  normalizedElementId: string;
  figmaComponentId?: string;
  status: MatchStatus;
  confidence: number;
  score: {
    semantic: number;
    structural: number;
    visual: number;
    size: number;
    overall: number;
  };
  evidence: MatchEvidence;
  proposedVariant?: Record<string, string>;
  proposedVariableMode?: string;
}

export interface AdaptationRecommendation {
  id: string;
  matchId: string;
  type:
    | "reuse-existing-variant"
    | "reuse-with-properties"
    | "reuse-with-variables"
    | "reuse-with-mode"
    | "candidate-mode"
    | "candidate-variant"
    | "compose-new-component"
    | "candidate-component"
    | "raw-layers-last-resort";
  rationale: string;
  requiresReview: boolean;
}

export interface DesignSystemGap {
  id: string;
  normalizedElementId: string;
  category:
    | "missing-component"
    | "missing-variant"
    | "missing-mode"
    | "legacy-inconsistency"
    | "review-required";
  severity: "low" | "medium" | "high";
  summary: string;
  recommendation: string;
}

export interface ReviewDecision {
  id: string;
  targetId: string;
  status: "pending" | "approved" | "rejected";
  decisionType:
    | "publish-component"
    | "add-variant"
    | "add-mode"
    | "normalize-to-existing"
    | "defer";
  decidedBy?: string;
  decidedAt?: string;
  notes?: string;
}
```

## E. Component Matching Strategy

### Candidate retrieval

- Start with deterministic filtering before scoring:
  - normalized element kind
  - text-bearing versus non-text-bearing component types
  - size band compatibility
  - required child structure presence
  - known semantic keywords from component names and descriptions
- Retrieve a small candidate set from the Figma catalog rather than comparing against the entire library every time.

### Matching criteria

- Semantic purpose:
  - role
  - tag
  - ARIA hints
  - interaction intent
- Structural similarity:
  - child count bands
  - nested content pattern
  - icon-plus-label pattern
  - table-like composition
- Visual compatibility:
  - typography
  - spacing
  - colors
  - radius
  - borders
  - shadows
- Size compatibility:
  - width/height proximity
  - density bands rather than exact pixel identity
- Property fit:
  - whether existing variants, properties, or variables can express the production element safely

### Scoring

- Weight semantic and structural signals higher than visual similarity.
- Suggested first-pass weighting:
  - semantic: `0.35`
  - structural: `0.35`
  - visual: `0.20`
  - size: `0.10`
- Normalize scores to `0..1` and keep the raw breakdown for explainability.

### Match statuses

- `EXACT_MATCH`
  - Strong semantic and structural fit with minimal adaptation.
- `STRUCTURAL_MATCH`
  - Strong structural fit with acceptable visual adaptation path.
- `PARTIAL_MATCH`
  - Reusable foundation exists, but notable unsupported aspects remain.
- `NEAR_MATCH`
  - Similar component exists, but reuse may be risky without governance review.
- `NO_MATCH`
  - No sufficiently compatible existing component found.
- `LEGACY_PRODUCTION_PATTERN`
  - Production likely reflects inconsistency rather than a new governed standard.
- `REQUIRES_HUMAN_REVIEW`
  - The system cannot safely decide on reuse or adaptation automatically.

### Explainability

- Every result should include:
  - top candidate component
  - score breakdown
  - evidence strings
  - unsupported properties
  - recommended adaptation path
- Avoid single opaque similarity scores without reasons.

### Human review thresholds

- Require review when:
  - top two candidates are close in score
  - the best candidate requires a new shared variant or mode
  - production looks inconsistent with both repeated production patterns and the design system
  - visual compromise would materially affect usability or trust

### Adaptation recommendations

- Use this priority order:
  1. existing variant
  2. existing property configuration
  3. existing variables
  4. existing variable mode
  5. controlled variable override
  6. candidate mode or theme
  7. candidate variant
  8. composed component from existing pieces
  9. candidate component
  10. raw independent layers as last resort

## F. First Vertical Slice

### Exact scope

- One desktop production page.
- One configured viewport.
- One analysis run at a time.
- One limited Figma design-system catalog source.
- No Figma writes yet.

### User flow

1. Operator provides a page URL and viewport.
2. Analyzer loads the page in a controlled browser session.
3. System captures screenshot, visible DOM, computed styles, and element bounds.
4. System normalizes elements into typed UI entities.
5. System classifies the limited initial element set.
6. System reads a limited Figma component catalog snapshot.
7. System produces a matching report with traceability and gap findings.

### Technical flow

`CLI input -> Playwright capture -> raw JSON snapshot -> normalized model -> rule-based classification -> catalog ingestion -> candidate retrieval -> match scoring -> markdown + JSON report`

### Deliverables

- Repository scaffold for `apps/` and `packages/`.
- Shared typed contracts package.
- Analyzer CLI.
- Browser capture package.
- Normalization and classification packages.
- Figma catalog adapter interface with mock-backed fixtures if live Figma access is not yet configured.
- Match report generator.
- Fixture-based tests for one representative enterprise page structure.

### Non-goals

- Writing to Figma.
- Full responsive behavior.
- Advanced charts, maps, drag-and-drop, or canvas.
- Official design-system publishing.
- Production code changes.
- Screenshot-only inference as the main mechanism.

### Acceptance criteria

- A single command can run the analysis on one URL and viewport.
- The run produces:
  - a screenshot
  - raw capture output
  - normalized typed output
  - a component matching report
- The report includes:
  - match status
  - confidence
  - evidence
  - adaptation recommendation
  - traceability back to production selectors and capture metadata
- No Figma write operations occur in this first slice.

## G. Phased Roadmap

### Phase 0. Workspace foundation

- Initialize TypeScript monorepo structure.
- Add package manager, root configs, linting, formatting, and tests.
- Add environment/config conventions and secret handling rules.

### Phase 1. Shared contracts and analyzer entry point

- Implement `packages/shared-types`.
- Implement `apps/analyzer` CLI contracts and command structure.
- Add deterministic serialization and report output conventions.

### Phase 2. Browser capture

- Implement Playwright-based capture package.
- Capture screenshot, DOM, styles, and bounds.
- Add fixtures for a representative page.

### Phase 3. Normalization and classification

- Build normalized production model.
- Add rule-based classification for initial supported element kinds.
- Add tests around common enterprise UI structures.

### Phase 4. Figma catalog ingestion

- Implement Figma client boundaries.
- Build catalog snapshots for components, variants, and variables.
- Add mocked tests until live credentials and file access are available.

### Phase 5. Matching and governance reporting

- Implement candidate retrieval, scoring, explainable evidence, and gap analysis.
- Add adaptation recommendations and review-required logic.

### Phase 6. Reconstruction foundation

- Add Figma write planning structures and node traceability model.
- Generate frames and reusable instance plans without publishing shared changes.

### Phase 7. Validation

- Compare reconstructed output with production captures.
- Add measurable fidelity and reuse reporting.

### Phase 8. Operational hardening

- Add queue-based workers, retry policies, retention controls, and stronger audit trails.

## H. Risks and Unknowns

### Repository and platform risks

- There is no existing codebase, so all foundational choices still need to be established.
- Early package and architecture choices will shape every downstream module.

### Browser automation risks

- Authenticated production pages may require VPN, SSO, or anti-automation handling.
- Virtualized tables, portals, and lazy rendering can hide meaningful DOM content during capture.
- Shadow DOM and canvas-like widgets may reduce structured observability.

### Figma integration risks

- Live Figma access method, credentials, and file scope have not yet been verified in this repository.
- Large design systems may require snapshotting, caching, and pagination support from the start.
- Component names alone will not be reliable enough without structural signatures.

### Matching and AI risks

- Overreliance on visual similarity can lead to incorrect reuse decisions.
- Purely AI-driven classification may hallucinate semantics when deterministic evidence is weak.
- Production inconsistencies can be mistaken for valid governed variants unless normalization logic is careful.

### Governance risks

- Pressure to maximize reuse can cause unsafe matches.
- Pressure to maximize fidelity can cause unnecessary design-system fragmentation.
- Review boundaries need to be explicit before any write path is introduced.

### Security and privacy risks

- Production capture may include confidential business or customer data.
- Raw capture artifacts can unintentionally store sensitive values unless redaction is built in.
- Logs and reports must avoid tokens, cookies, passwords, and protected content.

### Delivery risks

- Since each feature must ship on its own branch, discipline around branch scoping and sequencing matters from the start.
- Pushing to GitHub may require local authentication setup that has not yet been validated in this environment.

### Smallest valuable next step

- Initialize the monorepo foundation and shared contracts on a dedicated feature branch first.
- Then add the analyzer CLI and capture package as the first true implementation slice.

## Delivery Workflow Constraint

- Every feature must be implemented on a newly created branch.
- No feature work should be implemented directly on `main`.
- Each branch must contain only one feature or tightly related slice of work.
- Each feature branch must be committed separately and pushed separately to GitHub.
- Default branch naming convention: `feature/<feature-name>`.
- Different feature implementations must not be mixed into the same branch.

## Verified Assumptions

- The repository is currently greenfield.
- The GitHub remote is configured locally as `origin`.
- No code, tests, package manager, or integration layer exists yet.
- The safest first implementation is analysis-only, not Figma generation.
