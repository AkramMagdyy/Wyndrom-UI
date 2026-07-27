# Production-to-Figma Component Matching

## Overview

The production-to-Figma component matching engine connects production UI classification output with the scanned Figma design-system catalog. It retrieves a bounded candidate set for each classified production element, scores each candidate across separate explainable dimensions, resolves a deterministic match status, and records the follow-up work needed for design-system-safe reconstruction.

The current implementation lives in [packages/component-matcher/src/index.ts](/Users/afaqy/Documents/Wyndrom%20UI/packages/component-matcher/src/index.ts:1) and is exercised from [apps/analyzer/src/index.ts](/Users/afaqy/Documents/Wyndrom%20UI/apps/analyzer/src/index.ts:1) through `npm run demo:match`.

## Architecture

- `ProductionComponentMatchingService`: validates request, classification, and catalog compatibility, persists the request and result, and orchestrates matching stages.
- Candidate retrieval: uses classification-to-Figma category mapping, supported element types, text metadata, and scope filters to avoid full-catalog comparisons.
- Dimension scorers: compute semantic, structural, behavioral, property, variant, visual, context, and governance compatibility separately.
- Status resolver: applies deterministic thresholds for `EXACT_MATCH`, `STRUCTURAL_MATCH`, `PARTIAL_MATCH`, `NEAR_MATCH`, `NO_MATCH`, `LEGACY_PRODUCTION_PATTERN`, and `REQUIRES_HUMAN_REVIEW`.
- Recommendation and diagnostics: generates adaptation recommendations, design-system gaps, legacy findings, review items, and consistency warnings.
- Query helpers and reporting: expose common review queries and build a reusable `ComponentMatchReport`.

## Matching Model

### Dimensions and weights

The engine stores every score dimension independently and uses these default weights:

- Semantic compatibility: `0.25`
- Structural compatibility: `0.25`
- Behavioral compatibility: `0.15`
- Property compatibility: `0.15`
- Variant compatibility: `0.05`
- Visual compatibility: `0.10`
- Context compatibility: `0.03`
- Governance compatibility: `0.02`

These weights are stored on every evaluated candidate so results remain explainable and reproducible.

### Evidence

Each evaluated candidate preserves:

- `positiveEvidence`
- `negativeEvidence`
- `contradictoryEvidence`
- `missingEvidence`
- `differences`

This lets downstream review surfaces show why a candidate ranked well, what weakened it, and what still needs a design decision.

### Match outcomes

- `EXACT_MATCH`: reusable as-is.
- `STRUCTURAL_MATCH`: reusable with controlled adaptation.
- `PARTIAL_MATCH`: best resolved as a composition from existing pieces.
- `NEAR_MATCH`: close, but not safe to accept automatically.
- `NO_MATCH`: no acceptable reusable candidate exists.
- `LEGACY_PRODUCTION_PATTERN`: production likely drifted from a governed pattern.
- `REQUIRES_HUMAN_REVIEW`: deterministic evidence is not strong enough for automatic approval.

## Running Matching

Run the matching demo:

```bash
npm run demo:match
```

Run the full foundation flow:

```bash
npm run demo:foundation
```

The demo prints:

- matching id and workflow status
- per-element best component and confidence
- review-required elements
- summary reuse and gap metrics

## Reading Results

The matching result includes:

- `elementMatches`: best candidate, alternatives, score breakdown, adaptation recommendations, and traceability.
- `compoundMatches`: direct or composed compound-level matches.
- `patternMatches`: repeated-pattern consistency signals.
- `designSystemGaps`: structured missing capability and governance gap findings.
- `legacyFindings`: likely production inconsistencies that should not silently redefine the design system.
- `reviewItems`: pending human decisions for ambiguous or governance-impacting cases.
- `statistics`: coverage, reuse, and confidence metrics.

The report builder summarizes:

- overall coverage
- reuse and adaptation rates
- match confidence distribution
- adaptation requirement counts
- gap counts
- legacy finding counts
- human-review workload

## Querying Results

The matcher exposes internal query helpers for downstream review workflows, including:

- exact, structural, partial, near, and no-match elements
- review-required elements
- legacy findings and design-system gaps
- matches targeting a specific Figma component
- matches requiring variable modes or variants
- product-specific matches
- low-confidence matches
- compound matches
- overridden matches

## Extending Rules

Safe extension points:

- add new category mappings in `categoryCandidateMap`
- add new retrieval signals in `retrieveCandidates`
- add or rebalance dimension heuristics in `evaluateCandidate`
- extend adaptation recommendation logic in `createAdaptationRecommendations`
- extend gap and legacy policies in `matchElements`

When changing rules, keep deterministic ordering, preserve explainable evidence, and add test coverage for status and score stability.

## Metrics

Current metrics are derived directly from resolved element statuses:

- `existingComponentReuseRate = exactMatches / totalMatchableElements`
- `existingComponentAdaptationRate = (structuralMatches + legacyProductionPatterns) / totalMatchableElements`
- `composedComponentRate = partialMatches / totalMatchableElements`
- `candidateComponentRate = noMatches / totalMatchableElements`
- `unresolvedRate = (nearMatches + reviewRequiredElements) / totalMatchableElements`

## Limitations

- Visual comparison is heuristic and based on normalized metadata rather than screenshot diffing.
- Matching quality still depends on the completeness of classification output and Figma catalog coverage.
- Product-specific and compound matching are deterministic first-pass heuristics, not final governance decisions.
- Optional AI-assisted review is intentionally not active in this branch.
- Reports are generated from the persisted result; there is not yet a separate long-lived report repository.
