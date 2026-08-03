import { randomUUID } from "node:crypto";

const ENTITY_PREFIXES = [
  "project",
  "product",
  "capture_request",
  "capture",
  "asset",
  "element",
  "normalization_request",
  "normalization",
  "classification_request",
  "classification_result",
  "classification_review",
  "classification_override",
  "classification_conflict",
  "gap",
  "legacy",
  "override",
  "normalized_page",
  "normalized_element",
  "relationship",
  "region",
  "pattern",
  "report",
  "catalog",
  "scan",
  "page",
  "page_structure",
  "search",
  "structure_node",
  "match",
  "analysis",
  "export",
  "review",
  "review_decision",
  "reconstruction",
  "validation",
  "job",
  "audit",
  "decision",
  "design_system",
  "semantic_interface",
  "semantic_element",
  "component_resolution",
  "destination_readiness",
  "reconstruction_manifest",
  "reconstruction_manifest_node",
  "reconstruction_operation",
  "figma_design_generation",
  "figma_generation_operation",
  "design_system_component",
  "design_system_component_set",
  "design_system_page",
  "design_system_variable",
  "design_system_variable_collection",
  "design_system_style"
] as const;

export type EntityPrefix = (typeof ENTITY_PREFIXES)[number];

export type StableId = `${EntityPrefix}_${string}`;

export const createStableId = (
  prefix: EntityPrefix,
  seed: string = randomUUID().replace(/-/g, "")
): StableId => `${prefix}_${seed}`;

export const isStableId = (value: string): value is StableId =>
  ENTITY_PREFIXES.some((prefix) => value.startsWith(`${prefix}_`));
