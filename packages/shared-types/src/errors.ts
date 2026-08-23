export type DomainErrorCode =
  | "CONFIGURATION_ERROR"
  | "VALIDATION_ERROR"
  | "CAPTURE_ERROR"
  | "CAPTURE_BROWSER_UNAVAILABLE"
  | "CAPTURE_BROWSER_LAUNCH_FAILED"
  | "CAPTURE_TARGET_BLOCKED"
  | "CAPTURE_DNS_RESOLUTION_FAILED"
  | "CAPTURE_REDIRECT_BLOCKED"
  | "CAPTURE_NAVIGATION_FAILED"
  | "CAPTURE_NAVIGATION_TIMEOUT"
  | "CAPTURE_WAIT_TIMEOUT"
  | "CAPTURE_DOM_EXTRACTION_FAILED"
  | "CAPTURE_EMPTY_DOCUMENT"
  | "CAPTURE_SCREENSHOT_FAILED"
  | "CAPTURE_NODE_LIMIT_REACHED"
  | "CAPTURE_DEPTH_LIMIT_REACHED"
  | "CAPTURE_ARTIFACT_TRUNCATED"
  | "CAPTURE_UNEXPECTED_ERROR"
  | "BROWSER_RUNTIME_UNAVAILABLE"
  | "BROWSER_LAUNCH_FAILED"
  | "PRODUCTION_NAVIGATION_FAILED"
  | "PRODUCTION_CAPTURE_TIMEOUT"
  | "PRODUCTION_CAPTURE_FAILED"
  | "AUTHENTICATION_REFERENCE_ERROR"
  | "FIGMA_AUTHENTICATION_FAILED"
  | "FIGMA_AUTHORIZATION_FAILED"
  | "FIGMA_BAD_REQUEST"
  | "FIGMA_RESOURCE_NOT_FOUND"
  | "FIGMA_RATE_LIMITED"
  | "FIGMA_REMOTE_SERVICE_FAILED"
  | "FIGMA_REQUEST_TIMEOUT"
  | "FIGMA_NETWORK_FAILURE"
  | "FIGMA_UNEXPECTED_HTTP_STATUS"
  | "FIGMA_CATALOG_INDEX_RESPONSE_TOO_LARGE"
  | "FIGMA_COMPONENT_DETAIL_RESPONSE_TOO_LARGE"
  | "FIGMA_COMPONENT_SET_DETAIL_RESPONSE_TOO_LARGE"
  | "FIGMA_CATALOG_INDEX_PARSE_FAILED"
  | "FIGMA_CATALOG_NORMALIZATION_FAILED"
  | "FIGMA_CANDIDATE_HYDRATION_FAILED"
  | "FIGMA_DISCOVERY_RUNTIME_ERROR"
  | "FIGMA_COMPONENT_RECORD_INVALID"
  | "FIGMA_COMPONENT_SET_RECORD_INVALID"
  | "FIGMA_DESIGN_SYSTEM_FILE_NOT_FOUND"
  | "FIGMA_DESIGN_SYSTEM_SOURCE_MISMATCH"
  | "FIGMA_DESTINATION_SOURCE_MISMATCH"
  | "REAL_ANALYSIS_SOURCE_BINDING_MISSING"
  | "REAL_ANALYSIS_SOURCE_BINDING_STALE"
  | "NORMALIZATION_ERROR"
  | "CLASSIFICATION_ERROR"
  | "FIGMA_CATALOG_ERROR"
  | "FIGMA_GENERATION_ADAPTER_UNAVAILABLE"
  | "FIGMA_GENERATION_PREREQUISITES_MISSING"
  | "FIGMA_GENERATION_STORAGE_READY"
  | "FIGMA_GENERATION_JOB_STORAGE_UNAVAILABLE"
  | "FIGMA_GENERATION_ARTIFACT_STORAGE_UNAVAILABLE"
  | "FIGMA_GENERATION_STORAGE_CONFIGURATION_INVALID"
  | "FIGMA_GENERATION_STORAGE_CONNECTION_FAILED"
  | "FIGMA_GENERATION_STORAGE_READ_FAILED"
  | "FIGMA_GENERATION_STORAGE_WRITE_FAILED"
  | "FIGMA_GENERATION_STORAGE_CONFLICT"
  | "FIGMA_GENERATION_JOB_NOT_FOUND"
  | "FIGMA_GENERATION_JOB_ALREADY_EXISTS"
  | "FIGMA_GENERATION_JOB_ALREADY_CLAIMED"
  | "FIGMA_GENERATION_JOB_REVISION_CONFLICT"
  | "FIGMA_GENERATION_PROGRESS_SEQUENCE_REJECTED"
  | "FIGMA_GENERATION_INVALID_STATE_TRANSITION"
  | "FIGMA_GENERATION_JOB_EXPIRED"
  | "FIGMA_GENERATION_JOB_CLEANUP_FAILED"
  | "FIGMA_GENERATION_RESULT_PERSIST_FAILED"
  | "FIGMA_PLUGIN_PAIRING_INVALID"
  | "FIGMA_PLUGIN_PAIRING_RATE_LIMITED"
  | "FIGMA_PLUGIN_CONFIRMATION_CANCELLED"
  | "FIGMA_PLUGIN_WRONG_DESTINATION_FILE"
  | "MATCHING_ERROR"
  | "GOVERNANCE_ERROR"
  | "RECONSTRUCTION_ERROR"
  | "PERSISTENCE_ERROR"
  | "UNSUPPORTED_SCHEMA_VERSION_ERROR";

export interface SerializableDomainError {
  code: DomainErrorCode;
  message: string;
  correlationId?: string;
  retryable: boolean;
  details?: Record<string, string | number | boolean | null>;
  cause?: string;
}

export class DomainError extends Error {
  public readonly code: DomainErrorCode;
  public readonly correlationId: string | undefined;
  public readonly retryable: boolean;
  public readonly details:
    | Record<string, string | number | boolean | null>
    | undefined;

  public constructor(input: {
    code: DomainErrorCode;
    message: string;
    correlationId?: string;
    retryable?: boolean;
    details?: Record<string, string | number | boolean | null>;
    cause?: Error;
  }) {
    super(input.message, input.cause ? { cause: input.cause } : undefined);
    this.name = "DomainError";
    this.code = input.code;
    this.correlationId = input.correlationId;
    this.retryable = input.retryable ?? false;
    this.details = input.details;
  }

  public toJSON(): SerializableDomainError {
    const base: SerializableDomainError = {
      code: this.code,
      message: this.message,
      retryable: this.retryable
    };

    if (this.correlationId) {
      base.correlationId = this.correlationId;
    }

    if (this.details) {
      base.details = this.details;
    }

    if (this.cause instanceof Error) {
      base.cause = this.cause.message;
    }

    return base;
  }
}

export class UnsupportedSchemaVersionError extends DomainError {
  public constructor(
    actualVersion: string,
    supportedVersion: string,
    correlationId?: string
  ) {
    const input: ConstructorParameters<typeof DomainError>[0] = {
      code: "UNSUPPORTED_SCHEMA_VERSION_ERROR",
      message: `Unsupported schema version "${actualVersion}". Expected "${supportedVersion}".`,
      details: {
        actualVersion,
        supportedVersion
      }
    };

    if (correlationId) {
      input.correlationId = correlationId;
    }

    super(input);
  }
}
