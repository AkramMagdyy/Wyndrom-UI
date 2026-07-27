# Production Page Capture Engine

## Overview

The Production Page Capture Engine collects structured production-page evidence for later normalization, classification, matching, and reconstruction. It does not rely on screenshots alone. It captures screenshots, structured element evidence, styles, geometry, semantic clues, interaction clues, accessibility metadata, assets, stability metadata, and capture summaries.

## Architecture

### Capture services

- `FixtureBrowserCaptureService`
  - deterministic local capture flow for tests and demos
- `PlaywrightBrowserCaptureService`
  - Chromium-oriented browser automation adapter boundary

### Supporting modules

- `policies.ts`
  - URL and network policy validation
- `artifact-storage.ts`
  - local artifact persistence with checksums and safe storage references
- `selectors.ts`
  - selector bundle generation and deterministic element ID seeds
- `redaction.ts`
  - text-capture privacy policies
- `summary.ts`
  - structured capture summary generation
- `fixture-pages.ts`
  - safe enterprise-style capture fixtures

## Configuration

Relevant environment variables:

- `CAPTURE_BROWSER_ENGINE`
- `CAPTURE_BROWSER_EXECUTABLE_PATH`
- `CAPTURE_LAUNCH_TIMEOUT_MS`
- `CAPTURE_NAVIGATION_TIMEOUT_MS`
- `CAPTURE_STABILITY_OBSERVATION_MS`
- `CAPTURE_DEFAULT_TIMEOUT_MS`
- `CAPTURE_DEFAULT_WAIT_STRATEGY`
- `CAPTURE_MAX_ELEMENT_COUNT`
- `CAPTURE_MAX_PAGE_HEIGHT`
- `CAPTURE_MAX_ARTIFACT_SIZE_BYTES`
- `CAPTURE_ALLOW_PRIVATE_NETWORKS`
- `CAPTURE_ALLOWED_DOMAINS`
- `CAPTURE_BLOCKED_PORTS`
- `CAPTURE_ARTIFACT_DIRECTORY`

## Running a capture

### Fixture capture demo

```bash
npm run demo:capture
```

This runs a safe local fixture capture against a synthetic complex page scenario and prints the capture status, artifact types, and warnings.

## Capture output

The raw capture includes:

- capture metadata
- requested and final URLs
- viewport
- browser metadata
- page metadata
- element evidence
- asset references
- artifact references
- stability metadata
- warnings and failures
- a structured capture summary

## Security and privacy

- loopback and private-network blocking are enabled by default unless explicitly allowed
- raw credentials are not persisted in capture artifacts
- text capture supports redaction policies
- artifacts are stored with checksums and storage references
- browser contexts are designed to remain isolated per capture

## Known limitations

- cross-origin iframe contents are reported as inaccessible rather than traversed
- closed Shadow DOM cannot be inspected
- canvas contents are treated as assets, not semantically reconstructed content
- virtualized lists are only detected heuristically
- the automated demo path uses fixture scenarios rather than a live browser
- live Playwright execution requires a compatible browser executable in the environment
