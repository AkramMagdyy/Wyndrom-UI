import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_NETWORK_POLICY,
  LocalArtifactStorage,
  PlaywrightBrowserCaptureService
} from "@wyndrom/browser-capture";
import {
  ProductionPageCaptureRequestSchema,
  createFoundationFixtureBundle,
  parseConfig
} from "@wyndrom/shared-types";

import { createRealAnalysisRunRequest } from "../packages/analysis-workspace/src/index.js";

const createCaptureRequest = () => {
  const fixture = createFoundationFixtureBundle();

  return ProductionPageCaptureRequestSchema.parse({
    ...fixture.captureRequest,
    targetUrl: "https://nextjs-demo.tailadmin.com/",
    waitStrategy: "domcontentloaded",
    timeoutMs: 45000
  });
};

const createMockPage = () => ({
  goto: vi.fn(async () => undefined),
  waitForSelector: vi.fn(async () => undefined),
  waitForTimeout: vi.fn(async () => undefined),
  addStyleTag: vi.fn(async () => undefined),
  evaluate: vi
    .fn()
    .mockResolvedValueOnce({
      nodes: [
        {
          tagName: "div",
          visible: true,
          inViewport: true,
          opacity: 1,
          bounds: {
            x: 0,
            y: 0,
            width: 100,
            height: 40,
            top: 0,
            right: 100,
            bottom: 40,
            left: 0,
            viewportRelativeBounds: { x: 0, y: 0, width: 100, height: 40 },
            documentRelativeBounds: { x: 0, y: 0, width: 100, height: 40 },
            scrollOffset: { x: 0, y: 0 },
            transformMatrix: [],
            zIndex: "0",
            positionType: "static"
          },
          attributes: {},
          classList: [],
          computedStyles: { overflow: "visible" },
          sourcePath: ["body", "div:nth-of-type(1)"],
          parentSourcePath: ["body"],
          depth: 1,
          clickable: false,
          focusable: false,
          formControl: false,
          disabled: false,
          checked: false,
          selected: false
        }
      ],
      totalVisited: 1,
      nodeLimitReached: false,
      depthLimitReached: false
    })
    .mockResolvedValueOnce("Mock UA")
    .mockResolvedValueOnce(1440)
    .mockResolvedValueOnce(900)
    .mockResolvedValueOnce(0)
    .mockResolvedValueOnce(0),
  screenshot: vi.fn(async () => Buffer.from("png")),
  title: vi.fn(async () => "Dashboard"),
  url: vi.fn(() => "https://nextjs-demo.tailadmin.com/"),
  close: vi.fn(async () => undefined)
});

const createMockBrowser = (page = createMockPage()) => {
  const context = {
    route: vi.fn(async () => undefined),
    newPage: vi.fn(async () => page),
    close: vi.fn(async () => undefined)
  };
  const browser = {
    newContext: vi.fn(async () => context),
    close: vi.fn(async () => undefined)
  };

  return {
    page,
    context,
    browser
  };
};

describe("real capture configuration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  it("threads real-mode wait strategy settings into the analysis run request", () => {
    const config = parseConfig({
      NODE_ENV: "test",
      ANALYSIS_ALLOW_REAL_MODE: "true"
    });

    const request = createRealAnalysisRunRequest(config, {
      projectId: "project_realwebtest",
      productId: "product_realwebtest",
      productionUrl: "https://nextjs-demo.tailadmin.com/",
      figmaFileKey: "FileKey123",
      viewportWidth: 1440,
      viewportHeight: 900,
      captureWaitStrategy: "domcontentloaded",
      captureTimeoutMs: 45000,
      captureFixedDelayMs: 2000,
      captureReadySelector: "[data-ready='true']"
    });

    expect(request.configuration.captureConfiguration).toMatchObject({
      waitStrategy: "domcontentloaded",
      timeoutMs: 45000,
      fixedDelayMs: 2000,
      readySelector: "[data-ready='true']"
    });
    expect(request.configuration.captureConfiguration.waitStrategy).not.toBe(
      "networkidle"
    );
  });

  it("waits for a configured ready selector instead of relying on networkidle", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "wyndrom-playwright-"));
    const fixture = createFoundationFixtureBundle();
    const request = ProductionPageCaptureRequestSchema.parse({
      ...fixture.captureRequest,
      targetUrl: "https://nextjs-demo.tailadmin.com/",
      waitStrategy: "domcontentloaded",
      timeoutMs: 45000,
      waitConditions: [
        {
          type: "SELECTOR_VISIBLE",
          selector: "[data-ready='true']",
          timeoutMs: 45000
        }
      ]
    });

    const page = {
      goto: vi.fn(async () => undefined),
      waitForSelector: vi.fn(async () => undefined),
      waitForTimeout: vi.fn(async () => undefined),
      addStyleTag: vi.fn(async () => undefined),
      evaluate: vi
        .fn()
        .mockResolvedValueOnce({
          nodes: [
            {
              tagName: "div",
              visible: true,
              inViewport: true,
              opacity: 1,
              bounds: {
                x: 0,
                y: 0,
                width: 100,
                height: 40,
                top: 0,
                right: 100,
                bottom: 40,
                left: 0,
                viewportRelativeBounds: { x: 0, y: 0, width: 100, height: 40 },
                documentRelativeBounds: { x: 0, y: 0, width: 100, height: 40 },
                scrollOffset: { x: 0, y: 0 },
                transformMatrix: [],
                zIndex: "0",
                positionType: "static"
              },
              attributes: {},
              classList: [],
              computedStyles: { overflow: "visible" },
              sourcePath: ["body", "div:nth-of-type(1)"],
              parentSourcePath: ["body"],
              depth: 1,
              clickable: false,
              focusable: false,
              formControl: false,
              disabled: false,
              checked: false,
              selected: false
            }
          ],
          totalVisited: 1,
          nodeLimitReached: false,
          depthLimitReached: false
        })
        .mockResolvedValueOnce("Mock UA")
        .mockResolvedValueOnce(1440)
        .mockResolvedValueOnce(900)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0),
      screenshot: vi.fn(async () => Buffer.from("png")),
      title: vi.fn(async () => "Dashboard"),
      url: vi.fn(() => "https://nextjs-demo.tailadmin.com/"),
      close: vi.fn(async () => undefined)
    };
    const context = {
      route: vi.fn(async () => undefined),
      newPage: vi.fn(async () => page),
      close: vi.fn(async () => undefined)
    };
    const browser = {
      newContext: vi.fn(async () => context),
      close: vi.fn(async () => undefined)
    };

    vi.doMock("playwright-core", () => ({
      chromium: {
        launch: vi.fn(async () => browser)
      }
    }));

    const service = new PlaywrightBrowserCaptureService(
      new LocalArtifactStorage(directory),
      {
        requestTimeoutMs: 45000,
        launchTimeoutMs: 10000,
        networkPolicy: {
          ...DEFAULT_NETWORK_POLICY,
          allowedDomains: ["nextjs-demo.tailadmin.com"]
        }
      }
    );

    const result = await service.capture(request);
    await rm(directory, { recursive: true, force: true });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(page.goto).toHaveBeenCalledWith(
      "https://nextjs-demo.tailadmin.com/",
      expect.objectContaining({
        timeout: 45000,
        waitUntil: "domcontentloaded"
      })
    );
    expect(page.waitForSelector).toHaveBeenCalledWith("[data-ready='true']", {
      state: "visible",
      timeout: 45000
    });
    expect(page.waitForTimeout).not.toHaveBeenCalled();
  });

  it("uses a bounded fixed delay when no ready selector is configured", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "wyndrom-playwright-"));
    const fixture = createFoundationFixtureBundle();
    const request = ProductionPageCaptureRequestSchema.parse({
      ...fixture.captureRequest,
      targetUrl: "https://nextjs-demo.tailadmin.com/",
      waitStrategy: "domcontentloaded",
      timeoutMs: 45000,
      waitConditions: [
        {
          type: "FIXED_DELAY",
          delayMs: 2000
        }
      ]
    });

    const page = {
      goto: vi.fn(async () => undefined),
      waitForSelector: vi.fn(async () => undefined),
      waitForTimeout: vi.fn(async () => undefined),
      addStyleTag: vi.fn(async () => undefined),
      evaluate: vi
        .fn()
        .mockResolvedValueOnce({
          nodes: [
            {
              tagName: "div",
              visible: true,
              inViewport: true,
              opacity: 1,
              bounds: {
                x: 0,
                y: 0,
                width: 100,
                height: 40,
                top: 0,
                right: 100,
                bottom: 40,
                left: 0,
                viewportRelativeBounds: { x: 0, y: 0, width: 100, height: 40 },
                documentRelativeBounds: { x: 0, y: 0, width: 100, height: 40 },
                scrollOffset: { x: 0, y: 0 },
                transformMatrix: [],
                zIndex: "0",
                positionType: "static"
              },
              attributes: {},
              classList: [],
              computedStyles: { overflow: "visible" },
              sourcePath: ["body", "div:nth-of-type(1)"],
              parentSourcePath: ["body"],
              depth: 1,
              clickable: false,
              focusable: false,
              formControl: false,
              disabled: false,
              checked: false,
              selected: false
            }
          ],
          totalVisited: 1,
          nodeLimitReached: false,
          depthLimitReached: false
        })
        .mockResolvedValueOnce("Mock UA")
        .mockResolvedValueOnce(1440)
        .mockResolvedValueOnce(900)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0),
      screenshot: vi.fn(async () => Buffer.from("png")),
      title: vi.fn(async () => "Dashboard"),
      url: vi.fn(() => "https://nextjs-demo.tailadmin.com/"),
      close: vi.fn(async () => undefined)
    };
    const context = {
      route: vi.fn(async () => undefined),
      newPage: vi.fn(async () => page),
      close: vi.fn(async () => undefined)
    };
    const browser = {
      newContext: vi.fn(async () => context),
      close: vi.fn(async () => undefined)
    };

    vi.doMock("playwright-core", () => ({
      chromium: {
        launch: vi.fn(async () => browser)
      }
    }));

    const service = new PlaywrightBrowserCaptureService(
      new LocalArtifactStorage(directory),
      {
        requestTimeoutMs: 45000,
        launchTimeoutMs: 10000,
        networkPolicy: {
          ...DEFAULT_NETWORK_POLICY,
          allowedDomains: ["nextjs-demo.tailadmin.com"]
        }
      }
    );

    const result = await service.capture(request);
    await rm(directory, { recursive: true, force: true });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(page.goto).toHaveBeenCalledWith(
      "https://nextjs-demo.tailadmin.com/",
      expect.objectContaining({
        timeout: 45000,
        waitUntil: "domcontentloaded"
      })
    );
    expect(page.waitForSelector).not.toHaveBeenCalled();
    expect(page.waitForTimeout).toHaveBeenCalledWith(2000);
  });

  it("keeps local capture on the existing local browser path", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "wyndrom-playwright-"));
    const request = createCaptureRequest();
    const { browser } = createMockBrowser();
    const launch = vi.fn(async () => browser);

    vi.doMock("playwright-core", () => ({
      chromium: {
        launch
      }
    }));

    const service = new PlaywrightBrowserCaptureService(
      new LocalArtifactStorage(directory),
      {
        requestTimeoutMs: 45000,
        launchTimeoutMs: 10000,
        environment: {
          NODE_ENV: "test"
        },
        networkPolicy: {
          ...DEFAULT_NETWORK_POLICY,
          allowedDomains: ["nextjs-demo.tailadmin.com"]
        }
      }
    );

    const result = await service.capture(request);
    await rm(directory, { recursive: true, force: true });

    expect(result.ok).toBe(true);
    expect(launch).toHaveBeenCalledWith(
      expect.not.objectContaining({
        executablePath: expect.any(String),
        args: expect.any(Array)
      })
    );
  });

  it("selects a serverless-compatible Chromium executable on Vercel", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "wyndrom-playwright-"));
    const request = createCaptureRequest();
    const { browser } = createMockBrowser();
    const launch = vi.fn(async () => browser);

    vi.doMock("playwright-core", () => ({
      chromium: {
        launch
      }
    }));
    vi.doMock("@sparticuz/chromium", () => ({
      default: {
        executablePath: vi.fn(async () => "/tmp/serverless-chromium"),
        args: ["--no-sandbox"],
        headless: true
      }
    }));

    const service = new PlaywrightBrowserCaptureService(
      new LocalArtifactStorage(directory),
      {
        requestTimeoutMs: 45000,
        launchTimeoutMs: 10000,
        environment: {
          NODE_ENV: "test",
          VERCEL: "1"
        },
        networkPolicy: {
          ...DEFAULT_NETWORK_POLICY,
          allowedDomains: ["nextjs-demo.tailadmin.com"]
        }
      }
    );

    const result = await service.capture(request);
    await rm(directory, { recursive: true, force: true });

    expect(result.ok).toBe(true);
    expect(launch).toHaveBeenCalledWith(
      expect.objectContaining({
        executablePath: "/tmp/serverless-chromium",
        args: ["--no-sandbox"],
        headless: true,
        timeout: 10000
      })
    );
  });

  it("maps browser launch failures to a specific safe error code", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "wyndrom-playwright-"));
    const request = createCaptureRequest();

    vi.doMock("playwright-core", () => ({
      chromium: {
        launch: vi.fn(async () => {
          throw new Error("Executable doesn't exist at /tmp/chromium");
        })
      }
    }));

    const service = new PlaywrightBrowserCaptureService(
      new LocalArtifactStorage(directory),
      {
        requestTimeoutMs: 45000,
        launchTimeoutMs: 10000,
        networkPolicy: {
          ...DEFAULT_NETWORK_POLICY,
          allowedDomains: ["nextjs-demo.tailadmin.com"]
        }
      }
    );

    const result = await service.capture(request);
    await rm(directory, { recursive: true, force: true });

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("CAPTURE_BROWSER_LAUNCH_FAILED");
    expect(result.error.details?.safeCauseSummary).toBe(
      "No compatible Chromium executable was available for the current runtime."
    );
  });

  it("maps navigation failures to a specific safe error code", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "wyndrom-playwright-"));
    const request = createCaptureRequest();
    const { page, browser } = createMockBrowser();
    page.goto.mockRejectedValueOnce(new Error("Navigation failed"));

    vi.doMock("playwright-core", () => ({
      chromium: {
        launch: vi.fn(async () => browser)
      }
    }));

    const service = new PlaywrightBrowserCaptureService(
      new LocalArtifactStorage(directory),
      {
        requestTimeoutMs: 45000,
        launchTimeoutMs: 10000,
        networkPolicy: {
          ...DEFAULT_NETWORK_POLICY,
          allowedDomains: ["nextjs-demo.tailadmin.com"]
        }
      }
    );

    const result = await service.capture(request);
    await rm(directory, { recursive: true, force: true });

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("CAPTURE_NAVIGATION_FAILED");
  });

  it("maps timeout failures to a specific safe error code", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "wyndrom-playwright-"));
    const request = createCaptureRequest();
    const { page, browser } = createMockBrowser();
    const timeoutError = new Error("Timeout while waiting for selector");
    timeoutError.name = "TimeoutError";
    page.waitForTimeout.mockRejectedValueOnce(timeoutError);

    vi.doMock("playwright-core", () => ({
      chromium: {
        launch: vi.fn(async () => browser)
      }
    }));

    const service = new PlaywrightBrowserCaptureService(
      new LocalArtifactStorage(directory),
      {
        requestTimeoutMs: 45000,
        launchTimeoutMs: 10000,
        networkPolicy: {
          ...DEFAULT_NETWORK_POLICY,
          allowedDomains: ["nextjs-demo.tailadmin.com"]
        }
      }
    );

    const delayedRequest = ProductionPageCaptureRequestSchema.parse({
      ...request,
      waitConditions: [{ type: "FIXED_DELAY", delayMs: 2000 }]
    });
    const result = await service.capture(delayedRequest);
    await rm(directory, { recursive: true, force: true });

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("CAPTURE_WAIT_TIMEOUT");
  });

  it("cleans up browser resources after success and failure", async () => {
    const successDirectory = await mkdtemp(path.join(os.tmpdir(), "wyndrom-playwright-"));
    const failureDirectory = await mkdtemp(path.join(os.tmpdir(), "wyndrom-playwright-"));
    const request = createCaptureRequest();

    const successMocks = createMockBrowser();
    vi.doMock("playwright-core", () => ({
      chromium: {
        launch: vi.fn(async () => successMocks.browser)
      }
    }));

    const successService = new PlaywrightBrowserCaptureService(
      new LocalArtifactStorage(successDirectory),
      {
        requestTimeoutMs: 45000,
        launchTimeoutMs: 10000,
        networkPolicy: {
          ...DEFAULT_NETWORK_POLICY,
          allowedDomains: ["nextjs-demo.tailadmin.com"]
        }
      }
    );

    const successResult = await successService.capture(request);
    expect(successResult.ok).toBe(true);
    expect(successMocks.page.close).toHaveBeenCalledTimes(1);
    expect(successMocks.context.close).toHaveBeenCalledTimes(1);
    expect(successMocks.browser.close).toHaveBeenCalledTimes(1);

    vi.resetModules();
    const failureMocks = createMockBrowser();
    failureMocks.page.goto.mockRejectedValueOnce(new Error("Navigation failed"));
    vi.doMock("playwright-core", () => ({
      chromium: {
        launch: vi.fn(async () => failureMocks.browser)
      }
    }));

    const failureService = new PlaywrightBrowserCaptureService(
      new LocalArtifactStorage(failureDirectory),
      {
        requestTimeoutMs: 45000,
        launchTimeoutMs: 10000,
        networkPolicy: {
          ...DEFAULT_NETWORK_POLICY,
          allowedDomains: ["nextjs-demo.tailadmin.com"]
        }
      }
    );

    const failureResult = await failureService.capture(request);
    expect(failureResult.ok).toBe(false);
    expect(failureMocks.page.close).toHaveBeenCalledTimes(1);
    expect(failureMocks.context.close).toHaveBeenCalledTimes(1);
    expect(failureMocks.browser.close).toHaveBeenCalledTimes(1);

    await rm(successDirectory, { recursive: true, force: true });
    await rm(failureDirectory, { recursive: true, force: true });
  });
});
