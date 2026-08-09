import type {
  DashboardSnapshot,
  GenerationJobSnapshot,
  RealModePreflightReport,
  ReviewQueueItemSnapshot
} from "./analysis-dashboard";
import {
  formatDuration,
  getDestinationReadinessSummary,
  getGeneratedDesignSummary,
  getReviewQueueItems,
  getStageViewModels,
  type AnalysisUiError,
  type WorkspaceMode
} from "./analysis-interface";
import type { RunSetupDraft } from "./run-setup";

export type AgentExperienceState =
  | "SETUP"
  | "ANALYZING"
  | "ANALYSIS_FAILED"
  | "REVIEW_REQUIRED"
  | "READY_TO_CONNECT_FIGMA"
  | "WAITING_FOR_FIGMA"
  | "FIGMA_CONNECTED"
  | "READY_TO_GENERATE"
  | "GENERATING"
  | "ROLLING_BACK"
  | "GENERATION_COMPLETED"
  | "GENERATION_COMPLETED_WITH_WARNINGS"
  | "GENERATION_FAILED"
  | "ROLLED_BACK"
  | "ACTION_REQUIRED";

export interface AgentMilestoneViewModel {
  id: string;
  label: string;
  status: "complete" | "active" | "pending" | "warning" | "failed";
  description: string;
}

export interface AgentReviewItemViewModel {
  id: string;
  title: string;
  subtitle: string;
  statusLabel: string;
  severityLabel: string;
  priorityLabel: string;
  blockingLabel: string;
  recommendedAction?: string;
  reasonSummary: string;
  linkedGap: boolean;
  raw: ReviewQueueItemSnapshot;
}

export interface AgentExperienceViewModel {
  state: AgentExperienceState;
  title: string;
  description: string;
  statusPill: string;
  primaryActionLabel?: string | undefined;
  secondaryActionLabel?: string | undefined;
  productionUrlLabel?: string | undefined;
  destinationLabel?: string | undefined;
  resultUrl?: string | undefined;
  pairingCode?: string | undefined;
  currentActivity: string;
  summaryChips: string[];
  warnings: string[];
  blockers: string[];
  reviewItems: AgentReviewItemViewModel[];
  selectedReviewItem: AgentReviewItemViewModel | null;
  milestones: AgentMilestoneViewModel[];
  screenshotDataUrl?: string | undefined;
  screenshotMessage?: string | undefined;
  developerDetailsHref: string;
}

const PRODUCT_MILESTONES = [
  {
    id: "capture",
    label: "Capturing the live interface",
    description: "Collecting a safe snapshot of the production page."
  },
  {
    id: "structure",
    label: "Understanding the page structure",
    description: "Identifying major regions and reusable UI patterns."
  },
  {
    id: "catalog",
    label: "Reading your Design System",
    description: "Loading the Figma source and its reusable building blocks."
  },
  {
    id: "matching",
    label: "Matching interface elements",
    description: "Linking the live interface to known Design System parts."
  },
  {
    id: "layout",
    label: "Preparing the editable layout",
    description: "Building the editable reconstruction plan."
  },
  {
    id: "destination",
    label: "Checking the Destination Figma File",
    description: "Confirming the destination file is ready for generation."
  }
] as const;

const stageGroups: Record<string, string[]> = {
  capture: ["INPUT_VALIDATION", "PRODUCTION_CAPTURE"],
  structure: ["PAGE_STRUCTURE_UNDERSTANDING", "UI_NORMALIZATION", "UI_CLASSIFICATION"],
  catalog: ["DESIGN_SYSTEM_DISCOVERY", "FIGMA_CATALOG_LOADING"],
  matching: ["COMPONENT_MATCHING", "COMPONENT_INSTANCE_RESOLUTION"],
  layout: ["RECONSTRUCTION_MANIFEST", "REPORT_GENERATION"],
  destination: ["DESTINATION_FIGMA_READINESS"]
};

const humanize = (value: string): string =>
  value
    .split(/[_-]/g)
    .filter((part) => part.length > 0)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1).toLowerCase()}`)
    .join(" ");

const createDeveloperDetailsHref = (
  draft: RunSetupDraft | null,
  runId?: string | null
): string => {
  const params = new URLSearchParams();

  if (draft) {
    params.set("action", draft.action);
    params.set("source", "setup");
  }

  if (runId) {
    params.set("runId", runId);
  }

  const query = params.toString();
  return query.length > 0 ? `/dev/analysis?${query}` : "/dev/analysis";
};

const createReviewItemViewModel = (
  item: ReviewQueueItemSnapshot
): AgentReviewItemViewModel => ({
  id: item.id,
  title:
    item.reviewType === "Editable frame fallback"
      ? `${humanize(item.productionElementType)} will use an editable frame`
      : `${humanize(item.productionElementType)} requires review`,
  subtitle: item.suggestedComponentName
    ? `Suggested component: ${item.suggestedComponentName}`
    : item.reviewType === "Design System blocker"
      ? "Design System setup needs attention"
      : "No Design System component selected yet",
  statusLabel: item.statusLabel,
  severityLabel: item.severity,
  priorityLabel: item.priority,
  blockingLabel: item.blocking ? "Blocking" : "Non-blocking",
  ...(item.recommendedAction ? { recommendedAction: item.recommendedAction } : {}),
  reasonSummary: item.reasonSummary,
  linkedGap: Boolean(item.designSystemGapId),
  raw: item
});

const getMilestones = (input: {
  mode: WorkspaceMode;
  snapshot: DashboardSnapshot | null;
  running: boolean;
  elapsedMs: number;
}): AgentMilestoneViewModel[] => {
  const stages = getStageViewModels(input);

  return PRODUCT_MILESTONES.map((milestone) => {
    const relatedStages = stages.filter((stage) =>
      stageGroups[milestone.id]?.includes(stage.stage)
    );
    const hasFailed = relatedStages.some((stage) => stage.status === "FAILED");
    const hasWarning = relatedStages.some(
      (stage) => stage.status === "PARTIALLY_COMPLETED"
    );
    const hasActive = relatedStages.some((stage) => stage.status === "RUNNING");
    const allComplete =
      relatedStages.length > 0 &&
      relatedStages.every(
        (stage) =>
          stage.status === "COMPLETED" || stage.status === "PARTIALLY_COMPLETED"
      );

    return {
      id: milestone.id,
      label: milestone.label,
      description: milestone.description,
      status: hasFailed
        ? "failed"
        : hasWarning
          ? "warning"
          : allComplete
            ? "complete"
            : hasActive
              ? "active"
              : "pending"
    };
  });
};

const getWarnings = (
  snapshot: DashboardSnapshot | null,
  preflight: RealModePreflightReport | null
): string[] => {
  const warnings = new Set<string>();

  for (const check of preflight?.checks ?? []) {
    if (check.status === "warning") {
      warnings.add(check.detail);
    }
  }

  for (const stage of snapshot?.stageStatuses ?? []) {
    if (stage.status === "PARTIALLY_COMPLETED" && stage.failure?.safeMessage) {
      warnings.add(stage.failure.safeMessage);
    }
  }

  return Array.from(warnings).slice(0, 4);
};

const getBlockers = (
  snapshot: DashboardSnapshot | null,
  preflight: RealModePreflightReport | null,
  error: AnalysisUiError | null
): string[] => {
  if (error) {
    return [error.message];
  }

  const blockers = new Set<string>();

  for (const check of preflight?.checks ?? []) {
    if (check.status === "fail") {
      blockers.add(check.detail);
    }
  }

  for (const item of snapshot?.blockingIssueItems ?? []) {
    blockers.add(item.safeMessage);
  }

  for (const stage of snapshot?.stageStatuses ?? []) {
    if (stage.status === "FAILED" && stage.failure?.safeMessage) {
      blockers.add(stage.failure.safeMessage);
    }
  }

  return Array.from(blockers).slice(0, 4);
};

const getCurrentActivity = (milestones: AgentMilestoneViewModel[]): string => {
  const active = milestones.find((milestone) => milestone.status === "active");
  if (active) {
    return active.label;
  }

  const warning = milestones.find((milestone) => milestone.status === "warning");
  if (warning) {
    return `${warning.label} finished with follow-up required`;
  }

  const failed = milestones.find((milestone) => milestone.status === "failed");
  if (failed) {
    return `${failed.label} could not be completed`;
  }

  const completed = milestones.filter((milestone) => milestone.status === "complete").length;
  if (completed > 0) {
    return `${completed} of ${milestones.length} workflow steps completed`;
  }

  return "Preparing the workflow";
};

const createSummaryChips = (input: {
  snapshot: DashboardSnapshot | null;
  reviewItems: AgentReviewItemViewModel[];
  preflight: RealModePreflightReport | null;
  generationJob: GenerationJobSnapshot | null;
}): string[] => {
  const chips: string[] = [];
  const snapshot = input.snapshot;
  const generatedDesign = getGeneratedDesignSummary(snapshot);
  const destinationReadiness = getDestinationReadinessSummary(snapshot);

  if (snapshot) {
    chips.push(`${snapshot.summary.capturedElements} interface elements captured`);
    chips.push(`${snapshot.summary.classifiedElements} elements understood`);
  }

  if (input.reviewItems.length > 0) {
    chips.push(`${input.reviewItems.length} decisions need review`);
  }

  if (snapshot?.designSystemMatchReadiness?.message) {
    chips.push(snapshot.designSystemMatchReadiness.message);
  }

  if (snapshot?.componentMatchResults) {
    const confirmed = snapshot.componentMatchResults.filter(
      (item) => item.matchType === "EXACT" || item.matchType === "STRUCTURAL"
    ).length;
    chips.push(`${confirmed} components matched automatically`);
  }

  if (destinationReadiness) {
    chips.push(`Destination status: ${humanize(destinationReadiness.overallStatus)}`);
  }

  if (generatedDesign) {
    chips.push(`${generatedDesign.createdNodeCount} editable nodes prepared`);
  } else if (input.generationJob?.status) {
    chips.push(`Figma job: ${humanize(input.generationJob.status)}`);
  }

  if (
    input.generationJob &&
    input.preflight?.checks.some((check) => check.name === "Generation job storage")
  ) {
    const storageCheck = input.preflight.checks.find(
      (check) => check.name === "Generation job storage"
    );
    if (storageCheck) {
      chips.push(storageCheck.detail);
    }
  }

  return chips.slice(0, 6);
};

export const createAgentExperienceViewModel = (input: {
  mode: WorkspaceMode;
  setupDraft: RunSetupDraft | null;
  snapshot: DashboardSnapshot | null;
  preflight: RealModePreflightReport | null;
  generationJob: GenerationJobSnapshot | null;
  running: boolean;
  elapsedMs: number;
  error: AnalysisUiError | null;
  selectedReviewItemId?: string | null;
}): AgentExperienceViewModel => {
  const reviewItems = getReviewQueueItems(input.snapshot).map(createReviewItemViewModel);
  const selectedReviewItem =
    reviewItems.find((item) => item.id === input.selectedReviewItemId) ??
    reviewItems[0] ??
    null;
  const milestones = getMilestones({
    mode: input.mode,
    snapshot: input.snapshot,
    running: input.running,
    elapsedMs: input.elapsedMs
  });
  const warnings = getWarnings(input.snapshot, input.preflight);
  const blockers = getBlockers(input.snapshot, input.preflight, input.error);
  const destinationReadiness = getDestinationReadinessSummary(input.snapshot);
  const generatedDesign = getGeneratedDesignSummary(input.snapshot);
  const screenshot = input.snapshot?.captureOverview?.screenshot;
  const developerDetailsHref = createDeveloperDetailsHref(
    input.setupDraft,
    input.snapshot?.runId
  );
  const summaryChips = createSummaryChips({
    snapshot: input.snapshot,
    reviewItems,
    preflight: input.preflight,
    generationJob: input.generationJob
  });
  const currentActivity = getCurrentActivity(milestones);
  const productionUrlLabel = input.setupDraft?.productionUrl ?? input.snapshot?.productionUrl;
  const destinationLabel =
    input.setupDraft?.destinationFileLabel ?? input.setupDraft?.destinationLink;

  if (!input.setupDraft && !input.snapshot && !input.running && !input.error) {
    return {
      state: "SETUP",
      title: "Turn your live interface into an editable Figma design",
      description:
        "Connect your production page, Design System, and destination file to start the agent workflow.",
      statusPill: "Source setup",
      productionUrlLabel,
      destinationLabel,
      currentActivity,
      summaryChips,
      warnings,
      blockers,
      reviewItems,
      selectedReviewItem,
      milestones,
      developerDetailsHref
    };
  }

  if (input.preflight && !input.preflight.ready && !input.snapshot && !input.running) {
    return {
      state: "ACTION_REQUIRED",
      title: "Wyndrom needs your attention before continuing",
      description:
        blockers[0] ??
        "One or more setup checks need to be resolved before the analysis can start.",
      statusPill: "Action required",
      primaryActionLabel: "Update sources",
      secondaryActionLabel: "Developer details",
      productionUrlLabel,
      destinationLabel,
      currentActivity,
      summaryChips,
      warnings,
      blockers,
      reviewItems,
      selectedReviewItem,
      milestones,
      developerDetailsHref
    };
  }

  if (input.running) {
    return {
      state: "ANALYZING",
      title: "Wyndrom is understanding your interface",
      description:
        "The agent is capturing the page, reading your Design System, and preparing the editable layout.",
      statusPill: `Analyzing • ${formatDuration(input.elapsedMs)}`,
      productionUrlLabel,
      destinationLabel,
      currentActivity,
      summaryChips,
      warnings,
      blockers,
      reviewItems,
      selectedReviewItem,
      milestones,
      ...(screenshot?.dataUrl ? { screenshotDataUrl: screenshot.dataUrl } : {}),
      ...(screenshot?.message ? { screenshotMessage: screenshot.message } : {}),
      developerDetailsHref
    };
  }

  if (input.error && input.snapshot && input.snapshot.status !== "FAILED") {
    return {
      state: "ACTION_REQUIRED",
      title: "Wyndrom could not start the Figma connection",
      description:
        input.error.message ??
        "The completed analysis is still available, but the Figma connection could not be prepared.",
      statusPill: "Connection failed",
      primaryActionLabel: "Retry connection",
      secondaryActionLabel: "Developer details",
      productionUrlLabel,
      destinationLabel,
      currentActivity,
      summaryChips,
      warnings,
      blockers: [input.error.message],
      reviewItems,
      selectedReviewItem,
      milestones,
      ...(screenshot?.dataUrl ? { screenshotDataUrl: screenshot.dataUrl } : {}),
      ...(screenshot?.message ? { screenshotMessage: screenshot.message } : {}),
      developerDetailsHref
    };
  }

  if (input.error || input.snapshot?.status === "FAILED") {
    return {
      state: "ANALYSIS_FAILED",
      title: "Wyndrom could not analyze this interface",
      description:
        input.error?.message ??
        "One or more workflow steps could not complete safely for this page.",
      statusPill: "Analysis failed",
      primaryActionLabel: "Try again",
      secondaryActionLabel: "Developer details",
      productionUrlLabel,
      destinationLabel,
      currentActivity,
      summaryChips,
      warnings,
      blockers,
      reviewItems,
      selectedReviewItem,
      milestones,
      ...(screenshot?.dataUrl ? { screenshotDataUrl: screenshot.dataUrl } : {}),
      ...(screenshot?.message ? { screenshotMessage: screenshot.message } : {}),
      developerDetailsHref
    };
  }

  if (input.generationJob) {
    const job = input.generationJob;
    if (job.status === "FAILED" || job.status === "CANCELLED" || job.status === "EXPIRED") {
      return {
        state: "GENERATION_FAILED",
        title: "Wyndrom could not finish the Figma generation",
        description:
          job.diagnostics[0]?.message ??
          "The generation session ended before a completed editable design was produced.",
        statusPill: humanize(job.status),
        primaryActionLabel: "Try again",
        secondaryActionLabel: "Developer details",
        productionUrlLabel,
        destinationLabel,
        currentActivity,
        summaryChips,
        warnings,
        blockers,
        reviewItems,
        selectedReviewItem,
        milestones,
        developerDetailsHref
      };
    }

    if (job.status === "ROLLED_BACK") {
      return {
        state: "ROLLED_BACK",
        title: "The Figma generation was rolled back",
        description:
          "Wyndrom stopped after a downstream issue and rolled back the generated changes safely.",
        statusPill: "Rolled back",
        primaryActionLabel: "Review details",
        productionUrlLabel,
        destinationLabel,
        currentActivity,
        summaryChips,
        warnings,
        blockers,
        reviewItems,
        selectedReviewItem,
        milestones,
        developerDetailsHref
      };
    }

    if (job.status === "COMPLETED" || job.status === "COMPLETED_WITH_WARNINGS") {
      return {
        state:
          job.status === "COMPLETED"
            ? "GENERATION_COMPLETED"
            : "GENERATION_COMPLETED_WITH_WARNINGS",
        title:
          job.status === "COMPLETED"
            ? "Your editable design is ready"
            : "Your editable design is ready with warnings",
        description:
          generatedDesign?.resultUrl
            ? "Open the generated Figma result to continue editing."
            : "The Figma session completed and the result is ready to open.",
        statusPill: job.status === "COMPLETED" ? "Ready in Figma" : "Ready with warnings",
        primaryActionLabel: generatedDesign?.resultUrl ? "Open in Figma" : undefined,
        secondaryActionLabel: "Start another page",
        productionUrlLabel,
        destinationLabel,
        ...(generatedDesign?.resultUrl ? { resultUrl: generatedDesign.resultUrl } : {}),
        currentActivity,
        summaryChips,
        warnings,
        blockers,
        reviewItems,
        selectedReviewItem,
        milestones,
        developerDetailsHref
      };
    }

    if (job.connectedToPlugin && (job.status === "CLAIMED" || job.status === "AWAITING_CONFIRMATION")) {
      return {
        state: "FIGMA_CONNECTED",
        title: "Wyndrom is connected to your Figma file",
        description:
          "Keep the Figma plugin open while Wyndrom confirms the job and begins generation.",
        statusPill: "Figma connected",
        productionUrlLabel,
        destinationLabel,
        currentActivity,
        summaryChips,
        warnings,
        blockers,
        reviewItems,
        selectedReviewItem,
        milestones,
        developerDetailsHref
      };
    }

    if (
      !job.connectedToPlugin &&
      ["PENDING_PAIRING", "CLAIMED", "AWAITING_CONFIRMATION"].includes(job.status)
    ) {
      return {
        state: "WAITING_FOR_FIGMA",
        title: "Connect Wyndrom to your Figma file",
        description:
          "Open the destination file, run the Wyndrom Bridge plugin, and enter the pairing code to continue.",
        statusPill: "Waiting for Figma",
        ...(job.pairingCode ? { pairingCode: job.pairingCode } : {}),
        productionUrlLabel,
        destinationLabel,
        currentActivity,
        summaryChips,
        warnings,
        blockers,
        reviewItems,
        selectedReviewItem,
        milestones,
        developerDetailsHref
      };
    }

    if (job.status === "ROLLING_BACK") {
      return {
        state: "ROLLING_BACK",
        title: "Wyndrom is rolling back the Figma generation",
        description:
          "The agent is reverting incomplete output so the destination file stays safe and consistent.",
        statusPill: "Rolling back",
        productionUrlLabel,
        destinationLabel,
        currentActivity,
        summaryChips,
        warnings,
        blockers,
        reviewItems,
        selectedReviewItem,
        milestones,
        developerDetailsHref
      };
    }

    return {
      state: "GENERATING",
      title: "Wyndrom is generating your editable design",
      description:
        job.progress?.message ??
        "The agent is building the result in Figma and syncing progress through the companion bridge.",
      statusPill: "Generating",
      productionUrlLabel,
      destinationLabel,
      currentActivity,
      summaryChips,
      warnings,
      blockers,
      reviewItems,
      selectedReviewItem,
      milestones,
      developerDetailsHref
    };
  }

  if (
    destinationReadiness?.overallStatus === "BLOCKED" ||
    blockers.length > 0
  ) {
    return {
      state: "ACTION_REQUIRED",
      title: "Wyndrom needs your attention before continuing",
      description:
        blockers[0] ??
        "One or more blocking conditions need to be resolved before generation can continue.",
      statusPill: "Action required",
      primaryActionLabel: "Review decisions",
      secondaryActionLabel: "Developer details",
      productionUrlLabel,
      destinationLabel,
      currentActivity,
      summaryChips,
      warnings,
      blockers,
      reviewItems,
      selectedReviewItem,
      milestones,
      ...(screenshot?.dataUrl ? { screenshotDataUrl: screenshot.dataUrl } : {}),
      ...(screenshot?.message ? { screenshotMessage: screenshot.message } : {}),
      developerDetailsHref
    };
  }

  if (reviewItems.length > 0) {
    return {
      state: "REVIEW_REQUIRED",
      title: "Your interface is ready for review",
      description:
        "Wyndrom resolved the strong matches automatically and surfaced only the items that may need attention.",
      statusPill: "Review required",
      primaryActionLabel: "Continue to Figma",
      secondaryActionLabel: "View all matches",
      productionUrlLabel,
      destinationLabel,
      currentActivity,
      summaryChips,
      warnings,
      blockers,
      reviewItems,
      selectedReviewItem,
      milestones,
      ...(screenshot?.dataUrl ? { screenshotDataUrl: screenshot.dataUrl } : {}),
      ...(screenshot?.message ? { screenshotMessage: screenshot.message } : {}),
      developerDetailsHref
    };
  }

  if (input.mode === "fixture") {
    return {
      state: "READY_TO_GENERATE",
      title: "Your editable design is ready to generate",
      description:
        "Fixture analysis is complete and the generated result can be produced directly from this workspace.",
      statusPill: "Ready to generate",
      primaryActionLabel: "Generate design",
      secondaryActionLabel: "Developer details",
      productionUrlLabel,
      destinationLabel,
      currentActivity,
      summaryChips,
      warnings,
      blockers,
      reviewItems,
      selectedReviewItem,
      milestones,
      ...(screenshot?.dataUrl ? { screenshotDataUrl: screenshot.dataUrl } : {}),
      ...(screenshot?.message ? { screenshotMessage: screenshot.message } : {}),
      developerDetailsHref
    };
  }

  return {
    state: "READY_TO_CONNECT_FIGMA",
    title: "Your editable design is ready to generate",
    description:
      "The analysis is complete. Connect Wyndrom to Figma when you are ready to create the editable result.",
    statusPill: "Ready for Figma",
    primaryActionLabel: "Connect Figma",
    secondaryActionLabel: "Developer details",
    productionUrlLabel,
    destinationLabel,
    currentActivity,
    summaryChips,
    warnings,
    blockers,
    reviewItems,
    selectedReviewItem,
    milestones,
    ...(screenshot?.dataUrl ? { screenshotDataUrl: screenshot.dataUrl } : {}),
    ...(screenshot?.message ? { screenshotMessage: screenshot.message } : {}),
    developerDetailsHref
  };
};
