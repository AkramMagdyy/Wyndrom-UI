import { describe, expect, it } from "vitest";

import {
  buildDesignSystemDiscoveryArtifact,
  FixtureFigmaApiClient,
  FigmaCatalogScannerService,
  createFixtureFigmaSourceBundle,
  createFixtureScanRequest,
  createStructuralFingerprint
} from "@wyndrom/figma-catalog";
import {
  InMemoryFigmaCatalogAuditRepository,
  InMemoryFigmaCatalogRepository,
  InMemoryFigmaCatalogScanRepository
} from "@wyndrom/persistence";
import {
  CURRENT_SCHEMA_VERSION,
  DomainError as SharedDomainError,
  createStableId,
  type DomainError,
  type Result
} from "@wyndrom/shared-types";

const createScanner = () => {
  const repositories = {
    catalogs: new InMemoryFigmaCatalogRepository(),
    scans: new InMemoryFigmaCatalogScanRepository(),
    audits: new InMemoryFigmaCatalogAuditRepository()
  };

  return {
    scanner: new FigmaCatalogScannerService(new FixtureFigmaApiClient(), repositories),
    repositories
  };
};

describe("FigmaCatalogScannerService", () => {
  it("scans a fixture design system into a searchable catalog and audit", async () => {
    const { scanner } = createScanner();
    const result = await scanner.scan(createFixtureScanRequest());

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.scanResult.status).toBe("PARTIALLY_COMPLETED");
    expect(result.value.catalog.components.length).toBeGreaterThanOrEqual(5);
    expect(result.value.catalog.componentSets.length).toBe(1);
    expect(result.value.catalog.variables.length).toBeGreaterThanOrEqual(6);
    expect(result.value.audit.findings.length).toBeGreaterThan(0);
  });

  it("supports deterministic search filters", async () => {
    const { scanner } = createScanner();
    const scanResult = await scanner.scan(createFixtureScanRequest());
    expect(scanResult.ok).toBe(true);
    if (!scanResult.ok) {
      return;
    }

    const searchResult = await scanner.search({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: "search_buttonquery",
      catalogId: scanResult.value.catalog.id,
      componentCategory: "BUTTON",
      textQuery: "button"
    });

    expect(searchResult.ok).toBe(true);
    if (!searchResult.ok) {
      return;
    }

    expect(searchResult.value.length).toBeGreaterThan(0);
    expect(searchResult.value[0]?.matchedFields).toContain("text");
  });

  it("reuses the latest compatible catalog when caching is allowed", async () => {
    const { scanner } = createScanner();
    const first = await scanner.scan(createFixtureScanRequest());
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }

    const second = await scanner.scan(createFixtureScanRequest());
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }

    expect(second.value.scanResult.fromCache).toBe(true);
    expect(second.value.catalog.id).toBe(first.value.catalog.id);
  });

  it("supports force refresh to bypass cache reuse", async () => {
    const { scanner } = createScanner();
    const first = await scanner.scan(createFixtureScanRequest());
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }

    const forced = await scanner.scan({
      ...createFixtureScanRequest(),
      id: "scan_forcerefresh",
      forceRefresh: true
    });
    expect(forced.ok).toBe(true);
    if (!forced.ok) {
      return;
    }

    expect(forced.value.scanResult.fromCache).toBe(false);
    expect(forced.value.catalog.id).not.toBe(first.value.catalog.id);
  });

  it("does not reuse a demand-scoped final catalog from cache", async () => {
    let sourceBundleCalls = 0;
    const countingClient = {
      async getSourceBundle(): Promise<
        Result<ReturnType<typeof createFixtureFigmaSourceBundle>, DomainError>
      > {
        sourceBundleCalls += 1;
        return {
          ok: true,
          value: createFixtureFigmaSourceBundle()
        };
      }
    };
    const scanner = new FigmaCatalogScannerService(countingClient, {
      catalogs: new InMemoryFigmaCatalogRepository(),
      scans: new InMemoryFigmaCatalogScanRepository(),
      audits: new InMemoryFigmaCatalogAuditRepository()
    });
    const first = await scanner.scan(createFixtureScanRequest(), {
      demandProfile: {
        roles: [
          {
            role: "BUTTON",
            count: 2,
            labels: ["Save"],
            interactionHints: ["interactive"]
          }
        ],
        requiredFamilies: ["BUTTON"],
        optionalFamilies: [],
        repeatedPatterns: []
      }
    });
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }

    const second = await scanner.scan(
      {
        ...createFixtureScanRequest(),
        id: createStableId("scan", "demandscopedsecond")
      },
      {
        demandProfile: {
          roles: [
            {
              role: "SEARCH_FIELD",
              count: 1,
              labels: ["Search"],
              interactionHints: ["interactive"]
            }
          ],
          requiredFamilies: ["SEARCH_FIELD"],
          optionalFamilies: [],
          repeatedPatterns: []
        }
      }
    );
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }

    expect(second.value.scanResult.fromCache).toBe(false);
    expect(sourceBundleCalls).toBe(2);
  });

  it("surfaces invalid input as a structured validation error", async () => {
    const { scanner } = createScanner();
    const result = await scanner.scan({
      ...createFixtureScanRequest(),
      fileKey: ""
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("VALIDATION_ERROR");
  });

  it("scans an empty file without fabricating components", async () => {
    const emptyClient = {
      async getSourceBundle(): Promise<
        Result<ReturnType<typeof createFixtureFigmaSourceBundle>, DomainError>
      > {
        return {
          ok: true,
          value: {
            ...createFixtureFigmaSourceBundle(),
            fileKey: "fixture-empty",
            fileVersion: "v-empty",
            partialFailures: [],
            document: {
              id: "0:0",
              type: "DOCUMENT",
              name: "Empty DS",
              children: []
            },
            variableCollections: [],
            variables: [],
            styles: []
          }
        };
      }
    };
    const repositories = {
      catalogs: new InMemoryFigmaCatalogRepository(),
      scans: new InMemoryFigmaCatalogScanRepository(),
      audits: new InMemoryFigmaCatalogAuditRepository()
    };
    const scanner = new FigmaCatalogScannerService(emptyClient, repositories);
    const result = await scanner.scan({
      ...createFixtureScanRequest(),
      fileKey: "fixture-empty",
      id: "scan_empty"
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.catalog.components).toHaveLength(0);
    expect(result.value.audit.componentCount).toBe(0);
  });

  it("returns a safe failed scan result when source loading fails", async () => {
    const failingClient = {
      async getSourceBundle(): Promise<
        Result<ReturnType<typeof createFixtureFigmaSourceBundle>, DomainError>
      > {
        return {
          ok: false,
          error: new SharedDomainError({
            code: "FIGMA_REQUEST_TIMEOUT",
            message: "Figma request timed out.",
            retryable: true,
            details: {
              category: "figma_timeout"
            }
          })
        };
      }
    };
    let savedResult:
      | Awaited<ReturnType<InMemoryFigmaCatalogScanRepository["getResultById"]>>
      | undefined;
    const scanRepository = new InMemoryFigmaCatalogScanRepository();
    const repositories = {
      catalogs: new InMemoryFigmaCatalogRepository(),
      scans: {
        saveRequest: scanRepository.saveRequest.bind(scanRepository),
        async saveResult(result: Parameters<InMemoryFigmaCatalogScanRepository["saveResult"]>[0]) {
          savedResult = result;
          await scanRepository.saveResult(result);
        }
      },
      audits: new InMemoryFigmaCatalogAuditRepository()
    };
    const scanner = new FigmaCatalogScannerService(failingClient, repositories);

    const result = await scanner.scan({
      ...createFixtureScanRequest(),
      id: "scan_clientfailure"
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.error.code).toBe("FIGMA_REQUEST_TIMEOUT");
    expect(result.error.message).toBe("Figma request timed out.");
    expect(result.error.details).toMatchObject({
      category: "figma_timeout"
    });

    expect(savedResult?.status).toBe("FAILED");
    expect(savedResult?.failedStages).toEqual([
      {
        stage: "load-source",
        retryable: true,
        message: "Figma request timed out.",
        code: "FIGMA_REQUEST_TIMEOUT",
        category: "NETWORK"
      }
    ]);
    expect(savedResult?.completedAt).toBeDefined();
  });

  it("keeps scans partially completed when optional styles metadata fails", async () => {
    const partialClient = {
      async getSourceBundle(): Promise<
        Result<ReturnType<typeof createFixtureFigmaSourceBundle>, DomainError>
      > {
        const fixture = createFixtureFigmaSourceBundle();
        return {
          ok: true,
          value: {
            ...fixture,
            styles: [],
            partialFailures: [
              {
                stage: "styles",
                retryable: false,
                message: "Figma request was rejected as a bad request.",
                endpoint: "STYLES",
                code: "FIGMA_BAD_REQUEST",
                category: "BAD_REQUEST",
                httpStatus: 400,
                optional: true
              }
            ],
            endpointResults: [
              {
                endpoint: "FILE",
                status: "SUCCESS",
                httpStatus: 200
              },
              {
                endpoint: "COMPONENTS",
                status: "SUCCESS",
                httpStatus: 200
              },
              {
                endpoint: "COMPONENT_SETS",
                status: "SUCCESS",
                httpStatus: 200
              },
              {
                endpoint: "STYLES",
                status: "WARNING",
                httpStatus: 400,
                error: {
                  code: "FIGMA_BAD_REQUEST",
                  category: "BAD_REQUEST",
                  message: "Figma request was rejected as a bad request.",
                  retryable: false
                }
              }
            ]
          }
        };
      }
    };
    const repositories = {
      catalogs: new InMemoryFigmaCatalogRepository(),
      scans: new InMemoryFigmaCatalogScanRepository(),
      audits: new InMemoryFigmaCatalogAuditRepository()
    };
    const scanner = new FigmaCatalogScannerService(partialClient, repositories);

    const result = await scanner.scan({
      ...createFixtureScanRequest(),
      id: "scan_stylespartial"
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.scanResult.status).toBe("PARTIALLY_COMPLETED");
    expect(result.value.catalog.components.length).toBeGreaterThan(0);
    expect(result.value.scanResult.endpointResults).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          endpoint: "COMPONENTS",
          status: "SUCCESS"
        }),
        expect.objectContaining({
          endpoint: "COMPONENT_SETS",
          status: "SUCCESS"
        }),
        expect.objectContaining({
          endpoint: "STYLES",
          status: "WARNING"
        })
      ])
    );

    const discovery = buildDesignSystemDiscoveryArtifact({
      runId: "analysis_fixture",
      catalog: result.value.catalog,
      audit: result.value.audit,
      scanResult: result.value.scanResult
    });

    expect(
      discovery.diagnostics.some(
        (item) =>
          item.code === "FIGMA_CATALOG_PARTIAL_SUCCESS" &&
          item.message ===
            "Wyndrom found reusable Design System components. Some Design System metadata could not be interpreted, but Wyndrom continued with the usable components."
      )
    ).toBe(true);
    expect(
      discovery.diagnostics.some((item) => item.code === "FIGMA_CATALOG_REQUIRED_DATA_READY")
    ).toBe(true);
  expect(
      discovery.diagnostics.some((item) => item.code === "FIGMA_STYLES_LOAD_FAILED")
    ).toBe(true);
  });

  it("surfaces rate-limited hydration as bounded diagnostics without per-request detail noise", async () => {
    const rateLimitedClient = {
      async getSourceBundle(): Promise<
        Result<ReturnType<typeof createFixtureFigmaSourceBundle>, DomainError>
      > {
        const fixture = createFixtureFigmaSourceBundle();
        return {
          ok: true,
          value: {
            ...fixture,
            endpointResults: [
              {
                endpoint: "FILE",
                status: "SUCCESS",
                httpStatus: 200
              },
              {
                endpoint: "DETAILS",
                status: "SUCCESS",
                httpStatus: 200
              },
              {
                endpoint: "DETAILS",
                status: "SUCCESS",
                httpStatus: 200
              }
            ],
            partialFailures: [
              {
                stage: "details",
                endpoint: "DETAILS",
                code: "FIGMA_DETAIL_HYDRATION_BUDGET_REACHED",
                category: "RATE_LIMIT",
                retryable: false,
                message:
                  "The bounded Figma detail hydration budget was exhausted, so Wyndrom continued with the candidate details already available.",
                optional: true
              }
            ],
            loadingMetrics: {
              publishedComponents: 6,
              indexedComponents: 6,
              rawIndexRecords: 6,
              normalizedRecords: 6,
              partiallyNormalizedRecords: 0,
              demandedSemanticRoles: 2,
              prefilteredCandidates: 6,
              hydratedCandidates: 3,
              eligibleCandidates: 6,
              componentSetsHydrated: 1,
              skippedUnrelatedComponents: 0,
              malformedRecordsSkipped: 0,
              normalizationWarnings: 0,
              publicationEvidenceRetained: 6,
              hydrationMergeFallbacks: 0,
              detailRequestsPlanned: 6,
              detailRequestsStarted: 4,
              detailRequestsCompleted: 3,
              detailRequestsDeduplicated: 2,
              detailRequestsSkippedByEarlyStop: 1,
              metadataOnlyMatches: 2,
              hydrationCacheHits: 0,
              hydrationCacheMisses: 4,
              rateLimitResponses: 1,
              retryCount: 1,
              cooldownMs: 1000,
              finalConcurrency: 1,
              hydrationBudgetUsed: 4,
              hydrationBudgetRemaining: 2,
              semanticRolesResolvedWithoutHydration: 1,
              hydrationRequests: 4,
              largestHydrationBatch: 1,
              largestResponseBytes: 2048,
              sizeGuardTriggers: 0,
              candidateBudgetReached: true,
              cacheHits: 0,
              cacheMisses: 4
            }
          }
        };
      }
    };
    const scanner = new FigmaCatalogScannerService(rateLimitedClient, {
      catalogs: new InMemoryFigmaCatalogRepository(),
      scans: new InMemoryFigmaCatalogScanRepository(),
      audits: new InMemoryFigmaCatalogAuditRepository()
    });

    const result = await scanner.scan({
      ...createFixtureScanRequest(),
      id: "scan_ratelimitedhydration"
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const discovery = buildDesignSystemDiscoveryArtifact({
      runId: "analysis_fixture",
      catalog: result.value.catalog,
      audit: result.value.audit,
      scanResult: result.value.scanResult
    });

    expect(
      discovery.diagnostics.some((item) => item.code === "FIGMA_RATE_LIMITED")
    ).toBe(true);
    expect(
      discovery.diagnostics.some(
        (item) => item.code === "FIGMA_DETAIL_HYDRATION_BUDGET_REACHED"
      )
    ).toBe(true);
    expect(
      discovery.diagnostics.filter((item) => item.code === "DESIGN_SYSTEM_DISCOVERY_STARTED")
    ).toHaveLength(1);
  });

  it("sanitizes malformed optional component bindings during normalization", async () => {
    const malformedOptionalClient = {
      async getSourceBundle(): Promise<
        Result<ReturnType<typeof createFixtureFigmaSourceBundle>, DomainError>
      > {
        const fixture = createFixtureFigmaSourceBundle();
        const firstComponent = fixture.document.children?.[1]?.children?.[0]?.children?.[0];

        if (!firstComponent || firstComponent.type !== "COMPONENT") {
          throw new Error("Fixture component missing.");
        }

        return {
          ok: true,
          value: {
            ...fixture,
            document: {
              ...fixture.document,
              children: fixture.document.children?.map((page, pageIndex) =>
                pageIndex !== 1
                  ? page
                  : {
                      ...page,
                      children: page.children?.map((section, sectionIndex) =>
                        sectionIndex !== 0
                          ? section
                          : {
                              ...section,
                              children: section.children?.map((node, nodeIndex) =>
                                nodeIndex !== 0 || node.type !== "COMPONENT"
                                  ? node
                                  : {
                                      ...node,
                                      boundVariables: {
                                        color: { id: "variable_primary" },
                                        invalid: {},
                                        empty: { id: "" }
                                      },
                                      styles: {
                                        fill: "style_fill_primary",
                                        malformed: 17 as never
                                      },
                                      documentationLinks: [
                                        { uri: "https://example.com/component-docs" },
                                        {} as never,
                                        { uri: "" }
                                      ]
                                    }
                              )
                            }
                      )
                    }
              )
            }
          }
        };
      }
    };

    const scanner = new FigmaCatalogScannerService(malformedOptionalClient, {
      catalogs: new InMemoryFigmaCatalogRepository(),
      scans: new InMemoryFigmaCatalogScanRepository(),
      audits: new InMemoryFigmaCatalogAuditRepository()
    });

    const result = await scanner.scan({
      ...createFixtureScanRequest(),
      id: "scan_malformedoptionalbindings"
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const component = result.value.catalog.components[0];
    expect(component).toBeDefined();
    expect(component?.variableBindings).toEqual(["variable_primary"]);
    expect(component?.styleBindings).toEqual(["style_fill_primary"]);
    expect(component?.documentationLinks).toEqual([
      "https://example.com/component-docs"
    ]);
    expect(result.value.scanResult.status).toBe("PARTIALLY_COMPLETED");
    expect(result.value.scanResult.loadingMetrics).toMatchObject({
      partiallyNormalizedRecords: 1,
      malformedRecordsSkipped: 0,
      normalizationWarnings: expect.any(Number)
    });
    expect(
      result.value.catalog.warnings.some(
        (warning) => warning.entityType === "FIGMA_OPTIONAL_BINDING_INVALID"
      )
    ).toBe(true);
  });

  it("retains valid records when one component has malformed variant and property metadata", async () => {
    const malformedMetadataClient = {
      async getSourceBundle(): Promise<
        Result<ReturnType<typeof createFixtureFigmaSourceBundle>, DomainError>
      > {
        const fixture = createFixtureFigmaSourceBundle();

        return {
          ok: true,
          value: {
            ...fixture,
            document: {
              ...fixture.document,
              children: fixture.document.children?.map((page, pageIndex) =>
                pageIndex !== 1
                  ? page
                  : {
                      ...page,
                      children: page.children?.map((section, sectionIndex) =>
                        sectionIndex !== 0
                          ? section
                          : {
                              ...section,
                              children: section.children?.map((node, nodeIndex) =>
                                nodeIndex !== 0 || node.type !== "COMPONENT"
                                  ? node
                                  : {
                                      ...node,
                                      variantProperties: null as never,
                                      componentPropertyDefinitions: {
                                        intent: {
                                          type: "VARIANT",
                                          defaultValue: "primary"
                                        },
                                        malformed: [] as never
                                      }
                                    }
                              )
                            }
                      )
                    }
              )
            }
          }
        };
      }
    };

    const scanner = new FigmaCatalogScannerService(malformedMetadataClient, {
      catalogs: new InMemoryFigmaCatalogRepository(),
      scans: new InMemoryFigmaCatalogScanRepository(),
      audits: new InMemoryFigmaCatalogAuditRepository()
    });

    const result = await scanner.scan({
      ...createFixtureScanRequest(),
      id: "scan_malformedvariantmetadata"
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const component = result.value.catalog.components[0];
    expect(component?.name).toContain("Type=Primary");
    expect(component?.variants.length).toBeGreaterThan(0);
    expect(component?.properties.some((property) => property.name === "intent")).toBe(true);
    expect(result.value.scanResult.status).toBe("PARTIALLY_COMPLETED");
    expect(result.value.scanResult.loadingMetrics).toMatchObject({
      partiallyNormalizedRecords: 1,
      malformedRecordsSkipped: 0
    });
    expect(
      result.value.catalog.warnings.some(
        (warning) => warning.entityType === "FIGMA_VARIANT_METADATA_INVALID"
      )
    ).toBe(true);
    expect(
      result.value.catalog.warnings.some(
        (warning) => warning.entityType === "FIGMA_COMPONENT_PROPERTIES_INVALID"
      )
    ).toBe(true);
  });

  it("skips only the broken record in a large catalog and preserves usable records", async () => {
    const largeCatalogClient = {
      async getSourceBundle(): Promise<
        Result<ReturnType<typeof createFixtureFigmaSourceBundle>, DomainError>
      > {
        const components = Array.from({ length: 4000 }, (_, index) => ({
          id: `9:${index + 1}`,
          type: "COMPONENT" as const,
          name: `Synthetic Component ${index + 1}`,
          key: `synthetic_component_${index + 1}`,
          children: [],
          ...(index === 137
            ? {
                documentationLinks: 17 as never
              }
            : {})
        }));

        return {
          ok: true,
          value: {
            ...createFixtureFigmaSourceBundle(),
            fileKey: "fixture-large-normalization",
            fileVersion: "v-large-normalization",
            partialFailures: [],
            document: {
              id: "0:0",
              type: "DOCUMENT",
              name: "Large DS",
              children: [
                {
                  id: "1:1",
                  type: "CANVAS",
                  name: "Core",
                  children: [
                    {
                      id: "1:2",
                      type: "FRAME",
                      name: "Components",
                      children: components
                    }
                  ]
                }
              ]
            },
            variableCollections: [],
            variables: [],
            styles: [],
            loadingMetrics: {
              publishedComponents: 4000,
              indexedComponents: 4000,
              rawIndexRecords: 4000,
              normalizedRecords: 4000,
              partiallyNormalizedRecords: 0,
              demandedSemanticRoles: 0,
              prefilteredCandidates: 4000,
              hydratedCandidates: 4000,
              eligibleCandidates: 4000,
              componentSetsHydrated: 0,
              skippedUnrelatedComponents: 0,
              malformedRecordsSkipped: 0,
              normalizationWarnings: 0,
              publicationEvidenceRetained: 0,
              hydrationMergeFallbacks: 0,
              hydrationRequests: 1,
              largestHydrationBatch: 4000,
              largestResponseBytes: 1024,
              sizeGuardTriggers: 0,
              candidateBudgetReached: false,
              cacheHits: 0,
              cacheMisses: 1
            }
          }
        };
      }
    };

    const scanner = new FigmaCatalogScannerService(largeCatalogClient, {
      catalogs: new InMemoryFigmaCatalogRepository(),
      scans: new InMemoryFigmaCatalogScanRepository(),
      audits: new InMemoryFigmaCatalogAuditRepository()
    });

    const result = await scanner.scan({
      ...createFixtureScanRequest(),
      id: "scan_largecatalognormalization"
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.catalog.components).toHaveLength(4000);
    expect(result.value.scanResult.status).toBe("PARTIALLY_COMPLETED");
    expect(result.value.scanResult.loadingMetrics).toMatchObject({
      rawIndexRecords: 4000,
      normalizedRecords: 4000,
      partiallyNormalizedRecords: 1,
      malformedRecordsSkipped: 0
    });
  });
});

describe("Figma scanner fingerprints", () => {
  it("keeps equivalent structures stable across text changes", () => {
    const fixture = createFixtureFigmaSourceBundle();
    const buttonA = fixture.document.children?.[1]?.children?.[0]?.children?.[0];
    const buttonB = JSON.parse(JSON.stringify(buttonA ?? {})) as typeof buttonA;

    if (!buttonA || !buttonB) {
      throw new Error("Button fixture missing.");
    }

    buttonB.children?.forEach((child) => {
      if (child.type === "TEXT") {
        child.characters = "Different label";
      }
    });

    expect(createStructuralFingerprint(buttonA)).toBe(
      createStructuralFingerprint(buttonB)
    );
  });

  it("changes when component structure materially changes", () => {
    const fixture = createFixtureFigmaSourceBundle();
    const button = fixture.document.children?.[1]?.children?.[0]?.children?.[0];
    const input = fixture.document.children?.[1]?.children?.[1];

    if (!button || !input) {
      throw new Error("Scanner fixtures missing.");
    }

    expect(createStructuralFingerprint(button)).not.toBe(
      createStructuralFingerprint(input)
    );
  });
});
