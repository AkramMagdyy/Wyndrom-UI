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
import {
  DEFAULT_NETWORK_POLICY,
  validateCaptureUrl,
  resolveCaptureTarget,
  type NetworkPolicy
} from "./policies.js";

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

interface BrowserSnapshotNode {
  tagName: string;
  role?: string;
  namespace?: string;
  textContent?: string;
  accessibleName?: string;
  label?: string;
  placeholder?: string;
  inputType?: string;
  visible: boolean;
  inViewport: boolean;
  opacity: number;
  bounds: RawCapturedElement["bounds"];
  attributes: Record<string, string>;
  classList: string[];
  computedStyles: Record<string, string>;
  sourcePath: string[];
  parentSourcePath: string[];
  depth: number;
  clickable: boolean;
  focusable: boolean;
  formControl: boolean;
  disabled: boolean;
  checked: boolean;
  selected: boolean;
}

interface BrowserSnapshotPayload {
  nodes: BrowserSnapshotNode[];
  totalVisited: number;
  nodeLimitReached: boolean;
  depthLimitReached: boolean;
}

const MAX_TEXT_PER_NODE = 500;
const MAX_ATTRIBUTE_VALUE_LENGTH = 120;
const MAX_SAFE_ATTRIBUTE_COUNT = 8;
const MAX_TOTAL_CAPTURED_TEXT = 12_000;
const CAPTURE_ENGINE_VERSION = "1.1.0";
const DECORATIVE_TAGS = new Set([
  "script",
  "style",
  "noscript",
  "template",
  "meta",
  "link"
]);
const SENSITIVE_ATTRIBUTE_NAME_PATTERN =
  /(auth|authorization|cookie|csrf|password|secret|session|token|value)/i;

const BROWSER_SNAPSHOT_EVALUATOR = [
  "(config) => {",
  "  const maxNodes = config.maxElementCount;",
  "  const maxDepth = config.maxDepth;",
  "  const ignoredTags = new Set(config.ignoredTags);",
  "  const nodes = [];",
  "  let totalVisited = 0;",
  "  let nodeLimitReached = false;",
  "  let depthLimitReached = false;",
  "  const root = document.body ?? document.documentElement;",
  "  if (!root) {",
  "    return { nodes: [], totalVisited: 0, nodeLimitReached: false, depthLimitReached: false };",
  "  }",
  "  const toPathSegment = (element) => {",
  "    const tag = element.tagName.toLowerCase();",
  "    const parent = element.parentElement;",
  "    if (!parent) {",
  "      return tag;",
  "    }",
  "    const siblings = Array.from(parent.children).filter((candidate) => candidate.tagName === element.tagName);",
  "    const index = siblings.indexOf(element) + 1;",
  "    return `${tag}:nth-of-type(${index})`;",
  "  };",
  "  const normalizeText = (value) => value ? value.replace(/\\s+/g, ' ').trim() : '';",
  "  const isMeaningfulElement = (element, style, rect, visible) => {",
  "    const tag = element.tagName.toLowerCase();",
  "    if (ignoredTags.has(tag)) { return false; }",
  "    if (tag === 'input' && (element.getAttribute('type') || '').toLowerCase() === 'hidden') { return false; }",
  "    const interactive = typeof element.matches === 'function' && element.matches('a,button,input,select,textarea,summary,[role=\"button\"],[role=\"link\"],[tabindex]');",
  "    const semantic = /^(main|header|nav|footer|section|article|aside|form|label|button|input|select|textarea|img|svg|ul|ol|li|table|thead|tbody|tr|td|th|h[1-6]|p)$/i.test(tag);",
  "    const text = normalizeText(element.innerText || element.textContent || '');",
  "    const sized = rect.width > 0 && rect.height > 0;",
  "    return interactive || semantic || (visible && sized) || text.length > 0;",
  "  };",
  "  const walk = (element, parentPath, depth) => {",
  "    if (!element || nodeLimitReached) {",
  "      return;",
  "    }",
  "    totalVisited += 1;",
  "    if (depth > maxDepth) {",
  "      depthLimitReached = true;",
  "      return;",
  "    }",
  "    const tag = element.tagName.toLowerCase();",
  "    if (ignoredTags.has(tag)) {",
  "      return;",
  "    }",
  "    const rect = element.getBoundingClientRect();",
  "    const style = window.getComputedStyle(element);",
  "    const opacity = Number(style.opacity || '1');",
  "    const visible = style.display !== 'none' && style.visibility !== 'hidden' && opacity > 0 && rect.width > 0 && rect.height > 0;",
  "    const inViewport = rect.bottom >= 0 && rect.right >= 0 && rect.top <= window.innerHeight && rect.left <= window.innerWidth;",
  "    const sourcePath = [...parentPath, toPathSegment(element)];",
  "    if (isMeaningfulElement(element, style, rect, visible)) {",
  "      if (nodes.length >= maxNodes) {",
  "        nodeLimitReached = true;",
  "        return;",
  "      }",
  "      const attributes = Object.fromEntries(Array.from(element.attributes).map((attribute) => [attribute.name, attribute.value]));",
  "      const interactive = typeof element.matches === 'function' && element.matches('a,button,input,select,textarea,summary,[role=\"button\"],[role=\"link\"],[tabindex]');",
  "      const label = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement",
  "        ? (element.labels && element.labels[0] ? normalizeText(element.labels[0].innerText || element.labels[0].textContent || '') : '')",
  "        : '';",
  "      nodes.push({",
  "        tagName: tag,",
  "        role: element.getAttribute('role') || undefined,",
  "        namespace: element.namespaceURI || undefined,",
  "        textContent: normalizeText(element.childElementCount === 0 ? (element.innerText || element.textContent || '') : '' ) || undefined,",
  "        accessibleName: normalizeText(element.getAttribute('aria-label') || element.getAttribute('title') || element.getAttribute('alt') || '') || undefined,",
  "        label: label || undefined,",
  "        placeholder: 'placeholder' in element ? (element.getAttribute('placeholder') || undefined) : undefined,",
  "        inputType: tag === 'input' ? ((element.getAttribute('type') || 'text').toLowerCase()) : undefined,",
  "        visible,",
  "        inViewport,",
  "        opacity,",
  "        bounds: {",
  "          x: rect.x, y: rect.y, width: rect.width, height: rect.height,",
  "          top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left,",
  "          viewportRelativeBounds: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },",
  "          documentRelativeBounds: { x: rect.x + window.scrollX, y: rect.y + window.scrollY, width: rect.width, height: rect.height },",
  "          scrollOffset: { x: window.scrollX, y: window.scrollY },",
  "          transformMatrix: [],",
  "          zIndex: style.zIndex,",
  "          positionType: style.position",
  "        },",
  "        attributes,",
  "        classList: Array.from(element.classList),",
  "        computedStyles: {",
  "          display: style.display, position: style.position, flexDirection: style.flexDirection,",
  "          justifyContent: style.justifyContent, alignItems: style.alignItems, gap: style.gap,",
  "          gridTemplateColumns: style.gridTemplateColumns, backgroundColor: style.backgroundColor,",
  "          color: style.color, borderColor: style.borderColor, borderWidth: style.borderWidth,",
  "          borderRadius: style.borderRadius, fontFamily: style.fontFamily, fontSize: style.fontSize,",
  "          fontWeight: style.fontWeight, lineHeight: style.lineHeight, overflow: style.overflow, opacity: style.opacity",
  "        },",
  "        sourcePath,",
  "        parentSourcePath: parentPath,",
  "        depth,",
  "        clickable: interactive || tag === 'button' || tag === 'a',",
  "        focusable: interactive,",
  "        formControl: /^(input|select|textarea)$/.test(tag),",
  "        disabled: element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true',",
  "        checked: element instanceof HTMLInputElement ? element.checked : element.getAttribute('aria-checked') === 'true',",
  "        selected: element instanceof HTMLOptionElement ? element.selected : element.getAttribute('aria-selected') === 'true'",
  "      });",
  "    }",
  "    for (const child of Array.from(element.children)) {",
  "      walk(child, sourcePath, depth + 1);",
  "      if (nodeLimitReached) {",
  "        break;",
  "      }",
  "    }",
  "  };",
  "  walk(root, [], 0);",
  "  return { nodes, totalVisited, nodeLimitReached, depthLimitReached };",
  "}"
].join("\n");

const isTimeoutError = (error: unknown): boolean =>
  (error instanceof Error &&
    (error.name === "TimeoutError" || /timeout/i.test(error.message))) ||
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

const toDiagnostic = (input: {
  code: string;
  severity: "INFO" | "WARNING" | "ERROR";
  stage: "PREFLIGHT" | "BROWSER" | "NAVIGATION" | "WAIT" | "EXTRACTION" | "SCREENSHOT" | "CLEANUP";
  message: string;
  retryable: boolean;
  suggestedAction?: string;
  safeContext?: Record<string, string | number | boolean>;
}) => ({
  code: input.code,
  severity: input.severity,
  stage: input.stage,
  message: input.message,
  retryable: input.retryable,
  ...(input.suggestedAction ? { suggestedAction: input.suggestedAction } : {}),
  safeContext: input.safeContext ?? {}
});

const normalizeBoundedText = (value: string | undefined, maximumLength: number): string | undefined => {
  if (!value) {
    return undefined;
  }

  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return undefined;
  }

  return normalized.length > maximumLength
    ? `${normalized.slice(0, maximumLength - 3).trimEnd()}...`
    : normalized;
};

const sanitizeAttributeValue = (name: string, value: string): string | undefined => {
  if (!value || SENSITIVE_ATTRIBUTE_NAME_PATTERN.test(name)) {
    return undefined;
  }

  if (name === "id" && /token|secret|session/i.test(value)) {
    return undefined;
  }

  return normalizeBoundedText(value, MAX_ATTRIBUTE_VALUE_LENGTH);
};

const pickSafeAttributes = (attributes: Record<string, string>): Record<string, string> => {
  const allowedNames = [
    "id",
    "role",
    "type",
    "placeholder",
    "title",
    "alt",
    "aria-label",
    "aria-labelledby",
    "aria-describedby",
    "aria-selected",
    "aria-checked",
    "aria-expanded",
    "aria-disabled",
    "data-testid",
    "data-test",
    "data-qa",
    "data-cy"
  ];

  return Object.fromEntries(
    Object.entries(attributes)
      .filter(([key]) => allowedNames.includes(key))
      .map(([key, value]) => [key, sanitizeAttributeValue(key, value)])
      .filter((entry): entry is [string, string] => Boolean(entry[1]))
      .slice(0, MAX_SAFE_ATTRIBUTE_COUNT)
  );
};

const shouldIncludeNode = (
  node: BrowserSnapshotNode,
  viewportHeight: number
): boolean => {
  if (DECORATIVE_TAGS.has(node.tagName)) {
    return false;
  }

  if (node.tagName === "input" && node.inputType === "hidden") {
    return false;
  }

  if (
    (node.bounds.documentRelativeBounds?.y ?? 0) +
      (node.bounds.documentRelativeBounds?.height ?? 0) <
      -viewportHeight ||
    (node.bounds.documentRelativeBounds?.y ?? 0) > viewportHeight * 3
  ) {
    return false;
  }

  return true;
};

const buildCapturedElements = (
  snapshot: BrowserSnapshotPayload,
  request: ProductionPageCaptureRequest
): {
  elements: RawCapturedElement[];
  rootElementIds: string[];
  truncated: boolean;
  diagnostics: Array<ReturnType<typeof toDiagnostic>>;
  warnings: string[];
} => {
  const diagnostics: Array<ReturnType<typeof toDiagnostic>> = [];
  const warnings: string[] = [];
  const pathToId = new Map<string, RawCapturedElement["id"]>();
  const elements: RawCapturedElement[] = [];
  let remainingTextBudget = MAX_TOTAL_CAPTURED_TEXT;

  for (const node of snapshot.nodes) {
    if (!shouldIncludeNode(node, request.viewport.height)) {
      continue;
    }

    const safeAttributes = pickSafeAttributes(node.attributes);
    const rawText =
      node.inputType === "password"
        ? undefined
        : redactTextValue(
            node.textContent ?? node.accessibleName ?? node.label ?? node.placeholder,
            request
          );
    const textContent = normalizeBoundedText(
      remainingTextBudget > 0 ? rawText : undefined,
      MAX_TEXT_PER_NODE
    );

    if (textContent) {
      remainingTextBudget = Math.max(0, remainingTextBudget - textContent.length);
    }

    const selectorBundle = buildSelectorBundle({
      tagName: node.tagName,
      id: safeAttributes.id,
      role: node.role,
      text: textContent,
      attributes: safeAttributes,
      classList: node.classList,
      sourcePath: node.sourcePath,
      framePath: []
    });
    const id = createStableId(
      "element",
      createDeterministicElementIdSeed({
        tagName: node.tagName,
        id: safeAttributes.id,
        role: node.role,
        text: textContent,
        attributes: safeAttributes,
        classList: node.classList,
        sourcePath: node.sourcePath,
        framePath: []
      })
    );
    pathToId.set(node.sourcePath.join(">"), id);

    elements.push({
      id,
      selector: selectorBundle.primary.value,
      tagName: node.tagName,
      nodeType: node.namespace?.includes("svg") ? "svg" : "element",
      ...(node.namespace ? { namespace: node.namespace } : {}),
      ...(node.role ? { role: node.role } : {}),
      ...(textContent ? { textContent } : {}),
      ...(node.textContent ? { textContentLength: node.textContent.length } : {}),
      visible: node.visible,
      visibilityState: node.visible ? "VISIBLE" : "HIDDEN",
      bounds: node.bounds,
      attributes: safeAttributes,
      computedStyles: node.computedStyles,
      childElementIds: [],
      orderedChildIds: [],
      classList: node.classList,
      ...(node.inputType ? { inputType: node.inputType } : {}),
      ...(safeAttributes.id ? { nameAttribute: safeAttributes.id } : {}),
      ariaAttributes: Object.fromEntries(
        Object.entries(safeAttributes).filter(([key]) => key.startsWith("aria-"))
      ),
      dataAttributes: Object.fromEntries(
        Object.entries(safeAttributes).filter(([key]) => key.startsWith("data-"))
      ),
      selectorBundle,
      cssVariables: [],
      pseudoElements: [],
      interaction: {
        clickable: node.clickable,
        focusable: node.focusable,
        keyboardReachable: node.focusable,
        formControl: node.formControl,
        link: node.tagName === "a",
        expandable: false,
        selectable: node.selected,
        draggable: false,
        scrollable: ["auto", "scroll"].includes(node.computedStyles.overflow ?? ""),
        disabled: node.disabled,
        readOnly: node.attributes.readonly === "true",
        hoverStyleDetected: false,
        eventListenerHints: []
      },
      accessibility: {
        nativeRole: node.tagName,
        ...(node.role ? { explicitRole: node.role } : {}),
        ...(normalizeBoundedText(node.accessibleName ?? node.label, MAX_TEXT_PER_NODE)
          ? {
              accessibleName: normalizeBoundedText(
                node.accessibleName ?? node.label,
                MAX_TEXT_PER_NODE
              )
            }
          : {}),
        ...(normalizeBoundedText(node.label, MAX_TEXT_PER_NODE)
          ? { label: normalizeBoundedText(node.label, MAX_TEXT_PER_NODE) }
          : {}),
        disabled: node.disabled,
        selected: node.selected,
        expanded: node.attributes["aria-expanded"] === "true",
        checked: node.checked,
        required: node.attributes.required === "true",
        readOnly: node.attributes.readonly === "true"
      },
      assetReferenceIds: [],
      framePath: [],
      sourcePath: node.sourcePath,
      warnings: []
    });
  }

  for (const element of elements) {
    const parentPath = element.sourcePath.slice(0, -1).join(">");
    const parentId = parentPath ? pathToId.get(parentPath) : undefined;

    if (parentId) {
      element.parentElementId = parentId;
      const parent = elements.find((candidate) => candidate.id === parentId);
      if (parent) {
        parent.childElementIds.push(element.id);
        parent.orderedChildIds.push(element.id);
      }
    }
  }

  const rootElementIds = elements
    .filter((element) => !element.parentElementId)
    .map((element) => element.id);

  if (snapshot.nodeLimitReached) {
    diagnostics.push(
      toDiagnostic({
        code: "CAPTURE_NODE_LIMIT_REACHED",
        severity: "WARNING",
        stage: "EXTRACTION",
        message: "The capture reached the configured node limit and was truncated safely.",
        retryable: true,
        safeContext: {
          maxElementCount: request.maxElementCount
        }
      })
    );
    warnings.push("The capture reached the configured node limit.");
  }

  if (snapshot.depthLimitReached) {
    diagnostics.push(
      toDiagnostic({
        code: "CAPTURE_DEPTH_LIMIT_REACHED",
        severity: "WARNING",
        stage: "EXTRACTION",
        message: "The capture reached the configured traversal depth limit.",
        retryable: true
      })
    );
    warnings.push("The capture reached the configured traversal depth limit.");
  }

  if (snapshot.nodeLimitReached || snapshot.depthLimitReached) {
    diagnostics.push(
      toDiagnostic({
        code: "CAPTURE_ARTIFACT_TRUNCATED",
        severity: "WARNING",
        stage: "EXTRACTION",
        message: "The capture artifact is usable but truncated.",
        retryable: true
      })
    );
  }

  return {
    elements,
    rootElementIds,
    truncated: snapshot.nodeLimitReached || snapshot.depthLimitReached,
    diagnostics,
    warnings
  };
};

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
            code: "CAPTURE_BROWSER_UNAVAILABLE",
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
          code: "CAPTURE_BROWSER_UNAVAILABLE",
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
      phase: "browser-launch" | "navigation" | "wait-conditions" | "dom-snapshot" | "artifacts";
      environment: CaptureRuntimeEnvironment;
      adapter: "playwright-core";
    }
  ): DomainError {
    const safeCauseSummary = toSafeCauseSummary(error);
    const baseDetails: Record<string, string | number | boolean | null> = {
      category:
        input.phase === "browser-launch"
          ? "browser-launch"
          : input.phase === "navigation"
            ? "navigation"
            : input.phase === "wait-conditions"
              ? "wait"
              : input.phase === "dom-snapshot"
                ? "extraction"
                : "screenshot",
      environment: input.environment,
      adapter: input.adapter,
      phase: input.phase,
      ...(safeCauseSummary ? { safeCauseSummary } : {})
    };

    if (input.phase === "browser-launch") {
      return createCaptureError({
        code: "CAPTURE_BROWSER_LAUNCH_FAILED",
        message: "Production Capture could not start the browser.",
        retryable: true,
        ...(error instanceof Error ? { cause: error } : {}),
        details: baseDetails
      });
    }

    if (input.phase === "wait-conditions" && isTimeoutError(error)) {
      return createCaptureError({
        code: "CAPTURE_WAIT_TIMEOUT",
        message: "Production Capture exceeded the configured wait timeout.",
        retryable: true,
        ...(error instanceof Error ? { cause: error } : {}),
        details: baseDetails
      });
    }

    if (input.phase === "navigation" && isTimeoutError(error)) {
      return createCaptureError({
        code: "CAPTURE_NAVIGATION_TIMEOUT",
        message: "Production Capture exceeded the configured navigation timeout.",
        retryable: true,
        ...(error instanceof Error ? { cause: error } : {}),
        details: baseDetails
      });
    }

    if (input.phase === "navigation") {
      return createCaptureError({
        code: "CAPTURE_NAVIGATION_FAILED",
        message: "Production Capture could not reach the requested page safely.",
        retryable: true,
        ...(error instanceof Error ? { cause: error } : {}),
        details: baseDetails
      });
    }

    if (input.phase === "dom-snapshot") {
      return createCaptureError({
        code: "CAPTURE_DOM_EXTRACTION_FAILED",
        message: "Production Capture could not extract the rendered interface safely.",
        retryable: true,
        ...(error instanceof Error ? { cause: error } : {}),
        details: baseDetails
      });
    }

    return createCaptureError({
      code: "CAPTURE_UNEXPECTED_ERROR",
      message: "Production Capture failed before a safe artifact could be returned.",
      retryable: true,
      ...(error instanceof Error ? { cause: error } : {}),
      details: baseDetails
    });
  }

  public async capture(
    request: ProductionPageCaptureRequest
  ): Promise<Result<ProductionPageCapture, DomainErrorType>> {
    const networkPolicy = this.options.networkPolicy ?? DEFAULT_NETWORK_POLICY;
    const resolvedTarget =
      this.resolveEnvironment().NODE_ENV === "test"
        ? (() => {
            const validated = validateCaptureUrl(request.targetUrl, networkPolicy);
            return validated.ok
              ? ok({
                  url: validated.value,
                  resolvedAddresses: [validated.value.hostname]
                })
              : validated;
          })()
        : await resolveCaptureTarget(request.targetUrl, networkPolicy);

    if (!resolvedTarget.ok) {
      return err(resolvedTarget.error);
    }

    let playwright: typeof PlaywrightModule;

    try {
      playwright = await import("playwright-core");
    } catch (error) {
      return err(
        createCaptureError({
          code: "CAPTURE_BROWSER_UNAVAILABLE",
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
    const captureId = request.id.replace("capture_request", "capture") as ProductionPageCapture["id"];
    const startedAt = new Date().toISOString();
    const diagnostics: Array<ReturnType<typeof toDiagnostic>> = [
      toDiagnostic({
        code: "CAPTURE_PREFLIGHT_OK",
        severity: "INFO",
        stage: "PREFLIGHT",
        message: "The requested destination passed the capture policy checks.",
        retryable: false,
        safeContext: {
          waitStrategy: request.waitStrategy,
          viewportWidth: request.viewport.width,
          viewportHeight: request.viewport.height
        }
      })
    ];
    const totalStartedAt = Date.now();
    let browser: PlaywrightModule.Browser | null = null;
    let context: PlaywrightModule.BrowserContext | null = null;
    let page: PlaywrightModule.Page | null = null;
    let navigationHistory: string[] = [resolvedTarget.value.url.toString()];
    let blockedNavigationError: DomainError | null = null;
    let screenshotWarnings: string[] = [];
    let browserLaunchMs = 0;
    let navigationMs = 0;
    let waitMs = 0;
    let extractionMs = 0;
    let screenshotMs = 0;
    let phase: "browser-launch" | "navigation" | "wait-conditions" | "dom-snapshot" | "artifacts" = "browser-launch";

    try {
      const launchStartedAt = Date.now();
      browser = await playwright.chromium.launch({
        headless: runtime.headless,
        ...(runtime.executablePath ? { executablePath: runtime.executablePath } : {}),
        ...(runtime.launchArguments ? { args: runtime.launchArguments } : {}),
        timeout: this.options.launchTimeoutMs
      });
      browserLaunchMs = Date.now() - launchStartedAt;
      diagnostics.push(
        toDiagnostic({
          code: "CAPTURE_BROWSER_LAUNCHED",
          severity: "INFO",
          stage: "BROWSER",
          message: "The server-side browser runtime launched successfully.",
          retryable: false,
          safeContext: {
            browserLaunchMs,
            environment: runtime.environment
          }
        })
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
        ...(request.viewport.userAgent ? { userAgent: request.viewport.userAgent } : {}),
        colorScheme:
          request.viewport.colorScheme === "no-preference"
            ? "light"
            : request.viewport.colorScheme,
        reducedMotion: request.viewport.reducedMotion
      });
      page = await context.newPage();

      let navigationRequestCount = 0;
      await context.route("**/*", async (route) => {
        const routeRequest = route.request();
        const isDocumentNavigation =
          routeRequest.resourceType() === "document" &&
          routeRequest.isNavigationRequest();

        if (!isDocumentNavigation) {
          await route.continue();
          return;
        }

        navigationRequestCount += 1;
        const nextUrl = routeRequest.url();

        if (navigationRequestCount > (networkPolicy.maximumRedirects ?? DEFAULT_NETWORK_POLICY.maximumRedirects ?? 5)) {
          blockedNavigationError = createCaptureError({
            code: "CAPTURE_REDIRECT_BLOCKED",
            message: "Production Capture blocked an excessive redirect chain.",
            retryable: true,
            details: {
              category: "redirect",
              redirectCount: navigationRequestCount
            }
          });
          await route.abort("blockedbyclient");
          return;
        }

        const resolvedRedirect = await resolveCaptureTarget(nextUrl, networkPolicy);
        if (!resolvedRedirect.ok) {
          blockedNavigationError =
            resolvedRedirect.error.code === "CAPTURE_TARGET_BLOCKED"
              ? createCaptureError({
                  code: "CAPTURE_REDIRECT_BLOCKED",
                  message: "Production Capture blocked an unsafe redirect target.",
                  retryable: resolvedRedirect.error.retryable,
                  details: {
                    ...(resolvedRedirect.error.details ?? {}),
                    category: "redirect"
                  }
                })
              : resolvedRedirect.error;
          await route.abort("blockedbyclient");
          return;
        }

        navigationHistory.push(nextUrl);
        await route.continue();
      });

      phase = "navigation";
      const navigationStartedAt = Date.now();
      await page.goto(request.targetUrl, {
        timeout: request.timeoutMs,
        waitUntil:
          request.waitStrategy === "domcontentloaded"
            ? "domcontentloaded"
            : request.waitStrategy === "load"
              ? "load"
              : "networkidle"
      });
      navigationMs = Date.now() - navigationStartedAt;

      if (blockedNavigationError) {
        return err(blockedNavigationError);
      }

      diagnostics.push(
        toDiagnostic({
          code: "CAPTURE_NAVIGATION_COMPLETED",
          severity: "INFO",
          stage: "NAVIGATION",
          message: "The target page navigation completed safely.",
          retryable: false,
          safeContext: {
            navigationMs,
            redirectCount: Math.max(0, navigationRequestCount - 1)
          }
        })
      );

      phase = "wait-conditions";
      const waitStartedAt = Date.now();
      await waitForConfiguredConditions(page, request);
      waitMs = Date.now() - waitStartedAt;

      await page.addStyleTag({
        content:
          "*,:before,:after{animation:none !important;transition:none !important;scroll-behavior:auto !important;}"
      });

      phase = "dom-snapshot";
      const extractionStartedAt = Date.now();
      const snapshot = (await page.evaluate(
        `(${BROWSER_SNAPSHOT_EVALUATOR})(${JSON.stringify({
          maxElementCount: request.maxElementCount,
          maxDepth: 30,
          ignoredTags: Array.from(DECORATIVE_TAGS)
        })})`
      )) as BrowserSnapshotPayload;
      extractionMs = Date.now() - extractionStartedAt;

      const projectedCapture = buildCapturedElements(snapshot, request);
      diagnostics.push(...projectedCapture.diagnostics);

      if (projectedCapture.elements.length === 0) {
        return err(
          createCaptureError({
            code: "CAPTURE_EMPTY_DOCUMENT",
            message: "Production Capture completed but found no safe rendered interface elements.",
            retryable: true,
            details: {
              category: "empty-document",
              totalVisited: snapshot.totalVisited
            }
          })
        );
      }

      phase = "artifacts";
      const artifacts: ProductionPageCapture["artifacts"] = [];

      try {
        const screenshotStartedAt = Date.now();
        const viewportScreenshot = await page.screenshot({
          type: request.screenshotOptions.format === "jpeg" ? "jpeg" : "png",
          fullPage: false
        });
        screenshotMs = Date.now() - screenshotStartedAt;

        artifacts.push(
          await this.artifactStorage.saveArtifact({
            captureId,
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
          })
        );
      } catch (error) {
        diagnostics.push(
          toDiagnostic({
            code: "CAPTURE_SCREENSHOT_FAILED",
            severity: "WARNING",
            stage: "SCREENSHOT",
            message: "The DOM capture succeeded, but the screenshot could not be generated.",
            retryable: true,
            ...(toSafeCauseSummary(error)
              ? { safeContext: { safeCauseSummary: toSafeCauseSummary(error)! } }
              : {})
          })
        );
        screenshotWarnings.push("Screenshot capture was unavailable for this run.");
      }

      artifacts.push(
        await this.artifactStorage.saveArtifact({
          captureId,
          type: "RAW_CAPTURE_JSON",
          format: "json",
          contentType: "application/json",
          content: JSON.stringify(
            {
              diagnostics,
              nodes: projectedCapture.elements,
              timing: {
                browserLaunchMs,
                navigationMs,
                waitMs,
                extractionMs,
                screenshotMs,
                totalMs: Date.now() - totalStartedAt,
                waitStrategy: request.waitStrategy
              }
            },
            null,
            2
          )
        })
      );

      const capture: ProductionPageCapture = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: captureId,
        requestId: request.id,
        pageUrl: request.targetUrl,
        requestedUrl: request.targetUrl,
        finalUrl: page.url(),
        viewport: {
          ...request.viewport,
          width: request.viewport.width,
          height: request.viewport.height
        },
        startedAt,
        status:
          projectedCapture.truncated || screenshotWarnings.length > 0
            ? "PARTIALLY_COMPLETED"
            : "COMPLETED",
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
          redirectHistory: Array.from(new Set(navigationHistory.slice(1))),
          documentWidth: await page.evaluate(() => document.documentElement.scrollWidth),
          documentHeight: await page.evaluate(() => document.documentElement.scrollHeight),
          scrollX: await page.evaluate(() => window.scrollX),
          scrollY: await page.evaluate(() => window.scrollY)
        },
        rootElementIds: projectedCapture.rootElementIds,
        artifacts,
        assets: [],
        elements: projectedCapture.elements,
        failures: [],
        diagnostics,
        warnings: [...projectedCapture.warnings, ...screenshotWarnings],
        timing: {
          browserLaunchMs,
          navigationMs,
          waitMs,
          extractionMs,
          ...(screenshotMs > 0 ? { screenshotMs } : {}),
          totalMs: Date.now() - totalStartedAt,
          waitStrategy: request.waitStrategy
        },
        stability: {
          stabilityStatus: "PARTIALLY_STABLE",
          observationDurationMs: waitMs,
          domMutationCount: 0,
          layoutShiftCount: 0,
          pendingImageCount: 0,
          activeAnimationCount: 0,
          captureWarnings: [...projectedCapture.warnings, ...screenshotWarnings],
          motionSuppressed: true
        },
        summary: undefined,
        truncated: projectedCapture.truncated,
        captureEngineVersion: CAPTURE_ENGINE_VERSION
      };

      capture.summary = generateCaptureSummary(capture);

      this.logger?.info(
        "Capture completed.",
        {
          captureId: request.id,
          workflowStage: "PRODUCTION_CAPTURE",
          operation: "capture",
          resultStatus: "completed",
          durationMs: Date.now() - totalStartedAt
        },
        {
          adapter: runtime.adapter,
          environment: runtime.environment
        }
      );

      return ok(capture);
    } catch (error) {
      const safeError =
        blockedNavigationError ??
        this.mapCaptureFailure(error, {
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
          durationMs: Date.now() - totalStartedAt,
          errorCode: safeError.code
        },
        {
          adapter: runtime.adapter,
          environment: runtime.environment,
          category: safeError.details?.category ?? null
        }
      );
      return err(safeError);
    } finally {
      await Promise.allSettled([
        page?.close?.().catch(() => undefined),
        context?.close?.().catch(() => undefined),
        browser?.close?.().catch(() => undefined)
      ]);
    }
  }
}
