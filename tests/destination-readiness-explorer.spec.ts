import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  filterDestinationReadinessResults,
  getDestinationReadinessResults,
  getDestinationReadinessSummary,
  getSelectedDestinationReadinessResult
} from "../apps/web/src/lib/analysis-interface.ts";
import AnalysisWorkspace from "../apps/web/src/app/analysis/analysis-workspace.tsx";
import type { DashboardSnapshot } from "../apps/web/src/lib/analysis-dashboard.ts";
import { projectDashboardSnapshot } from "../apps/web/src/lib/analysis-dashboard.ts";
import {
  createFixtureAnalysisRunRequest,
  createFixtureAnalysisWorkspace
} from "../packages/analysis-workspace/src/index.js";
import { parseConfig } from "@wyndrom/shared-types";

vi.mock("server-only", () => ({}));

const createConfig = () =>
  parseConfig({
    NODE_ENV: "test",
    ANALYSIS_OUTPUT_DIRECTORY: ".artifacts/test-analysis",
    ANALYSIS_ENABLE_JSON_EXPORT: "true",
    ANALYSIS_ENABLE_MARKDOWN_EXPORT: "true",
    ANALYSIS_ALLOW_REAL_MODE: "false"
  });

const getFixtureSnapshot = async (): Promise<DashboardSnapshot> => {
  const config = createConfig();
  const workspace = createFixtureAnalysisWorkspace(config);
  const request = createFixtureAnalysisRunRequest(config);
  const created = await workspace.createRun(request);

  if (!created.ok) {
    throw created.error;
  }

  const result = await workspace.run(created.value.id);

  if (!result.ok) {
    throw result.error;
  }

  return projectDashboardSnapshot(result.value);
};

const renderWorkspace = async (
  props: React.ComponentProps<typeof AnalysisWorkspace>
) => renderToStaticMarkup(React.createElement(AnalysisWorkspace, props));

describe("destination readiness explorer", () => {
  it("returns fixture destination readiness results with aligned summary totals", async () => {
    const snapshot = await getFixtureSnapshot();
    const summary = getDestinationReadinessSummary(snapshot);
    const results = getDestinationReadinessResults(snapshot);

    expect(summary).not.toBeNull();
    expect(results.length).toBeGreaterThan(0);
    expect(
      (summary?.readyComponents ?? 0) +
        (summary?.readyWithUnverifiedLibraryAccess ?? 0) +
        (summary?.blockedLocalOnly ?? 0) +
        (summary?.blockedMissingComponentKey ?? 0) +
        (summary?.blockedLibraryUnavailable ?? 0) +
        (summary?.reviewRequired ?? 0) +
        (summary?.unresolved ?? 0) +
        (summary?.notApplicable ?? 0)
    ).toBe(results.length);
  });

  it("keeps destination readiness rows safe, bounded, and secret-free", async () => {
    const snapshot = await getFixtureSnapshot();
    const results = getDestinationReadinessResults(snapshot);
    const serialized = JSON.stringify({
      summary: snapshot.destinationReadinessSummary,
      results
    });

    expect(
      results.every((item) => {
        return (
          item.structureName.length <= 100 &&
          item.searchableText.length <= 280 &&
          item.blockingReasons.length <= 4 &&
          item.warnings.length <= 4
        );
      })
    ).toBe(true);
    expect(serialized).not.toContain("authorization");
    expect(serialized).not.toContain("cookie");
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("password");
  });

  it("filters destination readiness results by search query", async () => {
    const snapshot = await getFixtureSnapshot();
    const results = getDestinationReadinessResults(snapshot);
    const target = results.find((item) => item.structureName.length > 4) ?? results[0];
    const filtered = filterDestinationReadinessResults(results, {
      searchQuery: target?.structureName.slice(0, 4) ?? "",
      status: "all",
      publication: "all",
      blockingOnly: false
    });

    expect(target).toBeTruthy();
    expect(filtered.some((item) => item.resolutionId === target?.resolutionId)).toBe(true);
  });

  it("filters destination readiness results by status", async () => {
    const snapshot = await getFixtureSnapshot();
    const results = getDestinationReadinessResults(snapshot);
    const target = results.find((item) => item.destinationStatus.startsWith("BLOCKED"));
    const filtered = filterDestinationReadinessResults(results, {
      searchQuery: "",
      status: "blocked",
      publication: "all",
      blockingOnly: false
    });

    expect(target).toBeTruthy();
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((item) => item.destinationStatus.startsWith("BLOCKED"))).toBe(
      true
    );
  });

  it("filters destination readiness results by publication status and blocking only", async () => {
    const snapshot = await getFixtureSnapshot();
    const results = getDestinationReadinessResults(snapshot);
    const blockedPublished = results.find(
      (item) =>
        item.destinationStatus.startsWith("BLOCKED") &&
        item.publicationStatus === "PUBLISHED"
    );
    const filtered = filterDestinationReadinessResults(results, {
      searchQuery: "",
      status: "all",
      publication: "published",
      blockingOnly: true
    });

    expect(blockedPublished).toBeTruthy();
    expect(filtered.some((item) => item.resolutionId === blockedPublished?.resolutionId)).toBe(
      true
    );
    expect(filtered.every((item) => item.publicationStatus === "PUBLISHED")).toBe(true);
    expect(filtered.every((item) => item.destinationStatus.startsWith("BLOCKED"))).toBe(
      true
    );
  });

  it("treats unverified publication states as unknown for safe filtering", async () => {
    const snapshot = await getFixtureSnapshot();
    const published = snapshot.destinationReadinessResults?.[0];
    expect(published).toBeDefined();
    if (!published) {
      return;
    }

    const augmentedSnapshot: DashboardSnapshot = {
      ...snapshot,
      destinationReadinessResults: [
        published,
        {
          ...published,
          resolutionId: `${published.resolutionId}_unverified`,
          publicationStatus: "UNVERIFIED",
          searchableText: `${published.searchableText} unverified`
        }
      ]
    };

    const filtered = filterDestinationReadinessResults(
      getDestinationReadinessResults(augmentedSnapshot),
      {
        searchQuery: "",
        status: "all",
        publication: "unknown",
        blockingOnly: false
      }
    );

    expect(filtered.some((item) => item.publicationStatus === "UNVERIFIED")).toBe(true);
    expect(
      filtered.every((item) =>
        ["UNKNOWN", "UNVERIFIED", "INVALID"].includes(item.publicationStatus)
      )
    ).toBe(true);
  });

  it("selects a destination readiness row safely", async () => {
    const snapshot = await getFixtureSnapshot();
    const results = getDestinationReadinessResults(snapshot);
    const selected = getSelectedDestinationReadinessResult(
      results,
      results[0]?.resolutionId ?? null
    );

    expect(selected).not.toBeNull();
    expect(selected?.resolutionId).toBe(results[0]?.resolutionId);
  });

  it("renders the destination readiness tab with summary, filters, and details", async () => {
    const snapshot = await getFixtureSnapshot();
    const selectedId = snapshot.destinationReadinessResults?.[0]?.resolutionId ?? null;
    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: snapshot,
      initialSelectedTab: "destination-readiness",
      initialSelectedDestinationReadinessId: selectedId
    });

    expect(markup).toContain("Destination Readiness");
    expect(markup).toContain("Destination file");
    expect(markup).toContain("Search destination readiness results");
    expect(markup).toContain("Filter destination readiness by status");
    expect(markup).toContain("Filter destination readiness by publication status");
    expect(markup).toContain("Blocking only");
    expect(markup).toContain("Destination readiness details");
    expect(markup).toContain("Cross-file generation is currently blocked.");
  });

  it("keeps older runs backward compatible when destination readiness is missing", async () => {
    const snapshot = await getFixtureSnapshot();
    const legacySnapshot = { ...snapshot };
    delete legacySnapshot.destinationReadinessSummary;
    delete legacySnapshot.destinationReadinessResults;

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: legacySnapshot,
      initialSelectedTab: "destination-readiness"
    });

    expect(markup).toContain("Destination Readiness details are not available yet.");
  });

  it("renders the NOT_CONFIGURED compatibility state when no destination file was supplied", async () => {
    const snapshot = await getFixtureSnapshot();
    const notConfiguredSnapshot: DashboardSnapshot = {
      ...snapshot,
      destinationReadinessSummary: {
        overallStatus: "NOT_CONFIGURED",
        destinationFileName: undefined,
        normalizedUrl: "Not configured",
        readAccess: "UNKNOWN",
        writeReadiness: "NOT_AVAILABLE",
        sameAsDesignSystem: false,
        sourceLibraryStatus: "PUBLISHED_READY",
        destinationLibraryAvailability: "NOT_APPLICABLE",
        destinationLibraryVerified: false,
        destinationLibraryExplanation: "Destination file was not provided.",
        readyComponents: 0,
        readyWithUnverifiedLibraryAccess: 0,
        blockedLocalOnly: 0,
        blockedMissingComponentKey: 0,
        blockedLibraryUnavailable: 0,
        reviewRequired: 0,
        unresolved: 0,
        notApplicable: 0,
        readableDestination: false,
        crossFilePotential: false,
        truncated: false,
        diagnostics: []
      },
      destinationReadinessResults: []
    };

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: notConfiguredSnapshot,
      initialSelectedTab: "destination-readiness"
    });

    expect(markup).toContain("Destination file not configured.");
    expect(markup).toContain("cross-file Figma readiness");
  });

  it("renders the destination-binding-lost compatibility state safely", async () => {
    const snapshot = await getFixtureSnapshot();
    const bindingLostSnapshot: DashboardSnapshot = {
      ...snapshot,
      destinationReadinessSummary: {
        overallStatus: "NOT_CONFIGURED",
        destinationFileName: undefined,
        normalizedUrl: "Not configured",
        readAccess: "UNKNOWN",
        writeReadiness: "NOT_AVAILABLE",
        sameAsDesignSystem: false,
        sourceLibraryStatus: "PUBLISHED_READY",
        destinationLibraryAvailability: "NOT_APPLICABLE",
        destinationLibraryVerified: false,
        destinationLibraryExplanation: "Destination binding was lost.",
        readyComponents: 0,
        readyWithUnverifiedLibraryAccess: 0,
        blockedLocalOnly: 0,
        blockedMissingComponentKey: 0,
        blockedLibraryUnavailable: 0,
        reviewRequired: 0,
        unresolved: 0,
        notApplicable: 0,
        readableDestination: false,
        crossFilePotential: false,
        truncated: false,
        diagnostics: [
          {
            code: "DESTINATION_BINDING_LOST",
            severity: "ERROR",
            stage: "URL_VALIDATION",
            message:
              "Wyndrom lost the Destination File connection. Reconnect the file to continue.",
            retryable: false
          }
        ]
      },
      destinationReadinessResults: []
    };

    const markup = await renderWorkspace({
      nodeEnv: "production",
      initialSnapshot: bindingLostSnapshot,
      initialSelectedTab: "destination-readiness"
    });

    expect(markup).toContain("Destination file connection lost.");
    expect(markup).toContain(
      "Wyndrom lost the Destination File connection. Reconnect the file to continue."
    );
  });
});
