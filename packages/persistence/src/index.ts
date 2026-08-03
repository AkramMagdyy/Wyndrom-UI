import {
  type AnalysisExport,
  type AnalysisReviewDecision,
  type AnalysisRun,
  type AnalysisRunReport,
  type AnalysisRunRequest,
  type ComponentMatch,
  type ComponentMatchRequest,
  type ComponentResolutionArtifact,
  type DestinationReadinessArtifact,
  type DesignSystemDiscoveryArtifact,
  type SemanticInterfaceArtifact,
  type FigmaDesignGenerationArtifact,
  type ReconstructionManifestArtifact,
  type MatchOverride,
  type PageStructureArtifact,
  type ClassificationOverride,
  type ClassificationStatusRecord,
  type UIClassificationRequest,
  type UIClassificationResult,
  type FigmaCatalogAuditSummary,
  type FigmaCatalogScanRequest,
  type FigmaCatalogScanResult,
  type FigmaCatalogSearchQuery,
  type FigmaCatalogSearchResult,
  type FigmaDesignSystemCatalog,
  type FigmaReconstructionPlan,
  type GovernanceDecision,
  type NormalizationRequest,
  type NormalizationStatusRecord,
  type NormalizedUIPage,
  type ProductContext,
  type ProductionPageCapture,
  type ValidationReport
} from "@wyndrom/shared-types";

export interface ProjectRepository<TProject> {
  save(project: TProject): Promise<void>;
  getById(id: string): Promise<TProject | undefined>;
}

export interface ProductContextRepository {
  save(productContext: ProductContext): Promise<void>;
  getById(id: string): Promise<ProductContext | undefined>;
  list(): Promise<ProductContext[]>;
}

export interface CaptureRepository {
  save(capture: ProductionPageCapture): Promise<void>;
  getById(id: string): Promise<ProductionPageCapture | undefined>;
}

export interface NormalizationRequestRepository {
  save(request: NormalizationRequest): Promise<void>;
  getById(id: string): Promise<NormalizationRequest | undefined>;
}

export interface NormalizationStatusRepository {
  save(status: NormalizationStatusRecord): Promise<void>;
  getById(id: string): Promise<NormalizationStatusRecord | undefined>;
  getByNormalizationId(normalizationId: string): Promise<NormalizationStatusRecord | undefined>;
}

export interface NormalizedPageRepository {
  save(page: NormalizedUIPage): Promise<void>;
  getById(id: string): Promise<NormalizedUIPage | undefined>;
  getByCaptureId(captureId: string): Promise<NormalizedUIPage | undefined>;
}

export interface PageStructureRepository {
  save(structure: PageStructureArtifact): Promise<void>;
  getById(id: string): Promise<PageStructureArtifact | undefined>;
  getByCaptureId(captureId: string): Promise<PageStructureArtifact | undefined>;
}

export interface ClassificationRequestRepository {
  save(request: UIClassificationRequest): Promise<void>;
  getById(id: string): Promise<UIClassificationRequest | undefined>;
}

export interface ClassificationStatusRepository {
  save(status: ClassificationStatusRecord): Promise<void>;
  getById(id: string): Promise<ClassificationStatusRecord | undefined>;
  getByClassificationId(classificationId: string): Promise<ClassificationStatusRecord | undefined>;
}

export interface ClassificationResultRepository {
  save(result: UIClassificationResult): Promise<void>;
  getById(id: string): Promise<UIClassificationResult | undefined>;
  getByNormalizationId(normalizationId: string): Promise<UIClassificationResult | undefined>;
  list(): Promise<UIClassificationResult[]>;
}

export interface ClassificationOverrideRepository {
  save(override: ClassificationOverride): Promise<void>;
  getById(id: string): Promise<ClassificationOverride | undefined>;
  listByClassificationId(classificationId: string): Promise<ClassificationOverride[]>;
}

export interface FigmaCatalogRepository {
  save(catalog: FigmaDesignSystemCatalog): Promise<void>;
  getById(id: string): Promise<FigmaDesignSystemCatalog | undefined>;
  getLatestByFileKey(fileKey: string): Promise<FigmaDesignSystemCatalog | undefined>;
  search(query: FigmaCatalogSearchQuery): Promise<FigmaCatalogSearchResult[]>;
}

export interface FigmaCatalogScanRepository {
  saveRequest(request: FigmaCatalogScanRequest): Promise<void>;
  saveResult(result: FigmaCatalogScanResult): Promise<void>;
  getResultById(id: string): Promise<FigmaCatalogScanResult | undefined>;
}

export interface FigmaCatalogAuditRepository {
  save(audit: FigmaCatalogAuditSummary): Promise<void>;
  getById(id: string): Promise<FigmaCatalogAuditSummary | undefined>;
}

export interface DesignSystemDiscoveryRepository {
  save(artifact: DesignSystemDiscoveryArtifact): Promise<void>;
  getById(id: string): Promise<DesignSystemDiscoveryArtifact | undefined>;
  getByRunId(runId: string): Promise<DesignSystemDiscoveryArtifact | undefined>;
}

export interface SemanticInterfaceRepository {
  save(artifact: SemanticInterfaceArtifact): Promise<void>;
  getById(id: string): Promise<SemanticInterfaceArtifact | undefined>;
  getByRunId(runId: string): Promise<SemanticInterfaceArtifact | undefined>;
}

export interface ComponentResolutionRepository {
  save(artifact: ComponentResolutionArtifact): Promise<void>;
  getById(id: string): Promise<ComponentResolutionArtifact | undefined>;
  getByRunId(runId: string): Promise<ComponentResolutionArtifact | undefined>;
}

export interface DestinationReadinessRepository {
  save(artifact: DestinationReadinessArtifact): Promise<void>;
  getById(id: string): Promise<DestinationReadinessArtifact | undefined>;
  getByRunId(runId: string): Promise<DestinationReadinessArtifact | undefined>;
}

export interface ReconstructionManifestRepository {
  save(artifact: ReconstructionManifestArtifact): Promise<void>;
  getById(id: string): Promise<ReconstructionManifestArtifact | undefined>;
  getByRunId(runId: string): Promise<ReconstructionManifestArtifact | undefined>;
}

export interface FigmaDesignGenerationRepository {
  save(artifact: FigmaDesignGenerationArtifact): Promise<void>;
  getById(id: string): Promise<FigmaDesignGenerationArtifact | undefined>;
  getByRunId(runId: string): Promise<FigmaDesignGenerationArtifact | undefined>;
}

export interface ComponentMatchRepository {
  saveRequest(request: ComponentMatchRequest): Promise<void>;
  save(match: ComponentMatch): Promise<void>;
  getById(id: string): Promise<ComponentMatch | undefined>;
  getByClassificationId(classificationId: string): Promise<ComponentMatch | undefined>;
  list(): Promise<ComponentMatch[]>;
}

export interface AnalysisRunRepository {
  saveRequest(request: AnalysisRunRequest): Promise<void>;
  save(run: AnalysisRun): Promise<void>;
  getById(id: string): Promise<AnalysisRun | undefined>;
  list(): Promise<AnalysisRun[]>;
}

export interface AnalysisRunReportRepository {
  save(report: AnalysisRunReport): Promise<void>;
  getById(id: string): Promise<AnalysisRunReport | undefined>;
  getByAnalysisRunId(analysisRunId: string): Promise<AnalysisRunReport | undefined>;
}

export interface AnalysisReviewDecisionRepository {
  save(decision: AnalysisReviewDecision): Promise<void>;
  getById(id: string): Promise<AnalysisReviewDecision | undefined>;
  listByAnalysisRunId(analysisRunId: string): Promise<AnalysisReviewDecision[]>;
}

export interface AnalysisExportRepository {
  save(exportRecord: AnalysisExport): Promise<void>;
  getById(id: string): Promise<AnalysisExport | undefined>;
  listByAnalysisRunId(analysisRunId: string): Promise<AnalysisExport[]>;
}

export interface MatchOverrideRepository {
  save(override: MatchOverride): Promise<void>;
  getById(id: string): Promise<MatchOverride | undefined>;
  listByMatchingId(matchingId: string): Promise<MatchOverride[]>;
}

export interface GovernanceDecisionRepository {
  save(decision: GovernanceDecision): Promise<void>;
  getById(id: string): Promise<GovernanceDecision | undefined>;
}

export interface ReconstructionPlanRepository {
  save(plan: FigmaReconstructionPlan): Promise<void>;
  getById(id: string): Promise<FigmaReconstructionPlan | undefined>;
}

export interface ValidationReportRepository {
  save(report: ValidationReport): Promise<void>;
  getById(id: string): Promise<ValidationReport | undefined>;
}

class InMemoryStore<T extends { id: string }> {
  private readonly records = new Map<string, T>();

  public async save(record: T): Promise<void> {
    this.records.set(record.id, record);
  }

  public async getById(id: string): Promise<T | undefined> {
    return this.records.get(id);
  }

  public async list(): Promise<T[]> {
    return [...this.records.values()];
  }
}

export class InMemoryProjectRepository<TProject extends { id: string }>
  implements ProjectRepository<TProject>
{
  private readonly store = new InMemoryStore<TProject>();

  public async save(project: TProject): Promise<void> {
    await this.store.save(project);
  }

  public async getById(id: string): Promise<TProject | undefined> {
    return this.store.getById(id);
  }
}

export class InMemoryProductContextRepository
  implements ProductContextRepository
{
  private readonly store = new InMemoryStore<ProductContext>();

  public async save(productContext: ProductContext): Promise<void> {
    await this.store.save(productContext);
  }

  public async getById(id: string): Promise<ProductContext | undefined> {
    return this.store.getById(id);
  }

  public async list(): Promise<ProductContext[]> {
    return this.store.list();
  }
}

export class InMemoryCaptureRepository implements CaptureRepository {
  private readonly store = new InMemoryStore<ProductionPageCapture>();

  public async save(capture: ProductionPageCapture): Promise<void> {
    await this.store.save(capture);
  }

  public async getById(id: string): Promise<ProductionPageCapture | undefined> {
    return this.store.getById(id);
  }
}

export class InMemoryNormalizationRequestRepository
  implements NormalizationRequestRepository
{
  private readonly store = new InMemoryStore<NormalizationRequest>();

  public async save(request: NormalizationRequest): Promise<void> {
    await this.store.save(request);
  }

  public async getById(id: string): Promise<NormalizationRequest | undefined> {
    return this.store.getById(id);
  }
}

export class InMemoryNormalizationStatusRepository
  implements NormalizationStatusRepository
{
  private readonly store = new InMemoryStore<NormalizationStatusRecord>();

  public async save(status: NormalizationStatusRecord): Promise<void> {
    await this.store.save(status);
  }

  public async getById(id: string): Promise<NormalizationStatusRecord | undefined> {
    return this.store.getById(id);
  }

  public async getByNormalizationId(
    normalizationId: string
  ): Promise<NormalizationStatusRecord | undefined> {
    const all = await this.store.list();

    return all.find((record) => record.normalizationId === normalizationId);
  }
}

export class InMemoryNormalizedPageRepository implements NormalizedPageRepository {
  private readonly store = new InMemoryStore<NormalizedUIPage>();

  public async save(page: NormalizedUIPage): Promise<void> {
    await this.store.save(page);
  }

  public async getById(id: string): Promise<NormalizedUIPage | undefined> {
    return this.store.getById(id);
  }

  public async getByCaptureId(captureId: string): Promise<NormalizedUIPage | undefined> {
    const all = await this.store.list();

    return all.find((record) => record.captureId === captureId);
  }
}

export class InMemoryPageStructureRepository implements PageStructureRepository {
  private readonly store = new InMemoryStore<PageStructureArtifact>();

  public async save(structure: PageStructureArtifact): Promise<void> {
    await this.store.save(structure);
  }

  public async getById(id: string): Promise<PageStructureArtifact | undefined> {
    return this.store.getById(id);
  }

  public async getByCaptureId(captureId: string): Promise<PageStructureArtifact | undefined> {
    const all = await this.store.list();

    return all.find((record) => record.captureId === captureId);
  }
}

export class InMemoryClassificationRequestRepository
  implements ClassificationRequestRepository
{
  private readonly store = new InMemoryStore<UIClassificationRequest>();

  public async save(request: UIClassificationRequest): Promise<void> {
    await this.store.save(request);
  }

  public async getById(id: string): Promise<UIClassificationRequest | undefined> {
    return this.store.getById(id);
  }
}

export class InMemoryClassificationStatusRepository
  implements ClassificationStatusRepository
{
  private readonly store = new InMemoryStore<ClassificationStatusRecord>();

  public async save(status: ClassificationStatusRecord): Promise<void> {
    await this.store.save(status);
  }

  public async getById(id: string): Promise<ClassificationStatusRecord | undefined> {
    return this.store.getById(id);
  }

  public async getByClassificationId(
    classificationId: string
  ): Promise<ClassificationStatusRecord | undefined> {
    const all = await this.store.list();

    return all.find((record) => record.classificationId === classificationId);
  }
}

export class InMemoryClassificationResultRepository
  implements ClassificationResultRepository
{
  private readonly store = new InMemoryStore<UIClassificationResult>();

  public async save(result: UIClassificationResult): Promise<void> {
    await this.store.save(result);
  }

  public async getById(id: string): Promise<UIClassificationResult | undefined> {
    return this.store.getById(id);
  }

  public async getByNormalizationId(
    normalizationId: string
  ): Promise<UIClassificationResult | undefined> {
    const all = await this.store.list();

    return all.find((record) => record.normalizationId === normalizationId);
  }

  public async list(): Promise<UIClassificationResult[]> {
    return this.store.list();
  }
}

export class InMemoryClassificationOverrideRepository
  implements ClassificationOverrideRepository
{
  private readonly records = new Map<string, ClassificationOverride>();

  public async save(override: ClassificationOverride): Promise<void> {
    this.records.set(override.overrideId, override);
  }

  public async getById(id: string): Promise<ClassificationOverride | undefined> {
    return this.records.get(id);
  }

  public async listByClassificationId(
    classificationId: string
  ): Promise<ClassificationOverride[]> {
    const all = [...this.records.values()];

    return all.filter((record) => record.classificationId === classificationId);
  }
}

export class InMemoryFigmaCatalogRepository implements FigmaCatalogRepository {
  private readonly store = new InMemoryStore<FigmaDesignSystemCatalog>();

  public async save(catalog: FigmaDesignSystemCatalog): Promise<void> {
    await this.store.save(catalog);
  }

  public async getById(id: string): Promise<FigmaDesignSystemCatalog | undefined> {
    return this.store.getById(id);
  }

  public async getLatestByFileKey(
    fileKey: string
  ): Promise<FigmaDesignSystemCatalog | undefined> {
    const all = await this.store.list();

    return all
      .filter((catalog) => catalog.fileReference.fileKey === fileKey)
      .sort((left, right) =>
        right.catalogVersion.capturedAt.localeCompare(left.catalogVersion.capturedAt)
      )[0];
  }

  public async search(
    query: FigmaCatalogSearchQuery
  ): Promise<FigmaCatalogSearchResult[]> {
    const catalog = await this.store.getById(query.catalogId);

    if (!catalog) {
      return [];
    }

    return catalog.searchIndex
      .filter((entry) => {
        if (query.textQuery) {
          const text = query.textQuery.toLowerCase();
          if (!entry.text.toLowerCase().includes(text)) {
            return false;
          }
        }

        if (query.componentCategory && entry.componentCategory !== query.componentCategory) {
          return false;
        }

        if (query.componentSetId && entry.componentSetId !== query.componentSetId) {
          return false;
        }

        if (query.pageName && entry.pageName !== query.pageName) {
          return false;
        }

        if (query.localOnly === true && entry.local !== true) {
          return false;
        }

        if (query.publishedOnly === true && entry.published !== true) {
          return false;
        }

        if (query.deprecatedOnly === true && entry.deprecated !== true) {
          return false;
        }

        if (
          query.nestedComponentKey &&
          !entry.nestedComponentKeys.includes(query.nestedComponentKey)
        ) {
          return false;
        }

        if (
          query.variableCollectionId &&
          !entry.variableCollectionIds.includes(query.variableCollectionId)
        ) {
          return false;
        }

        if (query.productExtensionOnly === true && entry.componentCategory !== "PRODUCT_SPECIFIC") {
          return false;
        }

        if (query.propertyType || query.variantProperty) {
          const component = catalog.components.find((item) => item.id === entry.itemId);

          if (!component) {
            return false;
          }

          if (
            query.propertyType &&
            !component.properties.some((property) => property.type === query.propertyType)
          ) {
            return false;
          }

          if (
            query.variantProperty &&
            !component.variantAxes.some((axis) => axis.name === query.variantProperty)
          ) {
            return false;
          }
        }

        return true;
      })
      .map((entry) => {
        const matchedFields: string[] = [];
        let score = 0.2;

        if (query.textQuery && entry.text.toLowerCase().includes(query.textQuery.toLowerCase())) {
          matchedFields.push("text");
          score += 0.4;
        }

        if (query.componentCategory && entry.componentCategory === query.componentCategory) {
          matchedFields.push("componentCategory");
          score += 0.2;
        }

        if (query.nestedComponentKey && entry.nestedComponentKeys.includes(query.nestedComponentKey)) {
          matchedFields.push("nestedComponentKey");
          score += 0.2;
        }

        if (
          query.variableCollectionId &&
          entry.variableCollectionIds.includes(query.variableCollectionId)
        ) {
          matchedFields.push("variableCollectionId");
          score += 0.2;
        }

        return {
          itemType: entry.itemType,
          itemId: entry.itemId,
          matchReason:
            matchedFields.length > 0
              ? `Matched on ${matchedFields.join(", ")}.`
              : "Matched by deterministic filter.",
          matchedFields,
          relevanceScore: Math.min(1, score),
          sourceReference: entry.sourceReference
        };
      });
  }
}

export class InMemoryFigmaCatalogScanRepository
  implements FigmaCatalogScanRepository
{
  private readonly requestStore = new InMemoryStore<FigmaCatalogScanRequest>();
  private readonly resultStore = new InMemoryStore<FigmaCatalogScanResult>();

  public async saveRequest(request: FigmaCatalogScanRequest): Promise<void> {
    await this.requestStore.save(request);
  }

  public async saveResult(result: FigmaCatalogScanResult): Promise<void> {
    await this.resultStore.save(result);
  }

  public async getResultById(
    id: string
  ): Promise<FigmaCatalogScanResult | undefined> {
    return this.resultStore.getById(id);
  }
}

export class InMemoryFigmaCatalogAuditRepository
  implements FigmaCatalogAuditRepository
{
  private readonly store = new InMemoryStore<FigmaCatalogAuditSummary>();

  public async save(audit: FigmaCatalogAuditSummary): Promise<void> {
    await this.store.save(audit);
  }

  public async getById(id: string): Promise<FigmaCatalogAuditSummary | undefined> {
    return this.store.getById(id);
  }
}

export class InMemoryDesignSystemDiscoveryRepository
  implements DesignSystemDiscoveryRepository
{
  private readonly store = new InMemoryStore<DesignSystemDiscoveryArtifact>();

  public async save(artifact: DesignSystemDiscoveryArtifact): Promise<void> {
    await this.store.save(artifact);
  }

  public async getById(id: string): Promise<DesignSystemDiscoveryArtifact | undefined> {
    return this.store.getById(id);
  }

  public async getByRunId(
    runId: string
  ): Promise<DesignSystemDiscoveryArtifact | undefined> {
    const all = await this.store.list();
    return all.find((artifact) => artifact.runId === runId);
  }
}

export class InMemorySemanticInterfaceRepository
  implements SemanticInterfaceRepository
{
  private readonly store = new InMemoryStore<SemanticInterfaceArtifact>();

  public async save(artifact: SemanticInterfaceArtifact): Promise<void> {
    await this.store.save(artifact);
  }

  public async getById(
    id: string
  ): Promise<SemanticInterfaceArtifact | undefined> {
    return this.store.getById(id);
  }

  public async getByRunId(
    runId: string
  ): Promise<SemanticInterfaceArtifact | undefined> {
    const all = await this.store.list();
    return all.find((artifact) => artifact.runId === runId);
  }
}

export class InMemoryComponentMatchRepository
  implements ComponentMatchRepository
{
  private readonly requestStore = new InMemoryStore<ComponentMatchRequest>();
  private readonly store = new InMemoryStore<ComponentMatch>();

  public async saveRequest(request: ComponentMatchRequest): Promise<void> {
    await this.requestStore.save(request);
  }

  public async save(match: ComponentMatch): Promise<void> {
    await this.store.save(match);
  }

  public async getById(id: string): Promise<ComponentMatch | undefined> {
    return this.store.getById(id);
  }

  public async getByClassificationId(
    classificationId: string
  ): Promise<ComponentMatch | undefined> {
    const all = await this.store.list();

    return all.find((record) => record.classificationId === classificationId);
  }

  public async list(): Promise<ComponentMatch[]> {
    return this.store.list();
  }
}

export class InMemoryComponentResolutionRepository
  implements ComponentResolutionRepository
{
  private readonly store = new InMemoryStore<ComponentResolutionArtifact>();

  public async save(artifact: ComponentResolutionArtifact): Promise<void> {
    await this.store.save(artifact);
  }

  public async getById(
    id: string
  ): Promise<ComponentResolutionArtifact | undefined> {
    return this.store.getById(id);
  }

  public async getByRunId(
    runId: string
  ): Promise<ComponentResolutionArtifact | undefined> {
    const all = await this.store.list();
    return all.find((artifact) => artifact.runId === runId);
  }
}

export class InMemoryDestinationReadinessRepository
  implements DestinationReadinessRepository
{
  private readonly store = new InMemoryStore<DestinationReadinessArtifact>();

  public async save(artifact: DestinationReadinessArtifact): Promise<void> {
    await this.store.save(artifact);
  }

  public async getById(
    id: string
  ): Promise<DestinationReadinessArtifact | undefined> {
    return this.store.getById(id);
  }

  public async getByRunId(
    runId: string
  ): Promise<DestinationReadinessArtifact | undefined> {
    const all = await this.store.list();
    return all.find((artifact) => artifact.runId === runId);
  }
}

export class InMemoryReconstructionManifestRepository
  implements ReconstructionManifestRepository
{
  private readonly store = new InMemoryStore<ReconstructionManifestArtifact>();

  public async save(artifact: ReconstructionManifestArtifact): Promise<void> {
    await this.store.save(artifact);
  }

  public async getById(
    id: string
  ): Promise<ReconstructionManifestArtifact | undefined> {
    return this.store.getById(id);
  }

  public async getByRunId(
    runId: string
  ): Promise<ReconstructionManifestArtifact | undefined> {
    const all = await this.store.list();
    return all.find((artifact) => artifact.runId === runId);
  }
}

export class InMemoryFigmaDesignGenerationRepository
  implements FigmaDesignGenerationRepository
{
  private readonly store = new InMemoryStore<FigmaDesignGenerationArtifact>();

  public async save(artifact: FigmaDesignGenerationArtifact): Promise<void> {
    await this.store.save(artifact);
  }

  public async getById(
    id: string
  ): Promise<FigmaDesignGenerationArtifact | undefined> {
    return this.store.getById(id);
  }

  public async getByRunId(
    runId: string
  ): Promise<FigmaDesignGenerationArtifact | undefined> {
    const all = await this.store.list();
    return all.find((artifact) => artifact.runId === runId);
  }
}

export class InMemoryAnalysisRunRepository implements AnalysisRunRepository {
  private readonly requestStore = new InMemoryStore<AnalysisRunRequest>();
  private readonly store = new InMemoryStore<AnalysisRun>();

  public async saveRequest(request: AnalysisRunRequest): Promise<void> {
    await this.requestStore.save(request);
  }

  public async save(run: AnalysisRun): Promise<void> {
    await this.store.save(run);
  }

  public async getById(id: string): Promise<AnalysisRun | undefined> {
    return this.store.getById(id);
  }

  public async list(): Promise<AnalysisRun[]> {
    return this.store.list();
  }
}

export class InMemoryAnalysisRunReportRepository
  implements AnalysisRunReportRepository
{
  private readonly store = new InMemoryStore<AnalysisRunReport>();

  public async save(report: AnalysisRunReport): Promise<void> {
    await this.store.save(report);
  }

  public async getById(id: string): Promise<AnalysisRunReport | undefined> {
    return this.store.getById(id);
  }

  public async getByAnalysisRunId(
    analysisRunId: string
  ): Promise<AnalysisRunReport | undefined> {
    const all = await this.store.list();
    return all.find((record) => record.analysisRunId === analysisRunId);
  }
}

export class InMemoryAnalysisReviewDecisionRepository
  implements AnalysisReviewDecisionRepository
{
  private readonly store = new InMemoryStore<AnalysisReviewDecision>();

  public async save(decision: AnalysisReviewDecision): Promise<void> {
    await this.store.save(decision);
  }

  public async getById(id: string): Promise<AnalysisReviewDecision | undefined> {
    return this.store.getById(id);
  }

  public async listByAnalysisRunId(
    analysisRunId: string
  ): Promise<AnalysisReviewDecision[]> {
    const all = await this.store.list();
    return all.filter((record) => record.analysisRunId === analysisRunId);
  }
}

export class InMemoryAnalysisExportRepository implements AnalysisExportRepository {
  private readonly store = new InMemoryStore<AnalysisExport>();

  public async save(exportRecord: AnalysisExport): Promise<void> {
    await this.store.save(exportRecord);
  }

  public async getById(id: string): Promise<AnalysisExport | undefined> {
    return this.store.getById(id);
  }

  public async listByAnalysisRunId(analysisRunId: string): Promise<AnalysisExport[]> {
    const all = await this.store.list();
    return all.filter((record) => record.analysisRunId === analysisRunId);
  }
}

export class InMemoryMatchOverrideRepository implements MatchOverrideRepository {
  private readonly records = new Map<string, MatchOverride>();

  public async save(override: MatchOverride): Promise<void> {
    this.records.set(override.overrideId, override);
  }

  public async getById(id: string): Promise<MatchOverride | undefined> {
    return this.records.get(id);
  }

  public async listByMatchingId(matchingId: string): Promise<MatchOverride[]> {
    return [...this.records.values()].filter((record) => record.matchingId === matchingId);
  }
}

export class InMemoryGovernanceDecisionRepository
  implements GovernanceDecisionRepository
{
  private readonly store = new InMemoryStore<GovernanceDecision>();

  public async save(decision: GovernanceDecision): Promise<void> {
    await this.store.save(decision);
  }

  public async getById(id: string): Promise<GovernanceDecision | undefined> {
    return this.store.getById(id);
  }
}

export class InMemoryReconstructionPlanRepository
  implements ReconstructionPlanRepository
{
  private readonly store = new InMemoryStore<FigmaReconstructionPlan>();

  public async save(plan: FigmaReconstructionPlan): Promise<void> {
    await this.store.save(plan);
  }

  public async getById(id: string): Promise<FigmaReconstructionPlan | undefined> {
    return this.store.getById(id);
  }
}

export class InMemoryValidationReportRepository
  implements ValidationReportRepository
{
  private readonly store = new InMemoryStore<ValidationReport>();

  public async save(report: ValidationReport): Promise<void> {
    await this.store.save(report);
  }

  public async getById(id: string): Promise<ValidationReport | undefined> {
    return this.store.getById(id);
  }
}
