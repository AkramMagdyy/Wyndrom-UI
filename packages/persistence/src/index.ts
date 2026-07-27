import {
  type ComponentMatch,
  type FigmaDesignSystemCatalog,
  type FigmaReconstructionPlan,
  type GovernanceDecision,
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

export interface FigmaCatalogRepository {
  save(catalog: FigmaDesignSystemCatalog): Promise<void>;
  getById(id: string): Promise<FigmaDesignSystemCatalog | undefined>;
}

export interface ComponentMatchRepository {
  save(match: ComponentMatch): Promise<void>;
  getById(id: string): Promise<ComponentMatch | undefined>;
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

export class InMemoryFigmaCatalogRepository implements FigmaCatalogRepository {
  private readonly store = new InMemoryStore<FigmaDesignSystemCatalog>();

  public async save(catalog: FigmaDesignSystemCatalog): Promise<void> {
    await this.store.save(catalog);
  }

  public async getById(id: string): Promise<FigmaDesignSystemCatalog | undefined> {
    return this.store.getById(id);
  }
}

export class InMemoryComponentMatchRepository
  implements ComponentMatchRepository
{
  private readonly store = new InMemoryStore<ComponentMatch>();

  public async save(match: ComponentMatch): Promise<void> {
    await this.store.save(match);
  }

  public async getById(id: string): Promise<ComponentMatch | undefined> {
    return this.store.getById(id);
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
