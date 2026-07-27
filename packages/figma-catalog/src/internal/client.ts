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
}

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
    if (!this.options.accessToken) {
      return err(
        new FigmaDomainError({
          code: "AUTHENTICATION_REFERENCE_ERROR",
          message: "Missing Figma access token."
        })
      );
    }

    const headers = {
      Authorization: `Bearer ${this.options.accessToken}`
    };

    const fileResult = await this.fetchWithRetry<{
      name: string;
      version: string;
      lastModified: string;
      editorType?: "figma" | "figjam" | "slides";
      document: RawFigmaSourceBundle["document"];
      styles?: RawFigmaSourceBundle["styles"];
    }>(`${this.options.apiBaseUrl}/v1/files/${fileKey}`, headers);

    if (!fileResult.ok) {
      return fileResult;
    }

    const variablesResult = await this.fetchWithRetry<{
      meta?: {
        variableCollections?: RawFigmaSourceBundle["variableCollections"];
        variables?: RawFigmaSourceBundle["variables"];
      };
    }>(
      `${this.options.apiBaseUrl}/v1/files/${fileKey}/variables/local`,
      headers,
      true
    );

    const partialFailures = [];
    let variableCollections: RawFigmaSourceBundle["variableCollections"] = [];
    let variables: RawFigmaSourceBundle["variables"] = [];

    if (variablesResult.ok) {
      variableCollections = variablesResult.value.meta?.variableCollections ?? [];
      variables = variablesResult.value.meta?.variables ?? [];
    } else {
      partialFailures.push({
        stage: "variables",
        retryable: variablesResult.error.retryable,
        message: variablesResult.error.message
      });
    }

    return ok({
      fileKey,
      fileName: fileResult.value.name,
      fileVersion: fileResult.value.version,
      lastModified: fileResult.value.lastModified,
      editorType: fileResult.value.editorType ?? "figma",
      document: fileResult.value.document,
      variableCollections,
      variables,
      styles: fileResult.value.styles ?? [],
      partialFailures
    });
  }

  private async fetchWithRetry<T>(
    url: string,
    headers: Record<string, string>,
    optionalStage: boolean = false
  ): Promise<Result<T, DomainError>> {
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
              message: "Figma authentication failed."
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
              message: `Figma request failed with status ${response.status}.`,
              retryable: true
            })
          );
        }

        if (!response.ok) {
          return err(
            new FigmaDomainError({
              code: "FIGMA_CATALOG_ERROR",
              message: `Figma request failed with status ${response.status}.`,
              retryable: false
            })
          );
        }

        return ok((await response.json()) as T);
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
                  cause: error
                }
              : {
                  code: "FIGMA_CATALOG_ERROR",
                  message: optionalStage
                    ? "Optional Figma stage failed."
                    : "Figma request failed.",
                  retryable: true
                }
          )
        );
      }
    }

    return err(
      new FigmaDomainError({
        code: "FIGMA_CATALOG_ERROR",
        message: "Figma request exhausted retries.",
        retryable: true
      })
    );
  }
}
