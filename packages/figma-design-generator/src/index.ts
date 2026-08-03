export {
  createDefaultFigmaDesignGenerationOptions,
  DeterministicFigmaDesignGenerator,
  FIGMA_DESIGN_GENERATOR_VERSION,
  type FigmaDesignGeneratorService,
  type GenerateEditableFigmaDesignInput
} from "./generator.js";
export {
  FixtureFigmaExecutionAdapter,
  UnavailableRealFigmaExecutionAdapter,
  type FigmaExecutionAdapter,
  type FigmaExecutionAdapterCapabilities,
  type PrepareGenerationResult,
  type PreparedGenerationDestination
} from "./execution-adapter.js";
