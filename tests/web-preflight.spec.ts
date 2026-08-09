import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type {
  getRealModePreflightReport as GetRealModePreflightReport,
  prepareRealModeExecution as PrepareRealModeExecution,
  resolveRealInputFromEnvironment as ResolveRealInputFromEnvironment,
  validateFigmaSourceAccess as ValidateFigmaSourceAccess
} from "../apps/web/src/lib/analysis-dashboard";

vi.mock("server-only", () => ({}));

const createJsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json"
    }
  });

let validateFigmaSourceAccess: typeof ValidateFigmaSourceAccess;
let resolveRealInputFromEnvironment: typeof ResolveRealInputFromEnvironment;
let getRealModePreflightReport: typeof GetRealModePreflightReport;
let prepareRealModeExecution: typeof PrepareRealModeExecution;
const originalEnv = { ...process.env };

beforeAll(async () => {
  ({
    validateFigmaSourceAccess,
    resolveRealInputFromEnvironment,
    getRealModePreflightReport,
    prepareRealModeExecution
  } = await import("../apps/web/src/lib/analysis-dashboard"));
});

describe("web preflight Figma access", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    process.env = { ...originalEnv };
  });

  it("marks Figma source access as pass on HTTP 200", async () => {
    const fetchMock = vi.fn(async () => createJsonResponse(200, { name: "Design system" }));
    vi.stubGlobal("fetch", fetchMock);

    const check = await validateFigmaSourceAccess({
      apiBaseUrl: "https://api.figma.com",
      fileKey: "AbC123xyz",
      accessToken: "top-secret-token"
    });

    expect(check).toEqual({
      name: "Figma source access",
      status: "pass",
      detail:
        "The configured Figma source is reachable with the current credential (HTTP 200)."
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.figma.com/v1/files/AbC123xyz?depth=1",
      expect.objectContaining({
        headers: {
          "X-Figma-Token": "top-secret-token"
        }
      })
    );
  });

  it("surfaces safe structured diagnostics on access failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => createJsonResponse(404, { hidden: true })));

    const check = await validateFigmaSourceAccess({
      apiBaseUrl: "https://api.figma.com",
      fileKey: "AbC123xyz",
      accessToken: "top-secret-token"
    });

    expect(check.name).toBe("Figma source access");
    expect(check.status).toBe("fail");
    expect(check.detail).toContain("The configured Figma resource was not found.");
    expect(check.detail).toContain("HTTP 404");
    expect(check.detail).toContain("category: figma_not_found");
    expect(check.detail).toContain("retryable: no");
    expect(check.detail).not.toContain("top-secret-token");
  });

  it("resolves identical real-mode configuration for preflight and execution", async () => {
    process.env.WYNDROM_TEST_PROJECT_ID = "project_prod_dashboard";
    process.env.WYNDROM_TEST_PRODUCT_ID = "product_prod_dashboard";
    process.env.WYNDROM_TEST_PRODUCTION_URL = "https://example.com/dashboard";
    process.env.WYNDROM_TEST_VIEWPORT_WIDTH = "1600";
    process.env.WYNDROM_TEST_VIEWPORT_HEIGHT = "900";
    process.env.WYNDROM_TEST_CAPTURE_WAIT_STRATEGY = "domcontentloaded";
    process.env.WYNDROM_TEST_CAPTURE_TIMEOUT_MS = "45000";
    process.env.WYNDROM_TEST_CAPTURE_FIXED_DELAY_MS = "2000";
    process.env.WYNDROM_TEST_CAPTURE_READY_SELECTOR = "[data-ready='true']";
    process.env.WYNDROM_TEST_FIGMA_FILE_KEY = "FileKey123";
    process.env.WYNDROM_TEST_AUTH_REFERENCE_ID = "vault://auth/reference";
    process.env.FIGMA_ACCESS_TOKEN = "top-secret-token";
    process.env.ANALYSIS_ALLOW_REAL_MODE = "true";

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);

        if (url === "https://example.com/dashboard") {
          return createJsonResponse(200, {});
        }

        if (url === "https://api.figma.com/v1/files/FileKey123?depth=1") {
          return createJsonResponse(200, { name: "Design system" });
        }

        throw new Error(`Unexpected request: ${url}`);
      })
    );

    const resolvedInput = resolveRealInputFromEnvironment();
    const preparation = await prepareRealModeExecution();
    const preflight = await getRealModePreflightReport();

    expect(resolvedInput).toEqual(preparation.input);
    expect(resolvedInput).toMatchObject({
      projectId: "project_prod_dashboard",
      productId: "product_prod_dashboard",
      productionUrl: "https://example.com/dashboard",
      figmaFileKey: "FileKey123",
      viewportWidth: 1600,
      viewportHeight: 900,
      captureWaitStrategy: "domcontentloaded",
      captureTimeoutMs: 45000,
      captureFixedDelayMs: 2000,
      captureReadySelector: "[data-ready='true']",
      authenticationReferenceId: "vault://auth/reference"
    });
    expect(preparation.preflight.ready).toBe(true);
    expect(preparation.preflight.resolvedInput).toEqual({
      projectId: "project_prod_dashboard",
      productId: "product_prod_dashboard",
      productionUrl: "https://example.com/dashboard",
      figmaFileKey: "FileKey123",
      viewportWidth: 1600,
      viewportHeight: 900,
      captureWaitStrategy: "domcontentloaded",
      captureTimeoutMs: 45000,
      captureFixedDelayMs: 2000,
      captureReadySelector: "[data-ready='true']",
      authenticationReferenceConfigured: true
    });
    expect(preflight.resolvedInput).toEqual(preparation.preflight.resolvedInput);
  });

  it("does not fall back to localhost or fixture identifiers in real-mode resolution", () => {
    delete process.env.WYNDROM_TEST_PROJECT_ID;
    delete process.env.WYNDROM_TEST_PRODUCT_ID;
    delete process.env.WYNDROM_TEST_PRODUCTION_URL;
    delete process.env.ANALYSIS_PROJECT_ID;
    delete process.env.ANALYSIS_PRODUCT_ID;
    delete process.env.ANALYSIS_PRODUCTION_URL;

    const resolvedInput = resolveRealInputFromEnvironment();

    expect(resolvedInput.projectId).not.toBe("project_localhostweb");
    expect(resolvedInput.productId).not.toBe("product_localhostweb");
    expect(resolvedInput.productionUrl).not.toBe("http://127.0.0.1:4017");
  });

  it("prefers validated runtime overrides over environment fallbacks", async () => {
    process.env.WYNDROM_TEST_PROJECT_ID = "project_env";
    process.env.WYNDROM_TEST_PRODUCT_ID = "product_env";
    process.env.WYNDROM_TEST_PRODUCTION_URL = "https://env.example.com";
    process.env.WYNDROM_TEST_FIGMA_FILE_KEY = "EnvFileKey123";
    process.env.FIGMA_ACCESS_TOKEN = "top-secret-token";
    process.env.ANALYSIS_ALLOW_REAL_MODE = "true";

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);

        if (url === "https://runtime.example.com/dashboard") {
          return createJsonResponse(200, {});
        }

        if (url === "https://api.figma.com/v1/files/RuntimeFileKey123?depth=1") {
          return createJsonResponse(200, { name: "Runtime design system" });
        }

        throw new Error(`Unexpected request: ${url}`);
      })
    );

    const report = await getRealModePreflightReport({
      productionUrl: "https://runtime.example.com/dashboard",
      figmaFileKey: "RuntimeFileKey123"
    });

    expect(report.resolvedInput.productionUrl).toBe(
      "https://runtime.example.com/dashboard"
    );
    expect(report.resolvedInput.figmaFileKey).toBe("RuntimeFileKey123");
  });

  it("keeps analysis preflight ready in preview when durable generation storage is unavailable", async () => {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "preview";
    process.env.WYNDROM_TEST_PROJECT_ID = "project_preview";
    process.env.WYNDROM_TEST_PRODUCT_ID = "product_preview";
    process.env.WYNDROM_TEST_PRODUCTION_URL = "https://preview.example.com";
    process.env.WYNDROM_TEST_FIGMA_FILE_KEY = "PreviewFileKey123";
    process.env.FIGMA_ACCESS_TOKEN = "top-secret-token";
    process.env.ANALYSIS_ALLOW_REAL_MODE = "true";
    delete process.env.FIGMA_GENERATION_REDIS_URL;
    delete process.env.FIGMA_GENERATION_REDIS_TOKEN;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);

        if (url === "https://preview.example.com") {
          return createJsonResponse(200, {});
        }

        if (url === "https://api.figma.com/v1/files/PreviewFileKey123?depth=1") {
          return createJsonResponse(200, { name: "Preview design system" });
        }

        throw new Error(`Unexpected request: ${url}`);
      })
    );

    const report = await getRealModePreflightReport();

    expect(report.ready).toBe(true);
    expect(
      report.checks.find((check) => check.name === "Generation job storage")
    ).toEqual({
      name: "Generation job storage",
      status: "warning",
      detail: "Figma generation storage is not configured for this deployment."
    });
  });
});
