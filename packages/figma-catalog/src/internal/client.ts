import {
  type DomainError,
  DomainError as FigmaDomainError,
  err,
  ok,
  type Result
} from "@wyndrom/shared-types";

import { createFixtureFigmaSourceBundle } from "./fixture-data.js";
import type { RawFigmaSourceBundle } from "./raw-types.js";

export interface FigmaApiClient {
  getSourceBundle(fileKey: string): Promise<Result<RawFigmaSourceBundle, DomainError>>;
  validateFileAccess(
    fileKey: string
  ): Promise<Result<{ fileKey: string; httpStatus: number }, DomainError>>;
}

const FIGMA_FILE_KEY_PATTERN = /^[A-Za-z0-9_-]+$/;

export const normalizeFigmaFileKey = (
  fileKey: string
): Result<string, DomainError> => {
  const normalized = fileKey.trim();

  if (!normalized) {
    return err(
      new FigmaDomainError({
        code: "VALIDATION_ERROR",
        message: "A Figma file key is required.",
        details: {
          category: "figma_file_key",
          reason: "missing"
        }
      })
    );
  }

  if (
    normalized.includes("http://") ||
    normalized.includes("https://") ||
    normalized.includes("/") ||
    normalized.includes("?") ||
    normalized.includes("&") ||
    normalized.includes("node-id") ||
    !FIGMA_FILE_KEY_PATTERN.test(normalized)
  ) {
    return err(
      new FigmaDomainError({
        code: "VALIDATION_ERROR",
        message: "The configured Figma file key must contain only the file key.",
        details: {
          category: "figma_file_key",
          reason: "invalid_format"
        }
      })
    );
  }

  return ok(normalized);
};

const sleep = async (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export class FixtureFigmaApiClient implements FigmaApiClient {
  public async getSourceBundle(
    fileKey: string
  ): Promise<Result<RawFigmaSourceBundle, DomainError>> {
    const fixture = createFixtureFigmaSourceBundle();

    if (fixture.fileKey !== fileKey) {
      return err(
        new FigmaDomainError({
          code: "FIGMA_CATALOG_ERROR",
          message: `No fixture Figma source is available for file key "${fileKey}".`
        })
      );
    }

    return ok(fixture);
  }

  public async validateFileAccess(
    fileKey: string
  ): Promise<Result<{ fileKey: string; httpStatus: number }, DomainError>> {
    const normalizedFileKey = normalizeFigmaFileKey(fileKey);

    if (!normalizedFileKey.ok) {
      return normalizedFileKey;
    }

    const fixture = createFixtureFigmaSourceBundle();

    if (fixture.fileKey !== normalizedFileKey.value) {
      return err(
        new FigmaDomainError({
          code: "FIGMA_CATALOG_ERROR",
          message: "The configured Figma file was not found.",
          details: {
            httpStatus: 404,
            category: "figma_source_access"
          }
        })
      );
    }

    return ok({
      fileKey: normalizedFileKey.value,
      httpStatus: 200
    });
  }
}

export class HttpFigmaApiClient implements FigmaApiClient {
  public constructor(
    private readonly options: {
      apiBaseUrl: string;
      accessToken?: string;
      requestTimeoutMs: number;
      maxRetries: number;
    }
  ) {}

  public async getSourceBundle(
    fileKey: string
  ): Promise<Result<RawFigmaSourceBundle, DomainError>> {
    const normalizedFileKey = normalizeFigmaFileKey(fileKey);

    if (!normalizedFileKey.ok) {
      return normalizedFileKey;
    }

    const headers = this.buildAuthHeaders();
    if (!headers.ok) {
      return headers;
    }

    const fileResult = await this.fetchJsonWithRetry<{
      name: string;
      version: string;
      lastModified: string;
      editorType?: "figma" | "figjam" | "slides";
      document: RawFigmaSourceBundle["document"];
      styles?: RawFigmaSourceBundle["styles"];
    }>(`${this.options.apiBaseUrl}/v1/files/${normalizedFileKey.value}`, headers.value);

    if (!fileResult.ok) {
      return fileResult;
    }

    const variablesResult = await this.fetchJsonWithRetry<{
      meta?: {
        variableCollections?: RawFigmaSourceBundle["variableCollections"];
        variables?: RawFigmaSourceBundle["variables"];
      };
    }>(
      `${this.options.apiBaseUrl}/v1/files/${normalizedFileKey.value}/variables/local`,
      headers.value,
      true
    );

    const partialFailures = [];
    let variableCollections: RawFigmaSourceBundle["variableCollections"] = [];
    let variables: RawFigmaSourceBundle["variables"] = [];

    if (variablesResult.ok) {
      variableCollections = variablesResult.value.data.meta?.variableCollections ?? [];
      variables = variablesResult.value.data.meta?.variables ?? [];
    } else {
      partialFailures.push({
        stage: "variables",
        retryable: variablesResult.error.retryable,
        message: variablesResult.error.message
      });
    }

    return ok({
      fileKey: normalizedFileKey.value,
      fileName: fileResult.value.data.name,
      fileVersion: fileResult.value.data.version,
      lastModified: fileResult.value.data.lastModified,
      editorType: fileResult.value.data.editorType ?? "figma",
      document: fileResult.value.data.document,
      variableCollections,
      variables,
      styles: fileResult.value.data.styles ?? [],
      partialFailures
    });
  }

  public async validateFileAccess(
    fileKey: string
  ): Promise<Result<{ fileKey: string; httpStatus: number }, DomainError>> {
    const normalizedFileKey = normalizeFigmaFileKey(fileKey);

    if (!normalizedFileKey.ok) {
      return normalizedFileKey;
    }

    const headers = this.buildAuthHeaders();
    if (!headers.ok) {
      return headers;
    }

    const result = await this.fetchJsonWithRetry<{ name: string }>(
      `${this.options.apiBaseUrl}/v1/files/${normalizedFileKey.value}?depth=1`,
      headers.value
    );

    if (!result.ok) {
      return result;
    }

    return ok({
      fileKey: normalizedFileKey.value,
      httpStatus: result.value.status
    });
  }

  private buildAuthHeaders(): Result<Record<string, string>, DomainError> {
    if (!this.options.accessToken) {
      return err(
        new FigmaDomainError({
          code: "AUTHENTICATION_REFERENCE_ERROR",
          message: "Missing Figma access token.",
          details: {
            category: "figma_authentication"
          }
        })
      );
    }

    return ok({
      "X-Figma-Token": this.options.accessToken
    });
  }

  private async fetchJsonWithRetry<T>(
    url: string,
    headers: Record<string, string>,
    optionalStage: boolean = false
  ): Promise<Result<{ status: number; data: T }, DomainError>> {
    let attempt = 0;

    while (attempt <= this.options.maxRetries) {
      attempt += 1;

      try {
        const controller = new AbortController();
        const timeout = setTimeout(
          () => controller.abort(),
          this.options.requestTimeoutMs
        );
        const response = await fetch(url, {
          headers,
          signal: controller.signal
        });
        clearTimeout(timeout);

        if (response.status === 401 || response.status === 403) {
          return err(
            new FigmaDomainError({
              code: "AUTHENTICATION_REFERENCE_ERROR",
              message: "Figma authentication failed.",
              retryable: false,
              details: {
                httpStatus: response.status,
                category: "figma_authentication"
              }
            })
          );
        }

        if (response.status === 404) {
          return err(
            new FigmaDomainError({
              code: "FIGMA_CATALOG_ERROR",
              message: "The configured Figma file was not found.",
              retryable: false,
              details: {
                httpStatus: response.status,
                category: "figma_source_access"
              }
            })
          );
        }

        if (response.status === 429 || response.status >= 500) {
          if (attempt <= this.options.maxRetries) {
            await sleep(50 * attempt);
            continue;
          }

          return err(
            new FigmaDomainError({
              code: "FIGMA_CATALOG_ERROR",
              message: "Figma rate limit exceeded.",
              retryable: true,
              details: {
                httpStatus: response.status,
                category: "figma_rate_limit"
              }
            })
          );
        }

        if (response.status >= 500) {
          if (attempt <= this.options.maxRetries) {
            await sleep(50 * attempt);
            continue;
          }

          return err(
            new FigmaDomainError({
              code: "FIGMA_CATALOG_ERROR",
              message: `Figma request failed with status ${response.status}.`,
              retryable: true,
              details: {
                httpStatus: response.status,
                category: "figma_source_access"
              }
            })
          );
        }

        if (!response.ok) {
          return err(
            new FigmaDomainError({
              code: "FIGMA_CATALOG_ERROR",
              message: `Figma request failed with status ${response.status}.`,
              retryable: false,
              details: {
                httpStatus: response.status,
                category: "figma_source_access"
              }
            })
          );
        }

        return ok({
          status: response.status,
          data: (await response.json()) as T
        });
      } catch (error) {
        if (attempt <= this.options.maxRetries) {
          await sleep(50 * attempt);
          continue;
        }

        return err(
          new FigmaDomainError(
            error instanceof Error
              ? {
                  code: "FIGMA_CATALOG_ERROR",
                  message: optionalStage
                    ? "Optional Figma stage failed."
                    : "Figma request failed.",
                  retryable: true,
                  details: {
                    category: "figma_source_access"
                  },
                  cause: error
                }
              : {
                  code: "FIGMA_CATALOG_ERROR",
                  message: optionalStage
                    ? "Optional Figma stage failed."
                    : "Figma request failed.",
                  retryable: true,
                  details: {
                    category: "figma_source_access"
                  }
                }
          )
        );
      }
    }

    return err(
      new FigmaDomainError({
        code: "FIGMA_CATALOG_ERROR",
        message: "Figma request exhausted retries.",
        retryable: true,
        details: {
          category: "figma_source_access"
        }
      })
    );
  }
}
