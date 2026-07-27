import { DomainError } from "./errors.js";

export const WORKFLOW_STATUSES = [
  "CREATED",
  "VALIDATING_INPUT",
  "CAPTURE_PENDING",
  "CAPTURING",
  "NORMALIZATION_PENDING",
  "NORMALIZING",
  "CLASSIFICATION_PENDING",
  "CLASSIFYING",
  "FIGMA_CATALOG_PENDING",
  "LOADING_FIGMA_CATALOG",
  "MATCHING_PENDING",
  "MATCHING",
  "REVIEW_PENDING",
  "RECONSTRUCTION_PENDING",
  "RECONSTRUCTING",
  "VALIDATION_PENDING",
  "VALIDATING",
  "COMPLETED",
  "PARTIALLY_COMPLETED",
  "FAILED",
  "CANCELLED"
] as const;

export type RecoveryJobStatus = (typeof WORKFLOW_STATUSES)[number];

const ALLOWED_TRANSITIONS: Record<RecoveryJobStatus, RecoveryJobStatus[]> = {
  CREATED: ["VALIDATING_INPUT", "CANCELLED"],
  VALIDATING_INPUT: ["CAPTURE_PENDING", "FAILED", "CANCELLED"],
  CAPTURE_PENDING: ["CAPTURING", "FAILED", "CANCELLED"],
  CAPTURING: ["NORMALIZATION_PENDING", "FAILED", "CANCELLED"],
  NORMALIZATION_PENDING: ["NORMALIZING", "FAILED", "CANCELLED"],
  NORMALIZING: ["CLASSIFICATION_PENDING", "FAILED", "CANCELLED"],
  CLASSIFICATION_PENDING: ["CLASSIFYING", "FAILED", "CANCELLED"],
  CLASSIFYING: ["FIGMA_CATALOG_PENDING", "FAILED", "CANCELLED"],
  FIGMA_CATALOG_PENDING: ["LOADING_FIGMA_CATALOG", "FAILED", "CANCELLED"],
  LOADING_FIGMA_CATALOG: ["MATCHING_PENDING", "FAILED", "CANCELLED"],
  MATCHING_PENDING: ["MATCHING", "FAILED", "CANCELLED"],
  MATCHING: ["REVIEW_PENDING", "FAILED", "CANCELLED"],
  REVIEW_PENDING: [
    "RECONSTRUCTION_PENDING",
    "PARTIALLY_COMPLETED",
    "FAILED",
    "CANCELLED"
  ],
  RECONSTRUCTION_PENDING: ["RECONSTRUCTING", "FAILED", "CANCELLED"],
  RECONSTRUCTING: ["VALIDATION_PENDING", "FAILED", "CANCELLED"],
  VALIDATION_PENDING: ["VALIDATING", "FAILED", "CANCELLED"],
  VALIDATING: ["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "CANCELLED"],
  COMPLETED: [],
  PARTIALLY_COMPLETED: [],
  FAILED: [],
  CANCELLED: []
};

export const canTransitionWorkflow = (
  from: RecoveryJobStatus,
  to: RecoveryJobStatus
): boolean => ALLOWED_TRANSITIONS[from].includes(to);

export const transitionWorkflow = (
  from: RecoveryJobStatus,
  to: RecoveryJobStatus,
  correlationId?: string
): RecoveryJobStatus => {
  if (!canTransitionWorkflow(from, to)) {
    const errorInput: ConstructorParameters<typeof DomainError>[0] = {
      code: "VALIDATION_ERROR",
      message: `Invalid workflow transition from ${from} to ${to}.`,
      details: {
        from,
        to
      }
    };

    if (correlationId) {
      errorInput.correlationId = correlationId;
    }

    throw new DomainError(errorInput);
  }

  return to;
};
