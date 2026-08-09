export {
  FixtureFigmaApiClient,
  HttpFigmaApiClient,
  type FigmaApiClient
} from "./internal/client.js";
export type {
  FigmaCatalogLoadingMetrics,
  SemanticComponentDemandProfile,
  SemanticComponentDemandRole
} from "./internal/demand.js";
export {
  FigmaCatalogScannerService,
  FixtureFigmaCatalogService,
  type FigmaScannerService,
  createFixtureScanRequest
} from "./internal/scanner.js";
export {
  createStructuralFingerprint,
  createVisualSignature
} from "./internal/fingerprints.js";
export { buildDesignSystemDiscoveryArtifact } from "./internal/discovery.js";
export { createFixtureFigmaSourceBundle } from "./internal/fixture-data.js";
