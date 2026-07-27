import { createStableId } from "@wyndrom/shared-types";
import type {
  FigmaCatalogAuditSummary,
  FigmaCatalogWarning,
  FigmaDesignSystemCatalog
} from "@wyndrom/shared-types";
import { CURRENT_SCHEMA_VERSION } from "@wyndrom/shared-types";

const createFinding = (
  classification: FigmaCatalogWarning["classification"],
  message: string,
  entityType: string,
  entityId?: string
): FigmaCatalogWarning => ({
  id: createStableId("audit"),
  classification,
  message,
  entityType,
  ...(entityId ? { entityId } : {})
});

export const generateAuditSummary = (
  catalog: FigmaDesignSystemCatalog,
  limitations: string[]
): FigmaCatalogAuditSummary => {
  const findings: FigmaCatalogWarning[] = [...catalog.warnings];

  for (const component of catalog.components) {
    if (!component.key) {
      findings.push(
        createFinding(
          "VERIFIED_FINDING",
          "Component is missing a component key.",
          "component",
          component.id
        )
      );
    }

    if (component.name === "Component 1") {
      findings.push(
        createFinding(
          "HEURISTIC_FINDING",
          "Component has a generic name and should be reviewed.",
          "component",
          component.id
        )
      );
    }

    if (component.inferredCategory.reviewRecommended) {
      findings.push(
        createFinding(
          "RECOMMENDATION",
          "Component category should be reviewed.",
          "component",
          component.id
        )
      );
    }
  }

  for (const set of catalog.componentSets) {
    if (!set.defaultVariant) {
      findings.push(
        createFinding(
          "HEURISTIC_FINDING",
          "Component set has no clear default variant.",
          "component-set",
          set.id
        )
      );
    }
  }

  for (const variable of catalog.variables) {
    if (variable.aliasPath.length > 2) {
      findings.push(
        createFinding(
          "HEURISTIC_FINDING",
          "Variable alias chain is deeper than expected.",
          "variable",
          variable.id
        )
      );
    }

    if (variable.warnings.some((warning) => warning.includes("cycle"))) {
      findings.push(
        createFinding(
          "VERIFIED_FINDING",
          "Variable alias cycle detected.",
          "variable",
          variable.id
        )
      );
    }
  }

  const categoryCounts = catalog.components.reduce<Record<string, number>>(
    (accumulator, component) => {
      accumulator[component.inferredCategory.category] =
        (accumulator[component.inferredCategory.category] ?? 0) + 1;
      return accumulator;
    },
    {}
  );

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createStableId("audit"),
    catalogId: catalog.id,
    pagesScanned: catalog.pages.length,
    componentCount: catalog.components.length,
    componentSetCount: catalog.componentSets.length,
    variantCount: catalog.components.reduce(
      (sum, component) => sum + component.variants.length,
      0
    ),
    localComponentCount: catalog.components.filter((component) => !component.remote)
      .length,
    remoteComponentCount: catalog.components.filter((component) => component.remote)
      .length,
    variableCollectionCount: catalog.variableCollections.length,
    variableCount: catalog.variables.length,
    styleCount: catalog.styles.length,
    nestedRelationshipCount: catalog.nestedRelationships.length,
    categoryCounts,
    findings,
    limitations
  };
};
