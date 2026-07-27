# Analysis MVP Integration and Testing Workspace

## MVP Overview

The Analysis MVP proves that Wyndrom UI can run one end-to-end analysis flow across a production page and an existing Figma design system without writing anything back to Figma.

It integrates:

- production capture
- UI normalization
- UI classification
- Figma catalog loading
- production-to-Figma component matching
- report generation
- export generation
- review-decision storage

It does not yet create Figma screens, mutate Figma libraries, or perform screenshot-based visual comparison.

## Architecture

- `packages/analysis-workspace/src/index.ts`: owns analysis-run orchestration, stage execution, validation, retries, cancellation, summaries, workspace loading, and exports.
- `packages/shared-types/src/contracts.ts`: owns analysis-run, stage, export, review-decision, and report contracts.
- `packages/persistence/src/index.ts`: owns in-memory repositories for runs, reports, exports, and review decisions.
- `apps/analyzer/src/index.ts`: exposes fixture, smoke, and real-mode CLI entry points.

### Stage dependency model

- `INPUT_VALIDATION`
- `PRODUCTION_CAPTURE`
- `UI_NORMALIZATION`
- `UI_CLASSIFICATION`
- `FIGMA_CATALOG_LOADING`
- `COMPONENT_MATCHING`
- `REPORT_GENERATION`

Matching only runs when both classification output and a valid Figma catalog are available.

## Running Fixture Mode

Main fixture workspace:

```bash
npm run demo:analysis-mvp
```

Smoke test:

```bash
npm run smoke:analysis
```

Expected fixture output includes:

- analysis run id
- run and per-stage statuses
- workspace overview
- capture, structure, classification, and matching sections
- generated JSON and Markdown export paths

## Running Real Mode

Real mode is disabled by default. Enable it explicitly:

```bash
ANALYSIS_ALLOW_REAL_MODE=true
```

Required environment variables:

```bash
ANALYSIS_PROJECT_ID=project_yourproject
ANALYSIS_PRODUCT_ID=product_yourproduct
ANALYSIS_PRODUCTION_URL=https://your-app.example.com/page
ANALYSIS_FIGMA_FILE_KEY=your_figma_file_key
ANALYSIS_VIEWPORT_WIDTH=1440
ANALYSIS_VIEWPORT_HEIGHT=1024
FIGMA_ACCESS_TOKEN=your_figma_token_reference_value
```

Optional secure session reference:

```bash
ANALYSIS_AUTH_REFERENCE_ID=vault://stored/session-reference
```

Run the real-mode MVP:

```bash
npm run demo:analysis-real
```

### Privacy and safety expectations

- use stored authentication references instead of raw passwords
- keep `LOG_REDACT_PRODUCTION_TEXT=true` unless there is a controlled debugging need
- prefer masked or redacted text policies for private production pages
- no Figma write access is required

## Reviewing Results

The CLI workspace returns sections equivalent to an internal review workspace:

- `overview`
- `productionCapture`
- `uiStructure`
- `classification`
- `componentMatching`
- `designSystemGaps`
- `reviewQueue`
- `technicalDetails`

Key review areas:

- UI tree and region structure
- low-confidence or unknown classifications
- component match status and score breakdown
- design-system gaps
- automated review items and saved review decisions

## Exports

The MVP writes:

- JSON export for structured downstream inspection
- Markdown export for a readable report

Exports intentionally exclude:

- raw credentials
- cookies
- authorization headers
- access tokens
- unsafe secret-bearing authentication references

## Testing

Automated validation:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run smoke:analysis
```

## Manual Testing Checklist

### Setup

- valid production URL
- invalid production URL
- missing Figma source
- invalid viewport
- missing authentication reference

### Pipeline

- successful fixture run
- successful real-page capture
- partial capture
- failed Figma access
- successful matching
- no-match results
- review-required results

### Workspace

- run list
- progress view
- screenshot preview metadata
- UI tree data
- classification filters
- matching filters
- match details
- gap report
- review queue
- export files

### Security

- token redaction
- cookie redaction
- masked screenshot region configuration
- redacted text policy
- cancelled run state

## Limitations

- no Figma generation or Figma write access
- one-page, one-viewport workflow only
- real-mode authentication is reference-based and intentionally limited
- hidden states and inaccessible cross-origin content may remain partial
- matching still produces review-required results for ambiguous or product-specific cases
- workspace persistence is currently in-memory within the running process
