import {
  ComponentResolutionArtifactSchema,
  DesignSystemDiscoveryArtifactSchema,
  DestinationReadinessArtifactSchema,
  DomainError,
  createStableId,
  err,
  ok,
  type DesignSystemDiscoveryArtifact,
  type DestinationAccessStatus,
  type DestinationLibraryAvailabilityStatus,
  type DestinationReadinessArtifact,
  type DestinationReadinessDiagnostic,
  type DestinationReadinessPolicy,
  type DestinationWriteReadiness,
  type DomainError as DomainErrorType,
  type Result,
  type ComponentResolutionArtifact,
  type DestinationFigmaSourceConfiguration
} from "@wyndrom/shared-types";

export interface DestinationMetadataInput {
  accessStatus: DestinationAccessStatus;
  writeReadiness: DestinationWriteReadiness;
  readable: boolean;
  fileName?: string;
  lastModified?: string;
  version?: string;
  libraryAvailabilityStatus?: DestinationLibraryAvailabilityStatus;
  libraryAvailabilityVerified?: boolean;
  libraryAvailabilityExplanation?: string;
}

export interface ResolveDestinationReadinessInput {
  runId: string;
  destination: DestinationFigmaSourceConfiguration;
  designSystem: DesignSystemDiscoveryArtifact;
  componentResolution: ComponentResolutionArtifact;
  metadata: DestinationMetadataInput;
  policy?: DestinationReadinessPolicy;
}

export interface DestinationReadinessService {
  resolve(
    input: ResolveDestinationReadinessInput
  ): Promise<Result<DestinationReadinessArtifact, DomainErrorType>>;
}

export const createDefaultDestinationReadinessPolicy =
  (): DestinationReadinessPolicy => ({
    requireReadableDestination: true,
    requireDifferentSourceAndDestination: true,
    requirePublishedComponentKeys: true,
    requireVerifiedLibraryAvailability: false,
    allowUnverifiedLibraryAvailability: true,
    unresolvedBlockingThreshold: 1,
    reviewRequiredBlockingThreshold: 2
  });

const clamp = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;

const appendDiagnostic = (
  diagnostics: DestinationReadinessDiagnostic[],
  diagnostic: Omit<DestinationReadinessDiagnostic, "safeContext"> & {
    safeContext?: DestinationReadinessDiagnostic["safeContext"];
  }
): void => {
  diagnostics.push({
    ...diagnostic,
    safeContext: diagnostic.safeContext ?? {}
  });
};

export class DeterministicDestinationReadinessService
  implements DestinationReadinessService
{
  public async resolve(
    input: ResolveDestinationReadinessInput
  ): Promise<Result<DestinationReadinessArtifact, DomainErrorType>> {
    const designSystemResult = DesignSystemDiscoveryArtifactSchema.safeParse(
      input.designSystem
    );
    const resolutionResult = ComponentResolutionArtifactSchema.safeParse(
      input.componentResolution
    );

    if (!designSystemResult.success || !resolutionResult.success) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message:
            "Destination readiness requires valid design-system discovery and component-resolution artifacts."
        })
      );
    }

    const designSystem = designSystemResult.data;
    const componentResolution = resolutionResult.data;
    const policy = input.policy ?? createDefaultDestinationReadinessPolicy();
    const diagnostics: DestinationReadinessDiagnostic[] = [];
    const sameAsDesignSystem =
      designSystem.source.fileKey === input.destination.fileKey;

    appendDiagnostic(diagnostics, {
      code: "DESTINATION_READINESS_STARTED",
      severity: "INFO",
      stage: "NORMALIZATION",
      message: "Destination readiness evaluation started.",
      retryable: false,
      safeContext: {
        readable: input.metadata.readable,
        sameAsDesignSystem
      }
    });

    if (sameAsDesignSystem) {
      appendDiagnostic(diagnostics, {
        code: "DESIGN_SYSTEM_DESTINATION_SAME_FILE",
        severity: "ERROR",
        stage: "SOURCE_DESTINATION_CHECK",
        message: "Choose a separate Figma file for the generated design.",
        retryable: false
      });
    }

    if (!input.metadata.readable) {
      const diagnosticCode =
        input.metadata.accessStatus === "NOT_FOUND"
          ? "DESTINATION_FILE_NOT_FOUND"
          : input.metadata.accessStatus === "PERMISSION_DENIED"
            ? "DESTINATION_PERMISSION_DENIED"
            : input.metadata.accessStatus === "AUTHENTICATION_FAILED"
              ? "DESTINATION_TOKEN_INVALID"
              : input.metadata.accessStatus === "RATE_LIMITED"
                ? "DESTINATION_RATE_LIMITED"
                : input.metadata.accessStatus === "TIMEOUT"
                  ? "DESTINATION_API_TIMEOUT"
                  : "DESTINATION_METADATA_FAILED";

      appendDiagnostic(diagnostics, {
        code: diagnosticCode,
        severity: "ERROR",
        stage: "FILE_METADATA",
        message: "Destination file could not be confirmed as readable.",
        retryable:
          input.metadata.accessStatus === "RATE_LIMITED" ||
          input.metadata.accessStatus === "TIMEOUT" ||
          input.metadata.accessStatus === "UNAVAILABLE"
      });
    }

    if (input.metadata.writeReadiness === "UNVERIFIED") {
      appendDiagnostic(diagnostics, {
        code: "DESTINATION_WRITE_ACCESS_UNVERIFIED",
        severity: "WARNING",
        stage: "WRITE_READINESS",
        message:
          "Destination file is readable, but write capability has not been verified because this phase performs no Figma write operations.",
        retryable: false
      });
    }

    const libraryAvailabilityStatus =
      input.metadata.libraryAvailabilityStatus ??
      (designSystem.library.crossFileInstanceReady && input.metadata.readable
        ? "POTENTIALLY_AVAILABLE"
        : designSystem.library.publishedComponents === 0
          ? "NOT_APPLICABLE"
          : "UNVERIFIED");
    const libraryAvailabilityVerified =
      input.metadata.libraryAvailabilityVerified ??
      (libraryAvailabilityStatus === "VERIFIED_AVAILABLE" ||
        libraryAvailabilityStatus === "VERIFIED_UNAVAILABLE");
    const libraryAvailabilityExplanation =
      input.metadata.libraryAvailabilityExplanation ??
      (libraryAvailabilityStatus === "VERIFIED_AVAILABLE"
        ? "Destination library access is verified as available."
        : libraryAvailabilityStatus === "VERIFIED_UNAVAILABLE"
          ? "Destination library access is verified as unavailable."
          : libraryAvailabilityStatus === "POTENTIALLY_AVAILABLE"
            ? "Published component keys exist and both files are readable, but subscription availability could not be verified."
            : libraryAvailabilityStatus === "NOT_APPLICABLE"
              ? "The source Design System has no published reusable components."
              : "Current bounded validation cannot verify destination library availability.");

    if (libraryAvailabilityStatus === "VERIFIED_AVAILABLE") {
      appendDiagnostic(diagnostics, {
        code: "DESTINATION_LIBRARY_AVAILABLE",
        severity: "INFO",
        stage: "DESTINATION_LIBRARY",
        message: libraryAvailabilityExplanation,
        retryable: false
      });
    } else if (libraryAvailabilityStatus === "VERIFIED_UNAVAILABLE") {
      appendDiagnostic(diagnostics, {
        code: "DESTINATION_LIBRARY_UNAVAILABLE",
        severity: "ERROR",
        stage: "DESTINATION_LIBRARY",
        message: libraryAvailabilityExplanation,
        retryable: false
      });
    } else {
      appendDiagnostic(diagnostics, {
        code: "DESTINATION_LIBRARY_UNVERIFIED",
        severity:
          libraryAvailabilityStatus === "UNVERIFIED" ? "WARNING" : "INFO",
        stage: "DESTINATION_LIBRARY",
        message: libraryAvailabilityExplanation,
        retryable: false
      });
    }

    const componentEligibility = componentResolution.resolutions.map((resolution) => {
      const candidate = resolution.selectedCandidate;
      const componentKeyAvailable = Boolean(candidate?.componentKey);
      const phase4CrossFileEligible = Boolean(
        candidate?.crossFileInstanceEligible
      );
      const publicationStatus = candidate?.publicationStatus ?? "UNKNOWN";
      const destinationAvailability =
        publicationStatus === "PUBLISHED" && phase4CrossFileEligible
          ? libraryAvailabilityStatus
          : publicationStatus === "LOCAL_ONLY"
            ? "NOT_APPLICABLE"
            : componentKeyAvailable
              ? "UNVERIFIED"
              : "NOT_APPLICABLE";
      const blockingReasons: string[] = [];
      const warnings: string[] = [];
      let generationEligibility:
        | "READY"
        | "READY_WITH_UNVERIFIED_DESTINATION"
        | "REVIEW_REQUIRED"
        | "BLOCKED_LOCAL_ONLY"
        | "BLOCKED_MISSING_KEY"
        | "BLOCKED_DESTINATION_UNAVAILABLE"
        | "BLOCKED_RESOLUTION_UNRESOLVED"
        | "NOT_APPLICABLE" = "NOT_APPLICABLE";
      let destinationStatus:
        | "READY"
        | "READY_WITH_UNVERIFIED_LIBRARY_ACCESS"
        | "REVIEW_REQUIRED"
        | "BLOCKED_LOCAL_ONLY"
        | "BLOCKED_MISSING_COMPONENT_KEY"
        | "BLOCKED_LIBRARY_UNAVAILABLE"
        | "BLOCKED_RESOLUTION_UNRESOLVED"
        | "NOT_APPLICABLE" = "NOT_APPLICABLE";

      if (resolution.status === "NOT_APPLICABLE") {
        destinationStatus = "NOT_APPLICABLE";
        generationEligibility = "NOT_APPLICABLE";
        if (
          resolution.generationPolicy === "CREATE_EDITABLE_FRAME" ||
          resolution.generationPolicy === "CREATE_TEXT" ||
          resolution.generationPolicy === "CREATE_PRIMITIVE"
        ) {
          warnings.push(
            "Semantic fallback is generation-safe without a linked component."
          );
        }
      } else if (resolution.status === "UNRESOLVED") {
        if (
          resolution.generationPolicy === "CREATE_EDITABLE_FRAME" ||
          resolution.generationPolicy === "CREATE_TEXT" ||
          resolution.generationPolicy === "CREATE_PRIMITIVE"
        ) {
          destinationStatus = "NOT_APPLICABLE";
          generationEligibility = "NOT_APPLICABLE";
          warnings.push(
            "Semantic fallback avoids blocking destination readiness."
          );
        } else {
          destinationStatus = "BLOCKED_RESOLUTION_UNRESOLVED";
          generationEligibility = "BLOCKED_RESOLUTION_UNRESOLVED";
          blockingReasons.push("Phase 4 resolution is unresolved.");
        }
      } else if (resolution.status === "REVIEW_REQUIRED") {
        if (
          resolution.reviewPolicy === "NO_REVIEW" &&
          resolution.generationPolicy !== "MATCH_COMPONENT"
        ) {
          destinationStatus = "NOT_APPLICABLE";
          generationEligibility = "NOT_APPLICABLE";
          warnings.push("Semantic fallback avoids human review for this element.");
        } else {
          destinationStatus = "REVIEW_REQUIRED";
          generationEligibility = "REVIEW_REQUIRED";
          warnings.push("Phase 4 resolution still requires review.");
        }
      } else if (publicationStatus === "LOCAL_ONLY") {
        destinationStatus = "BLOCKED_LOCAL_ONLY";
        generationEligibility = "BLOCKED_LOCAL_ONLY";
        blockingReasons.push("Selected component is local-only and cannot be used cross-file.");
      } else if (!componentKeyAvailable) {
        destinationStatus = "BLOCKED_MISSING_COMPONENT_KEY";
        generationEligibility = "BLOCKED_MISSING_KEY";
        blockingReasons.push("Selected component does not expose a reusable component key.");
      } else if (!phase4CrossFileEligible) {
        destinationStatus = "REVIEW_REQUIRED";
        generationEligibility = "REVIEW_REQUIRED";
        warnings.push("Phase 4 did not confirm cross-file instance eligibility.");
      } else if (libraryAvailabilityStatus === "VERIFIED_UNAVAILABLE") {
        destinationStatus = "BLOCKED_LIBRARY_UNAVAILABLE";
        generationEligibility = "BLOCKED_DESTINATION_UNAVAILABLE";
        blockingReasons.push("Destination file cannot access the source library.");
      } else if (libraryAvailabilityStatus === "VERIFIED_AVAILABLE") {
        destinationStatus = "READY";
        generationEligibility = "READY";
      } else {
        destinationStatus = "READY_WITH_UNVERIFIED_LIBRARY_ACCESS";
        generationEligibility = "READY_WITH_UNVERIFIED_DESTINATION";
        warnings.push("Destination library availability remains unverified.");
      }

      return {
        resolutionId: resolution.id,
        structureNodeId: resolution.structureNodeId,
        ...(resolution.semanticElementId
          ? { semanticElementId: resolution.semanticElementId }
          : {}),
        ...(resolution.semanticRole ? { semanticRole: resolution.semanticRole } : {}),
        ...(candidate?.componentName
          ? { componentName: candidate.componentName }
          : {}),
        ...(candidate?.componentSetName
          ? { componentSetName: candidate.componentSetName }
          : {}),
        ...(candidate?.componentKey ? { componentKey: candidate.componentKey } : {}),
        ...(candidate?.componentSetKey
          ? { componentSetKey: candidate.componentSetKey }
          : {}),
        componentKeyAvailable,
        publicationStatus,
        ...(candidate?.publicationEvidence
          ? { publicationEvidence: candidate.publicationEvidence }
          : {}),
        phase4CrossFileEligible,
        destinationAvailability,
        generationEligibility,
        destinationStatus,
        blockingReasons,
        warnings
      };
    });

    const readyComponents = componentEligibility.filter(
      (item) => item.destinationStatus === "READY"
    ).length;
    const readyWithUnverifiedLibraryAccess = componentEligibility.filter(
      (item) =>
        item.destinationStatus === "READY_WITH_UNVERIFIED_LIBRARY_ACCESS"
    ).length;
    const blockedLocalOnly = componentEligibility.filter(
      (item) => item.destinationStatus === "BLOCKED_LOCAL_ONLY"
    ).length;
    const blockedMissingComponentKey = componentEligibility.filter(
      (item) => item.destinationStatus === "BLOCKED_MISSING_COMPONENT_KEY"
    ).length;
    const blockedLibraryUnavailable = componentEligibility.filter(
      (item) => item.destinationStatus === "BLOCKED_LIBRARY_UNAVAILABLE"
    ).length;
    const reviewRequired = componentEligibility.filter(
      (item) => item.destinationStatus === "REVIEW_REQUIRED"
    ).length;
    const unresolved = componentEligibility.filter(
      (item) => item.destinationStatus === "BLOCKED_RESOLUTION_UNRESOLVED"
    ).length;
    const notApplicable = componentEligibility.filter(
      (item) => item.destinationStatus === "NOT_APPLICABLE"
    ).length;

    const blocking =
      (policy.requireReadableDestination && !input.metadata.readable) ||
      (policy.requireDifferentSourceAndDestination && sameAsDesignSystem) ||
      designSystem.library.status === "NO_REUSABLE_COMPONENTS" ||
      (policy.requirePublishedComponentKeys &&
        designSystem.library.publishedComponents === 0) ||
      blockedLocalOnly > 0 ||
      blockedMissingComponentKey > 0 ||
      blockedLibraryUnavailable > 0 ||
      unresolved >= policy.unresolvedBlockingThreshold;

    const overallStatus = blocking
      ? "BLOCKED"
      : input.metadata.writeReadiness === "UNVERIFIED" ||
            (!libraryAvailabilityVerified &&
              !policy.allowUnverifiedLibraryAvailability)
          ? "UNVERIFIED"
          : reviewRequired >= policy.reviewRequiredBlockingThreshold ||
              readyWithUnverifiedLibraryAccess > 0 ||
              diagnostics.some((item) => item.severity === "WARNING")
            ? "READY_WITH_WARNINGS"
            : "READY";

    if (designSystem.library.publishedComponents === 0) {
      appendDiagnostic(diagnostics, {
        code: "DESTINATION_NO_PUBLISHED_COMPONENTS",
        severity: "ERROR",
        stage: "SOURCE_LIBRARY",
        message: "No published reusable components were discovered in the source Design System.",
        retryable: false
      });
    }

    if (blockedLocalOnly > 0) {
      appendDiagnostic(diagnostics, {
        code: "DESTINATION_LOCAL_ONLY_COMPONENTS",
        severity: "WARNING",
        stage: "COMPONENT_ELIGIBILITY",
        message: `${blockedLocalOnly} selected component resolutions are blocked because they are local-only.`,
        retryable: false
      });
    }

    if (blockedMissingComponentKey > 0) {
      appendDiagnostic(diagnostics, {
        code: "DESTINATION_MISSING_COMPONENT_KEYS",
        severity: "WARNING",
        stage: "COMPONENT_ELIGIBILITY",
        message: `${blockedMissingComponentKey} selected component resolutions are missing reusable component keys.`,
        retryable: false
      });
    }

    if (reviewRequired > 0) {
      appendDiagnostic(diagnostics, {
        code: "DESTINATION_RESOLUTIONS_REQUIRE_REVIEW",
        severity: "WARNING",
        stage: "COMPONENT_ELIGIBILITY",
        message: `${reviewRequired} component resolutions still require review before reconstruction.`,
        retryable: false
      });
    }

    appendDiagnostic(diagnostics, {
      code:
        overallStatus === "BLOCKED"
          ? "DESTINATION_READINESS_BLOCKED"
          : overallStatus === "UNVERIFIED"
            ? "DESTINATION_READINESS_UNVERIFIED"
            : "DESTINATION_READINESS_COMPLETED",
      severity:
        overallStatus === "BLOCKED"
          ? "ERROR"
          : overallStatus === "READY"
            ? "INFO"
            : "WARNING",
      stage: "NORMALIZATION",
      message: `Destination readiness completed with status ${overallStatus}.`,
      retryable: false
    });

    return ok(
      DestinationReadinessArtifactSchema.parse({
        schemaVersion: designSystem.schemaVersion,
        id: createStableId(
          "destination_readiness",
          input.runId.replace("analysis_", "")
        ),
        version: "1",
        runId: input.runId,
        generatedAt: new Date().toISOString(),
        designSystemId: designSystem.id,
        componentResolutionId: componentResolution.id,
        policy,
        destination: {
          normalizedUrl: input.destination.normalizedUrl,
          fileKey: input.destination.fileKey,
          ...(input.metadata.fileName ? { fileName: input.metadata.fileName } : {}),
          ...(input.destination.branchKey
            ? { branchKey: input.destination.branchKey }
            : {}),
          ...(input.destination.nodeId ? { nodeId: input.destination.nodeId } : {}),
          accessStatus: input.metadata.accessStatus,
          writeReadiness: input.metadata.writeReadiness,
          readable: input.metadata.readable,
          sameAsDesignSystem,
          ...(input.metadata.lastModified
            ? { lastModified: input.metadata.lastModified }
            : {}),
          ...(input.metadata.version ? { version: input.metadata.version } : {})
        },
        sourceLibrary: {
          designSystemFileKey: designSystem.source.fileKey,
          publicationStatus: designSystem.library.status,
          publishedComponents: designSystem.library.publishedComponents,
          publishedComponentSets: designSystem.library.publishedComponentSets,
          crossFilePotential: designSystem.library.crossFileInstanceReady
        },
        libraryAvailability: {
          status: libraryAvailabilityStatus,
          verified: libraryAvailabilityVerified,
          explanation: libraryAvailabilityExplanation
        },
        componentEligibility,
        summary: {
          overallStatus,
          readyComponents: clamp(readyComponents),
          readyWithUnverifiedLibraryAccess: clamp(
            readyWithUnverifiedLibraryAccess
          ),
          blockedLocalOnly: clamp(blockedLocalOnly),
          blockedMissingComponentKey: clamp(blockedMissingComponentKey),
          blockedLibraryUnavailable: clamp(blockedLibraryUnavailable),
          reviewRequired: clamp(reviewRequired),
          unresolved: clamp(unresolved),
          notApplicable: clamp(notApplicable),
          eligibleResolutionCount: clamp(componentEligibility.length),
          readableDestination: input.metadata.readable,
          sameAsDesignSystem,
          sourcePublishedComponents: designSystem.library.publishedComponents,
          sourcePublishedComponentSets:
            designSystem.library.publishedComponentSets,
          crossFilePotential: designSystem.library.crossFileInstanceReady,
          truncated: false
        },
        diagnostics,
        truncated: false
      })
    );
  }
}
