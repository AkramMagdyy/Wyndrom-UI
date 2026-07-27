import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_NETWORK_POLICY,
  FixtureBrowserCaptureService,
  LocalArtifactStorage,
  validateCaptureUrl
} from "@wyndrom/browser-capture";
import {
  ProductionPageCaptureRequestSchema,
  createFoundationFixtureBundle
} from "@wyndrom/shared-types";

const createService = async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "wyndrom-capture-"));
  return {
    directory,
    service: new FixtureBrowserCaptureService({
      artifactStorage: new LocalArtifactStorage(directory)
    })
  };
};

describe("validateCaptureUrl", () => {
  it("blocks private hosts by default", () => {
    const result = validateCaptureUrl("http://127.0.0.1:3000", DEFAULT_NETWORK_POLICY);
    expect(result.ok).toBe(false);
  });

  it("allows configured production-like domains", () => {
    const result = validateCaptureUrl("https://fleet.example.com/fixtures/form", {
      ...DEFAULT_NETWORK_POLICY,
      allowedDomains: ["fleet.example.com"]
    });
    expect(result.ok).toBe(true);
  });
});

describe("FixtureBrowserCaptureService", () => {
  it("captures a full-page fixture with artifacts and summary", async () => {
    const { service, directory } = await createService();
    const fixtures = createFoundationFixtureBundle();
    const request = ProductionPageCaptureRequestSchema.parse({
      ...fixtures.captureRequest,
      targetUrl: "https://fleet.example.com/fixtures/table",
      captureMode: "FULL_PAGE"
    });

    const result = await service.capture(request);
    await rm(directory, { recursive: true, force: true });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.artifacts.some((artifact) => artifact.type === "VIEWPORT_SCREENSHOT")).toBe(
      true
    );
    expect(result.value.artifacts.some((artifact) => artifact.type === "FULL_PAGE_SCREENSHOT")).toBe(
      true
    );
    expect(result.value.summary?.structuralCoverage.totalElementsCaptured).toBeGreaterThan(0);
    expect(result.value.summary?.semanticCoverage.buttons).toBeGreaterThanOrEqual(1);
  });

  it("redacts sensitive text according to policy", async () => {
    const { service, directory } = await createService();
    const fixtures = createFoundationFixtureBundle();
    const request = ProductionPageCaptureRequestSchema.parse({
      ...fixtures.captureRequest,
      targetUrl: "https://fleet.example.com/fixtures/privacy",
      sensitiveDataPolicy: {
        textPolicy: "MASK_MATCHING_PATTERNS",
        patterns: [],
        maskSelectors: [],
        redactQueryParams: true
      }
    });

    const result = await service.capture(request);
    await rm(directory, { recursive: true, force: true });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const combinedText = result.value.elements
      .map((element) => element.textContent ?? "")
      .join(" ");

    expect(combinedText).not.toContain("ops@example.com");
    expect(combinedText).toContain("[REDACTED_EMAIL]");
  });

  it("records partial failures for inaccessible complex structures", async () => {
    const { service, directory } = await createService();
    const fixtures = createFoundationFixtureBundle();
    const request = ProductionPageCaptureRequestSchema.parse({
      ...fixtures.captureRequest,
      targetUrl: "https://fleet.example.com/fixtures/complex",
      captureMode: "VIEWPORT"
    });

    const result = await service.capture(request);
    await rm(directory, { recursive: true, force: true });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.status).toBe("PARTIALLY_COMPLETED");
    expect(result.value.failures.length).toBeGreaterThan(0);
    expect(result.value.warnings.some((warning) => warning.includes("iframe"))).toBe(true);
  });
});
