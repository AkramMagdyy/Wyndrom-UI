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

Real browser capture, real Figma scanning, and real matching logic are intentionally deferred to later feature branches.

## Module overview

- `apps/analyzer`: development entry point for fixture-based orchestration
- `packages/shared-types`: versioned contracts, schemas, errors, config, logging, workflow rules
- `packages/browser-capture`: capture service boundary and fixture adapter
- `packages/production-model`: normalization service boundary and fixture adapter
- `packages/ui-classifier`: classification service boundary and fixture adapter
- `packages/figma-catalog`: catalog service boundary and fixture adapter
- `packages/component-matcher`: matching service boundary and fixture adapter
- `packages/design-system-governance`: governance service boundary and fixture adapter
- `packages/reconstruction-engine`: reconstruction planning boundary and fixture adapter
- `packages/validation-engine`: validation boundary and fixture adapter
- `packages/persistence`: repository interfaces and in-memory implementations

More detail lives in [docs/architecture.md](/Users/afaqy/Documents/Wyndrom%20UI/docs/architecture.md:1).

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
- matching algorithms belong in `packages/component-matcher`
- Figma write planning expansion belongs in `packages/reconstruction-engine`
- validation metrics expansion belongs in `packages/validation-engine`
