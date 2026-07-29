import {
  CaptureSummarySchema,
  DomainError,
  ProductionPageCaptureRequestSchema,
  ProductionPageCaptureSchema,
  err,
  ok,
  type DomainError as DomainErrorType,
  type ProductionPageCapture,
  type ProductionPageCaptureRequest,
  type Result
} from "@wyndrom/shared-types";

import { LocalArtifactStorage, type ArtifactStorage } from "./internal/artifact-storage.js";
import { createFixtureCapture, getPlaceholderScreenshot } from "./internal/fixture-pages.js";
import {
  DEFAULT_NETWORK_POLICY,
  resolveCaptureTarget,
  validateCaptureUrl,
  type NetworkPolicy
} from "./internal/policies.js";
import { generateCaptureSummary } from "./internal/summary.js";
import { PlaywrightBrowserCaptureService } from "./internal/playwright.js";

export interface BrowserCaptureService {
  capture(
    request: ProductionPageCaptureRequest
  ): Promise<Result<ProductionPageCapture, DomainErrorType>>;
}

export interface FixtureCaptureOptions {
  artifactStorage: ArtifactStorage;
  networkPolicy?: NetworkPolicy;
}

export class FixtureBrowserCaptureService implements BrowserCaptureService {
  public constructor(
    private readonly options: FixtureCaptureOptions = {
      artifactStorage: new LocalArtifactStorage(".artifacts")
    }
  ) {}

  public async capture(
    request: ProductionPageCaptureRequest
  ): Promise<Result<ProductionPageCapture, DomainErrorType>> {
    const parsed = ProductionPageCaptureRequestSchema.safeParse(request);

    if (!parsed.success) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: "Invalid capture request.",
          details: {
            issues: parsed.error.issues.length
          }
        })
      );
    }

    const validatedUrl = validateCaptureUrl(
      parsed.data.targetUrl,
      this.options.networkPolicy ?? {
        ...DEFAULT_NETWORK_POLICY,
        allowPrivateNetworks: false,
        allowedDomains: ["fleet.example.com"]
      }
    );

    if (!validatedUrl.ok) {
      return err(validatedUrl.error);
    }

    const capture = createFixtureCapture(parsed.data);
    const viewportArtifact = await this.options.artifactStorage.saveArtifact({
      captureId: capture.id,
      type: "VIEWPORT_SCREENSHOT",
      format: parsed.data.screenshotOptions.format,
      contentType:
        parsed.data.screenshotOptions.format === "jpeg"
          ? "image/jpeg"
          : "image/png",
      content: getPlaceholderScreenshot(),
      width: parsed.data.viewport.width,
      height: parsed.data.viewport.height,
      deviceScaleFactor: parsed.data.viewport.deviceScaleFactor
    });
    const rawArtifact = await this.options.artifactStorage.saveArtifact({
      captureId: capture.id,
      type: "RAW_CAPTURE_JSON",
      format: "json",
      contentType: "application/json",
      content: JSON.stringify(capture.elements, null, 2)
    });
    const summary = generateCaptureSummary(capture);
    const summaryArtifact = await this.options.artifactStorage.saveArtifact({
      captureId: capture.id,
      type: "CAPTURE_SUMMARY",
      format: "json",
      contentType: "application/json",
      content: JSON.stringify(summary, null, 2)
    });

    capture.artifacts = [viewportArtifact, rawArtifact, summaryArtifact];

    if (parsed.data.captureMode === "FULL_PAGE") {
      capture.artifacts.push(
        await this.options.artifactStorage.saveArtifact({
          captureId: capture.id,
          type: "FULL_PAGE_SCREENSHOT",
          format: parsed.data.screenshotOptions.format,
          contentType:
            parsed.data.screenshotOptions.format === "jpeg"
              ? "image/jpeg"
              : "image/png",
          content: getPlaceholderScreenshot(),
          width: parsed.data.viewport.width,
          height: Math.min(
            capture.pageMetadata?.documentHeight ?? parsed.data.viewport.height,
            parsed.data.maxPageHeight
          ),
          deviceScaleFactor: parsed.data.viewport.deviceScaleFactor
        })
      );
    }

    capture.summary = CaptureSummarySchema.parse(summary);
    return ok(ProductionPageCaptureSchema.parse(capture));
  }
}

export {
  LocalArtifactStorage,
  DEFAULT_NETWORK_POLICY,
  resolveCaptureTarget,
  validateCaptureUrl,
  generateCaptureSummary,
  PlaywrightBrowserCaptureService
};
