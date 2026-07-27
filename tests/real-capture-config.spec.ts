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
        .mockResolvedValueOnce([
          {
            tagName: "div",
            visible: true,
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
            sourcePath: ["html", "body", "div"]
          }
        ])
        .mockResolvedValueOnce("Mock UA")
        .mockResolvedValueOnce(1440)
        .mockResolvedValueOnce(900)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0),
      screenshot: vi.fn(async () => Buffer.from("png")),
      title: vi.fn(async () => "Dashboard"),
      url: vi.fn(() => "https://nextjs-demo.tailadmin.com/")
    };
    const context = {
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
        .mockResolvedValueOnce([
          {
            tagName: "div",
            visible: true,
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
            sourcePath: ["html", "body", "div"]
          }
        ])
        .mockResolvedValueOnce("Mock UA")
        .mockResolvedValueOnce(1440)
        .mockResolvedValueOnce(900)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0),
      screenshot: vi.fn(async () => Buffer.from("png")),
      title: vi.fn(async () => "Dashboard"),
      url: vi.fn(() => "https://nextjs-demo.tailadmin.com/")
    };
    const context = {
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
});
