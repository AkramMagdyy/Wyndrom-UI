import type * as PlaywrightModule from "playwright-core";

import {
  CURRENT_SCHEMA_VERSION,
  DomainError,
  createStableId,
  err,
  ok,
  type DomainError as DomainErrorType,
  type Logger,
  type ProductionPageCapture,
  type ProductionPageCaptureRequest,
  type RawCapturedElement,
  type Result
} from "@wyndrom/shared-types";

import type { ArtifactStorage } from "./artifact-storage.js";
import { generateCaptureSummary } from "./summary.js";
import { buildSelectorBundle, createDeterministicElementIdSeed } from "./selectors.js";
import { redactTextValue } from "./redaction.js";
import { DEFAULT_NETWORK_POLICY, validateCaptureUrl, type NetworkPolicy } from "./policies.js";

interface PlaywrightCaptureOptions {
  executablePath?: string;
  headless?: boolean;
  requestTimeoutMs: number;
  launchTimeoutMs: number;
  networkPolicy?: NetworkPolicy;
  logger?: Logger;
  environment?: Record<string, string | undefined>;
}

type CaptureRuntimeEnvironment =
  | "local"
  | "vercel-serverless"
  | "aws-lambda"
  | "serverless";

interface ResolvedLaunchConfiguration {
  environment: CaptureRuntimeEnvironment;
  adapter: "playwright-core";
  executablePath?: string;
  launchArguments?: string[];
  headless: boolean;
}

const waitForConfiguredConditions = async (
  page: PlaywrightModule.Page,
  request: ProductionPageCaptureRequest
): Promise<void> => {
  for (const condition of request.waitConditions) {
    switch (condition.type) {
      case "SELECTOR_VISIBLE":
        if (!condition.selector) {
          throw new Error("Selector wait condition requires a selector.");
        }

        await page.waitForSelector(condition.selector, {
          state: "visible",
          timeout: condition.timeoutMs ?? request.timeoutMs
        });
        break;
      case "SELECTOR_HIDDEN":
        if (!condition.selector) {
          throw new Error("Selector wait condition requires a selector.");
        }

        await page.waitForSelector(condition.selector, {
          state: "hidden",
          timeout: condition.timeoutMs ?? request.timeoutMs
        });
        break;
      case "FIXED_DELAY":
        await page.waitForTimeout(condition.delayMs ?? 0);
        break;
      case "DOM_CONTENT_LOADED":
      case "LOAD":
      case "NETWORK_IDLE":
        break;
      default:
        throw new Error(`Unsupported wait condition "${condition.type}".`);
    }
  }
};

interface BrowserSnapshotNode {
  tagName: string;
  role?: string;
  textContent?: string;
  visible: boolean;
  namespace?: string;
  bounds: RawCapturedElement["bounds"];
  attributes: Record<string, string>;
  classList: string[];
  computedStyles: Record<string, string>;
  sourcePath: string[];
}

const BROWSER_SNAPSHOT_EVALUATOR = [
  "(config) => {",
  '  const nodes = Array.from(document.querySelectorAll("*")).slice(0, config.maxElementCount);',
  "  const collectPath = (element) => {",
  "    const path = [];",
  "    let current = element;",
  "    while (current) {",
  "      const tag = current.tagName.toLowerCase();",
  "      const parent = current.parentElement;",
  "      if (!parent) {",
  "        path.unshift(tag);",
  "        break;",
  "      }",
  "      const siblings = Array.from(parent.children).filter((candidate) => candidate.tagName === current.tagName);",
  "      const index = siblings.indexOf(current) + 1;",
  '      path.unshift(tag + ":nth-of-type(" + index + ")");',
  "      current = parent;",
  "    }",
  "    return path;",
  "  };",
  "  return nodes.map((element) => {",
  "    const rect = element.getBoundingClientRect();",
  "    const style = window.getComputedStyle(element);",
  '    const visible = style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity || "1") > 0 && rect.width > 0 && rect.height > 0;',
  "    const attributes = Object.fromEntries(Array.from(element.attributes).map((attribute) => [attribute.name, attribute.value]));",
  "    return {",
  "      tagName: element.tagName.toLowerCase(),",
  '      role: element.getAttribute("role") ?? undefined,',
  "      textContent: element.childElementCount === 0 ? element.textContent?.trim() ?? undefined : undefined,",
  "      visible,",
  "      namespace: element.namespaceURI ?? undefined,",
  "      bounds: {",
  "        x: rect.x,",
  "        y: rect.y,",
  "        width: rect.width,",
  "        height: rect.height,",
  "        top: rect.top,",
  "        right: rect.right,",
  "        bottom: rect.bottom,",
  "        left: rect.left,",
  "        viewportRelativeBounds: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },",
  "        documentRelativeBounds: { x: rect.x + window.scrollX, y: rect.y + window.scrollY, width: rect.width, height: rect.height },",
  "        scrollOffset: { x: window.scrollX, y: window.scrollY },",
  "        transformMatrix: [],",
  "        zIndex: style.zIndex,",
  "        positionType: style.position",
  "      },",
  "      attributes,",
  "      classList: Array.from(element.classList),",
  "      computedStyles: {",
  "        display: style.display,",
  "        position: style.position,",
  "        color: style.color,",
  "        backgroundColor: style.backgroundColor,",
  "        fontSize: style.fontSize,",
  "        fontFamily: style.fontFamily,",
  "        fontWeight: style.fontWeight,",
  "        lineHeight: style.lineHeight,",
  "        overflow: style.overflow,",
  "        opacity: style.opacity,",
  "        borderRadius: style.borderRadius",
  "      },",
  "      sourcePath: collectPath(element)",
  "    };",
  "  });",
  "}"
].join("\n");

const isTimeoutError = (error: unknown): boolean =>
  (error instanceof Error &&
    (error.name === "TimeoutError" ||
      /timeout/i.test(error.message))) ||
  false;

const resolveRuntimeEnvironment = (
  env: Record<string, string | undefined>
): CaptureRuntimeEnvironment => {
  if (env.VERCEL === "1" || env.VERCEL === "true" || typeof env.VERCEL_ENV === "string") {
    return "vercel-serverless";
  }

  if (
    typeof env.AWS_LAMBDA_FUNCTION_NAME === "string" ||
    env.AWS_EXECUTION_ENV?.startsWith("AWS_Lambda_") === true
  ) {
    return "aws-lambda";
  }

  if (typeof env.LAMBDA_TASK_ROOT === "string") {
    return "serverless";
  }

  return "local";
};

const toSafeCauseSummary = (error: unknown): string | undefined => {
  if (!(error instanceof Error) || !error.message) {
    return undefined;
  }

  const message = error.message.toLowerCase();

  if (message.includes("executable doesn't exist") || message.includes("browser was not found")) {
    return "No compatible Chromium executable was available for the current runtime.";
  }

  if (message.includes("spawn") && message.includes("enoent")) {
    return "The browser process could not be started because the executable could not be resolved.";
  }

  if (message.includes("target page, context or browser has been closed")) {
    return "The browser process terminated before capture could complete.";
  }

  if (isTimeoutError(error)) {
    return "The capture step exceeded its configured timeout.";
  }

  return error.name && error.name !== "Error"
    ? `${error.name} prevented the capture from completing.`
    : undefined;
};

const createCaptureError = (input: {
  code: DomainErrorType["code"];
  message: string;
  retryable?: boolean;
  cause?: Error;
  details: Record<string, string | number | boolean | null>;
}): DomainError => {
  const errorInput: ConstructorParameters<typeof DomainError>[0] = {
    code: input.code,
    message: input.message,
    retryable: input.retryable ?? true,
    details: input.details
  };

  if (input.cause) {
    errorInput.cause = input.cause;
  }

  return new DomainError(errorInput);
};

export class PlaywrightBrowserCaptureService {
  public constructor(
    private readonly artifactStorage: ArtifactStorage,
    private readonly options: PlaywrightCaptureOptions
  ) {}

  private get logger(): Logger | undefined {
    return this.options.logger;
  }

  private resolveEnvironment(): Record<string, string | undefined> {
    return this.options.environment ?? process.env;
  }

  private async resolveLaunchConfiguration(): Promise<
    Result<ResolvedLaunchConfiguration, DomainErrorType>
  > {
    const environment = resolveRuntimeEnvironment(this.resolveEnvironment());

    if (this.options.executablePath) {
      return ok({
        environment,
        adapter: "playwright-core",
        executablePath: this.options.executablePath,
        headless: this.options.headless ?? true
      });
    }

    if (environment === "local") {
      return ok({
        environment,
        adapter: "playwright-core",
        headless: this.options.headless ?? true
      });
    }

    try {
      const chromium = (await import("@sparticuz/chromium")).default;
      const executablePath = await chromium.executablePath();

      if (!executablePath) {
        return err(
          createCaptureError({
            code: "BROWSER_RUNTIME_UNAVAILABLE",
            message: "The browser runtime is unavailable in the current serverless environment.",
            retryable: false,
            details: {
              category: "browser-runtime",
              environment,
              adapter: "playwright-core",
              safeCauseSummary:
                "A serverless-compatible Chromium executable could not be resolved."
            }
          })
        );
      }

      return ok({
        environment,
        adapter: "playwright-core",
        executablePath,
        launchArguments: Array.isArray(chromium.args) ? chromium.args : [],
        headless: this.options.headless ?? true
      });
    } catch (error) {
      return err(
        createCaptureError({
          code: "BROWSER_RUNTIME_UNAVAILABLE",
          message: "The browser runtime is unavailable in the current serverless environment.",
          retryable: false,
          ...(error instanceof Error ? { cause: error } : {}),
          details: {
            category: "browser-runtime",
            environment,
            adapter: "playwright-core",
            ...(toSafeCauseSummary(error) ? { safeCauseSummary: toSafeCauseSummary(error)! } : {})
          }
        })
      );
    }
  }

  private mapCaptureFailure(
    error: unknown,
    input: {
      phase:
        | "browser-launch"
        | "browser-context"
        | "navigation"
        | "wait-conditions"
        | "dom-snapshot"
        | "artifacts";
      environment: CaptureRuntimeEnvironment;
      adapter: "playwright-core";
    }
  ): DomainError {
    const safeCauseSummary = toSafeCauseSummary(error);
    const baseDetails: Record<string, string | number | boolean | null> = {
      category:
        input.phase === "browser-launch"
          ? "browser-launch"
          : input.phase === "navigation" || input.phase === "wait-conditions"
            ? "navigation"
            : "capture",
      environment: input.environment,
      adapter: input.adapter,
      phase: input.phase,
      ...(safeCauseSummary ? { safeCauseSummary } : {})
    };

    if (input.phase === "browser-launch") {
      return createCaptureError({
        code: "BROWSER_LAUNCH_FAILED",
        message: "Production Capture could not start the browser.",
        retryable: true,
        ...(error instanceof Error ? { cause: error } : {}),
        details: baseDetails
      });
    }

    if (isTimeoutError(error)) {
      return createCaptureError({
        code: "PRODUCTION_CAPTURE_TIMEOUT",
        message: "Production Capture exceeded its configured timeout.",
        retryable: true,
        ...(error instanceof Error ? { cause: error } : {}),
        details: baseDetails
      });
    }

    if (input.phase === "navigation" || input.phase === "wait-conditions") {
      return createCaptureError({
        code: "PRODUCTION_NAVIGATION_FAILED",
        message: "Production Capture could not reach a stable page state.",
        retryable: true,
        ...(error instanceof Error ? { cause: error } : {}),
        details: baseDetails
      });
    }

    return createCaptureError({
      code: "PRODUCTION_CAPTURE_FAILED",
      message: "Production Capture could not finish extracting the page safely.",
      retryable: true,
      ...(error instanceof Error ? { cause: error } : {}),
      details: baseDetails
    });
  }

  public async capture(
    request: ProductionPageCaptureRequest
  ): Promise<Result<ProductionPageCapture, DomainErrorType>> {
    const validated = validateCaptureUrl(
      request.targetUrl,
      this.options.networkPolicy ?? DEFAULT_NETWORK_POLICY
    );

    if (!validated.ok) {
      return err(validated.error);
    }

    let playwright: typeof PlaywrightModule;

    try {
      playwright = await import("playwright-core");
    } catch (error) {
      return err(
        createCaptureError({
          code: "BROWSER_RUNTIME_UNAVAILABLE",
          message: "Playwright is unavailable in the current environment.",
          retryable: false,
          ...(error instanceof Error ? { cause: error } : {}),
          details: {
            category: "browser-runtime",
            environment: resolveRuntimeEnvironment(this.resolveEnvironment()),
            adapter: "playwright-core",
            ...(toSafeCauseSummary(error) ? { safeCauseSummary: toSafeCauseSummary(error)! } : {})
          }
        })
      );
    }

    const launchConfiguration = await this.resolveLaunchConfiguration();
    if (!launchConfiguration.ok) {
      return err(launchConfiguration.error);
    }

    const runtime = launchConfiguration.value;
    const startedAt = new Date().toISOString();
    const captureStartedAt = Date.now();
    this.logger?.info(
      "Browser launch started.",
      {
        captureId: request.id,
        workflowStage: "PRODUCTION_CAPTURE",
        operation: "browser-launch",
        resultStatus: "running"
      },
      {
        adapter: runtime.adapter,
        environment: runtime.environment
      }
    );

    let browser: PlaywrightModule.Browser | null = null;
    let context: PlaywrightModule.BrowserContext | null = null;
    let page: PlaywrightModule.Page | null = null;
    let phase: Parameters<typeof this.mapCaptureFailure>[1]["phase"] = "browser-context";

    try {
      browser = await playwright.chromium.launch({
        headless: runtime.headless,
        ...(runtime.executablePath ? { executablePath: runtime.executablePath } : {}),
        ...(runtime.launchArguments ? { args: runtime.launchArguments } : {}),
        timeout: this.options.launchTimeoutMs
      });
    } catch (error) {
      const mapped = this.mapCaptureFailure(error, {
        phase: "browser-launch",
        environment: runtime.environment,
        adapter: runtime.adapter
      });
      this.logger?.error(
        "Browser launch failed.",
        {
          captureId: request.id,
          workflowStage: "PRODUCTION_CAPTURE",
          operation: "browser-launch",
          resultStatus: "failed",
          durationMs: Date.now() - captureStartedAt,
          errorCode: mapped.code
        },
        {
          adapter: runtime.adapter,
          environment: runtime.environment
        }
      );
      return err(mapped);
    }

    try {
      this.logger?.info(
        "Browser launch completed.",
        {
          captureId: request.id,
          workflowStage: "PRODUCTION_CAPTURE",
          operation: "browser-launch",
          resultStatus: "completed",
          durationMs: Date.now() - captureStartedAt
        },
        {
          adapter: runtime.adapter,
          environment: runtime.environment
        }
      );

      context = await browser.newContext({
        viewport: {
          width: request.viewport.width,
          height: request.viewport.height
        },
        deviceScaleFactor: request.viewport.deviceScaleFactor,
        isMobile: request.viewport.isMobile,
        hasTouch: request.viewport.hasTouch,
        locale: request.viewport.locale,
        timezoneId: request.viewport.timezone,
        ...(request.viewport.userAgent
          ? { userAgent: request.viewport.userAgent }
          : {}),
        colorScheme:
          request.viewport.colorScheme === "no-preference"
            ? "light"
            : request.viewport.colorScheme,
        reducedMotion: request.viewport.reducedMotion
      });
      page = await context.newPage();
      phase = "navigation";
      this.logger?.info(
        "Navigation started.",
        {
          captureId: request.id,
          workflowStage: "PRODUCTION_CAPTURE",
          operation: "navigation",
          resultStatus: "running"
        },
        {
          adapter: runtime.adapter,
          environment: runtime.environment
        }
      );
      await page.goto(request.targetUrl, {
        timeout: request.timeoutMs,
        waitUntil:
          request.waitStrategy === "domcontentloaded"
            ? "domcontentloaded"
            : request.waitStrategy === "load"
            ? "load"
            : "networkidle"
      });
      this.logger?.info(
        "Navigation completed.",
        {
          captureId: request.id,
          workflowStage: "PRODUCTION_CAPTURE",
          operation: "navigation",
          resultStatus: "completed"
        },
        {
          adapter: runtime.adapter,
          environment: runtime.environment
        }
      );
      phase = "wait-conditions";
      await waitForConfiguredConditions(page, request);

      await page.addStyleTag({
        content:
          "*,:before,:after{animation:none !important;transition:none !important;scroll-behavior:auto !important;}"
      });

      phase = "dom-snapshot";
      const snapshot = await page.evaluate(
        `(${BROWSER_SNAPSHOT_EVALUATOR})(${JSON.stringify({
          maxElementCount: request.maxElementCount
        })})`
      ) as BrowserSnapshotNode[];

      const elements: RawCapturedElement[] = snapshot.map((node) => {
        const selectorBundle = buildSelectorBundle({
          tagName: node.tagName,
          id: node.attributes.id,
          role: node.role,
          text: node.textContent,
          attributes: node.attributes,
          classList: node.classList,
          sourcePath: node.sourcePath,
          framePath: []
        });

        return {
          id: createStableId("element", createDeterministicElementIdSeed({
            tagName: node.tagName,
            id: node.attributes.id,
            role: node.role,
            text: node.textContent,
            attributes: node.attributes,
            classList: node.classList,
            sourcePath: node.sourcePath,
            framePath: []
          })),
          selector: selectorBundle.primary.value,
          tagName: node.tagName,
          nodeType: node.namespace?.includes("svg") ? "svg" : "element",
          ...(node.namespace ? { namespace: node.namespace } : {}),
          ...(node.role ? { role: node.role } : {}),
          ...(redactTextValue(node.textContent, request)
            ? { textContent: redactTextValue(node.textContent, request) }
            : {}),
          ...(node.textContent ? { textContentLength: node.textContent.length } : {}),
          visible: node.visible,
          visibilityState: node.visible ? "VISIBLE" : "HIDDEN",
          bounds: node.bounds,
          attributes: node.attributes,
          computedStyles: node.computedStyles,
          childElementIds: [],
          orderedChildIds: [],
          classList: node.classList,
          ariaAttributes: {},
          dataAttributes: Object.fromEntries(
            Object.entries(node.attributes).filter(([key]) => key.startsWith("data-"))
          ),
          selectorBundle,
          cssVariables: [],
          pseudoElements: [],
          interaction: {
            clickable: ["button", "a"].includes(node.tagName),
            focusable: ["button", "a", "input", "select", "textarea"].includes(
              node.tagName
            ),
            keyboardReachable: ["button", "a", "input", "select", "textarea"].includes(
              node.tagName
            ),
            formControl: ["input", "select", "textarea"].includes(node.tagName),
            link: node.tagName === "a",
            expandable: false,
            selectable: false,
            draggable: false,
            scrollable: ["auto", "scroll"].includes(node.computedStyles.overflow ?? ""),
            disabled: node.attributes.disabled === "true",
            readOnly: node.attributes.readonly === "true",
            hoverStyleDetected: false,
            eventListenerHints: []
          },
          accessibility: {
            nativeRole: node.tagName,
            ...(node.role ? { explicitRole: node.role } : {}),
            ...(node.textContent ? { accessibleName: node.textContent } : {}),
            disabled: node.attributes.disabled === "true",
            selected: false,
            expanded: false,
            checked: node.attributes.checked === "true",
            required: node.attributes.required === "true",
            readOnly: node.attributes.readonly === "true"
          },
          assetReferenceIds: [],
          framePath: [],
          sourcePath: node.sourcePath,
          warnings: []
        };
      });

      phase = "artifacts";
      const viewportScreenshot = await page.screenshot({
        type: request.screenshotOptions.format === "jpeg" ? "jpeg" : "png",
        fullPage: false
      });
      const viewportArtifact = await this.artifactStorage.saveArtifact({
        captureId: request.id.replace("capture_request", "capture"),
        type: "VIEWPORT_SCREENSHOT",
        format: request.screenshotOptions.format,
        contentType:
          request.screenshotOptions.format === "jpeg"
            ? "image/jpeg"
            : "image/png",
        content: viewportScreenshot,
        width: request.viewport.width,
        height: request.viewport.height,
        deviceScaleFactor: request.viewport.deviceScaleFactor
      });
      const rawArtifact = await this.artifactStorage.saveArtifact({
        captureId: request.id.replace("capture_request", "capture"),
        type: "RAW_CAPTURE_JSON",
        format: "json",
        contentType: "application/json",
        content: JSON.stringify(snapshot, null, 2)
      });

      const capture: ProductionPageCapture = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: request.id.replace("capture_request", "capture") as ProductionPageCapture["id"],
        requestId: request.id,
        pageUrl: request.targetUrl,
        requestedUrl: request.targetUrl,
        finalUrl: page.url(),
        viewport: request.viewport,
        startedAt,
        status: "COMPLETED",
        capturedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        browserMetadata: {
          engine: "chromium",
          userAgent: await page.evaluate(() => navigator.userAgent)
        },
        pageMetadata: {
          title: await page.title(),
          requestedUrl: request.targetUrl,
          finalUrl: page.url(),
          redirectHistory: [],
          documentWidth: await page.evaluate(() => document.documentElement.scrollWidth),
          documentHeight: await page.evaluate(() => document.documentElement.scrollHeight),
          scrollX: await page.evaluate(() => window.scrollX),
          scrollY: await page.evaluate(() => window.scrollY)
        },
        rootElementIds: elements.length > 0 ? [elements[0]!.id] : [],
        artifacts: [viewportArtifact, rawArtifact],
        assets: [],
        elements,
        failures: [],
        warnings: [],
        stability: {
          stabilityStatus: "PARTIALLY_STABLE",
          observationDurationMs: 200,
          domMutationCount: 0,
          layoutShiftCount: 0,
          pendingImageCount: 0,
          activeAnimationCount: 0,
          captureWarnings: [],
          motionSuppressed: true
        },
        truncated: snapshot.length >= request.maxElementCount,
        captureEngineVersion: "1.0.0"
      };

      capture.summary = generateCaptureSummary(capture);
      this.logger?.info(
        "Capture completed.",
        {
          captureId: request.id,
          workflowStage: "PRODUCTION_CAPTURE",
          operation: "capture",
          resultStatus: "completed",
          durationMs: Date.now() - captureStartedAt
        },
        {
          adapter: runtime.adapter,
          environment: runtime.environment
        }
      );
      return ok(capture);
    } catch (error) {
      const safeError = this.mapCaptureFailure(error, {
        phase,
        environment: runtime.environment,
        adapter: runtime.adapter
      });
      this.logger?.error(
        "Capture failed.",
        {
          captureId: request.id,
          workflowStage: "PRODUCTION_CAPTURE",
          operation: "capture",
          resultStatus: "failed",
          durationMs: Date.now() - captureStartedAt,
          errorCode: safeError.code
        },
        {
          adapter: runtime.adapter,
          environment: runtime.environment,
          category: safeError.details?.category ?? null
        }
      );
      return err(
        safeError
      );
    } finally {
      await Promise.allSettled([
        page?.close?.().catch(() => undefined),
        context?.close?.().catch(() => undefined),
        browser?.close?.().catch(() => undefined)
      ]);
    }
  }
}
