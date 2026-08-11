import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { HttpFigmaApiClient } from "../packages/figma-catalog/src/internal/client.js";
import { parseConfig } from "../packages/shared-types/src/index.js";
import { createRealAnalysisRunRequest } from "../packages/analysis-workspace/src/index.js";
import {
  buildRealModeRequestPath
} from "../apps/web/src/lib/analysis-interface.js";
import {
  resolveRealInputFromEnvironment
} from "../apps/web/src/lib/analysis-dashboard.js";

const ORIGINAL_ENV = { ...process.env };

describe("real source binding", () => {
  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.restoreAllMocks();
  });

  it("prefers user-submitted Design System and destination URLs over test defaults", () => {
    process.env.WYNDROM_TEST_PRODUCTION_URL = "https://env.example.com/";
    process.env.WYNDROM_TEST_FIGMA_FILE_KEY = "EnvDefaultKey";
    process.env.WYNDROM_TEST_DESTINATION_FIGMA_URL =
      "https://www.figma.com/design/EnvDestinationKey/Env-Destination";

    const resolved = resolveRealInputFromEnvironment({
      projectId: "project_realwebtest",
      productId: "product_realwebtest",
      productionUrl: "https://submitted.example.com/",
      figmaLink: "https://www.figma.com/design/RealSourceKey123/Tepra-System",
      destinationLink:
        "https://www.figma.com/design/RealDestination456/Generated-File"
    });

    expect(resolved.productionUrl).toBe("https://submitted.example.com/");
    expect(resolved.figmaLink).toBe(
      "https://www.figma.com/design/RealSourceKey123/Tepra-System"
    );
    expect(resolved.figmaFileKey).toBe("RealSourceKey123");
    expect(resolved.destinationLink).toBe(
      "https://www.figma.com/design/RealDestination456/Generated-File"
    );
    expect(resolved.destinationFileKey).toBe("RealDestination456");
    expect(resolved.sourceBinding.source).toBe("USER_SUBMITTED");
    expect(resolved.sourceDefaultUsed).toBe(false);
  });

  it("marks development defaults when no user-submitted Figma source exists", () => {
    process.env.WYNDROM_TEST_PROJECT_ID = "project_realwebtest";
    process.env.WYNDROM_TEST_PRODUCT_ID = "product_realwebtest";
    process.env.WYNDROM_TEST_PRODUCTION_URL = "https://env.example.com/";
    process.env.WYNDROM_TEST_FIGMA_FILE_KEY = "EnvDefaultKey";

    const resolved = resolveRealInputFromEnvironment();

    expect(resolved.figmaLink).toBe("https://www.figma.com/design/EnvDefaultKey");
    expect(resolved.figmaFileKey).toBe("EnvDefaultKey");
    expect(resolved.sourceBinding.source).toBe("DEVELOPMENT_DEFAULT");
    expect(resolved.sourceDefaultUsed).toBe(true);
  });

  it("includes figmaLink in the real-mode request path", () => {
    const path = buildRealModeRequestPath("/api/analysis/real", {
      productionUrl: "https://submitted.example.com/",
      figmaLink: "https://www.figma.com/design/RealSourceKey123/Tepra-System",
      figmaFileKey: "RealSourceKey123",
      destinationLink:
        "https://www.figma.com/design/RealDestination456/Generated-File",
      destinationFileKey: "RealDestination456"
    });

    expect(path).toContain("figmaLink=");
    expect(decodeURIComponent(path)).toContain(
      "https://www.figma.com/design/RealSourceKey123/Tepra-System"
    );
  });

  it("creates unique real run IDs and persists the source binding", () => {
    const config = parseConfig({
      NODE_ENV: "test",
      ANALYSIS_ALLOW_REAL_MODE: "true"
    });

    const first = resolveRealInputFromEnvironment({
      projectId: "project_realwebtest",
      productId: "product_realwebtest",
      productionUrl: "https://submitted.example.com/",
      figmaLink: "https://www.figma.com/design/RealSourceKey123/Tepra-System"
    });
    const second = resolveRealInputFromEnvironment({
      projectId: "project_realwebtest",
      productId: "product_realwebtest",
      productionUrl: "https://submitted.example.com/",
      figmaLink: "https://www.figma.com/design/AnotherSource456/Another-System"
    });

    const firstRequest = createRealAnalysisRunRequest(config, first);
    const secondRequest = createRealAnalysisRunRequest(config, second);

    expect(firstRequest.analysisRunId).not.toBe(secondRequest.analysisRunId);
    expect(firstRequest.configuration.realSourceBinding?.designSystem.fileKey).toBe(
      "RealSourceKey123"
    );
    expect(secondRequest.configuration.realSourceBinding?.designSystem.fileKey).toBe(
      "AnotherSource456"
    );
  });

  it("preserves destination binding in the run request when only the real source binding provides it", () => {
    const config = parseConfig({
      NODE_ENV: "test",
      ANALYSIS_ALLOW_REAL_MODE: "true"
    });

    const input = resolveRealInputFromEnvironment({
      projectId: "project_realwebtest",
      productId: "product_realwebtest",
      productionUrl: "https://submitted.example.com/",
      figmaLink: "https://www.figma.com/design/RealSourceKey123/Tepra-System",
      destinationLink:
        "https://www.figma.com/design/RealDestination456/Generated-File"
    });

    const request = createRealAnalysisRunRequest(config, {
      ...input,
      destinationFigma: undefined
    });

    expect(request.configuration.realSourceBinding?.destination?.fileKey).toBe(
      "RealDestination456"
    );
    expect(request.configuration.destinationFigma?.fileKey).toBe("RealDestination456");
    expect(request.configuration.destinationFigma?.normalizedUrl).toBe(
      "https://www.figma.com/design/RealDestination456/Generated-File"
    );
  });

  it("sends X-Figma-Token and classifies a missing Design System file safely", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ err: "not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpFigmaApiClient({
      apiBaseUrl: "https://api.figma.test",
      accessToken: "secret-token",
      requestTimeoutMs: 1000,
      maxRetries: 0
    });

    const result = await client.validateFileAccess("RealSourceKey123");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: {
        "X-Figma-Token": "secret-token"
      }
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("FIGMA_RESOURCE_NOT_FOUND");
      expect(result.error.details?.httpStatus).toBe(404);
    }
  });
});
