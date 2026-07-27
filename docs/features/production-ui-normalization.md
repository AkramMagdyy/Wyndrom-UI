# Production UI Normalization and Structural Analysis

## Overview

The Production UI Normalization and Structural Analysis Engine converts a `ProductionPageCapture` into a deterministic, framework-independent `NormalizedUIPage`.

This step exists because raw DOM structure is not a reliable design-layer model. Browser evidence contains wrappers, hidden helpers, implementation-only nodes, SVG internals, portal artifacts, and layout patterns that do not map cleanly to Figma-ready UI structure.

The normalization engine keeps source traceability while:

- filtering irrelevant raw evidence
- normalizing geometry, styles, and visibility
- simplifying meaningless wrappers
- inferring structural layout and visual grouping
- detecting repeated structures and page regions
- generating explicit relationships, warnings, statistics, and an analysis report

It does not perform final UI component classification or Figma reconstruction.

## Architecture

The implementation lives in `packages/production-model` and follows a deterministic pipeline:

- request validation and schema compatibility checks
- raw element indexing and parent-child graph construction
- raw filtering with configurable visibility and minimum-area rules
- wrapper simplification with preserved source references
- normalized element construction for geometry, content, style, layout, and confidence
- overlap, region, repeated-pattern, and relationship analysis
- statistics and structural analysis report generation
- optional persistence through repository-style abstractions

The analyzer demo wires this through in-memory persistence so the feature can expose:

- normalization request persistence
- normalization status lookup
- normalized page retrieval
- structural analysis report retrieval

## Normalized Schema

The normalized output extends the project’s earlier placeholder model and now includes:

- `NormalizationRequest`
- `NormalizationStatusRecord`
- `NormalizedUIPage`
- `NormalizedUIElement`
- `NormalizedUIRelationship`
- `NormalizedUIRegion`
- `RepeatedStructure`
- `StructuralWarning`
- `StructuralAnalysisReport`

Key element fields include:

- `sourceElementIds`
- `normalizedType`
- `geometry`
- `layout`
- `visibility`
- `sourceTraceability`
- `structuralMetadata`
- `confidence`
- `warnings`

Key page fields include:

- `rootElementIds`
- `relationships`
- `regions`
- `repeatedPatterns`
- `statistics`
- `report`
- `status`

## Running Normalization

Run the dedicated fixture-backed normalization demo:

```bash
npm run demo:normalize
```

This demo:

- captures a safe local table fixture through the existing capture engine
- normalizes the result through the production model
- persists request, status, and normalized page in memory
- prints the normalization ID, region types, repeated pattern IDs, warning codes, and report summary

## Reading the Output

Downstream modules should consume the normalized output at the structure level rather than returning to the raw capture:

- use `elements` and `rootElementIds` for stable tree traversal
- use `relationships` for labels, overlap, repetition, and scroll context
- use `regions` for coarse page segmentation
- use `repeatedPatterns` and structural fingerprints as evidence for later component detection
- use `layout.autoLayout` as Figma Auto Layout readiness guidance
- use `warnings`, `confidence`, and `report` to decide where human review is needed

## Configuration

Normalization defaults are controlled through `.env.example`:

- `NORMALIZATION_MAX_TREE_DEPTH`
- `NORMALIZATION_MAX_ELEMENT_COUNT`
- `NORMALIZATION_MIN_VISIBLE_AREA`
- `NORMALIZATION_SIMPLIFY_WRAPPERS`
- `NORMALIZATION_DETECT_REPEATED_PATTERNS`
- `NORMALIZATION_DETECT_PAGE_REGIONS`
- `NORMALIZATION_PRESERVE_RAW_EVIDENCE`

## Test Coverage

The normalization test suite covers:

- request and capture validation
- flex layout inference
- field label relationships
- wrapper simplification
- repeated structure detection
- partial completion and warning preservation
- persistence-backed request, status, page, and report retrieval

The fixture capture pages from the capture feature are reused so tests remain local, deterministic, and free of private production data.

## Limitations

Current deterministic normalization still has known limits:

- incomplete captures remain partial rather than inventing missing structure
- closed Shadow DOM and inaccessible iframes reduce structural certainty
- virtualized content can only be flagged, not fully reconstructed
- canvas-heavy or deeply dynamic interfaces still need later specialized handling
- region naming is preliminary and should not be treated as product truth
- responsive states outside the captured viewport are not reconstructed here
