import { CURRENT_SCHEMA_VERSION, DomainError, err, ok, type DestinationReadinessArtifact, type FigmaDesignGenerationDiagnostic, type Result } from "@wyndrom/shared-types";

export interface FigmaExecutionAdapterCapabilities {
  realMutationsAvailable: boolean;
  supportsPublishedComponentImports: boolean;
  supportsLinkedInstances: boolean;
  supportsTextNodes: boolean;
  supportsImageNodes: boolean;
  supportsSections: boolean;
}

export interface PreparedGenerationDestination {
  fileReference: string;
  fileName?: string;
  pageId?: string;
  pageName?: string;
  sectionId?: string;
  sectionName?: string;
  rootFrameId?: string;
  rootFrameName?: string;
  resultUrl?: string;
}

export interface PrepareGenerationResult {
  destination: PreparedGenerationDestination;
  diagnostics: FigmaDesignGenerationDiagnostic[];
}

export interface FigmaExecutionAdapter {
  readonly kind: "fixture" | "unavailable-real";
  readonly capabilities: FigmaExecutionAdapterCapabilities;
  prepareDestination(input: {
    runId: string;
    destinationReadiness: DestinationReadinessArtifact;
    generatedPageName: string;
    proposedSectionName: string;
    proposedRootFrameName: string;
    dryRun: boolean;
  }): Promise<Result<PrepareGenerationResult, DomainError>>;
}

export class FixtureFigmaExecutionAdapter implements FigmaExecutionAdapter {
  public readonly kind = "fixture" as const;

  public readonly capabilities: FigmaExecutionAdapterCapabilities = {
    realMutationsAvailable: true,
    supportsPublishedComponentImports: true,
    supportsLinkedInstances: true,
    supportsTextNodes: true,
    supportsImageNodes: true,
    supportsSections: true
  };

  public async prepareDestination(input: {
    runId: string;
    destinationReadiness: DestinationReadinessArtifact;
    generatedPageName: string;
    proposedSectionName: string;
    proposedRootFrameName: string;
    dryRun: boolean;
  }): Promise<Result<PrepareGenerationResult, DomainError>> {
    const destinationFile = input.destinationReadiness.destination;
    const suffix = input.runId.replace("analysis_", "");
    const rootReference = input.dryRun ? `dryrun-${suffix}` : suffix;

    return ok({
      destination: {
        fileReference: destinationFile.fileKey,
        ...(destinationFile.fileName
          ? { fileName: destinationFile.fileName }
          : {}),
        pageId: `page-${rootReference}`,
        pageName: input.generatedPageName,
        sectionId: `section-${rootReference}`,
        sectionName: input.proposedSectionName,
        rootFrameId: `frame-${rootReference}`,
        rootFrameName: input.proposedRootFrameName,
        resultUrl: `https://www.figma.com/design/${destinationFile.fileKey}#wyndrom-${rootReference}`
      },
      diagnostics: [
        {
          code: "FIXTURE_GENERATION_EXECUTED",
          severity: "INFO",
          stage: "ADAPTER",
          message: input.dryRun
            ? "Fixture generation completed in dry-run mode."
            : "Fixture generation adapter prepared the destination successfully.",
          retryable: false,
          safeContext: {
            adapter: "fixture",
            schemaVersion: CURRENT_SCHEMA_VERSION
          }
        }
      ]
    });
  }
}

export class UnavailableRealFigmaExecutionAdapter
  implements FigmaExecutionAdapter
{
  public readonly kind = "unavailable-real" as const;

  public readonly capabilities: FigmaExecutionAdapterCapabilities = {
    realMutationsAvailable: false,
    supportsPublishedComponentImports: false,
    supportsLinkedInstances: false,
    supportsTextNodes: false,
    supportsImageNodes: false,
    supportsSections: false
  };

  public async prepareDestination(): Promise<Result<PrepareGenerationResult, DomainError>> {
    return err(
      new DomainError({
        code: "FIGMA_GENERATION_ADAPTER_UNAVAILABLE",
        message:
          "The current runtime cannot perform real editable Figma design mutations yet.",
        retryable: false,
        details: {
          adapter: "unavailable-real"
        }
      })
    );
  }
}
