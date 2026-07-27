# Figma Design System Scanner

## Overview

The Figma Design System Scanner reads a configured Figma design-system source and normalizes it into Wyndrom UI’s internal catalog model. The scanner is read-only and is designed to feed future matching and governance workflows rather than mutate the design system.

## Current entry points

### Fixture scan demo

```bash
npm run demo:figma-scan
```

### Foundation demo

```bash
npm run demo:foundation
```

## Supported scan behavior in this branch

- configured file key input
- scan modes:
  - `FULL_FILE`
  - `SELECTED_PAGES`
  - `SELECTED_NODES`
  - `FOUNDATIONS_ONLY`
  - `COMPONENTS_ONLY`
  - `INCREMENTAL`
- cached-catalog reuse when the file version is unchanged and cache use is allowed
- force refresh to bypass cache reuse
- partial-failure recording
- deterministic search over the normalized catalog
- audit report generation

## Configuration

Environment variables:

- `FIGMA_API_BASE_URL`
- `FIGMA_ACCESS_TOKEN`
- `FIGMA_FILE_KEY`
- `FIGMA_REQUEST_TIMEOUT_MS`
- `FIGMA_MAX_RETRIES`
- `FIGMA_ALLOW_CACHED_CATALOG`

Secrets must come from environment configuration only. They are never persisted into the catalog.

## Architecture

### API client

- `FixtureFigmaApiClient` provides synthetic data for tests and demos.
- `HttpFigmaApiClient` defines the real read-only HTTP boundary with retry and timeout handling.

### Scan orchestrator

- `FigmaCatalogScannerService` validates requests, fetches source data, applies caching rules, normalizes the catalog, persists artifacts, and generates the audit report.

### Normalization and extraction

- raw Figma-like response shapes remain inside `packages/figma-catalog/src/internal/raw-types.ts`
- category inference, nested extraction, structural fingerprints, and visual signatures are deterministic

### Search

Search is deterministic and currently ranks by matched fields:

- text query match: `+0.4`
- category match: `+0.2`
- nested-component match: `+0.2`
- variable-collection match: `+0.2`
- base score after passing filters: `0.2`

Scores are capped at `1.0`.

## Catalog schema highlights

The normalized catalog includes:

- file reference and version metadata
- pages
- components
- component sets
- variable collections and variables
- styles
- nested relationships
- deterministic search index
- warnings
- catalog version metadata including source fingerprint and scanner version

## Search examples

- Find all button component sets
- Find compact table-row variants
- Find components using the status badge
- Find inputs with an error state
- Find components not using variables

In this branch, these are supported through deterministic filters and text search on the in-memory catalog repository.

## Limitations

- no live Figma API tests are executed in automation
- fixture data is Figma-like, not a raw private production export
- selected-page and selected-node support rely on deterministic traversal/filtering over the retrieved bundle
- variable usage is captured from available fixture bindings only; complete runtime usage inference remains a future enhancement
- remote library enrichment is represented through partial-failure recording, not a full multi-file sync
