export type DomainErrorCode =
  | "CONFIGURATION_ERROR"
  | "VALIDATION_ERROR"
  | "CAPTURE_ERROR"
  | "BROWSER_RUNTIME_UNAVAILABLE"
  | "BROWSER_LAUNCH_FAILED"
  | "PRODUCTION_NAVIGATION_FAILED"
  | "PRODUCTION_CAPTURE_TIMEOUT"
  | "PRODUCTION_CAPTURE_FAILED"
  | "AUTHENTICATION_REFERENCE_ERROR"
  | "NORMALIZATION_ERROR"
  | "CLASSIFICATION_ERROR"
  | "FIGMA_CATALOG_ERROR"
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
