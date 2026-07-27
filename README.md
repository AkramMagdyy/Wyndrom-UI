# Wyndrom UI

Wyndrom UI is a UI recovery platform that helps teams reconstruct editable, governed Figma screens from implemented production interfaces. It is designed to analyze production evidence, compare it against an existing Figma design system, and prepare a traceable path from shipped UI to reusable design artifacts.

## What exists today

This repository currently provides the project foundation:

- a TypeScript workspace with explicit module boundaries
- shared runtime-validated domain contracts
- a workflow status model with transition validation
- stable identifier, traceability, and error conventions
- safe configuration and structured logging foundations
- in-memory persistence adapters for development and tests
- a fixture-based end-to-end demonstration flow

This repository now includes a fixture-backed production capture engine, a real Playwright-based capture boundary, a deterministic production UI normalization engine with structural analysis, a deterministic UI classification engine with persisted results and review items, a Figma scanner architecture with persistence, search, caching, and audit generation, a deterministic production-to-Figma component matching engine with scoring, gaps, legacy detection, review items, and reporting, an integrated Analysis MVP workspace for end-to-end testing, exports, and review, and a new Next.js web surface for browsing fixture analysis output in the browser.

## Module overview

- `apps/analyzer`: development entry point for fixture-based orchestration
- `apps/web`: Next.js App Router frontend for dashboarding and API access
- `packages/shared-types`: versioned contracts, schemas, errors, config, logging, workflow rules
- `packages/browser-capture`: production page capture engine, URL policy, artifact storage, selector generation, fixture adapter, and Playwright boundary
- `packages/production-model`: production UI normalization pipeline, structural analysis, and fixture adapter
- `packages/ui-classifier`: deterministic UI classification engine, rule evaluation, compounds, review items, and fixture adapter
- `packages/figma-catalog`: Figma scanner, API client boundary, normalization, search, and audit generation
- `packages/component-matcher`: deterministic matching engine, candidate retrieval, explainable scoring, report generation, and query helpers
- `packages/analysis-workspace`: integrated analysis-run orchestration, fixture and real mode entry points, exports, review decisions, and workspace data loading
- `packages/design-system-governance`: governance service boundary and fixture adapter
- `packages/reconstruction-engine`: reconstruction planning boundary and fixture adapter
- `packages/validation-engine`: validation boundary and fixture adapter
- `packages/persistence`: repository interfaces and in-memory implementations

More detail lives in [docs/architecture.md](/Users/afaqy/Documents/Wyndrom%20UI/docs/architecture.md:1).
Scanner-specific detail lives in [docs/features/figma-design-system-scanner.md](/Users/afaqy/Documents/Wyndrom%20UI/docs/features/figma-design-system-scanner.md:1).
Capture-specific detail lives in [docs/features/production-page-capture.md](/Users/afaqy/Documents/Wyndrom%20UI/docs/features/production-page-capture.md:1).
Normalization-specific detail lives in [docs/features/production-ui-normalization.md](/Users/afaqy/Documents/Wyndrom%20UI/docs/features/production-ui-normalization.md:1).
Classification-specific detail lives in [docs/features/production-ui-classification.md](/Users/afaqy/Documents/Wyndrom%20UI/docs/features/production-ui-classification.md:1).
Matching-specific detail lives in [docs/features/production-figma-component-matching.md](/Users/afaqy/Documents/Wyndrom%20UI/docs/features/production-figma-component-matching.md:1).
Analysis MVP detail lives in [docs/features/analysis-mvp-workspace.md](/Users/afaqy/Documents/Wyndrom%20UI/docs/features/analysis-mvp-workspace.md:1).

## Local development

### Install

```bash
npm install
```

### Configure

Copy `.env.example` values into your local environment as needed. Do not commit secrets.

### Run the foundation demo

```bash
npm run demo:foundation
```

### Run the Figma scanner demo

```bash
npm run demo:figma-scan
```

### Run the capture demo

```bash
npm run demo:capture
```

### Run the normalization demo

```bash
npm run demo:normalize
```

### Run the classification demo

```bash
npm run demo:classify
```

### Run the matching demo

```bash
npm run demo:match
```

### Run the analysis MVP fixture workspace

```bash
npm run demo:analysis-mvp
```

### Run the analysis MVP smoke test

```bash
npm run smoke:analysis
```

### Run the analysis MVP in real mode

```bash
npm run demo:analysis-real
```

### Run the Next.js web app

```bash
npm run dev:web
```

The web app currently renders a server-side fixture analysis dashboard and exposes a JSON endpoint at `/api/analysis/fixture`.

### Run quality checks

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## Security notes

- Raw authentication secrets must not be persisted in project, product, or capture domain models.
- Logging redacts common secret-bearing keys and sensitive query parameters.
- Fixture data is synthetic and intended only to prove module integration.

## Future extension points

- browser capture implementation belongs in `packages/browser-capture`
- Figma scanning belongs in `packages/figma-catalog`
- UI classification enhancements belong in `packages/ui-classifier`
- matching algorithms and review/report extensions belong in `packages/component-matcher`
- integrated pipeline orchestration, exports, and review workspace logic belong in `packages/analysis-workspace`
- Figma write planning expansion belongs in `packages/reconstruction-engine`
- validation metrics expansion belongs in `packages/validation-engine`
