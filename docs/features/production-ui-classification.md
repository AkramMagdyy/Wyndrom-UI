# Production UI Classification Engine

## Overview

The Production UI Classification Engine turns a `NormalizedUIPage` into a versioned, explainable classification result.

This stage does not mutate the normalized tree. Instead, it evaluates normalized elements, repeated patterns, and compound structures, then produces:

- element classifications
- ranked alternative candidates
- compound component classifications
- repeated-pattern classifications
- review items
- conflicts
- statistics
- a classification report

The engine is deterministic first. Optional AI review is represented only as an architectural extension point and remains disabled by default.

## Architecture

The implementation lives in `packages/ui-classifier` and is organized around:

- versioned classification request and result contracts
- a deterministic rule registry with explicit priority metadata
- element-level candidate generation
- compound detection for structures such as form fields and action groups
- repeated-pattern classification
- conflict detection and review-item generation
- persistence-friendly result and status records
- query helpers for downstream review and matching workflows

The current rule set focuses on reliable semantics and structural context rather than speculative visual guesses.

## Rule Model

Each rule carries explicit metadata:

- `ruleId`
- `ruleVersion`
- `name`
- `description`
- `priority`
- `priorityBucket`
- `supportedInputTypes`
- `candidateCategory`
- `confidenceContribution`
- `reviewPolicy`

The current engine uses deterministic rules for:

- button and action semantics
- text-entry, checkbox, search, and select controls
- navigation containers and items
- table structures
- overlay-like containers
- status badges
- text and heading fallbacks

## Result Model

The classifier persists a `UIClassificationResult` that includes:

- `elementClassifications`
- `compoundClassifications`
- `patternClassifications`
- `reviewItems`
- `conflicts`
- `statistics`
- `warnings`
- `ruleSetVersion`
- `ruleVersionsUsed`
- `classificationEngineVersion`
- `status`

Each classified element includes:

- final category
- confidence score and level
- positive evidence
- negative evidence
- unresolved evidence
- supporting rule IDs
- alternative candidates
- source traceability

## Running Classification

Run the dedicated fixture-backed classification demo:

```bash
npm run demo:classify
```

This demo:

- captures a safe local form fixture
- normalizes it through the production model
- classifies the normalized page
- persists request, status, and result in memory
- prints category output, button query hits, review-required elements, and report summary

## Query Support

The classifier exposes internal queries for downstream features:

- elements by category
- low-confidence elements
- review-required elements
- unknown classifications
- compounds
- elements touched by a rule
- conflicts
- pattern classifications
- product-specific classifications

These are intended to support later matching, review, and override workflows.

## Test Coverage

The classification test suite currently covers:

- persistence-backed request/status/result storage
- form control classification
- form field compound detection
- table and status-badge classification
- category and review queries
- unknown and review-required fallback behavior

Tests remain fixture-based and local-only.

## Limitations

The current rule set is intentionally conservative:

- downstream matcher integration still consumes normalized pages, not classification results
- product-specific components are modeled but only lightly inferred in this pass
- AI-assisted review is intentionally disabled and not required for tests
- some advanced categories such as tabs, drawers, pagination, and alerts will benefit from future richer normalization evidence and dedicated rules
