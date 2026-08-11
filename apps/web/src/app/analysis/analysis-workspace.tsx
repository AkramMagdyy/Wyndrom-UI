"use client";

import React, { useEffect, useRef, useState } from "react";

import type {
  DashboardSnapshot,
  GenerationJobSnapshot,
  RealModePreflightReport
} from "../../lib/analysis-dashboard";
import {
  AnalysisRequestManager,
  buildRealModeRequestPath,
  canRunAnalysis,
  filterComponentResolutionResults,
  filterComponentMatchResults,
  filterClassifiedUiElements,
  filterCapturedUiElements,
  filterDestinationReadinessResults,
  filterDesignSystemComponents,
  filterDesignSystemComponentSets,
  filterDesignSystemGapItems,
  filterReconstructionManifestNodes,
  filterReviewQueueItems,
  getCapturedUiElementById,
  getCapturedUiElementTypeOptions,
  getComponentMatchForCapturedElement,
  getComponentMatchForClassification,
  getComponentMatchResults,
  getComponentMatchTypeOptions,
  getComponentResolutionComponentFamilyOptions,
  getComponentResolutionResults,
  getComponentResolutionStructureKindOptions,
  getClassificationForCapturedElement,
  getClassificationPrimaryTypeOptions,
  getClassifiedUiElements,
  getCapturedUiElements,
  getDestinationReadinessResults,
  getDestinationReadinessSummary,
  getDesignSystemComponents,
  getDesignSystemComponentSets,
  getDesignSystemGapForCapturedElement,
  getDesignSystemGapForClassification,
  getDesignSystemGapItems,
  getDesignSystemPublicationStatusLabel,
  getDesignSystemSnapshot,
  getEnvironmentLabel,
  getGeneratedDesignOperations,
  getGeneratedDesignSummary,
  getBlockingChecks,
  getReconstructionManifestNodes,
  getReconstructionManifestSummary,
  getSelectedReconstructionManifestNode,
  getSelectedDesignSystemGapItem,
  getSelectedDestinationReadinessResult,
  getSelectedCapturedUiElement,
  getSelectedClassifiedUiElement,
  getSelectedComponentMatchResult,
  getSelectedComponentResolutionResult,
  getSelectedDesignSystemComponent,
  getSelectedDesignSystemComponentSet,
  getSelectedReviewQueueItem,
  getPreflightStatusLabel,
  getReviewQueueItems,
  getResultHeadline,
  getStageViewModels,
  getStatusLabel,
  getSummaryMetricValue,
  getAnalysisSourceSummary,
  isDashboardSnapshot,
  formatDuration,
  formatPercentage,
  stringifyRawResponse,
  type AnalysisUiError,
  type ClassificationConfidenceFilter,
  type ComponentMatchTypeFilter,
  type ComponentResolutionPublicationFilter,
  type ComponentResolutionStatusFilter,
  type CapturedUiVisibilityFilter,
  type DestinationReadinessPublicationFilter,
  type DestinationReadinessStatusFilter,
  type DesignSystemDiscoveryItemTypeFilter,
  type DesignSystemDiscoveryPublicationFilter,
  type DesignSystemGapStatusFilter,
  type DesignSystemGapTypeFilter,
  type ReconstructionManifestStatusFilter,
  type ReconstructionManifestStrategyFilter,
  type ReviewQueuePriorityFilter,
  type ReviewQueueSeverityFilter,
  type ReviewQueueStatusFilter,
  type ReviewQueueTypeFilter,
  type WorkspaceMode
} from "../../lib/analysis-interface";
import {
  readRunSetupDraft,
  type RunSetupDraft
} from "../../lib/run-setup";
import styles from "./analysis-workspace.module.css";

type ResultTab =
  | "overview"
  | "captured-ui"
  | "page-structure"
  | "design-system"
  | "component-resolution"
  | "destination-readiness"
  | "reconstruction-manifest"
  | "generated-design"
  | "classification"
  | "component-matches"
  | "review-queue"
  | "design-system-gaps"
  | "diagnostics";

const RESULT_TABS: Array<{ id: ResultTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "captured-ui", label: "Captured UI" },
  { id: "page-structure", label: "Page Structure" },
  { id: "design-system", label: "Design System" },
  { id: "component-resolution", label: "Component Resolution" },
  { id: "destination-readiness", label: "Destination Readiness" },
  { id: "reconstruction-manifest", label: "Reconstruction Manifest" },
  { id: "generated-design", label: "Generated Design" },
  { id: "classification", label: "Classification" },
  { id: "component-matches", label: "Component Matches" },
  { id: "review-queue", label: "Review Queue" },
  { id: "design-system-gaps", label: "Design System Gaps" },
  { id: "diagnostics", label: "Diagnostics" }
];

const REAL_RUN_TIMEOUT_MS = 210_000;
const FIXTURE_RUN_TIMEOUT_MS = 60_000;
const REAL_GENERATION_JOB_STORAGE_KEY = "wyndrom:real-generation-job-id";
const REAL_ANALYSIS_SNAPSHOT_STORAGE_KEY = "wyndrom:real-analysis-snapshot";

interface StoredAnalysisSession {
  runId: string;
  draft: RunSetupDraft;
  snapshot: DashboardSnapshot;
  savedAt: string;
}

const isStoredAnalysisSession = (value: unknown): value is StoredAnalysisSession => {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<StoredAnalysisSession>;
  return (
    typeof candidate.runId === "string" &&
    typeof candidate.savedAt === "string" &&
    typeof candidate.draft === "object" &&
    candidate.draft !== null &&
    isDashboardSnapshot(candidate.snapshot)
  );
};

const readStoredAnalysisSession = (
  storage: Storage
): StoredAnalysisSession | null => {
  const raw = storage.getItem(REAL_ANALYSIS_SNAPSHOT_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    return isStoredAnalysisSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const formatCapturedUiElementTypeLabel = (value: string): string =>
  value
    .split(/[-_]/g)
    .filter((part) => part.length > 0)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
    .join(" ");

const formatCapturedUiFlagLabel = (value: boolean): string =>
  value ? "Yes" : "No";

const formatManifestStatusLabel = (value: string): string =>
  value
    .split(/[_-]/g)
    .filter((part) => part.length > 0)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1).toLowerCase()}`)
    .join(" ");

const getDestinationAvailabilityLabel = (value: string): string => {
  switch (value) {
    case "VERIFIED_AVAILABLE":
      return "Verified destination available";
    case "VERIFIED_UNAVAILABLE":
      return "Verified destination unavailable";
    case "POTENTIALLY_AVAILABLE":
      return "Published, awaiting destination verification";
    case "UNVERIFIED":
      return "Destination availability unverified";
    case "NOT_APPLICABLE":
      return "Not applicable";
    default:
      return formatManifestStatusLabel(value);
  }
};

const getGenerationEligibilityLabel = (value: string): string => {
  switch (value) {
    case "READY":
      return "Cross-file ready";
    case "READY_WITH_UNVERIFIED_DESTINATION":
      return "Published, destination unverified";
    case "REVIEW_REQUIRED":
      return "Review required";
    case "BLOCKED_LOCAL_ONLY":
      return "Blocked: local-only component";
    case "BLOCKED_MISSING_KEY":
      return "Blocked: missing component key";
    case "BLOCKED_DESTINATION_UNAVAILABLE":
      return "Blocked: destination unavailable";
    case "BLOCKED_RESOLUTION_UNRESOLVED":
      return "Blocked: unresolved resolution";
    case "NOT_APPLICABLE":
      return "Not applicable";
    default:
      return formatManifestStatusLabel(value);
  }
};

const getDestinationReadinessHeadline = (
  overallStatus: string
): { title: string; copy: string } => {
  switch (overallStatus) {
    case "READY":
      return {
        title: "Your editable design is ready to connect to Figma.",
        copy:
          "Wyndrom verified a reusable path from the matched Design System into the Destination File."
      };
    case "REVIEW_REQUIRED":
      return {
        title: "Wyndrom found reusable Design System components.",
        copy:
          "Final library access will be verified when Figma connects, and some items still need review before generation."
      };
    case "BLOCKED":
      return {
        title: "Cross-file generation is currently blocked.",
        copy:
          "One or more selected matches cannot yet be reused safely in the Destination File."
      };
    case "NOT_CONFIGURED":
      return {
        title: "Destination file not configured.",
        copy:
          "Older runs remain compatible, but this run cannot validate cross-file Figma readiness until a separate destination file is supplied."
      };
    default:
      return {
        title: "Destination readiness is available.",
        copy:
          "Review source publication evidence and destination access before generating an editable design."
      };
  }
};

const formatReviewQueueHeadline = (classifiedType: string): string =>
  `${classifiedType} requires review`;

const formatMatchTypeLabel = (
  value: "EXACT" | "STRUCTURAL" | "PARTIAL" | "NEAR" | "NO_MATCH"
): string => {
  if (value === "NO_MATCH") {
    return "No match";
  }

  return `${value[0]}${value.slice(1).toLowerCase()}`;
};

const formatConfidenceLabel = (
  confidenceLabel: "High" | "Medium" | "Low" | "Unknown",
  confidence?: number
): string => {
  if (typeof confidence === "number" && Number.isFinite(confidence) && confidence > 0) {
    return `${confidenceLabel} (${Math.round(confidence * 100)}%)`;
  }

  return confidenceLabel;
};

const formatPageStructureKindLabel = (value: string): string =>
  value
    .split(/[_-]/g)
    .filter((part) => part.length > 0)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1).toLowerCase()}`)
    .join(" ");

const findPageStructureNodeById = (
  node: NonNullable<DashboardSnapshot["pageStructure"]>["root"] | undefined,
  nodeId: string | null
): NonNullable<DashboardSnapshot["pageStructure"]>["root"] | null => {
  if (!node || !nodeId) {
    return null;
  }

  if (node.id === nodeId) {
    return node;
  }

  for (const child of node.children) {
    const found = findPageStructureNodeById(child, nodeId);

    if (found) {
      return found;
    }
  }

  return null;
};

function PageStructureTreeNode(props: {
  node: NonNullable<DashboardSnapshot["pageStructure"]>["root"];
  selectedNodeId: string | null;
  expandedNodeIds: Set<string>;
  onSelect: (nodeId: string) => void;
  onToggle: (nodeId: string) => void;
  level?: number;
}) {
  const level = props.level ?? 0;
  const hasChildren = props.node.children.length > 0;
  const expanded = props.expandedNodeIds.has(props.node.id);
  const selected = props.selectedNodeId === props.node.id;

  return (
    <div className={styles.treeNode}>
      <div
        className={`${styles.treeRow} ${selected ? styles.treeRowSelected : ""}`}
        style={{ paddingLeft: `${level * 16}px` }}
      >
        <button
          type="button"
          className={styles.treeToggle}
          onClick={() => {
            if (hasChildren) {
              props.onToggle(props.node.id);
            }
          }}
          aria-label={hasChildren ? (expanded ? "Collapse node" : "Expand node") : "Leaf node"}
        >
          {hasChildren ? (expanded ? "-" : "+") : "•"}
        </button>
        <button
          type="button"
          className={styles.treeRowButton}
          onClick={() => props.onSelect(props.node.id)}
        >
          <span className={styles.treeKind}>
            {formatPageStructureKindLabel(props.node.kind)}
          </span>
          <span className={styles.treeName}>{props.node.name}</span>
          <span className={styles.treeMeta}>
            {Math.round(props.node.confidence * 100)}% · {Math.round(props.node.geometry.width)}×
            {Math.round(props.node.geometry.height)} · {props.node.childIds.length} children
          </span>
        </button>
      </div>
      {hasChildren && expanded ? (
        <div className={styles.treeChildren}>
          {props.node.children.map((child) => (
            <PageStructureTreeNode
              key={child.id}
              node={child}
              selectedNodeId={props.selectedNodeId}
              expandedNodeIds={props.expandedNodeIds}
              onSelect={props.onSelect}
              onToggle={props.onToggle}
              level={level + 1}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function AnalysisWorkspace(props: {
  nodeEnv?: string;
  initialSnapshot?: DashboardSnapshot | null;
  initialSelectedTab?: ResultTab;
  initialCapturedUiSearchQuery?: string;
  initialCapturedUiElementType?: string;
  initialCapturedUiVisibility?: CapturedUiVisibilityFilter;
  initialCapturedUiInteractiveOnly?: boolean;
  initialSelectedCapturedUiElementId?: string | null;
  initialClassificationSearchQuery?: string;
  initialClassificationPrimaryType?: string;
  initialClassificationConfidence?: ClassificationConfidenceFilter;
  initialClassificationReviewRequiredOnly?: boolean;
  initialSelectedClassificationId?: string | null;
  initialComponentMatchSearchQuery?: string;
  initialComponentMatchType?: ComponentMatchTypeFilter;
  initialComponentMatchConfidence?: ClassificationConfidenceFilter;
  initialComponentMatchReviewRequiredOnly?: boolean;
  initialComponentMatchHasSuggestionOnly?: boolean;
  initialSelectedComponentMatchId?: string | null;
  initialComponentResolutionSearchQuery?: string;
  initialComponentResolutionStatus?: ComponentResolutionStatusFilter;
  initialComponentResolutionPublication?: ComponentResolutionPublicationFilter;
  initialComponentResolutionStructureKind?: string;
  initialComponentResolutionComponentFamily?: string;
  initialComponentResolutionCrossFileEligibleOnly?: boolean;
  initialSelectedComponentResolutionId?: string | null;
  initialDestinationReadinessSearchQuery?: string;
  initialDestinationReadinessStatus?: DestinationReadinessStatusFilter;
  initialDestinationReadinessPublication?: DestinationReadinessPublicationFilter;
  initialDestinationReadinessBlockingOnly?: boolean;
  initialSelectedDestinationReadinessId?: string | null;
  initialReconstructionManifestSearchQuery?: string;
  initialReconstructionManifestStatus?: ReconstructionManifestStatusFilter;
  initialReconstructionManifestStrategy?: ReconstructionManifestStrategyFilter;
  initialReconstructionManifestBlockingOnly?: boolean;
  initialSelectedReconstructionManifestNodeId?: string | null;
  initialReviewQueueSearchQuery?: string;
  initialReviewQueueType?: ReviewQueueTypeFilter;
  initialReviewQueuePriority?: ReviewQueuePriorityFilter;
  initialReviewQueueSeverity?: ReviewQueueSeverityFilter;
  initialReviewQueueStatus?: ReviewQueueStatusFilter;
  initialReviewQueueBlockingOnly?: boolean;
  initialReviewQueueLinkedGapOnly?: boolean;
  initialSelectedReviewQueueItemId?: string | null;
  initialDesignSystemGapSearchQuery?: string;
  initialDesignSystemGapType?: DesignSystemGapTypeFilter;
  initialDesignSystemGapSeverity?: ReviewQueueSeverityFilter;
  initialDesignSystemGapPriority?: ReviewQueuePriorityFilter;
  initialDesignSystemGapStatus?: DesignSystemGapStatusFilter;
  initialDesignSystemGapLegacyOnly?: boolean;
  initialDesignSystemGapHasCandidateOnly?: boolean;
  initialSelectedDesignSystemGapId?: string | null;
  initialRunSetupDraft?: RunSetupDraft | null;
}) {
  const requestManagerRef = useRef<AnalysisRequestManager | null>(null);

  if (!requestManagerRef.current && typeof window !== "undefined") {
    requestManagerRef.current = new AnalysisRequestManager(window.fetch.bind(window));
  }

  const [mode, setMode] = useState<WorkspaceMode>(
    props.initialRunSetupDraft ? "real" : "fixture"
  );
  const [setupDraft, setSetupDraft] = useState<RunSetupDraft | null>(
    props.initialRunSetupDraft ?? null
  );
  const [selectedTab, setSelectedTab] = useState<ResultTab>(
    props.initialSelectedTab ?? "overview"
  );
  const [preflight, setPreflight] = useState<RealModePreflightReport | null>(null);
  const [preflightLoading, setPreflightLoading] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(
    props.initialSnapshot ?? null
  );
  const [rawResponse, setRawResponse] = useState<string | null>(
    props.initialSnapshot ? stringifyRawResponse(props.initialSnapshot) : null
  );
  const [uiError, setUiError] = useState<AnalysisUiError | null>(null);
  const [showRawResponse, setShowRawResponse] = useState(false);
  const [runModeLabel, setRunModeLabel] = useState<WorkspaceMode>("fixture");
  const [setupDraftMessage, setSetupDraftMessage] = useState<string | null>(null);
  const [showGenerationConfirm, setShowGenerationConfirm] = useState(false);
  const [generationDryRun, setGenerationDryRun] = useState(false);
  const [generationJob, setGenerationJob] = useState<GenerationJobSnapshot | null>(
    null
  );
  const [capturedUiSearchQuery, setCapturedUiSearchQuery] = useState(
    props.initialCapturedUiSearchQuery ?? ""
  );
  const [capturedUiElementType, setCapturedUiElementType] = useState(
    props.initialCapturedUiElementType ?? ""
  );
  const [capturedUiVisibility, setCapturedUiVisibility] =
    useState<CapturedUiVisibilityFilter>(
      props.initialCapturedUiVisibility ?? "all"
    );
  const [capturedUiInteractiveOnly, setCapturedUiInteractiveOnly] = useState(
    props.initialCapturedUiInteractiveOnly ?? false
  );
  const [selectedCapturedUiElementId, setSelectedCapturedUiElementId] = useState<
    string | null
  >(props.initialSelectedCapturedUiElementId ?? null);
  const [selectedPageStructureNodeId, setSelectedPageStructureNodeId] = useState<
    string | null
  >(null);
  const [expandedPageStructureNodeIds, setExpandedPageStructureNodeIds] = useState<
    Set<string>
  >(new Set());
  const [designSystemSearchQuery, setDesignSystemSearchQuery] = useState("");
  const [designSystemItemType, setDesignSystemItemType] =
    useState<DesignSystemDiscoveryItemTypeFilter>("all");
  const [designSystemPublication, setDesignSystemPublication] =
    useState<DesignSystemDiscoveryPublicationFilter>("all");
  const [designSystemHasVariantsOnly, setDesignSystemHasVariantsOnly] = useState(false);
  const [designSystemHasTextPropertiesOnly, setDesignSystemHasTextPropertiesOnly] =
    useState(false);
  const [designSystemHasNestedInstancesOnly, setDesignSystemHasNestedInstancesOnly] =
    useState(false);
  const [selectedDesignSystemComponentId, setSelectedDesignSystemComponentId] = useState<
    string | null
  >(null);
  const [selectedDesignSystemComponentSetId, setSelectedDesignSystemComponentSetId] =
    useState<string | null>(null);
  const [classificationSearchQuery, setClassificationSearchQuery] = useState(
    props.initialClassificationSearchQuery ?? ""
  );
  const [classificationPrimaryType, setClassificationPrimaryType] = useState(
    props.initialClassificationPrimaryType ?? ""
  );
  const [classificationConfidence, setClassificationConfidence] =
    useState<ClassificationConfidenceFilter>(
      props.initialClassificationConfidence ?? "all"
    );
  const [classificationReviewRequiredOnly, setClassificationReviewRequiredOnly] =
    useState(props.initialClassificationReviewRequiredOnly ?? false);
  const [selectedClassificationId, setSelectedClassificationId] = useState<
    string | null
  >(props.initialSelectedClassificationId ?? null);
  const [componentResolutionSearchQuery, setComponentResolutionSearchQuery] =
    useState(props.initialComponentResolutionSearchQuery ?? "");
  const [componentResolutionStatus, setComponentResolutionStatus] =
    useState<ComponentResolutionStatusFilter>(
      props.initialComponentResolutionStatus ?? "all"
    );
  const [componentResolutionPublication, setComponentResolutionPublication] =
    useState<ComponentResolutionPublicationFilter>(
      props.initialComponentResolutionPublication ?? "all"
    );
  const [componentResolutionStructureKind, setComponentResolutionStructureKind] =
    useState(props.initialComponentResolutionStructureKind ?? "all");
  const [componentResolutionComponentFamily, setComponentResolutionComponentFamily] =
    useState(props.initialComponentResolutionComponentFamily ?? "all");
  const [componentResolutionCrossFileEligibleOnly, setComponentResolutionCrossFileEligibleOnly] =
    useState(props.initialComponentResolutionCrossFileEligibleOnly ?? false);
  const [selectedComponentResolutionId, setSelectedComponentResolutionId] =
    useState<string | null>(props.initialSelectedComponentResolutionId ?? null);
  const [destinationReadinessSearchQuery, setDestinationReadinessSearchQuery] =
    useState(props.initialDestinationReadinessSearchQuery ?? "");
  const [destinationReadinessStatus, setDestinationReadinessStatus] =
    useState<DestinationReadinessStatusFilter>(
      props.initialDestinationReadinessStatus ?? "all"
    );
  const [destinationReadinessPublication, setDestinationReadinessPublication] =
    useState<DestinationReadinessPublicationFilter>(
      props.initialDestinationReadinessPublication ?? "all"
    );
  const [destinationReadinessBlockingOnly, setDestinationReadinessBlockingOnly] =
    useState(props.initialDestinationReadinessBlockingOnly ?? false);
  const [selectedDestinationReadinessResolutionId, setSelectedDestinationReadinessResolutionId] =
    useState<string | null>(props.initialSelectedDestinationReadinessId ?? null);
  const [reconstructionManifestSearchQuery, setReconstructionManifestSearchQuery] =
    useState(props.initialReconstructionManifestSearchQuery ?? "");
  const [reconstructionManifestStatus, setReconstructionManifestStatus] =
    useState<ReconstructionManifestStatusFilter>(
      props.initialReconstructionManifestStatus ?? "all"
    );
  const [reconstructionManifestStrategy, setReconstructionManifestStrategy] =
    useState<ReconstructionManifestStrategyFilter>(
      props.initialReconstructionManifestStrategy ?? "all"
    );
  const [reconstructionManifestBlockingOnly, setReconstructionManifestBlockingOnly] =
    useState(props.initialReconstructionManifestBlockingOnly ?? false);
  const [selectedReconstructionManifestNodeId, setSelectedReconstructionManifestNodeId] =
    useState<string | null>(props.initialSelectedReconstructionManifestNodeId ?? null);
  const [componentMatchSearchQuery, setComponentMatchSearchQuery] = useState(
    props.initialComponentMatchSearchQuery ?? ""
  );
  const [componentMatchType, setComponentMatchType] =
    useState<ComponentMatchTypeFilter>(
      props.initialComponentMatchType ?? "all"
    );
  const [componentMatchConfidence, setComponentMatchConfidence] =
    useState<ClassificationConfidenceFilter>(
      props.initialComponentMatchConfidence ?? "all"
    );
  const [componentMatchReviewRequiredOnly, setComponentMatchReviewRequiredOnly] =
    useState(props.initialComponentMatchReviewRequiredOnly ?? false);
  const [componentMatchHasSuggestionOnly, setComponentMatchHasSuggestionOnly] =
    useState(props.initialComponentMatchHasSuggestionOnly ?? false);
  const [selectedComponentMatchId, setSelectedComponentMatchId] = useState<
    string | null
  >(props.initialSelectedComponentMatchId ?? null);
  const [reviewQueueSearchQuery, setReviewQueueSearchQuery] = useState(
    props.initialReviewQueueSearchQuery ?? ""
  );
  const [reviewQueueType, setReviewQueueType] =
    useState<ReviewQueueTypeFilter>(props.initialReviewQueueType ?? "all");
  const [reviewQueuePriority, setReviewQueuePriority] =
    useState<ReviewQueuePriorityFilter>(props.initialReviewQueuePriority ?? "all");
  const [reviewQueueSeverity, setReviewQueueSeverity] =
    useState<ReviewQueueSeverityFilter>(props.initialReviewQueueSeverity ?? "all");
  const [reviewQueueStatus, setReviewQueueStatus] = useState<ReviewQueueStatusFilter>(
    props.initialReviewQueueStatus ?? "all"
  );
  const [reviewQueueBlockingOnly, setReviewQueueBlockingOnly] = useState(
    props.initialReviewQueueBlockingOnly ?? false
  );
  const [reviewQueueLinkedGapOnly, setReviewQueueLinkedGapOnly] = useState(
    props.initialReviewQueueLinkedGapOnly ?? false
  );
  const [selectedReviewQueueItemId, setSelectedReviewQueueItemId] = useState<
    string | null
  >(props.initialSelectedReviewQueueItemId ?? null);
  const [designSystemGapSearchQuery, setDesignSystemGapSearchQuery] = useState(
    props.initialDesignSystemGapSearchQuery ?? ""
  );
  const [designSystemGapType, setDesignSystemGapType] =
    useState<DesignSystemGapTypeFilter>(props.initialDesignSystemGapType ?? "all");
  const [designSystemGapSeverity, setDesignSystemGapSeverity] =
    useState<ReviewQueueSeverityFilter>(
      props.initialDesignSystemGapSeverity ?? "all"
    );
  const [designSystemGapPriority, setDesignSystemGapPriority] =
    useState<ReviewQueuePriorityFilter>(
      props.initialDesignSystemGapPriority ?? "all"
    );
  const [designSystemGapStatus, setDesignSystemGapStatus] =
    useState<DesignSystemGapStatusFilter>(
      props.initialDesignSystemGapStatus ?? "all"
    );
  const [designSystemGapLegacyOnly, setDesignSystemGapLegacyOnly] = useState(
    props.initialDesignSystemGapLegacyOnly ?? false
  );
  const [designSystemGapHasCandidateOnly, setDesignSystemGapHasCandidateOnly] =
    useState(props.initialDesignSystemGapHasCandidateOnly ?? false);
  const [selectedDesignSystemGapId, setSelectedDesignSystemGapId] = useState<
    string | null
  >(props.initialSelectedDesignSystemGapId ?? null);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 250);

    return () => {
      window.clearInterval(interval);
    };
  }, [isRunning]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const searchParams = new URLSearchParams(window.location.search);
    const source = searchParams.get("source");
    const action = searchParams.get("action");
    const runId = searchParams.get("runId");

    if (runId) {
      const storedSession = readStoredAnalysisSession(window.sessionStorage);
      if (storedSession?.runId === runId) {
        setSetupDraft(storedSession.draft);
        setSnapshot(storedSession.snapshot);
        setMode("real");
        setSetupDraftMessage("Technical workspace restored from the current real analysis run.");
        return;
      }
    }

    if (source !== "setup" || action !== "ANALYZE") {
      return;
    }

    const restored = readRunSetupDraft(window.sessionStorage);

    if (!restored.ok) {
      setSetupDraft(null);
      setMode("fixture");
      setSetupDraftMessage(restored.error);
      return;
    }

    if (!restored.value) {
      return;
    }

    setSetupDraft(restored.value);
    setMode("real");
    setSetupDraftMessage("Run setup restored from session draft.");
  }, []);

  const runDisabled = !canRunAnalysis({
    mode,
    isRunning,
    preflight
  });
  const generateDisabled =
    isRunning || (mode === "real" && !preflight?.ready);

  const headline = getResultHeadline(snapshot, uiError);
  const sourceSummary = getAnalysisSourceSummary(setupDraft);
  const runtimeOverrides = setupDraft
    ? {
        productionUrl: setupDraft.productionUrl,
        figmaLink: setupDraft.figmaLink,
        figmaFileKey: setupDraft.figmaFileKey,
        ...(setupDraft.destinationLink
          ? { destinationLink: setupDraft.destinationLink }
          : {}),
        ...(setupDraft.destinationFileKey
          ? { destinationFileKey: setupDraft.destinationFileKey }
          : {})
      }
    : null;
  const stageViewModels = getStageViewModels({
    mode: runModeLabel,
    elapsedMs,
    snapshot: isRunning ? null : snapshot,
    running: isRunning
  });

  async function handleCheckPreflight(): Promise<void> {
    if (preflightLoading || isRunning) {
      return;
    }

    setPreflightLoading(true);
    setUiError(null);

    try {
      const response = await fetch(
        buildRealModeRequestPath("/api/analysis/preflight", runtimeOverrides),
        {
          method: "GET",
          headers: {
            Accept: "application/json"
          }
        }
      );
      const text = await response.text();

      if (!text.trim()) {
        setUiError({
          title: "Preflight returned no response.",
          message: "The readiness check did not return a complete JSON payload."
        });
        return;
      }

      const parsed = JSON.parse(text) as RealModePreflightReport;
      setPreflight(parsed);

      if (!response.ok) {
        setUiError({
          title: "Preflight returned a warning.",
          message: "The readiness check completed with a non-success status.",
          details: parsed.checks.map((check) => `${check.name}: ${check.detail}`)
        });
      }
    } catch {
      setUiError({
        title: "Preflight failed.",
        message:
          "The readiness check could not be completed. Review server diagnostics and try again."
      });
    } finally {
      setPreflightLoading(false);
    }
  }

  useEffect(() => {
    if (mode !== "real" || !setupDraft || preflightLoading || preflight) {
      return;
    }

    void handleCheckPreflight();
  }, [mode, preflight, preflightLoading, setupDraft]);

  async function handleRunAnalysis(): Promise<void> {
    if (isRunning) {
      return;
    }

    if (mode === "real" && !preflight?.ready) {
      setUiError({
        title: "Real mode is not ready.",
        message: "Run preflight and resolve blocking checks before starting real analysis."
      });
      return;
    }

    const manager = requestManagerRef.current;

    if (!manager) {
      setUiError({
        title: "Workspace is not ready.",
        message: "The browser request manager could not be initialized."
      });
      return;
    }

    setIsRunning(true);
    setElapsedMs(0);
    setUiError(null);
    setSnapshot(null);
    setRawResponse(null);
    setShowRawResponse(false);
    setRunModeLabel(mode);
    setSelectedTab("overview");
    try {
      const result = await manager.run({
        mode,
        timeoutMs: mode === "fixture" ? FIXTURE_RUN_TIMEOUT_MS : REAL_RUN_TIMEOUT_MS,
        runtimeOverrides
      });

      setElapsedMs(result.durationMs);

      if (result.ok) {
        setSnapshot(result.snapshot);
        setRawResponse(result.rawResponse);
        setSelectedCapturedUiElementId(
          result.snapshot.capturedUiElements?.[0]?.id ?? null
        );
        setSelectedPageStructureNodeId(
          result.snapshot.pageStructure?.root.id ?? null
        );
        setExpandedPageStructureNodeIds(
          new Set(
            result.snapshot.pageStructure
              ? [result.snapshot.pageStructure.root.id]
              : []
          )
        );
        setSelectedClassificationId(
          result.snapshot.classifiedUiElements?.[0]?.id ?? null
        );
        setSelectedComponentMatchId(
          result.snapshot.componentMatchResults?.[0]?.id ?? null
        );
        setSelectedDesignSystemComponentId(
          result.snapshot.designSystem?.components?.[0]?.id ?? null
        );
        setSelectedDesignSystemComponentSetId(
          result.snapshot.designSystem?.componentSets?.[0]?.id ?? null
        );
        setSelectedReviewQueueItemId(
          result.snapshot.reviewQueueItems?.[0]?.id ?? null
        );
        setSelectedDesignSystemGapId(
          result.snapshot.designSystemGapItems?.[0]?.id ?? null
        );
        return;
      }

      setUiError(result.error);
      if (result.rawResponse) {
        setRawResponse(result.rawResponse);
      }
    } catch {
      setUiError({
        title: "Analysis request failed.",
        message:
          "The browser could not complete the analysis request. Check connectivity or server diagnostics and try again."
      });
    } finally {
      setIsRunning(false);
    }
  }

  async function handleGenerateDesign(): Promise<void> {
    if (isRunning) {
      return;
    }

    if (mode === "real" && !preflight?.ready) {
      setUiError({
        title: "Real mode is not ready.",
        message:
          "Run preflight and resolve blocking checks before starting Figma generation."
      });
      return;
    }

    const manager = requestManagerRef.current;

    if (!manager) {
      setUiError({
        title: "Workspace is not ready.",
        message: "The browser request manager could not be initialized."
      });
      return;
    }

    setIsRunning(true);
    setElapsedMs(0);
    setUiError(null);
    setShowGenerationConfirm(false);
    setRunModeLabel(mode);

    try {
      if (mode === "real") {
        const result = await manager.startRealGenerationJob({
          timeoutMs: REAL_RUN_TIMEOUT_MS,
          runtimeOverrides,
          dryRun: generationDryRun,
          analysisRunId: snapshot?.runId ?? null
        });

        setElapsedMs(result.durationMs);

        if (result.ok) {
          setSnapshot(result.session.snapshot);
          setGenerationJob(result.session.job);
          window.localStorage.setItem(
            REAL_GENERATION_JOB_STORAGE_KEY,
            result.session.job.jobId
          );
          setRawResponse(result.rawResponse);
          setSelectedTab("generated-design");
          return;
        }

        setUiError(result.error);
        if (result.rawResponse) {
          setRawResponse(result.rawResponse);
        }
        return;
      }

      const result = await manager.generate({
        mode,
        timeoutMs: FIXTURE_RUN_TIMEOUT_MS,
        runtimeOverrides,
        dryRun: generationDryRun
      });

      setElapsedMs(result.durationMs);

      if (result.ok) {
        setSnapshot(result.snapshot);
        setGenerationJob(null);
        window.localStorage.removeItem(REAL_GENERATION_JOB_STORAGE_KEY);
        setRawResponse(result.rawResponse);
        setSelectedCapturedUiElementId(
          result.snapshot.capturedUiElements?.[0]?.id ?? null
        );
        setSelectedPageStructureNodeId(
          result.snapshot.pageStructure?.root.id ?? null
        );
        setExpandedPageStructureNodeIds(
          new Set(
            result.snapshot.pageStructure
              ? [result.snapshot.pageStructure.root.id]
              : []
          )
        );
        setSelectedClassificationId(
          result.snapshot.classifiedUiElements?.[0]?.id ?? null
        );
        setSelectedComponentMatchId(
          result.snapshot.componentMatchResults?.[0]?.id ?? null
        );
        setSelectedDesignSystemComponentId(
          result.snapshot.designSystem?.components?.[0]?.id ?? null
        );
        setSelectedDesignSystemComponentSetId(
          result.snapshot.designSystem?.componentSets?.[0]?.id ?? null
        );
        setSelectedReviewQueueItemId(
          result.snapshot.reviewQueueItems?.[0]?.id ?? null
        );
        setSelectedDesignSystemGapId(
          result.snapshot.designSystemGapItems?.[0]?.id ?? null
        );
        setSelectedTab("generated-design");
        return;
      }

      setUiError(result.error);
      if (result.rawResponse) {
        setRawResponse(result.rawResponse);
      }
    } catch {
      setUiError({
        title: "Generation request failed.",
        message:
          "The browser could not complete the Figma generation request. Check connectivity or server diagnostics and try again."
      });
    } finally {
      setIsRunning(false);
    }
  }

  useEffect(() => {
    if (
      mode !== "real" ||
      isRunning ||
      !generationJob ||
      [
        "COMPLETED",
        "COMPLETED_WITH_WARNINGS",
        "FAILED",
        "ROLLED_BACK",
        "EXPIRED",
        "CANCELLED"
      ].includes(generationJob.status)
    ) {
      return undefined;
    }

    const manager = requestManagerRef.current;

    if (!manager) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      void manager
        .getRealGenerationJob({
          jobId: generationJob.jobId,
          timeoutMs: 10000
        })
        .then((result) => {
          if (!result.ok) {
            setUiError((current) => current ?? result.error);
            return;
          }

          setSnapshot(result.session.snapshot);
          setGenerationJob(result.session.job);
          setRawResponse(result.rawResponse);
        });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [generationJob, isRunning, mode]);

  useEffect(() => {
    if (mode !== "real" || generationJob || isRunning || !preflight?.ready) {
      return;
    }

    const storedJobId = window.localStorage.getItem(REAL_GENERATION_JOB_STORAGE_KEY);
    if (!storedJobId) {
      return;
    }

    const manager = requestManagerRef.current;
    if (!manager) {
      return;
    }

    void manager
      .getRealGenerationJob({
        jobId: storedJobId,
        timeoutMs: 10_000
      })
      .then((result) => {
        if (!result.ok) {
          window.localStorage.removeItem(REAL_GENERATION_JOB_STORAGE_KEY);
          return;
        }

        setSnapshot(result.session.snapshot);
        setGenerationJob(result.session.job);
        setRawResponse(result.rawResponse);
      });
  }, [generationJob, isRunning, mode, preflight]);

  function handleCancelAnalysis(): void {
    requestManagerRef.current?.cancel();
    setIsRunning(false);
    setUiError({
      title: "Analysis request cancelled.",
      message: "The analysis request was cancelled from the workspace."
    });
  }

  const preflightStatusLabel = getPreflightStatusLabel(preflight);
  const generationStorageCheck = preflight?.checks.find(
    (check) => check.name === "Generation job storage"
  );
  const generationStorageStatusLabel =
    generationStorageCheck?.detail ?? "Check preflight to confirm generation storage.";
  const environmentLabel = getEnvironmentLabel(props.nodeEnv);
  const blockingChecks = getBlockingChecks(preflight);
  const blockingIssueItems = snapshot?.blockingIssueItems ?? [];
  const failedStageStatuses =
    snapshot?.stageStatuses.filter(
      (stage) => stage.status === "FAILED" || stage.status === "PARTIALLY_COMPLETED"
    ) ?? [];
  const hasWarnings = (preflight?.checks.some((check) => check.status === "warning") ?? false);
  const generationStorageBlocked = generationStorageCheck?.status === "fail";
  const generationStorageLocalOnly = generationStorageCheck?.status === "warning";
  const captureOverview = snapshot?.captureOverview;
  const pageStructure = snapshot?.pageStructure;
  const designSystem = getDesignSystemSnapshot(snapshot);
  const capturedUiElements = getCapturedUiElements(snapshot);
  const designSystemComponents = getDesignSystemComponents(snapshot);
  const designSystemComponentSets = getDesignSystemComponentSets(snapshot);
  const classifiedUiElements = getClassifiedUiElements(snapshot);
  const componentResolutionResults = getComponentResolutionResults(snapshot);
  const destinationReadinessSummary = getDestinationReadinessSummary(snapshot);
  const destinationReadinessResults = getDestinationReadinessResults(snapshot);
  const reconstructionManifestSummary = getReconstructionManifestSummary(snapshot);
  const reconstructionManifestNodes = getReconstructionManifestNodes(snapshot);
  const generatedDesignSummary = getGeneratedDesignSummary(snapshot);
  const generatedDesignOperations = getGeneratedDesignOperations(snapshot);
  const componentMatchResults = getComponentMatchResults(snapshot);
  const reviewQueueItems = getReviewQueueItems(snapshot);
  const designSystemGapItems = getDesignSystemGapItems(snapshot);
  const capturedUiElementTypeOptions =
    getCapturedUiElementTypeOptions(capturedUiElements);
  const classificationPrimaryTypeOptions =
    getClassificationPrimaryTypeOptions(classifiedUiElements);
  const componentResolutionStructureKindOptions =
    getComponentResolutionStructureKindOptions(componentResolutionResults);
  const componentResolutionComponentFamilyOptions =
    getComponentResolutionComponentFamilyOptions(componentResolutionResults);
  const componentMatchTypeOptions =
    getComponentMatchTypeOptions(componentMatchResults);
  const filteredCapturedUiElements = filterCapturedUiElements(
    capturedUiElements,
    {
      searchQuery: capturedUiSearchQuery,
      elementType: capturedUiElementType,
      visibility: capturedUiVisibility,
      interactiveOnly: capturedUiInteractiveOnly
    }
  );
  const filteredClassifiedUiElements = filterClassifiedUiElements(
    classifiedUiElements,
    capturedUiElements,
    {
      searchQuery: classificationSearchQuery,
      primaryType: classificationPrimaryType,
      confidence: classificationConfidence,
      reviewRequiredOnly: classificationReviewRequiredOnly
    }
  );
  const filteredComponentResolutionResults = filterComponentResolutionResults(
    componentResolutionResults,
    {
      searchQuery: componentResolutionSearchQuery,
      status: componentResolutionStatus,
      publication: componentResolutionPublication,
      structureKind: componentResolutionStructureKind,
      componentFamily: componentResolutionComponentFamily,
      crossFileEligibleOnly: componentResolutionCrossFileEligibleOnly
    }
  );
  const filteredDestinationReadinessResults = filterDestinationReadinessResults(
    destinationReadinessResults,
    {
      searchQuery: destinationReadinessSearchQuery,
      status: destinationReadinessStatus,
      publication: destinationReadinessPublication,
      blockingOnly: destinationReadinessBlockingOnly
    }
  );
  const filteredReconstructionManifestNodes = filterReconstructionManifestNodes(
    reconstructionManifestNodes,
    reconstructionManifestSummary,
    {
      searchQuery: reconstructionManifestSearchQuery,
      status: reconstructionManifestStatus,
      creationStrategy: reconstructionManifestStrategy,
      blockingOnly: reconstructionManifestBlockingOnly
    }
  );
  const filteredComponentMatchResults = filterComponentMatchResults(
    componentMatchResults,
    capturedUiElements,
    classifiedUiElements,
    {
      searchQuery: componentMatchSearchQuery,
      matchType: componentMatchType,
      confidence: componentMatchConfidence,
      reviewRequiredOnly: componentMatchReviewRequiredOnly,
      hasSuggestionOnly: componentMatchHasSuggestionOnly
    }
  );
  const filteredReviewQueueItems = filterReviewQueueItems(
    reviewQueueItems,
    capturedUiElements,
    classifiedUiElements,
    componentMatchResults,
    {
      searchQuery: reviewQueueSearchQuery,
      reviewType: reviewQueueType,
      priority: reviewQueuePriority,
      severity: reviewQueueSeverity,
      status: reviewQueueStatus,
      blockingOnly: reviewQueueBlockingOnly,
      linkedGapOnly: reviewQueueLinkedGapOnly
    }
  );
  const filteredDesignSystemGapItems = filterDesignSystemGapItems(
    designSystemGapItems,
    capturedUiElements,
    classifiedUiElements,
    componentMatchResults,
    reviewQueueItems,
    {
      searchQuery: designSystemGapSearchQuery,
      gapType: designSystemGapType,
      severity: designSystemGapSeverity,
      priority: designSystemGapPriority,
      status: designSystemGapStatus,
      legacyOnly: designSystemGapLegacyOnly,
      hasCandidateOnly: designSystemGapHasCandidateOnly
    }
  );
  const filteredDesignSystemComponents = filterDesignSystemComponents(
    designSystemComponents,
    {
      searchQuery: designSystemSearchQuery,
      itemType: designSystemItemType,
      publication: designSystemPublication,
      hasVariantsOnly: designSystemHasVariantsOnly,
      hasTextPropertiesOnly: designSystemHasTextPropertiesOnly,
      hasNestedInstancesOnly: designSystemHasNestedInstancesOnly
    }
  );
  const filteredDesignSystemComponentSets = filterDesignSystemComponentSets(
    designSystemComponentSets,
    {
      searchQuery: designSystemSearchQuery,
      itemType: designSystemItemType,
      publication: designSystemPublication,
      hasVariantsOnly: designSystemHasVariantsOnly,
      hasTextPropertiesOnly: designSystemHasTextPropertiesOnly,
      hasNestedInstancesOnly: designSystemHasNestedInstancesOnly
    }
  );
  const selectedCapturedUiElement = getSelectedCapturedUiElement(
    filteredCapturedUiElements,
    selectedCapturedUiElementId
  );
  const selectedClassification = getSelectedClassifiedUiElement(
    filteredClassifiedUiElements,
    selectedClassificationId
  );
  const selectedClassificationCapturedElement = getCapturedUiElementById(
    capturedUiElements,
    selectedClassification?.capturedElementId ?? null
  );
  const selectedCapturedElementClassification = getClassificationForCapturedElement(
    classifiedUiElements,
    selectedCapturedUiElement?.id ?? null
  );
  const selectedComponentResolution = getSelectedComponentResolutionResult(
    filteredComponentResolutionResults,
    selectedComponentResolutionId
  );
  const selectedDestinationReadiness = getSelectedDestinationReadinessResult(
    filteredDestinationReadinessResults,
    selectedDestinationReadinessResolutionId
  );
  const selectedReconstructionManifestNode = getSelectedReconstructionManifestNode(
    filteredReconstructionManifestNodes,
    selectedReconstructionManifestNodeId
  );
  const selectedComponentMatch = getSelectedComponentMatchResult(
    filteredComponentMatchResults,
    selectedComponentMatchId
  );
  const selectedComponentMatchCapturedElement = getCapturedUiElementById(
    capturedUiElements,
    selectedComponentMatch?.capturedElementId ?? null
  );
  const selectedComponentMatchClassification = getSelectedClassifiedUiElement(
    classifiedUiElements,
    selectedComponentMatch?.classificationId ?? null
  );
  const selectedCapturedElementComponentMatch = getComponentMatchForCapturedElement(
    componentMatchResults,
    selectedCapturedUiElement?.id ?? null
  );
  const selectedCapturedElementGap = getDesignSystemGapForCapturedElement(
    designSystemGapItems,
    selectedCapturedUiElement?.id ?? null
  );
  const selectedDesignSystemComponent = getSelectedDesignSystemComponent(
    filteredDesignSystemComponents,
    selectedDesignSystemComponentId
  );
  const selectedDesignSystemComponentSet = getSelectedDesignSystemComponentSet(
    filteredDesignSystemComponentSets,
    selectedDesignSystemComponentSetId
  );
  const captureFailureStage = snapshot?.stageStatuses.find(
    (stage) => stage.stage === "PRODUCTION_CAPTURE" && stage.failure
  );
  const pageStructureFailureStage = snapshot?.stageStatuses.find(
    (stage) => stage.stage === "PAGE_STRUCTURE_UNDERSTANDING" && stage.failure
  );
  const selectedPageStructureNode = findPageStructureNodeById(
    pageStructure?.root,
    selectedPageStructureNodeId
  );
  const selectedClassificationComponentMatch = getComponentMatchForClassification(
    componentMatchResults,
    selectedClassification?.id ?? null
  );
  const selectedClassificationGap = getDesignSystemGapForClassification(
    designSystemGapItems,
    selectedClassification?.id ?? null
  );
  const selectedReviewQueueItem = getSelectedReviewQueueItem(
    filteredReviewQueueItems,
    selectedReviewQueueItemId
  );
  const selectedReviewCapturedElement = getCapturedUiElementById(
    capturedUiElements,
    selectedReviewQueueItem?.capturedElementId ?? null
  );
  const selectedReviewClassification = getSelectedClassifiedUiElement(
    classifiedUiElements,
    selectedReviewQueueItem?.classificationId ?? null
  );
  const selectedReviewComponentMatch = getSelectedComponentMatchResult(
    componentMatchResults,
    selectedReviewQueueItem?.componentMatchId ?? null
  );
  const selectedDesignSystemGap = getSelectedDesignSystemGapItem(
    filteredDesignSystemGapItems,
    selectedDesignSystemGapId
  );
  const selectedGapCapturedElement = getCapturedUiElementById(
    capturedUiElements,
    selectedDesignSystemGap?.capturedElementId ?? null
  );
  const selectedGapClassification = getSelectedClassifiedUiElement(
    classifiedUiElements,
    selectedDesignSystemGap?.classificationId ?? null
  );
  const selectedGapComponentMatch = getSelectedComponentMatchResult(
    componentMatchResults,
    selectedDesignSystemGap?.componentMatchId ?? null
  );
  const selectedGapReviewQueueItem = getSelectedReviewQueueItem(
    reviewQueueItems,
    selectedDesignSystemGap?.reviewItemId ?? null
  );

  useEffect(() => {
    if (selectedCapturedUiElement?.id !== selectedCapturedUiElementId) {
      setSelectedCapturedUiElementId(selectedCapturedUiElement?.id ?? null);
    }
  }, [selectedCapturedUiElement?.id, selectedCapturedUiElementId]);

  useEffect(() => {
    if (!pageStructure) {
      if (selectedPageStructureNodeId !== null) {
        setSelectedPageStructureNodeId(null);
      }
      return;
    }

    if (!selectedPageStructureNode) {
      setSelectedPageStructureNodeId(pageStructure.root.id);
      setExpandedPageStructureNodeIds(new Set([pageStructure.root.id]));
    }
  }, [
    pageStructure,
    selectedPageStructureNode,
    selectedPageStructureNodeId
  ]);

  useEffect(() => {
    if (selectedClassification?.id !== selectedClassificationId) {
      setSelectedClassificationId(selectedClassification?.id ?? null);
    }
  }, [selectedClassification?.id, selectedClassificationId]);

  useEffect(() => {
    if (selectedComponentResolution?.id !== selectedComponentResolutionId) {
      setSelectedComponentResolutionId(selectedComponentResolution?.id ?? null);
    }
  }, [selectedComponentResolution?.id, selectedComponentResolutionId]);

  useEffect(() => {
    if (
      selectedDestinationReadiness?.resolutionId !==
      selectedDestinationReadinessResolutionId
    ) {
      setSelectedDestinationReadinessResolutionId(
        selectedDestinationReadiness?.resolutionId ?? null
      );
    }
  }, [
    selectedDestinationReadiness?.resolutionId,
    selectedDestinationReadinessResolutionId
  ]);

  useEffect(() => {
    if (
      selectedReconstructionManifestNode?.id !==
      selectedReconstructionManifestNodeId
    ) {
      setSelectedReconstructionManifestNodeId(
        selectedReconstructionManifestNode?.id ?? null
      );
    }
  }, [
    selectedReconstructionManifestNode?.id,
    selectedReconstructionManifestNodeId
  ]);

  useEffect(() => {
    if (selectedComponentMatch?.id !== selectedComponentMatchId) {
      setSelectedComponentMatchId(selectedComponentMatch?.id ?? null);
    }
  }, [selectedComponentMatch?.id, selectedComponentMatchId]);

  useEffect(() => {
    if (selectedReviewQueueItem?.id !== selectedReviewQueueItemId) {
      setSelectedReviewQueueItemId(selectedReviewQueueItem?.id ?? null);
    }
  }, [selectedReviewQueueItem?.id, selectedReviewQueueItemId]);

  useEffect(() => {
    if (selectedDesignSystemGap?.id !== selectedDesignSystemGapId) {
      setSelectedDesignSystemGapId(selectedDesignSystemGap?.id ?? null);
    }
  }, [selectedDesignSystemGap?.id, selectedDesignSystemGapId]);

  function handleTogglePageStructureNode(nodeId: string): void {
    setExpandedPageStructureNodeIds((current) => {
      const next = new Set(current);

      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }

      return next;
    });
  }

  function handleViewClassificationFromCaptured(): void {
    if (!selectedCapturedElementClassification) {
      return;
    }

    setClassificationSearchQuery("");
    setClassificationPrimaryType("");
    setClassificationConfidence("all");
    setClassificationReviewRequiredOnly(false);
    setSelectedClassificationId(selectedCapturedElementClassification.id);
    setSelectedTab("classification");
  }

  function handleViewCapturedElementFromClassification(): void {
    if (!selectedClassificationCapturedElement) {
      return;
    }

    setCapturedUiSearchQuery("");
    setCapturedUiElementType("");
    setCapturedUiVisibility("all");
    setCapturedUiInteractiveOnly(false);
    setSelectedCapturedUiElementId(selectedClassificationCapturedElement.id);
    setSelectedTab("captured-ui");
  }

  function handleViewComponentMatchFromCaptured(): void {
    if (!selectedCapturedElementComponentMatch) {
      return;
    }

    setComponentMatchSearchQuery("");
    setComponentMatchType("all");
    setComponentMatchConfidence("all");
    setComponentMatchReviewRequiredOnly(false);
    setComponentMatchHasSuggestionOnly(false);
    setSelectedComponentMatchId(selectedCapturedElementComponentMatch.id);
    setSelectedTab("component-matches");
  }

  function handleViewDesignSystemGapFromCaptured(): void {
    if (!selectedCapturedElementGap) {
      return;
    }

    setDesignSystemGapSearchQuery("");
    setDesignSystemGapType("all");
    setDesignSystemGapSeverity("all");
    setDesignSystemGapPriority("all");
    setDesignSystemGapStatus("all");
    setDesignSystemGapLegacyOnly(false);
    setDesignSystemGapHasCandidateOnly(false);
    setSelectedDesignSystemGapId(selectedCapturedElementGap.id);
    setSelectedTab("design-system-gaps");
  }

  function handleViewComponentMatchFromClassification(): void {
    if (!selectedClassificationComponentMatch) {
      return;
    }

    setComponentMatchSearchQuery("");
    setComponentMatchType("all");
    setComponentMatchConfidence("all");
    setComponentMatchReviewRequiredOnly(false);
    setComponentMatchHasSuggestionOnly(false);
    setSelectedComponentMatchId(selectedClassificationComponentMatch.id);
    setSelectedTab("component-matches");
  }

  function handleViewDesignSystemGapFromClassification(): void {
    if (!selectedClassificationGap) {
      return;
    }

    setDesignSystemGapSearchQuery("");
    setDesignSystemGapType("all");
    setDesignSystemGapSeverity("all");
    setDesignSystemGapPriority("all");
    setDesignSystemGapStatus("all");
    setDesignSystemGapLegacyOnly(false);
    setDesignSystemGapHasCandidateOnly(false);
    setSelectedDesignSystemGapId(selectedClassificationGap.id);
    setSelectedTab("design-system-gaps");
  }

  function handleViewCapturedElementFromMatch(): void {
    if (!selectedComponentMatchCapturedElement) {
      return;
    }

    setCapturedUiSearchQuery("");
    setCapturedUiElementType("");
    setCapturedUiVisibility("all");
    setCapturedUiInteractiveOnly(false);
    setSelectedCapturedUiElementId(selectedComponentMatchCapturedElement.id);
    setSelectedTab("captured-ui");
  }

  function handleViewClassificationFromMatch(): void {
    if (!selectedComponentMatchClassification) {
      return;
    }

    setClassificationSearchQuery("");
    setClassificationPrimaryType("");
    setClassificationConfidence("all");
    setClassificationReviewRequiredOnly(false);
    setSelectedClassificationId(selectedComponentMatchClassification.id);
    setSelectedTab("classification");
  }

  function handleViewDesignSystemGapFromMatch(): void {
    if (!selectedComponentMatch?.designSystemGapId) {
      return;
    }

    setDesignSystemGapSearchQuery("");
    setDesignSystemGapType("all");
    setDesignSystemGapSeverity("all");
    setDesignSystemGapPriority("all");
    setDesignSystemGapStatus("all");
    setDesignSystemGapLegacyOnly(false);
    setDesignSystemGapHasCandidateOnly(false);
    setSelectedDesignSystemGapId(selectedComponentMatch.designSystemGapId);
    setSelectedTab("design-system-gaps");
  }

  function handleViewCapturedElementFromReview(): void {
    if (!selectedReviewCapturedElement) {
      return;
    }

    setCapturedUiSearchQuery("");
    setCapturedUiElementType("");
    setCapturedUiVisibility("all");
    setCapturedUiInteractiveOnly(false);
    setSelectedCapturedUiElementId(selectedReviewCapturedElement.id);
    setSelectedTab("captured-ui");
  }

  function handleViewClassificationFromReview(): void {
    if (!selectedReviewClassification) {
      return;
    }

    setClassificationSearchQuery("");
    setClassificationPrimaryType("");
    setClassificationConfidence("all");
    setClassificationReviewRequiredOnly(false);
    setSelectedClassificationId(selectedReviewClassification.id);
    setSelectedTab("classification");
  }

  function handleViewComponentMatchFromReview(): void {
    if (!selectedReviewComponentMatch) {
      return;
    }

    setComponentMatchSearchQuery("");
    setComponentMatchType("all");
    setComponentMatchConfidence("all");
    setComponentMatchReviewRequiredOnly(false);
    setComponentMatchHasSuggestionOnly(false);
    setSelectedComponentMatchId(selectedReviewComponentMatch.id);
    setSelectedTab("component-matches");
  }

  function handleViewDesignSystemGapFromReview(): void {
    if (!selectedReviewQueueItem?.designSystemGapId) {
      return;
    }

    setDesignSystemGapSearchQuery("");
    setDesignSystemGapType("all");
    setDesignSystemGapSeverity("all");
    setDesignSystemGapPriority("all");
    setDesignSystemGapStatus("all");
    setDesignSystemGapLegacyOnly(false);
    setDesignSystemGapHasCandidateOnly(false);
    setSelectedDesignSystemGapId(selectedReviewQueueItem.designSystemGapId);
    setSelectedTab("design-system-gaps");
  }

  function handleViewCapturedElementFromGap(): void {
    if (!selectedGapCapturedElement) {
      return;
    }

    setCapturedUiSearchQuery("");
    setCapturedUiElementType("");
    setCapturedUiVisibility("all");
    setCapturedUiInteractiveOnly(false);
    setSelectedCapturedUiElementId(selectedGapCapturedElement.id);
    setSelectedTab("captured-ui");
  }

  function handleViewClassificationFromGap(): void {
    if (!selectedGapClassification) {
      return;
    }

    setClassificationSearchQuery("");
    setClassificationPrimaryType("");
    setClassificationConfidence("all");
    setClassificationReviewRequiredOnly(false);
    setSelectedClassificationId(selectedGapClassification.id);
    setSelectedTab("classification");
  }

  function handleViewComponentMatchFromGap(): void {
    if (!selectedGapComponentMatch) {
      return;
    }

    setComponentMatchSearchQuery("");
    setComponentMatchType("all");
    setComponentMatchConfidence("all");
    setComponentMatchReviewRequiredOnly(false);
    setComponentMatchHasSuggestionOnly(false);
    setSelectedComponentMatchId(selectedGapComponentMatch.id);
    setSelectedTab("component-matches");
  }

  function handleViewReviewQueueFromGap(): void {
    if (!selectedGapReviewQueueItem) {
      return;
    }

    setReviewQueueSearchQuery("");
    setReviewQueueType("all");
    setReviewQueuePriority("all");
    setReviewQueueSeverity("all");
    setReviewQueueStatus("all");
    setReviewQueueBlockingOnly(false);
    setReviewQueueLinkedGapOnly(false);
    setSelectedReviewQueueItemId(selectedGapReviewQueueItem.id);
    setSelectedTab("review-queue");
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <section className={styles.nav} aria-label="Analysis workspace header">
          <div className={styles.navCopy}>
            <p className={styles.eyebrow}>Wyndrom UI</p>
            <h1 className={styles.navTitle}>Analysis Workspace</h1>
            <p className={styles.lede}>
              Run the fixture-backed analysis flow immediately, then validate real-mode
              readiness and Beta execution without navigating to raw JSON routes.
            </p>
          </div>
          <div className={styles.chipRow}>
            <span className={styles.chip}>Environment: {environmentLabel}</span>
            <span className={styles.chip}>
              Mode: {mode === "fixture" ? "Fixture" : "Real Beta"}
            </span>
            <span className={styles.chip}>Preflight: {preflightStatusLabel}</span>
          </div>
        </section>

        {sourceSummary ? (
          <section className={styles.card} aria-labelledby="source-summary-heading">
            <div className={styles.sourceSummaryHeader}>
              <div>
                <h2 id="source-summary-heading" className={styles.sectionTitle}>
                  Source summary
                </h2>
                <p className={styles.sectionIntro}>
                  This workspace was opened from the new run setup flow. Real Beta
                  uses the restored session draft until you switch back to Fixture.
                </p>
              </div>
              <a className={styles.editLink} href="/">
                Edit setup
              </a>
            </div>
            <div className={styles.definitionGrid}>
              <div className={styles.definitionItem}>
                <span className={styles.definitionLabel}>Selected action</span>
                <p className={styles.definitionValue}>{sourceSummary.actionLabel}</p>
              </div>
              <div className={styles.definitionItem}>
                <span className={styles.definitionLabel}>Configuration source</span>
                <p className={styles.definitionValue}>
                  {sourceSummary.configurationSourceLabel}
                </p>
              </div>
              <div className={styles.definitionItem}>
                <span className={styles.definitionLabel}>Production URL</span>
                <p className={styles.definitionValue}>
                  {sourceSummary.productionUrlLabel}
                </p>
              </div>
              <div className={styles.definitionItem}>
                <span className={styles.definitionLabel}>Figma source</span>
                <p className={styles.definitionValue}>{sourceSummary.figmaSourceLabel}</p>
              </div>
              {snapshot?.sourceBinding ? (
                <>
                  <div className={styles.definitionItem}>
                    <span className={styles.definitionLabel}>Source origin</span>
                    <p className={styles.definitionValue}>
                      {snapshot.sourceBinding.source === "USER_SUBMITTED"
                        ? "User submitted"
                        : "Development default"}
                    </p>
                  </div>
                  <div className={styles.definitionItem}>
                    <span className={styles.definitionLabel}>Design System file key</span>
                    <p className={styles.definitionValue}>
                      {snapshot.sourceBinding.designSystem.fileKeyReference}
                    </p>
                  </div>
                  {snapshot.sourceBinding.destination ? (
                    <div className={styles.definitionItem}>
                      <span className={styles.definitionLabel}>Destination file key</span>
                      <p className={styles.definitionValue}>
                        {snapshot.sourceBinding.destination.fileKeyReference}
                      </p>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
            {setupDraftMessage ? (
              <p className={styles.helpText}>{setupDraftMessage}</p>
            ) : null}
          </section>
        ) : null}

        {showGenerationConfirm ? (
          <div className={styles.modalBackdrop} role="presentation">
            <section
              className={styles.modalCard}
              role="dialog"
              aria-modal="true"
              aria-labelledby="generation-confirm-heading"
            >
              <h2 id="generation-confirm-heading" className={styles.sectionTitle}>
                Generate design in Figma
              </h2>
              <p className={styles.sectionIntro}>
                This runs the bounded Phase 7 generation workflow after analysis and
                writes the result only to the configured destination file.
              </p>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={generationDryRun}
                  onChange={(event) => setGenerationDryRun(event.target.checked)}
                />
                Run as dry run only
              </label>
              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => setShowGenerationConfirm(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.actionButton}
                  onClick={() => void handleGenerateDesign()}
                >
                  Generate design in Figma
                </button>
              </div>
            </section>
          </div>
        ) : null}

        <div className={styles.grid}>
          <div className={styles.stack}>
            <section className={styles.card} aria-labelledby="setup-heading">
              <h2 id="setup-heading" className={styles.sectionTitle}>
                Analysis Setup
              </h2>
              <p className={styles.sectionIntro}>
                Fixture mode is the default path for immediate UI validation. Real mode
                is available as Beta and stays gated behind a safe readiness check.
              </p>

              <div className={styles.modeRow} role="radiogroup" aria-label="Analysis mode">
                <button
                  type="button"
                  className={`${styles.modeButton} ${mode === "fixture" ? styles.modeActive : ""}`}
                  aria-pressed={mode === "fixture"}
                  onClick={() => setMode("fixture")}
                >
                  <div className={styles.modeTitleRow}>
                    <span className={styles.modeTitle}>Fixture</span>
                  </div>
                  <p className={styles.modeCopy}>
                    Uses the reliable built-in analysis fixture with no real credentials.
                  </p>
                </button>

                <button
                  type="button"
                  className={`${styles.modeButton} ${mode === "real" ? styles.modeActive : ""}`}
                  aria-pressed={mode === "real"}
                  onClick={() => setMode("real")}
                >
                  <div className={styles.modeTitleRow}>
                    <span className={styles.modeTitle}>Real</span>
                    <span className={styles.betaTag}>Beta</span>
                  </div>
                  <p className={styles.modeCopy}>
                    Uses the real production target and configured read-only Figma source.
                  </p>
                </button>
              </div>

              <div className={styles.definitionGrid}>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Production URL</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? (runtimeOverrides?.productionUrl ??
                        preflight?.resolvedInput.productionUrl ??
                        "Read from safe preflight response")
                      : "Fixture-controlled analysis target"}
                  </p>
                </div>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Figma source</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? sourceSummary?.figmaSourceLabel ??
                        (preflight?.checks.find((check) => check.name === "Figma source access")
                          ? "Configured via safe preflight checks"
                          : "Check preflight to confirm source access")
                      : "Fixture catalog source"}
                  </p>
                </div>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Configuration source</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? sourceSummary?.configurationSourceLabel ?? "Environment fallback"
                      : "Fixture workspace"}
                  </p>
                </div>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Selected action</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? sourceSummary?.actionLabel ?? "Analyze & Audit"
                      : "Fixture analysis"}
                  </p>
                </div>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Viewport</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? `${preflight?.resolvedInput.viewportWidth ?? 1440} × ${preflight?.resolvedInput.viewportHeight ?? 900}`
                      : "Fixture viewport"}
                  </p>
                </div>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Capture wait strategy</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? preflight?.resolvedInput.captureWaitStrategy ?? "Read from preflight"
                      : "Fixture-controlled"}
                  </p>
                </div>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Capture timeout</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? formatDuration(preflight?.resolvedInput.captureTimeoutMs)
                      : "Fixture-controlled"}
                  </p>
                </div>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Fixed delay</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? formatDuration(preflight?.resolvedInput.captureFixedDelayMs)
                      : "Fixture-controlled"}
                  </p>
                </div>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Ready selector</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? preflight?.resolvedInput.captureReadySelector ?? "Not configured"
                      : "Not applicable"}
                  </p>
                </div>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Authentication reference</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? preflight?.resolvedInput.authenticationReferenceConfigured
                        ? "Configured"
                        : "Not configured"
                      : "Not required"}
                  </p>
                </div>
                <div className={styles.definitionItem}>
                  <span className={styles.definitionLabel}>Generation storage</span>
                  <p className={styles.definitionValue}>
                    {mode === "real"
                      ? generationStorageStatusLabel
                      : "Not required for fixture mode"}
                  </p>
                </div>
              </div>

              <div className={styles.buttonRow}>
                {mode === "real" ? (
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => void handleCheckPreflight()}
                    disabled={preflightLoading || isRunning}
                    aria-label="Check real-mode preflight"
                  >
                    {preflightLoading ? "Checking Preflight…" : "Check Preflight"}
                  </button>
                ) : null}

                <button
                  type="button"
                  className={`${styles.actionButton} ${runDisabled ? styles.buttonDisabled : ""}`}
                  onClick={() => void handleRunAnalysis()}
                  disabled={runDisabled}
                  aria-label={`Run ${mode} analysis`}
                >
                  {isRunning ? "Analysis Running…" : `Run ${mode === "fixture" ? "Fixture" : "Real"} Analysis`}
                </button>

                <button
                  type="button"
                  className={`${styles.secondaryButton} ${generateDisabled ? styles.buttonDisabled : ""}`}
                  onClick={() => setShowGenerationConfirm(true)}
                  disabled={generateDisabled}
                  aria-label="Generate design in Figma"
                >
                  Generate design in Figma
                </button>

                {isRunning ? (
                  <button
                    type="button"
                    className={styles.ghostButton}
                    onClick={handleCancelAnalysis}
                    aria-label="Cancel active analysis request"
                  >
                    Cancel Request
                  </button>
                ) : null}
              </div>

              <p className={styles.helpText}>
                {mode === "fixture"
                  ? "Fixture mode stays inside the workspace and never navigates to the raw API route."
                  : "Real mode stays in the workspace, uses a longer browser timeout, and surfaces safe request failures."}
              </p>
            </section>

            <section className={styles.card} aria-labelledby="preflight-heading">
              <h2 id="preflight-heading" className={styles.sectionTitle}>
                Real-Mode Readiness
              </h2>
              <p className={styles.sectionIntro}>
                Preflight pass, warning, and fail checks are shown here without exposing
                credentials or private design-system content.
              </p>

              {preflight ? (
                <div className={styles.preflightList}>
                  {preflight.checks.map((check) => (
                    <article key={check.name} className={styles.preflightItem}>
                      <div className={styles.preflightHeader}>
                        <h3 className={styles.preflightTitle}>{check.name}</h3>
                        <span
                          className={`${styles.statusChip} ${
                            check.status === "pass"
                              ? styles.statusPass
                              : check.status === "warning"
                                ? styles.statusWarning
                                : styles.statusFail
                          }`}
                        >
                          {check.status.toUpperCase()}
                        </span>
                      </div>
                      <p className={styles.preflightDetail}>{check.detail}</p>
                    </article>
                  ))}
                </div>
              ) : (
                <div className={styles.emptyState}>
                  <h3 className={styles.emptyTitle}>Preflight has not been checked yet.</h3>
                  <p className={styles.emptyCopy}>
                    Switch to Real Beta and run the safe readiness check to see blocking
                    issues, warnings, and resolved configuration details.
                  </p>
                </div>
              )}
            </section>
          </div>

          <div className={styles.stack}>
            <section className={styles.resultPanel} aria-labelledby="progress-heading">
              <div className={styles.resultHeader}>
                <div className={styles.resultTitleGroup}>
                  <h2 id="progress-heading" className={styles.resultTitle}>
                    Analysis Progress
                  </h2>
                  <span
                    className={
                      headline.tone === "success"
                        ? styles.resultToneSuccess
                        : headline.tone === "warning"
                          ? styles.resultToneWarning
                          : headline.tone === "danger"
                            ? styles.resultToneDanger
                            : styles.resultToneNeutral
                    }
                  >
                    {headline.title}
                  </span>
                </div>
                <div className={styles.inlineList}>
                  <span className={styles.tag}>Elapsed: {formatDuration(elapsedMs)}</span>
                  <span className={styles.tag}>
                    Active mode: {runModeLabel === "fixture" ? "Fixture" : "Real Beta"}
                  </span>
                  {hasWarnings ? <span className={styles.tag}>Preflight warnings present</span> : null}
                </div>
              </div>

              <div className={styles.stageList} aria-live="polite">
                {stageViewModels.map((stage) => (
                  <article key={stage.stage} className={styles.stageItem}>
                    <div className={styles.stageHeader}>
                      <div>
                        <h3 className={styles.stageName}>{stage.label}</h3>
                        <p className={styles.stageDescription}>{stage.description}</p>
                      </div>
                      <span
                        className={`${styles.statusChip} ${
                          stage.status === "COMPLETED"
                            ? styles.statusCompleted
                            : stage.status === "PARTIALLY_COMPLETED"
                              ? styles.statusPartiallyCompleted
                              : stage.status === "FAILED"
                                ? styles.statusFailed
                                : stage.status === "RUNNING"
                                  ? styles.statusRunning
                                  : styles.statusPending
                        }`}
                      >
                        {getStatusLabel(stage.status)}
                      </span>
                    </div>
                    <div className={styles.stageMeta}>
                      <span>Attempts: {stage.attempts || "—"}</span>
                      <span>{stage.estimated ? "Estimated client-side progress" : "Server-confirmed status"}</span>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section className={styles.resultPanel} aria-labelledby="results-heading">
              <div className={styles.resultHeader}>
                <div className={styles.resultTitleGroup}>
                  <h2 id="results-heading" className={styles.resultTitle}>
                    Results Workspace
                  </h2>
                  <p className={styles.sectionIntro}>
                    Shows only the safe data currently returned by the existing analysis
                    API responses.
                  </p>
                </div>
              </div>

              <div className={styles.metricGrid}>
                <article className={styles.metricCard}>
                  <span className={styles.metricLabel}>Captured elements</span>
                  <strong className={styles.metricValue}>
                    {getSummaryMetricValue(snapshot?.summary.capturedElements)}
                  </strong>
                </article>
                <article className={styles.metricCard}>
                  <span className={styles.metricLabel}>Classified elements</span>
                  <strong className={styles.metricValue}>
                    {getSummaryMetricValue(snapshot?.summary.classifiedElements)}
                  </strong>
                </article>
                <article className={styles.metricCard}>
                  <span className={styles.metricLabel}>Review items</span>
                  <strong className={styles.metricValue}>
                    {getSummaryMetricValue(snapshot?.summary.reviewItems)}
                  </strong>
                </article>
                <article className={styles.metricCard}>
                  <span className={styles.metricLabel}>Blocking issues</span>
                  <strong className={styles.metricValue}>
                    {getSummaryMetricValue(snapshot?.summary.blockingIssues)}
                  </strong>
                </article>
                <article className={styles.metricCard}>
                  <span className={styles.metricLabel}>Exact-match rate</span>
                  <strong className={styles.metricValue}>
                    {snapshot ? formatPercentage(snapshot.summary.exactMatchRate) : "—"}
                  </strong>
                </article>
                <article className={styles.metricCard}>
                  <span className={styles.metricLabel}>Structural-match rate</span>
                  <strong className={styles.metricValue}>
                    {snapshot ? formatPercentage(snapshot.summary.structuralMatchRate) : "—"}
                  </strong>
                </article>
                <article className={styles.metricCard}>
                  <span className={styles.metricLabel}>Design-system gaps</span>
                  <strong className={styles.metricValue}>
                    {getSummaryMetricValue(snapshot?.summary.designSystemGapCount)}
                  </strong>
                </article>
                <article className={styles.metricCard}>
                  <span className={styles.metricLabel}>Total duration</span>
                  <strong className={styles.metricValue}>
                    {snapshot ? formatDuration(snapshot.summary.durationMs) : formatDuration(elapsedMs)}
                  </strong>
                </article>
              </div>

              <div className={styles.tabList} role="tablist" aria-label="Analysis result sections">
                {RESULT_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedTab === tab.id}
                    className={`${styles.tabButton} ${selectedTab === tab.id ? styles.tabActive : ""}`}
                    onClick={() => setSelectedTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className={styles.tabPanel} role="tabpanel">
                {selectedTab === "overview" ? (
                  <>
                    <div className={styles.tabHeader}>
                      <h3 className={styles.tabTitle}>Overview</h3>
                    </div>
                    <p className={styles.tabText}>
                      Review the run-level summary, confirmed stage statuses, and safe export references.
                    </p>
                    {snapshot ? (
                      <div className={styles.detailList}>
                        <article className={styles.detailItem}>
                          <div className={styles.detailHeader}>
                            <h4 className={styles.detailTitle}>Run summary</h4>
                          </div>
                          <p className={styles.detailCopy}>
                            Run <strong>{snapshot.runId}</strong> finished with status{" "}
                            <strong>{snapshot.status}</strong> for project{" "}
                            <strong>{snapshot.projectId}</strong>.
                          </p>
                        </article>
                        <article className={styles.detailItem}>
                          <div className={styles.detailHeader}>
                            <h4 className={styles.detailTitle}>Exports</h4>
                          </div>
                          {snapshot.exports.length > 0 ? (
                            <div className={styles.inlineList}>
                              {snapshot.exports.map((item) => (
                                <span className={styles.tag} key={`${item.format}-${item.path}`}>
                                  {item.format}: {item.path}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className={styles.detailCopy}>
                              No export references were returned by the current API response.
                            </p>
                          )}
                        </article>
                      </div>
                    ) : (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to populate the workspace with the first complete result.
                        </p>
                      </div>
                    )}
                  </>
                ) : null}

                {selectedTab === "captured-ui" ? (
                  <>
                    <h3 className={styles.tabTitle}>Captured UI</h3>
                    <p className={styles.tabText}>
                      Explore the safely structured captured UI evidence returned by the
                      current snapshot.
                    </p>
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to load the captured UI explorer.
                        </p>
                      </div>
                    ) : (
                      <>
                        {captureOverview ? (
                          <div className={styles.captureOverviewGrid}>
                            <article className={styles.card}>
                              <h4 className={styles.detailTitle}>Capture summary</h4>
                              <div className={styles.capturedUiDefinitionGrid}>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Requested URL
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {captureOverview.requestedUrl}
                                  </p>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Final URL
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {captureOverview.finalUrl}
                                  </p>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Page title
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {captureOverview.pageTitle ?? "Not available"}
                                  </p>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Viewport
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {captureOverview.viewport.width} ×{" "}
                                    {captureOverview.viewport.height}
                                  </p>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Total nodes
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {captureOverview.totalNodes}
                                  </p>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Visible nodes
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {captureOverview.visibleNodes}
                                  </p>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Interactive elements
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {captureOverview.interactiveElements}
                                  </p>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Form controls
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {captureOverview.formControls}
                                  </p>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Screenshot
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {captureOverview.screenshot.available
                                      ? "Available"
                                      : "Unavailable"}
                                  </p>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Capture duration
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {formatDuration(captureOverview.captureDurationMs)}
                                  </p>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>
                                    Truncated
                                  </span>
                                  <p className={styles.definitionValue}>
                                    {formatCapturedUiFlagLabel(captureOverview.truncated)}
                                  </p>
                                </div>
                              </div>
                              {captureOverview.diagnostics.length > 0 ? (
                                <div className={styles.inlineList}>
                                  {captureOverview.diagnostics.map((diagnostic) => (
                                    <span key={diagnostic.code} className={styles.tag}>
                                      {diagnostic.code}
                                    </span>
                                  ))}
                                </div>
                              ) : null}
                            </article>

                            <article className={styles.card}>
                              <h4 className={styles.detailTitle}>Screenshot view</h4>
                              {captureOverview.screenshot.available &&
                              captureOverview.screenshot.dataUrl ? (
                                <div className={styles.captureScreenshotFrame}>
                                  <img
                                    src={captureOverview.screenshot.dataUrl}
                                    alt="Captured production screenshot"
                                    className={styles.captureScreenshot}
                                  />
                                </div>
                              ) : (
                                <div className={styles.emptyState}>
                                  <h4 className={styles.emptyTitle}>
                                    Screenshot unavailable
                                  </h4>
                                  <p className={styles.emptyCopy}>
                                    {captureOverview.screenshot.message}
                                  </p>
                                </div>
                              )}
                            </article>
                          </div>
                        ) : null}

                        {!snapshot.capturedUiElements ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Detailed captured elements are not available yet.
                        </h4>
                        <p className={styles.emptyCopy}>
                          This response only includes the summary count, so the explorer
                          stays in its backward-compatible empty state.
                        </p>
                      </div>
                        ) : captureFailureStage?.failure &&
                          snapshot.capturedUiElements.length === 0 ? (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              Real capture failed safely.
                            </h4>
                            <p className={styles.emptyCopy}>
                              {captureFailureStage.failure.safeMessage}
                            </p>
                            <p className={styles.detailCopy}>
                              Code: <strong>{captureFailureStage.failure.code}</strong>
                            </p>
                          </div>
                        ) : snapshot.capturedUiElements.length === 0 ? (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              Empty rendered document
                            </h4>
                            <p className={styles.emptyCopy}>
                              The capture completed, but no safe rendered UI elements were
                              available for inspection.
                            </p>
                          </div>
                        ) : (
                      <>
                        <div className={styles.capturedUiToolbar}>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Search</span>
                            <input
                              type="search"
                              value={capturedUiSearchQuery}
                              onChange={(event) =>
                                setCapturedUiSearchQuery(event.target.value)
                              }
                              placeholder="Search text, selector, tag, or role"
                              className={styles.capturedUiInput}
                              aria-label="Search captured UI elements"
                            />
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Element type</span>
                            <select
                              value={capturedUiElementType}
                              onChange={(event) =>
                                setCapturedUiElementType(event.target.value)
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter captured UI by element type"
                            >
                              <option value="">All element types</option>
                              {capturedUiElementTypeOptions.map((option) => (
                                <option key={option} value={option}>
                                  {formatCapturedUiElementTypeLabel(option)}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Visibility</span>
                            <select
                              value={capturedUiVisibility}
                              onChange={(event) =>
                                setCapturedUiVisibility(
                                  event.target.value as CapturedUiVisibilityFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter captured UI by visibility"
                            >
                              <option value="all">All visibility states</option>
                              <option value="visible">Visible only</option>
                              <option value="hidden">Hidden only</option>
                            </select>
                          </label>

                          <label
                            className={`${styles.capturedUiField} ${styles.capturedUiToggle}`}
                          >
                            <span className={styles.definitionLabel}>
                              Interactive only
                            </span>
                            <input
                              type="checkbox"
                              checked={capturedUiInteractiveOnly}
                              onChange={(event) =>
                                setCapturedUiInteractiveOnly(event.target.checked)
                              }
                              aria-label="Show interactive captured UI elements only"
                            />
                          </label>
                        </div>

                        <div className={styles.inlineList}>
                          <span className={styles.tag}>
                            Total results: {capturedUiElements.length}
                          </span>
                          <span className={styles.tag}>
                            Filtered results: {filteredCapturedUiElements.length}
                          </span>
                        </div>

                        {filteredCapturedUiElements.length > 0 ? (
                          <div className={styles.capturedUiExplorerGrid}>
                            <div className={styles.capturedUiList}>
                              {filteredCapturedUiElements.map((element) => (
                                <button
                                  key={element.id}
                                  type="button"
                                  className={`${styles.capturedUiCard} ${
                                    selectedCapturedUiElement?.id === element.id
                                      ? styles.capturedUiCardSelected
                                      : ""
                                  }`}
                                  onClick={() =>
                                    setSelectedCapturedUiElementId(element.id)
                                  }
                                  aria-pressed={
                                    selectedCapturedUiElement?.id === element.id
                                  }
                                  aria-label={`Select captured element ${element.sourceOrder}`}
                                >
                                  <div className={styles.capturedUiCardHeader}>
                                    <div>
                                      <h4 className={styles.detailTitle}>
                                        {formatCapturedUiElementTypeLabel(
                                          element.elementType
                                        )}
                                      </h4>
                                      <p className={styles.detailCopy}>
                                        Tag: <strong>{element.tagName}</strong>
                                        {element.semanticRole
                                          ? ` · Role: ${element.semanticRole}`
                                          : ""}
                                      </p>
                                    </div>
                                    <span
                                      className={`${styles.statusChip} ${
                                        element.captureStatus === "COMPLETED"
                                          ? styles.statusCompleted
                                          : styles.statusPartiallyCompleted
                                      }`}
                                    >
                                      {getStatusLabel(
                                        element.captureStatus === "COMPLETED"
                                          ? "COMPLETED"
                                          : "PARTIALLY_COMPLETED"
                                      )}
                                    </span>
                                  </div>

                                  <p className={styles.capturedUiPreview}>
                                    {element.textPreview ??
                                      "No safe text preview available."}
                                  </p>

                                  <div className={styles.capturedUiMeta}>
                                    <span>
                                      Dimensions: {element.boundingBox.width} ×{" "}
                                      {element.boundingBox.height}
                                    </span>
                                    <span>
                                      Visibility:{" "}
                                      {formatCapturedUiFlagLabel(element.visible)}
                                    </span>
                                    <span>
                                      Interactive:{" "}
                                      {formatCapturedUiFlagLabel(
                                        element.interactive
                                      )}
                                    </span>
                                    <span>Source order: {element.sourceOrder}</span>
                                  </div>

                                  <p className={styles.capturedUiSelector}>
                                    Selector: {element.selector ?? "Not available"}
                                  </p>
                                </button>
                              ))}
                            </div>

                            <aside
                              className={styles.capturedUiDetailsPanel}
                              aria-label="Selected captured element details"
                            >
                              {selectedCapturedUiElement ? (
                                <>
                                    <div className={styles.detailHeader}>
                                      <h4 className={styles.detailTitle}>
                                        Element details
                                    </h4>
                                    <div className={styles.inlineActionRow}>
                                      <span className={styles.tag}>
                                        #{selectedCapturedUiElement.sourceOrder}
                                      </span>
                                      {selectedCapturedElementClassification ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewClassificationFromCaptured}
                                        >
                                          View classification
                                        </button>
                                      ) : null}
                                      {selectedCapturedElementComponentMatch ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewComponentMatchFromCaptured}
                                        >
                                          View component match
                                        </button>
                                      ) : null}
                                      {selectedCapturedElementGap ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewDesignSystemGapFromCaptured}
                                        >
                                          View Design System gap
                                        </button>
                                      ) : null}
                                    </div>
                                  </div>

                                    <div className={styles.capturedUiDefinitionGrid}>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Element ID
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.id}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Parent ID
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.parentId ??
                                          "Root element"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Element type
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {formatCapturedUiElementTypeLabel(
                                          selectedCapturedUiElement.elementType
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Tag name
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.tagName}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Semantic role
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.semanticRole ??
                                          "Not provided"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Accessible name
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.accessibleName ??
                                          "Not provided"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Safe text preview
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.textPreview ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Bounding box
                                      </span>
                                      <p className={styles.definitionValue}>
                                        x: {selectedCapturedUiElement.boundingBox.x}, y:{" "}
                                        {selectedCapturedUiElement.boundingBox.y},
                                        width:{" "}
                                        {selectedCapturedUiElement.boundingBox.width},
                                        height:{" "}
                                        {selectedCapturedUiElement.boundingBox.height}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Visibility
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {formatCapturedUiFlagLabel(
                                          selectedCapturedUiElement.visible
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Interactive
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {formatCapturedUiFlagLabel(
                                          selectedCapturedUiElement.interactive
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Disabled
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {formatCapturedUiFlagLabel(
                                          selectedCapturedUiElement.disabled
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Safe attribute summary
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.attributesSummary
                                          .length > 0
                                          ? selectedCapturedUiElement.attributesSummary.join(
                                              ", "
                                            )
                                          : "No safe attributes returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Layout properties
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.layoutSummary &&
                                        selectedCapturedUiElement.layoutSummary
                                          .length > 0
                                          ? selectedCapturedUiElement.layoutSummary.join(
                                              ", "
                                            )
                                          : "No layout properties returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Appearance properties
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.appearanceSummary &&
                                        selectedCapturedUiElement.appearanceSummary
                                          .length > 0
                                          ? selectedCapturedUiElement.appearanceSummary.join(
                                              ", "
                                            )
                                          : "No appearance properties returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Selector
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.selector ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Capture status
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedCapturedUiElement.captureStatus}
                                      </p>
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <div className={styles.emptyState}>
                                  <h4 className={styles.emptyTitle}>
                                    No captured element selected.
                                  </h4>
                                  <p className={styles.emptyCopy}>
                                    Choose a captured element to inspect its safe
                                    details.
                                  </p>
                                </div>
                              )}
                            </aside>
                          </div>
                        ) : (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              No captured elements match the current filters.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Adjust the search or filters to reveal more captured UI
                              elements.
                            </p>
                          </div>
                        )}
                      </>
                        )}
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "page-structure" ? (
                  <>
                    <h3 className={styles.tabTitle}>Page Structure</h3>
                    <p className={styles.tabText}>
                      Verify the deterministic hierarchical structure built from the
                      Phase 1 capture artifact.
                    </p>
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to inspect the generated page structure.
                        </p>
                      </div>
                    ) : !captureOverview ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Capture artifact unavailable
                        </h4>
                        <p className={styles.emptyCopy}>
                          Page Structure requires a successful Production Capture stage.
                        </p>
                      </div>
                    ) : pageStructureFailureStage?.failure ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Page structure build failed safely
                        </h4>
                        <p className={styles.emptyCopy}>
                          {pageStructureFailureStage.failure.safeMessage}
                        </p>
                        <p className={styles.detailCopy}>
                          Code: <strong>{pageStructureFailureStage.failure.code}</strong>
                        </p>
                      </div>
                    ) : !pageStructure ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Structure artifact unavailable
                        </h4>
                        <p className={styles.emptyCopy}>
                          This response does not include a Page Structure artifact yet.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.captureOverviewGrid}>
                          <article className={styles.card}>
                            <h4 className={styles.detailTitle}>Structure summary</h4>
                            <div className={styles.capturedUiDefinitionGrid}>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Total nodes</span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.totalStructureNodes}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Page regions</span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.pageRegions.length > 0
                                    ? pageStructure.summary.pageRegions
                                        .map((item) =>
                                          formatPageStructureKindLabel(item)
                                        )
                                        .join(", ")
                                    : "None inferred"}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Forms</span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.forms}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Field groups</span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.fieldGroups}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Inputs</span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.inputs}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Buttons</span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.buttons}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Cards</span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.cards}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Tables</span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.tables}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>
                                  Repeated groups
                                </span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.repeatedGroups}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>
                                  Low-confidence nodes
                                </span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.lowConfidenceNodes}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Maximum depth</span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.maximumDepth}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Truncated</span>
                                <p className={styles.definitionValue}>
                                  {pageStructure.summary.truncated ? "Yes" : "No"}
                                </p>
                              </div>
                            </div>
                            {pageStructure.diagnostics.length > 0 ? (
                              <div className={styles.inlineList}>
                                {pageStructure.diagnostics.map((diagnostic) => (
                                  <span key={diagnostic.code} className={styles.tag}>
                                    {diagnostic.code}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </article>
                        </div>

                        <div className={styles.capturedUiExplorerGrid}>
                          <div className={styles.capturedUiList}>
                            <div className={styles.treeRoot}>
                              <PageStructureTreeNode
                                node={pageStructure.root}
                                selectedNodeId={selectedPageStructureNodeId}
                                expandedNodeIds={expandedPageStructureNodeIds}
                                onSelect={setSelectedPageStructureNodeId}
                                onToggle={handleTogglePageStructureNode}
                              />
                            </div>
                          </div>

                          <aside
                            className={styles.capturedUiDetailsPanel}
                            aria-label="Selected page structure node details"
                          >
                            {selectedPageStructureNode ? (
                              <>
                                <div className={styles.detailHeader}>
                                  <h4 className={styles.detailTitle}>
                                    Structure node details
                                  </h4>
                                  <span className={styles.tag}>
                                    {formatPageStructureKindLabel(
                                      selectedPageStructureNode.kind
                                    )}
                                  </span>
                                </div>
                                <div className={styles.capturedUiDefinitionGrid}>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Structure ID</span>
                                    <p className={styles.definitionValue}>
                                      {selectedPageStructureNode.id}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Parent ID</span>
                                    <p className={styles.definitionValue}>
                                      {selectedPageStructureNode.parentId ?? "Root node"}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>
                                      Source captured-node IDs
                                    </span>
                                    <p className={styles.definitionValue}>
                                      {selectedPageStructureNode.sourceNodeIds.join(", ")}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Name</span>
                                    <p className={styles.definitionValue}>
                                      {selectedPageStructureNode.name}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Confidence</span>
                                    <p className={styles.definitionValue}>
                                      {Math.round(
                                        selectedPageStructureNode.confidence * 100
                                      )}
                                      % · {selectedPageStructureNode.confidenceLabel}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Geometry</span>
                                    <p className={styles.definitionValue}>
                                      x: {selectedPageStructureNode.geometry.x}, y:{" "}
                                      {selectedPageStructureNode.geometry.y}, width:{" "}
                                      {selectedPageStructureNode.geometry.width}, height:{" "}
                                      {selectedPageStructureNode.geometry.height}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Layout mode</span>
                                    <p className={styles.definitionValue}>
                                      {selectedPageStructureNode.layout.mode}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Gap</span>
                                    <p className={styles.definitionValue}>
                                      {selectedPageStructureNode.layout.gap ?? "Not inferred"}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Padding</span>
                                    <p className={styles.definitionValue}>
                                      {selectedPageStructureNode.layout.padding ??
                                        "Not inferred"}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Sizing</span>
                                    <p className={styles.definitionValue}>
                                      {selectedPageStructureNode.layout.sizing ??
                                        "Not inferred"}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Columns</span>
                                    <p className={styles.definitionValue}>
                                      {selectedPageStructureNode.layout.columns ??
                                        "Not applicable"}
                                    </p>
                                  </div>
                                  <div className={styles.definitionItem}>
                                    <span className={styles.definitionLabel}>Child count</span>
                                    <p className={styles.definitionValue}>
                                      {selectedPageStructureNode.childIds.length}
                                    </p>
                                  </div>
                                </div>
                                <div className={styles.definitionItem}>
                                  <span className={styles.definitionLabel}>Evidence</span>
                                  <p className={styles.definitionValue}>
                                    {selectedPageStructureNode.evidence.length > 0
                                      ? selectedPageStructureNode.evidence
                                          .map(
                                            (item) =>
                                              `${item.signal} (${Math.round(
                                                item.weight * 100
                                              )}%): ${item.description}`
                                          )
                                          .join(" | ")
                                      : "No evidence recorded"}
                                  </p>
                                </div>
                              </>
                            ) : (
                              <div className={styles.emptyState}>
                                <h4 className={styles.emptyTitle}>
                                  Select a structure node
                                </h4>
                                <p className={styles.emptyCopy}>
                                  Choose a node from the tree to inspect its inferred
                                  evidence and layout properties.
                                </p>
                              </div>
                            )}
                          </aside>
                        </div>
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "design-system" ? (
                  <>
                    <h3 className={styles.tabTitle}>Design System</h3>
                    <p className={styles.tabText}>
                      Inspect the safe Phase 3 discovery artifact for reusable Figma
                      components, component sets, variables, styles, and publication
                      readiness.
                    </p>
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to load the Design System explorer.
                        </p>
                      </div>
                    ) : !designSystem ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Design System discovery is not available yet.
                        </h4>
                        <p className={styles.emptyCopy}>
                          Older or partial responses stay backward compatible and keep
                          this tab in a safe empty state.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.summaryGrid}>
                          <article className={styles.summaryCard}>
                            <h4 className={styles.summaryTitle}>Discovery summary</h4>
                            <div className={styles.capturedUiDefinitionGrid}>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>File name</span>
                                <p className={styles.definitionValue}>
                                  {designSystem.source.fileName}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Library status</span>
                                <p className={styles.definitionValue}>
                                  {getDesignSystemPublicationStatusLabel(
                                    designSystem.library.status
                                  )}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>
                                  Cross-file instance readiness
                                </span>
                                <p className={styles.definitionValue}>
                                  {designSystem.library.crossFileInstanceReady
                                    ? "Ready"
                                    : "Not ready"}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Pages</span>
                                <p className={styles.definitionValue}>
                                  {designSystem.summary.pages}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Components</span>
                                <p className={styles.definitionValue}>
                                  {designSystem.summary.totalComponents}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>
                                  Published components
                                </span>
                                <p className={styles.definitionValue}>
                                  {designSystem.summary.publishedComponents}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>
                                  Local-only components
                                </span>
                                <p className={styles.definitionValue}>
                                  {designSystem.summary.localOnlyComponents}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Component sets</span>
                                <p className={styles.definitionValue}>
                                  {designSystem.summary.totalComponentSets}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Variant axes</span>
                                <p className={styles.definitionValue}>
                                  {designSystem.summary.totalVariantAxes}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>
                                  Component properties
                                </span>
                                <p className={styles.definitionValue}>
                                  {designSystem.summary.totalComponentProperties}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Variables</span>
                                <p className={styles.definitionValue}>
                                  {designSystem.summary.totalVariables}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Styles</span>
                                <p className={styles.definitionValue}>
                                  {designSystem.summary.totalStyles}
                                </p>
                              </div>
                              <div className={styles.definitionItem}>
                                <span className={styles.definitionLabel}>Truncated</span>
                                <p className={styles.definitionValue}>
                                  {designSystem.summary.truncated ? "Yes" : "No"}
                                </p>
                              </div>
                            </div>
                            <p className={styles.detailCopy}>
                              {designSystem.library.explanation}
                            </p>
                            <div className={styles.inlineList}>
                              {designSystem.diagnostics.map((diagnostic) => (
                                <span key={diagnostic.code} className={styles.tag}>
                                  {diagnostic.code}
                                </span>
                              ))}
                            </div>
                          </article>
                        </div>

                        <div className={styles.capturedUiToolbar}>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Search</span>
                            <input
                              type="search"
                              value={designSystemSearchQuery}
                              onChange={(event) =>
                                setDesignSystemSearchQuery(event.target.value)
                              }
                              placeholder="Search component, set, page, or variant"
                              className={styles.capturedUiInput}
                              aria-label="Search design system components"
                            />
                          </label>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Type</span>
                            <select
                              value={designSystemItemType}
                              onChange={(event) =>
                                setDesignSystemItemType(
                                  event.target.value as DesignSystemDiscoveryItemTypeFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter design system items by type"
                            >
                              <option value="all">Components and sets</option>
                              <option value="component">Components only</option>
                              <option value="component_set">Component sets only</option>
                            </select>
                          </label>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Publication</span>
                            <select
                              value={designSystemPublication}
                              onChange={(event) =>
                                setDesignSystemPublication(
                                  event.target.value as DesignSystemDiscoveryPublicationFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter design system items by publication status"
                            >
                              <option value="all">All publication states</option>
                              <option value="published">Published only</option>
                              <option value="local_only">Local only</option>
                            </select>
                          </label>
                          <label className={`${styles.capturedUiField} ${styles.capturedUiToggle}`}>
                            <span className={styles.definitionLabel}>Flags</span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={designSystemHasVariantsOnly}
                                onChange={(event) =>
                                  setDesignSystemHasVariantsOnly(event.target.checked)
                                }
                                aria-label="Show only design system items with variants"
                              />
                              Has variants
                            </span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={designSystemHasTextPropertiesOnly}
                                onChange={(event) =>
                                  setDesignSystemHasTextPropertiesOnly(event.target.checked)
                                }
                                aria-label="Show only design system items with text properties"
                              />
                              Has text properties
                            </span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={designSystemHasNestedInstancesOnly}
                                onChange={(event) =>
                                  setDesignSystemHasNestedInstancesOnly(event.target.checked)
                                }
                                aria-label="Show only design system items with nested instances"
                              />
                              Has nested instances
                            </span>
                          </label>
                        </div>

                        <div className={styles.inlineList}>
                          <span className={styles.tag}>
                            Components: {filteredDesignSystemComponents.length}
                          </span>
                          <span className={styles.tag}>
                            Component sets: {filteredDesignSystemComponentSets.length}
                          </span>
                          <span className={styles.tag}>
                            Pages: {designSystem.pages.length}
                          </span>
                        </div>

                        {filteredDesignSystemComponents.length > 0 ||
                        filteredDesignSystemComponentSets.length > 0 ? (
                          <div className={styles.capturedUiExplorerGrid}>
                            <div className={styles.capturedUiList}>
                              {filteredDesignSystemComponents.map((component) => (
                                <button
                                  key={component.id}
                                  type="button"
                                  className={`${styles.capturedUiCard} ${
                                    selectedDesignSystemComponent?.id === component.id
                                      ? styles.capturedUiCardSelected
                                      : ""
                                  }`}
                                  onClick={() => setSelectedDesignSystemComponentId(component.id)}
                                  aria-pressed={selectedDesignSystemComponent?.id === component.id}
                                  aria-label={`Select design system component ${component.name}`}
                                >
                                  <div className={styles.capturedUiCardHeader}>
                                    <div>
                                      <h4 className={styles.detailTitle}>{component.name}</h4>
                                      <p className={styles.detailCopy}>
                                        {component.componentSetName ?? "Standalone component"}
                                      </p>
                                    </div>
                                    <span className={`${styles.statusChip} ${styles.statusCompleted}`}>
                                      {getDesignSystemPublicationStatusLabel(
                                        component.publicationStatus
                                      )}
                                    </span>
                                  </div>
                                  <div className={styles.capturedUiMeta}>
                                    <span>
                                      Key: {component.componentKeyAvailable ? "Available" : "Missing"}
                                    </span>
                                    <span>
                                      Variants: {Object.keys(component.variantProperties).length}
                                    </span>
                                    <span>
                                      Properties: {component.propertyDefinitions.length}
                                    </span>
                                    <span>Page: {component.pageName ?? "Unknown"}</span>
                                  </div>
                                  <p className={styles.capturedUiPreview}>
                                    {component.description ?? component.searchableText}
                                  </p>
                                </button>
                              ))}

                              {filteredDesignSystemComponentSets.map((componentSet) => (
                                <button
                                  key={componentSet.id}
                                  type="button"
                                  className={`${styles.capturedUiCard} ${
                                    selectedDesignSystemComponentSet?.id === componentSet.id
                                      ? styles.capturedUiCardSelected
                                      : ""
                                  }`}
                                  onClick={() => setSelectedDesignSystemComponentSetId(componentSet.id)}
                                  aria-pressed={selectedDesignSystemComponentSet?.id === componentSet.id}
                                  aria-label={`Select design system component set ${componentSet.name}`}
                                >
                                  <div className={styles.capturedUiCardHeader}>
                                    <div>
                                      <h4 className={styles.detailTitle}>{componentSet.name}</h4>
                                      <p className={styles.detailCopy}>Component set</p>
                                    </div>
                                    <span className={`${styles.statusChip} ${styles.statusRunning}`}>
                                      {getDesignSystemPublicationStatusLabel(
                                        componentSet.publicationStatus
                                      )}
                                    </span>
                                  </div>
                                  <div className={styles.capturedUiMeta}>
                                    <span>Variant axes: {componentSet.variantAxes.length}</span>
                                    <span>Components: {componentSet.componentIds.length}</span>
                                    <span>
                                      Key: {componentSet.componentSetKey ? "Available" : "Missing"}
                                    </span>
                                  </div>
                                  <p className={styles.capturedUiPreview}>
                                    {componentSet.variantAxes.length > 0
                                      ? componentSet.variantAxes
                                          .map((axis) => `${axis.name}: ${axis.options.join(", ")}`)
                                          .join(" | ")
                                      : "No variant axes detected."}
                                  </p>
                                </button>
                              ))}
                            </div>

                            <aside
                              className={styles.capturedUiDetailsPanel}
                              aria-label="Selected design system details"
                            >
                              {selectedDesignSystemComponent ? (
                                <>
                                  <div className={styles.detailHeader}>
                                    <h4 className={styles.detailTitle}>Component inspector</h4>
                                    <span className={styles.tag}>
                                      {getDesignSystemPublicationStatusLabel(
                                        selectedDesignSystemComponent.publicationStatus
                                      )}
                                    </span>
                                  </div>
                                  <div className={styles.capturedUiDefinitionGrid}>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Discovery ID</span>
                                      <p className={styles.definitionValue}>{selectedDesignSystemComponent.id}</p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Figma node ID</span>
                                      <p className={styles.definitionValue}>{selectedDesignSystemComponent.nodeId}</p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Component key</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponent.componentKey ?? "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Name</span>
                                      <p className={styles.definitionValue}>{selectedDesignSystemComponent.name}</p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Description</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponent.description ?? "Not provided"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Page</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponent.pageName ?? "Unknown"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Component set</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponent.componentSetName ?? "Standalone component"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Variant properties</span>
                                      <p className={styles.definitionValue}>
                                        {Object.keys(selectedDesignSystemComponent.variantProperties).length > 0
                                          ? Object.entries(selectedDesignSystemComponent.variantProperties)
                                              .map(([key, value]) => `${key}: ${value}`)
                                              .join(", ")
                                          : "No variant properties"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Property definitions</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponent.propertyDefinitions.length > 0
                                          ? selectedDesignSystemComponent.propertyDefinitions
                                              .map((property) => `${property.name} (${property.type})`)
                                              .join(", ")
                                          : "No property definitions"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Text slots</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponent.textSlots.length > 0
                                          ? selectedDesignSystemComponent.textSlots
                                              .map((slot) => slot.name)
                                              .join(", ")
                                          : "No text slots"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Nested instances</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponent.nestedInstances.length > 0
                                          ? selectedDesignSystemComponent.nestedInstances
                                              .map((instance) => instance.name)
                                              .join(", ")
                                          : "No nested instances"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Layout metadata</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponent.layout
                                          ? `${selectedDesignSystemComponent.layout.mode ?? "Unknown"} · spacing ${selectedDesignSystemComponent.layout.itemSpacing ?? 0}`
                                          : "No layout metadata"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Variable references</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponent.variableReferences.length > 0
                                          ? selectedDesignSystemComponent.variableReferences.join(", ")
                                          : "No variable references"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Style references</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponent.styleReferences.length > 0
                                          ? selectedDesignSystemComponent.styleReferences.join(", ")
                                          : "No style references"}
                                      </p>
                                    </div>
                                  </div>
                                </>
                              ) : selectedDesignSystemComponentSet ? (
                                <>
                                  <div className={styles.detailHeader}>
                                    <h4 className={styles.detailTitle}>Component set inspector</h4>
                                    <span className={styles.tag}>
                                      {getDesignSystemPublicationStatusLabel(
                                        selectedDesignSystemComponentSet.publicationStatus
                                      )}
                                    </span>
                                  </div>
                                  <div className={styles.capturedUiDefinitionGrid}>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Discovery ID</span>
                                      <p className={styles.definitionValue}>{selectedDesignSystemComponentSet.id}</p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Figma node ID</span>
                                      <p className={styles.definitionValue}>{selectedDesignSystemComponentSet.nodeId}</p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Component-set key</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponentSet.componentSetKey ?? "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Name</span>
                                      <p className={styles.definitionValue}>{selectedDesignSystemComponentSet.name}</p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Variant axes</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponentSet.variantAxes.length > 0
                                          ? selectedDesignSystemComponentSet.variantAxes
                                              .map((axis) => `${axis.name}: ${axis.options.join(", ")}`)
                                              .join(" | ")
                                          : "No variant axes"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Property definitions</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponentSet.propertyDefinitions.length > 0
                                          ? selectedDesignSystemComponentSet.propertyDefinitions
                                              .map((property) => `${property.name} (${property.type})`)
                                              .join(", ")
                                          : "No property definitions"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Component count</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponentSet.componentIds.length}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Default variant</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemComponentSet.defaultVariantId ?? "Not detected"}
                                      </p>
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <div className={styles.emptyState}>
                                  <h4 className={styles.emptyTitle}>No Design System item selected.</h4>
                                  <p className={styles.emptyCopy}>
                                    Choose a component or component set to inspect its safe details.
                                  </p>
                                </div>
                              )}
                            </aside>
                          </div>
                        ) : (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              No Design System items match the current filters.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Adjust the search or filters to reveal more discovered items.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "component-resolution" ? (
                  <>
                    <h3 className={styles.tabTitle}>Component Resolution</h3>
                    <p className={styles.tabText}>
                      Inspect the read-only structure-to-design-system resolution
                      plan, including selected component families, variants,
                      properties, evidence, and unresolved reasons.
                    </p>
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to load the Component Resolution
                          explorer.
                        </p>
                      </div>
                    ) : !snapshot.componentResolutionResults ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Component Resolution details are not available yet.
                        </h4>
                        <p className={styles.emptyCopy}>
                          This response does not include the Phase 4 resolution
                          artifact, so the explorer stays in its backward-compatible
                          empty state.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.capturedUiToolbar}>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Search</span>
                            <input
                              type="search"
                              value={componentResolutionSearchQuery}
                              onChange={(event) =>
                                setComponentResolutionSearchQuery(event.target.value)
                              }
                              placeholder="Search structure, component, variant, or evidence"
                              className={styles.capturedUiInput}
                              aria-label="Search component resolutions"
                            />
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Status</span>
                            <select
                              value={componentResolutionStatus}
                              onChange={(event) =>
                                setComponentResolutionStatus(
                                  event.target.value as ComponentResolutionStatusFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter component resolutions by status"
                            >
                              <option value="all">All statuses</option>
                              <option value="resolved">Resolved</option>
                              <option value="review_required">Review required</option>
                              <option value="unresolved">Unresolved</option>
                              <option value="not_applicable">Not applicable</option>
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Publication</span>
                            <select
                              value={componentResolutionPublication}
                              onChange={(event) =>
                                setComponentResolutionPublication(
                                  event.target.value as ComponentResolutionPublicationFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter component resolutions by publication status"
                            >
                              <option value="all">All publication states</option>
                              <option value="published">Published</option>
                              <option value="local_only">Local only</option>
                              <option value="unknown">Unknown</option>
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Structure kind</span>
                            <select
                              value={componentResolutionStructureKind}
                              onChange={(event) =>
                                setComponentResolutionStructureKind(event.target.value)
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter component resolutions by structure kind"
                            >
                              <option value="all">All structure kinds</option>
                              {componentResolutionStructureKindOptions.map((kind) => (
                                <option key={kind} value={kind}>
                                  {kind}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Component family</span>
                            <select
                              value={componentResolutionComponentFamily}
                              onChange={(event) =>
                                setComponentResolutionComponentFamily(event.target.value)
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter component resolutions by component family"
                            >
                              <option value="all">All component families</option>
                              {componentResolutionComponentFamilyOptions.map((family) => (
                                <option key={family} value={family}>
                                  {family}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className={`${styles.capturedUiField} ${styles.capturedUiToggle}`}>
                            <span className={styles.definitionLabel}>Resolution flags</span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={componentResolutionCrossFileEligibleOnly}
                                onChange={(event) =>
                                  setComponentResolutionCrossFileEligibleOnly(
                                    event.target.checked
                                  )
                                }
                                aria-label="Show only cross-file eligible component resolutions"
                              />
                              Cross-file eligible only
                            </span>
                          </label>
                        </div>

                        <div className={styles.inlineList}>
                          <span className={styles.tag}>
                            Eligible:{" "}
                            {snapshot.componentResolutionSummary?.eligibleStructureNodes ?? 0}
                          </span>
                          <span className={styles.tag}>
                            Resolved: {snapshot.componentResolutionSummary?.resolved ?? 0}
                          </span>
                          <span className={styles.tag}>
                            Review required:{" "}
                            {snapshot.componentResolutionSummary?.reviewRequired ?? 0}
                          </span>
                          <span className={styles.tag}>
                            Unresolved: {snapshot.componentResolutionSummary?.unresolved ?? 0}
                          </span>
                          <span className={styles.tag}>
                            Cross-file eligible:{" "}
                            {snapshot.componentResolutionSummary?.crossFileEligible ?? 0}
                          </span>
                          <span className={styles.tag}>
                            Local only:{" "}
                            {snapshot.componentResolutionSummary?.localOnlyMatches ?? 0}
                          </span>
                          <span className={styles.tag}>
                            Avg confidence:{" "}
                            {getSummaryMetricValue(
                              snapshot.componentResolutionSummary?.averageConfidence,
                              formatPercentage
                            )}
                          </span>
                          <span className={styles.tag}>
                            Variants:{" "}
                            {snapshot.componentResolutionSummary?.variantAssignments ?? 0}
                          </span>
                          <span className={styles.tag}>
                            Text assignments:{" "}
                            {snapshot.componentResolutionSummary?.textAssignments ?? 0}
                          </span>
                          <span className={styles.tag}>
                            Boolean assignments:{" "}
                            {snapshot.componentResolutionSummary?.booleanAssignments ?? 0}
                          </span>
                          <span className={styles.tag}>
                            Composite:{" "}
                            {snapshot.componentResolutionSummary?.compositeResolutions ?? 0}
                          </span>
                          <span className={styles.tag}>
                            Truncated:{" "}
                            {snapshot.componentResolutionSummary?.truncated ? "Yes" : "No"}
                          </span>
                        </div>

                        {filteredComponentResolutionResults.length > 0 ? (
                          <div className={styles.capturedUiExplorerGrid}>
                            <div className={styles.capturedUiList}>
                              {filteredComponentResolutionResults.map((resolution) => (
                                <button
                                  type="button"
                                  key={resolution.id}
                                  className={`${styles.capturedUiCard} ${
                                    selectedComponentResolution?.id === resolution.id
                                      ? styles.capturedUiCardSelected
                                      : ""
                                  }`}
                                  onClick={() =>
                                    setSelectedComponentResolutionId(resolution.id)
                                  }
                                  aria-pressed={
                                    selectedComponentResolution?.id === resolution.id
                                  }
                                  aria-label={`Select component resolution ${resolution.sourceOrder}`}
                                >
                                  <div className={styles.capturedUiCardHeader}>
                                    <div>
                                      <h4 className={styles.detailTitle}>
                                        {resolution.structureName}
                                      </h4>
                                      <p className={styles.detailCopy}>
                                        {resolution.structureKind} to{" "}
                                        <strong>
                                          {resolution.selectedComponentName ?? "No component"}
                                        </strong>
                                      </p>
                                    </div>
                                    <span
                                      className={`${styles.statusChip} ${
                                        resolution.status === "RESOLVED"
                                          ? styles.statusCompleted
                                          : resolution.status === "REVIEW_REQUIRED"
                                            ? styles.statusWarning
                                            : resolution.status === "UNRESOLVED"
                                              ? styles.statusFailed
                                              : styles.statusPending
                                      }`}
                                    >
                                      {resolution.status.replaceAll("_", " ")}
                                    </span>
                                  </div>

                                  <div className={styles.capturedUiMeta}>
                                    <span>
                                      Component set:{" "}
                                      {resolution.selectedComponentSetName ?? "None"}
                                    </span>
                                    <span>
                                      Publication:{" "}
                                      {resolution.publicationStatus ?? "Unknown"}
                                    </span>
                                    <span>
                                      Cross-file eligible:{" "}
                                      {resolution.crossFileEligible ? "Yes" : "No"}
                                    </span>
                                    <span>
                                      Confidence:{" "}
                                      {getSummaryMetricValue(
                                        resolution.confidence,
                                        formatPercentage
                                      )}
                                    </span>
                                  </div>

                                  <p className={styles.capturedUiPreview}>
                                    {resolution.evidenceSummary[0] ??
                                      resolution.unresolvedSuggestedAction ??
                                      "No safe evidence summary available."}
                                  </p>
                                </button>
                              ))}
                            </div>

                            <aside
                              className={styles.capturedUiDetailsPanel}
                              aria-label="Selected component resolution details"
                            >
                              {selectedComponentResolution ? (
                                <>
                                  <div className={styles.detailHeader}>
                                    <h4 className={styles.detailTitle}>
                                      Component resolution details
                                    </h4>
                                    <div className={styles.inlineActionRow}>
                                      <span className={styles.tag}>
                                        #{selectedComponentResolution.sourceOrder}
                                      </span>
                                      <span className={styles.tag}>
                                        {selectedComponentResolution.status.replaceAll(
                                          "_",
                                          " "
                                        )}
                                      </span>
                                    </div>
                                  </div>

                                  <div className={styles.capturedUiDefinitionGrid}>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Resolution ID</span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.id}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Structure node ID
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.structureNodeId}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Kind</span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.structureKind}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Name</span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.structureName}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Geometry</span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.geometry.x},{" "}
                                        {selectedComponentResolution.geometry.y} /{" "}
                                        {selectedComponentResolution.geometry.width} ×{" "}
                                        {selectedComponentResolution.geometry.height}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Layout</span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.layoutSummary.length > 0
                                          ? selectedComponentResolution.layoutSummary.join(", ")
                                          : "No layout summary"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Child signature
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.childSignature.length > 0
                                          ? selectedComponentResolution.childSignature.join(", ")
                                          : "No child signature"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Source captured nodes
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.sourceCapturedNodeIds.length > 0
                                          ? selectedComponentResolution.sourceCapturedNodeIds.join(
                                              ", "
                                            )
                                          : "No source references"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Component</span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.selectedComponentName ??
                                          "Not resolved"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Component set
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.selectedComponentSetName ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Publication status
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.publicationStatus ??
                                          "Unknown"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Cross-file eligibility
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.crossFileEligible
                                          ? "Eligible"
                                          : "Not eligible"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Real component key availability
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.componentKeyAvailable
                                          ? "Available"
                                          : "Unavailable"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Real component-set key availability
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.componentSetKeyAvailable
                                          ? "Available"
                                          : "Unavailable"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Confidence</span>
                                      <p className={styles.definitionValue}>
                                        {getSummaryMetricValue(
                                          selectedComponentResolution.confidence,
                                          formatPercentage
                                        )}{" "}
                                        ({selectedComponentResolution.confidenceLabel})
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Selected variant properties
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.selectedVariantSummary.length >
                                        0
                                          ? selectedComponentResolution.selectedVariantSummary.join(
                                              ", "
                                            )
                                          : "No variant properties assigned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Available variant axes
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.availableVariantAxes.length >
                                        0
                                          ? selectedComponentResolution.availableVariantAxes.join(
                                              ", "
                                            )
                                          : "No variant axes discovered"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Component properties
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.componentPropertySummary
                                          .length > 0
                                          ? selectedComponentResolution.componentPropertySummary.join(
                                              ", "
                                            )
                                          : "No component properties assigned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Text assignments
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.textAssignmentSummary.length >
                                        0
                                          ? selectedComponentResolution.textAssignmentSummary.join(
                                              ", "
                                            )
                                          : "No text assignments"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Instance-swap recommendations
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.instanceSwapSummary.length >
                                        0
                                          ? selectedComponentResolution.instanceSwapSummary.join(
                                              ", "
                                            )
                                          : "No instance-swap recommendations"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Evidence</span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.evidenceSummary.length > 0
                                          ? selectedComponentResolution.evidenceSummary.join(
                                              " | "
                                            )
                                          : "No bounded evidence available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Contradictions
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.contradictionSummary
                                          .length > 0
                                          ? selectedComponentResolution.contradictionSummary.join(
                                              ", "
                                            )
                                          : "No contradictions"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Warnings</span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.warningSummary.length > 0
                                          ? selectedComponentResolution.warningSummary.join(", ")
                                          : "No warnings"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Child coverage
                                      </span>
                                      <p className={styles.definitionValue}>
                                        Covered:{" "}
                                        {selectedComponentResolution.coveredStructureNodeIds.length >
                                        0
                                          ? selectedComponentResolution.coveredStructureNodeIds.join(
                                              ", "
                                            )
                                          : "None"}
                                        {" · "}Unrepresented:{" "}
                                        {selectedComponentResolution
                                          .unrepresentedStructureNodeIds.length > 0
                                          ? selectedComponentResolution.unrepresentedStructureNodeIds.join(
                                              ", "
                                            )
                                          : "None"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Alternative candidates
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.alternativeComponents
                                          .length > 0
                                          ? selectedComponentResolution.alternativeComponents.join(
                                              ", "
                                            )
                                          : "No alternatives"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Unresolved reason
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.unresolvedReason ??
                                          "Not applicable"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Suggested next action
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentResolution.unresolvedSuggestedAction ??
                                          "No follow-up required"}
                                      </p>
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <div className={styles.emptyState}>
                                  <h4 className={styles.emptyTitle}>
                                    No component resolution selected.
                                  </h4>
                                  <p className={styles.emptyCopy}>
                                    Choose a resolution record to inspect its safe
                                    details.
                                  </p>
                                </div>
                              )}
                            </aside>
                          </div>
                        ) : (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              No component resolutions match the current filters.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Adjust the search or filters to reveal more resolution
                              records.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "destination-readiness" ? (
                  <>
                    <h3 className={styles.tabTitle}>Destination Readiness</h3>
                    <p className={styles.tabText}>
                      Review destination file access, source-library readiness,
                      and per-resolution cross-file eligibility without creating
                      any Figma nodes.
                    </p>
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to load the Destination Readiness
                          explorer.
                        </p>
                      </div>
                    ) : !destinationReadinessSummary ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Destination Readiness details are not available yet.
                        </h4>
                        <p className={styles.emptyCopy}>
                          This response does not include the Phase 5 readiness
                          artifact, so the explorer stays in its backward-compatible
                          empty state.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.emptyState}>
                          <h4 className={styles.emptyTitle}>
                            {getDestinationReadinessHeadline(
                              destinationReadinessSummary.overallStatus
                            ).title}
                          </h4>
                          <p className={styles.emptyCopy}>
                            {getDestinationReadinessHeadline(
                              destinationReadinessSummary.overallStatus
                            ).copy}
                          </p>
                        </div>

                        <div className={styles.inlineList}>
                          <span className={styles.tag}>
                            Overall:{" "}
                            {formatManifestStatusLabel(
                              destinationReadinessSummary.overallStatus
                            )}
                          </span>
                          <span className={styles.tag}>
                            Read access:{" "}
                            {formatManifestStatusLabel(
                              destinationReadinessSummary.readAccess
                            )}
                          </span>
                          <span className={styles.tag}>
                            Write readiness:{" "}
                            {formatManifestStatusLabel(
                              destinationReadinessSummary.writeReadiness
                            )}
                          </span>
                          <span className={styles.tag}>
                            Same file: {destinationReadinessSummary.sameAsDesignSystem ? "Yes" : "No"}
                          </span>
                          <span className={styles.tag}>
                            Ready: {destinationReadinessSummary.readyComponents}
                          </span>
                          <span className={styles.tag}>
                            Unverified: {destinationReadinessSummary.readyWithUnverifiedLibraryAccess}
                          </span>
                          <span className={styles.tag}>
                            Blocked local only: {destinationReadinessSummary.blockedLocalOnly}
                          </span>
                          <span className={styles.tag}>
                            Missing keys: {destinationReadinessSummary.blockedMissingComponentKey}
                          </span>
                          <span className={styles.tag}>
                            Review required: {destinationReadinessSummary.reviewRequired}
                          </span>
                          <span className={styles.tag}>
                            Unresolved: {destinationReadinessSummary.unresolved}
                          </span>
                        </div>

                        <div className={styles.capturedUiDefinitionGrid}>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Destination file</span>
                            <p className={styles.definitionValue}>
                              {destinationReadinessSummary.destinationFileName ?? "Not configured"}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Normalized URL</span>
                            <p className={styles.definitionValue}>
                              {destinationReadinessSummary.normalizedUrl}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Source library</span>
                            <p className={styles.definitionValue}>
                              {formatManifestStatusLabel(
                                destinationReadinessSummary.sourceLibraryStatus
                              )}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Destination library</span>
                            <p className={styles.definitionValue}>
                              {getDestinationAvailabilityLabel(
                                destinationReadinessSummary.destinationLibraryAvailability
                              )}{" "}
                              {destinationReadinessSummary.destinationLibraryVerified
                                ? "(Verified)"
                                : "(Unverified)"}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Library explanation</span>
                            <p className={styles.definitionValue}>
                              {destinationReadinessSummary.destinationLibraryExplanation}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Cross-file potential</span>
                            <p className={styles.definitionValue}>
                              {destinationReadinessSummary.crossFilePotential ? "Yes" : "No"}
                            </p>
                          </div>
                        </div>

                        <div className={styles.capturedUiToolbar}>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Search</span>
                            <input
                              type="search"
                              value={destinationReadinessSearchQuery}
                              onChange={(event) =>
                                setDestinationReadinessSearchQuery(event.target.value)
                              }
                              placeholder="Search structure, component, set, or status"
                              className={styles.capturedUiInput}
                              aria-label="Search destination readiness results"
                            />
                          </label>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Status</span>
                            <select
                              value={destinationReadinessStatus}
                              onChange={(event) =>
                                setDestinationReadinessStatus(
                                  event.target.value as DestinationReadinessStatusFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter destination readiness by status"
                            >
                              <option value="all">All statuses</option>
                              <option value="ready">Ready</option>
                              <option value="ready_with_unverified_library_access">
                                Ready with unverified library access
                              </option>
                              <option value="review_required">Review required</option>
                              <option value="blocked">Blocked</option>
                              <option value="not_applicable">Not applicable</option>
                            </select>
                          </label>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Publication</span>
                            <select
                              value={destinationReadinessPublication}
                              onChange={(event) =>
                                setDestinationReadinessPublication(
                                  event.target.value as DestinationReadinessPublicationFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter destination readiness by publication status"
                            >
                              <option value="all">All publication states</option>
                              <option value="published">Published</option>
                              <option value="local_only">Local only</option>
                              <option value="unknown">Unknown or unverified</option>
                            </select>
                          </label>
                          <label className={`${styles.capturedUiField} ${styles.capturedUiToggle}`}>
                            <span className={styles.definitionLabel}>Result flags</span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={destinationReadinessBlockingOnly}
                                onChange={(event) =>
                                  setDestinationReadinessBlockingOnly(event.target.checked)
                                }
                                aria-label="Show only blocked destination readiness results"
                              />
                              Blocking only
                            </span>
                          </label>
                        </div>

                        {destinationReadinessSummary.overallStatus === "NOT_CONFIGURED" ? (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              {destinationReadinessSummary.diagnostics[0]?.code ===
                              "DESTINATION_BINDING_LOST"
                                ? "Destination file connection lost."
                                : "Destination file not configured."}
                            </h4>
                            <p className={styles.emptyCopy}>
                              {destinationReadinessSummary.diagnostics[0]?.message ??
                                "Older runs remain compatible, but this run cannot validate cross-file Figma readiness until a separate destination file is supplied."}
                            </p>
                          </div>
                        ) : filteredDestinationReadinessResults.length > 0 ? (
                          <div className={styles.capturedUiExplorerGrid}>
                            <div className={styles.capturedUiList}>
                              {filteredDestinationReadinessResults.map((item) => (
                                <button
                                  type="button"
                                  key={item.resolutionId}
                                  className={`${styles.capturedUiCard} ${
                                    selectedDestinationReadiness?.resolutionId === item.resolutionId
                                      ? styles.capturedUiCardSelected
                                      : ""
                                  }`}
                                  onClick={() =>
                                    setSelectedDestinationReadinessResolutionId(item.resolutionId)
                                  }
                                  aria-pressed={
                                    selectedDestinationReadiness?.resolutionId === item.resolutionId
                                  }
                                >
                                  <div className={styles.capturedUiCardHeader}>
                                    <div>
                                      <h4 className={styles.detailTitle}>{item.structureName}</h4>
                                      <p className={styles.detailCopy}>
                                        {item.componentName ?? "No selected component"}
                                      </p>
                                    </div>
                                    <span
                                      className={`${styles.statusChip} ${
                                        item.destinationStatus.startsWith("BLOCKED")
                                          ? styles.statusFailed
                                          : item.destinationStatus ===
                                              "READY_WITH_UNVERIFIED_LIBRARY_ACCESS" ||
                                            item.destinationStatus === "REVIEW_REQUIRED"
                                            ? styles.statusWarning
                                            : item.destinationStatus === "READY"
                                              ? styles.statusCompleted
                                              : styles.statusPending
                                      }`}
                                    >
                                      {formatManifestStatusLabel(item.destinationStatus)}
                                    </span>
                                  </div>
                                  <div className={styles.capturedUiMeta}>
                                    <span>
                                      Publication:{" "}
                                      {getDesignSystemPublicationStatusLabel(
                                        item.publicationStatus
                                      )}
                                    </span>
                                    <span>
                                      Destination:{" "}
                                      {getDestinationAvailabilityLabel(
                                        item.destinationAvailability
                                      )}
                                    </span>
                                    <span>
                                      Eligibility:{" "}
                                      {getGenerationEligibilityLabel(
                                        item.generationEligibility
                                      )}
                                    </span>
                                  </div>
                                  <p className={styles.capturedUiPreview}>
                                    {item.blockingReasons[0] ??
                                      item.warnings[0] ??
                                      "Ready for connect-and-generate verification."}
                                  </p>
                                </button>
                              ))}
                            </div>

                            <aside
                              className={styles.capturedUiDetailsPanel}
                              aria-label="Selected destination readiness details"
                            >
                              {selectedDestinationReadiness ? (
                                <>
                                  <div className={styles.detailHeader}>
                                    <h4 className={styles.detailTitle}>
                                      Destination readiness details
                                    </h4>
                                    <span className={styles.tag}>
                                      {formatManifestStatusLabel(
                                        selectedDestinationReadiness.destinationStatus
                                      )}
                                    </span>
                                  </div>
                                  <div className={styles.capturedUiDefinitionGrid}>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Resolution ID</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDestinationReadiness.resolutionId}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Structure</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDestinationReadiness.structureName}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Component</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDestinationReadiness.componentName ?? "Not selected"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Component set</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDestinationReadiness.componentSetName ?? "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Publication</span>
                                      <p className={styles.definitionValue}>
                                        {getDesignSystemPublicationStatusLabel(
                                          selectedDestinationReadiness.publicationStatus
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Destination availability
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {getDestinationAvailabilityLabel(
                                          selectedDestinationReadiness.destinationAvailability
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Generation eligibility
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {getGenerationEligibilityLabel(
                                          selectedDestinationReadiness.generationEligibility
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Phase 4 cross-file eligible
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDestinationReadiness.phase4CrossFileEligible
                                          ? "Yes"
                                          : "No"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Component key</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDestinationReadiness.componentKey ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Component set key
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDestinationReadiness.componentSetKey ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Blocking reasons</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDestinationReadiness.blockingReasons.length > 0
                                          ? selectedDestinationReadiness.blockingReasons.join(", ")
                                          : "None"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Warnings</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDestinationReadiness.warnings.length > 0
                                          ? selectedDestinationReadiness.warnings.join(", ")
                                          : "None"}
                                      </p>
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <div className={styles.emptyState}>
                                  <h4 className={styles.emptyTitle}>
                                    No destination readiness item selected.
                                  </h4>
                                  <p className={styles.emptyCopy}>
                                    Choose a readiness row to inspect its safe details.
                                  </p>
                                </div>
                              )}
                            </aside>
                          </div>
                        ) : (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              No destination readiness rows match the current filters.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Adjust the search or filters to reveal more eligibility rows.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "reconstruction-manifest" ? (
                  <>
                    <h3 className={styles.tabTitle}>Reconstruction Manifest</h3>
                    <p className={styles.tabText}>
                      Inspect the deterministic, read-only generation plan built from
                      Page Structure, Component Resolution, and Destination Readiness.
                    </p>
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to load the Reconstruction Manifest explorer.
                        </p>
                      </div>
                    ) : !reconstructionManifestSummary ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Reconstruction Manifest details are not available yet.
                        </h4>
                        <p className={styles.emptyCopy}>
                          This response does not include the Phase 6 manifest artifact,
                          so the explorer stays in its backward-compatible empty state.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.inlineList}>
                          <span className={styles.tag}>
                            Status: {formatManifestStatusLabel(reconstructionManifestSummary.status)}
                          </span>
                          <span className={styles.tag}>
                            Destination:{" "}
                            {formatManifestStatusLabel(
                              reconstructionManifestSummary.destinationReadiness
                            )}
                          </span>
                          <span className={styles.tag}>
                            Nodes: {reconstructionManifestSummary.totalManifestNodes}
                          </span>
                          <span className={styles.tag}>
                            Operations: {reconstructionManifestSummary.totalOperations}
                          </span>
                          <span className={styles.tag}>
                            Linked instances:{" "}
                            {reconstructionManifestSummary.linkedComponentInstances}
                          </span>
                          <span className={styles.tag}>
                            Placeholders:{" "}
                            {reconstructionManifestSummary.unresolvedPlaceholders}
                          </span>
                          <span className={styles.tag}>
                            Blocking: {reconstructionManifestSummary.blockingNodes}
                          </span>
                        </div>

                        <div className={styles.capturedUiDefinitionGrid}>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Planner version</span>
                            <p className={styles.definitionValue}>
                              {reconstructionManifestSummary.plannerVersion}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Generation allowed</span>
                            <p className={styles.definitionValue}>
                              {reconstructionManifestSummary.generationAllowed ? "Yes" : "No"}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Proposed page</span>
                            <p className={styles.definitionValue}>
                              {reconstructionManifestSummary.proposedPageName}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Proposed section</span>
                            <p className={styles.definitionValue}>
                              {reconstructionManifestSummary.proposedSectionName}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Proposed root frame</span>
                            <p className={styles.definitionValue}>
                              {reconstructionManifestSummary.proposedRootFrameName}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Warnings</span>
                            <p className={styles.definitionValue}>
                              {reconstructionManifestSummary.warnings.length > 0
                                ? reconstructionManifestSummary.warnings
                                    .map((warning) => warning.message)
                                    .join(" | ")
                                : "No manifest warnings"}
                            </p>
                          </div>
                        </div>

                        <div className={styles.capturedUiToolbar}>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Search</span>
                            <input
                              type="search"
                              value={reconstructionManifestSearchQuery}
                              onChange={(event) =>
                                setReconstructionManifestSearchQuery(event.target.value)
                              }
                              placeholder="Search node, kind, strategy, component, or warning"
                              className={styles.capturedUiInput}
                              aria-label="Search reconstruction manifest nodes"
                            />
                          </label>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Manifest status</span>
                            <select
                              value={reconstructionManifestStatus}
                              onChange={(event) =>
                                setReconstructionManifestStatus(
                                  event.target.value as ReconstructionManifestStatusFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter reconstruction manifest by status"
                            >
                              <option value="all">All statuses</option>
                              <option value="ready">Ready</option>
                              <option value="ready_with_warnings">Ready with warnings</option>
                              <option value="review_required">Review required</option>
                              <option value="blocked">Blocked</option>
                              <option value="not_configured">Not configured</option>
                            </select>
                          </label>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Creation strategy</span>
                            <select
                              value={reconstructionManifestStrategy}
                              onChange={(event) =>
                                setReconstructionManifestStrategy(
                                  event.target.value as ReconstructionManifestStrategyFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter reconstruction manifest by creation strategy"
                            >
                              <option value="all">All strategies</option>
                              <option value="create_linked_component_instance">
                                Linked component instance
                              </option>
                              <option value="create_primitive">Primitive</option>
                              <option value="create_text_node">Text node</option>
                              <option value="create_image_node">Image node</option>
                              <option value="create_placeholder">Placeholder</option>
                              <option value="skip_covered_by_parent">Covered by parent</option>
                              <option value="blocked">Blocked</option>
                            </select>
                          </label>
                          <label className={`${styles.capturedUiField} ${styles.capturedUiToggle}`}>
                            <span className={styles.definitionLabel}>Result flags</span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={reconstructionManifestBlockingOnly}
                                onChange={(event) =>
                                  setReconstructionManifestBlockingOnly(event.target.checked)
                                }
                                aria-label="Show only blocking reconstruction manifest nodes"
                              />
                              Blocking only
                            </span>
                          </label>
                        </div>

                        {reconstructionManifestSummary.status === "NOT_CONFIGURED" ? (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              Reconstruction Manifest not configured.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Older runs remain compatible, but this run does not yet include
                              a destination-backed manifest plan.
                            </p>
                          </div>
                        ) : filteredReconstructionManifestNodes.length > 0 ? (
                          <div className={styles.capturedUiExplorerGrid}>
                            <div className={styles.capturedUiList}>
                              {filteredReconstructionManifestNodes.map((node) => (
                                <button
                                  type="button"
                                  key={node.id}
                                  className={`${styles.capturedUiCard} ${
                                    selectedReconstructionManifestNode?.id === node.id
                                      ? styles.capturedUiCardSelected
                                      : ""
                                  }`}
                                  onClick={() => setSelectedReconstructionManifestNodeId(node.id)}
                                  aria-pressed={selectedReconstructionManifestNode?.id === node.id}
                                >
                                  <div className={styles.capturedUiCardHeader}>
                                    <div>
                                      <h4 className={styles.detailTitle}>
                                        {node.name}
                                      </h4>
                                      <p className={styles.detailCopy}>
                                        {formatManifestStatusLabel(node.kind)} ·{" "}
                                        {node.componentName ?? "No linked component"}
                                      </p>
                                    </div>
                                    <span
                                      className={`${styles.statusChip} ${
                                        node.blocking
                                          ? styles.statusFailed
                                          : node.creationStrategy ===
                                                "CREATE_LINKED_COMPONENT_INSTANCE"
                                            ? styles.statusCompleted
                                            : node.creationStrategy === "CREATE_PLACEHOLDER"
                                              ? styles.statusWarning
                                              : styles.statusPending
                                      }`}
                                    >
                                      {formatManifestStatusLabel(node.creationStrategy)}
                                    </span>
                                  </div>
                                  <div className={styles.capturedUiMeta}>
                                    <span>Children: {node.childCount}</span>
                                    <span>Warnings: {node.warningCount}</span>
                                    <span>
                                      Size: {node.geometry.width}×{node.geometry.height}
                                    </span>
                                  </div>
                                  <p className={styles.capturedUiPreview}>
                                    {node.fallbackDecision
                                      ? `Fallback: ${formatManifestStatusLabel(node.fallbackDecision)}`
                                      : "Deterministic node planning available."}
                                  </p>
                                </button>
                              ))}
                            </div>

                            <aside
                              className={styles.capturedUiDetailsPanel}
                              aria-label="Selected reconstruction manifest node details"
                            >
                              {selectedReconstructionManifestNode ? (
                                <>
                                  <div className={styles.detailHeader}>
                                    <h4 className={styles.detailTitle}>
                                      Reconstruction manifest node details
                                    </h4>
                                    <span className={styles.tag}>
                                      #{selectedReconstructionManifestNode.sourceOrder}
                                    </span>
                                  </div>
                                  <div className={styles.capturedUiDefinitionGrid}>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Node ID</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.id}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Parent ID</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.parentId ?? "Root"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Kind</span>
                                      <p className={styles.definitionValue}>
                                        {formatManifestStatusLabel(
                                          selectedReconstructionManifestNode.kind
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Creation strategy</span>
                                      <p className={styles.definitionValue}>
                                        {formatManifestStatusLabel(
                                          selectedReconstructionManifestNode.creationStrategy
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Component</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.componentName ??
                                          "Not linked"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Component key</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.componentKey ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Structure IDs</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.sourceStructureNodeIds.join(
                                          ", "
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Resolution IDs</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.sourceResolutionIds
                                          .length > 0
                                          ? selectedReconstructionManifestNode.sourceResolutionIds.join(
                                              ", "
                                            )
                                          : "None"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Bounding size</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.geometry.width} ×{" "}
                                        {selectedReconstructionManifestNode.geometry.height}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Fallback decision</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.fallbackDecision
                                          ? formatManifestStatusLabel(
                                              selectedReconstructionManifestNode.fallbackDecision
                                            )
                                          : "Not required"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Blocking</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.blocking ? "Yes" : "No"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Child count</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.childCount}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Warning count</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReconstructionManifestNode.warningCount}
                                      </p>
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <div className={styles.emptyState}>
                                  <h4 className={styles.emptyTitle}>
                                    No manifest node selected.
                                  </h4>
                                  <p className={styles.emptyCopy}>
                                    Choose a manifest node to inspect its safe planning details.
                                  </p>
                                </div>
                              )}
                            </aside>
                          </div>
                        ) : (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              No manifest nodes match the current filters.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Adjust the search or filters to reveal more planned nodes.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "generated-design" ? (
                  <>
                    <h3 className={styles.tabTitle}>Generated Design</h3>
                    <p className={styles.tabText}>
                      Review the safe Phase 7 generation result, verification state,
                      and bounded operation diagnostics for the destination Figma file.
                    </p>
                    {generationJob ? (
                      <>
                        <div className={styles.inlineList}>
                          {generationStorageLocalOnly ? (
                            <span className={styles.tag}>Storage: Local memory only</span>
                          ) : null}
                          <span className={styles.tag}>
                            Connection: {generationJob.connectedToPlugin ? "Connected to Figma" : "Connect Figma"}
                          </span>
                          <span className={styles.tag}>
                            Job status: {generationJob.status.replaceAll("_", " ")}
                          </span>
                          <span className={styles.tag}>
                            Pairing expires: {generationJob.pairingExpiresAt}
                          </span>
                        </div>

                        <div className={styles.capturedUiDefinitionGrid}>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Pairing code</span>
                            <p className={styles.definitionValue}>
                              {generationJob.pairingCode ?? "Already claimed"}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Destination file</span>
                            <p className={styles.definitionValue}>
                              {generationJob.destinationFileName ?? "Configured destination"}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Instructions</span>
                            <p className={styles.definitionValue}>
                              Open the destination file, run the Wyndrom Bridge plugin,
                              then enter the pairing code to claim this job.
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Open destination</span>
                            <p className={styles.definitionValue}>
                              {generationJob.destinationFileUrl ? (
                                <a
                                  className={styles.editLink}
                                  href={generationJob.destinationFileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Open Destination File
                                </a>
                              ) : (
                                "Not available"
                              )}
                            </p>
                          </div>
                        </div>

                        {generationJob.progress ? (
                          <div className={styles.detailList}>
                            <article className={styles.detailItem}>
                              <div className={styles.detailHeader}>
                                <h4 className={styles.detailTitle}>Live progress</h4>
                                <span className={styles.detailMeta}>
                                  {generationJob.progress.stage.replaceAll("_", " ")}
                                </span>
                              </div>
                              <p className={styles.detailCopy}>
                                {generationJob.progress.message}
                              </p>
                              <div className={styles.inlineList}>
                                <span className={styles.tag}>
                                  Operations: {generationJob.progress.completedOperations}/
                                  {generationJob.progress.totalOperations}
                                </span>
                                <span className={styles.tag}>
                                  Created nodes: {generationJob.progress.createdNodes}
                                </span>
                                <span className={styles.tag}>
                                  Warnings: {generationJob.progress.warningCount}
                                </span>
                                <span className={styles.tag}>
                                  Errors: {generationJob.progress.errorCount}
                                </span>
                              </div>
                            </article>
                          </div>
                        ) : null}
                      </>
                    ) : null}
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis first, then use Generate design in Figma.
                        </p>
                      </div>
                    ) : generationStorageBlocked ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Figma generation storage is not configured for this deployment.
                        </h4>
                        <p className={styles.emptyCopy}>
                          Configure durable storage before starting real Figma generation so
                          pairing, progress, and completion results can survive refreshes and
                          serverless requests.
                        </p>
                        <p className={styles.emptyCopy}>
                          <a
                            className={styles.editLink}
                            href="/setup/figma-generation-storage"
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open setup instructions
                          </a>
                        </p>
                      </div>
                    ) : !generatedDesignSummary ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          {generationJob
                            ? "Waiting for the Wyndrom Bridge plugin."
                            : "Generated Design details are not available yet."}
                        </h4>
                        <p className={styles.emptyCopy}>
                          {generationJob
                            ? "Use the pairing code above inside the destination Figma file, then confirm generation in the plugin."
                            : "Use Generate design in Figma to create the Phase 7 artifact, or keep older runs in their backward-compatible empty state."}
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.inlineList}>
                          <span className={styles.tag}>
                            Status: {formatManifestStatusLabel(generatedDesignSummary.status)}
                          </span>
                          <span className={styles.tag}>
                            Dry run: {generationDryRun || generatedDesignSummary.dryRun ? "Yes" : "No"}
                          </span>
                          <span className={styles.tag}>
                            Operations: {generatedDesignSummary.completedOperations}/
                            {generatedDesignSummary.totalOperations}
                          </span>
                          <span className={styles.tag}>
                            Created nodes: {generatedDesignSummary.createdNodeCount}
                          </span>
                          <span className={styles.tag}>
                            Linked instances: {generatedDesignSummary.linkedInstanceCount}
                          </span>
                        </div>

                        <div className={styles.capturedUiDefinitionGrid}>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Generator version</span>
                            <p className={styles.definitionValue}>
                              {generatedDesignSummary.generatorVersion}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Generated at</span>
                            <p className={styles.definitionValue}>
                              {generatedDesignSummary.generatedAt}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Generated page</span>
                            <p className={styles.definitionValue}>
                              {generatedDesignSummary.generatedPageName ?? "Not recorded"}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Generated section</span>
                            <p className={styles.definitionValue}>
                              {generatedDesignSummary.generatedSectionName ?? "Not recorded"}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Root frame</span>
                            <p className={styles.definitionValue}>
                              {generatedDesignSummary.generatedRootFrameName ?? "Not recorded"}
                            </p>
                          </div>
                          <div className={styles.definitionItem}>
                            <span className={styles.definitionLabel}>Result link</span>
                            <p className={styles.definitionValue}>
                              {generatedDesignSummary.resultUrl ? (
                                <a
                                  className={styles.editLink}
                                  href={generatedDesignSummary.resultUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Open generated result
                                </a>
                              ) : (
                                "Not available"
                              )}
                            </p>
                          </div>
                        </div>

                        {generatedDesignSummary.diagnostics.length > 0 ? (
                          <div className={styles.detailList}>
                            {generatedDesignSummary.diagnostics.map((diagnostic) => (
                              <article key={diagnostic.code} className={styles.detailItem}>
                                <div className={styles.detailHeader}>
                                  <h4 className={styles.detailTitle}>{diagnostic.code}</h4>
                                  <span className={styles.tag}>
                                    {diagnostic.severity} · {diagnostic.stage}
                                  </span>
                                </div>
                                <p className={styles.detailCopy}>{diagnostic.message}</p>
                              </article>
                            ))}
                          </div>
                        ) : null}

                        {generatedDesignOperations.length > 0 ? (
                          <div className={styles.capturedUiList}>
                            {generatedDesignOperations.map((operation) => (
                              <article key={operation.id} className={styles.capturedUiCard}>
                                <div className={styles.capturedUiCardHeader}>
                                  <div>
                                    <h4 className={styles.detailTitle}>
                                      {formatManifestStatusLabel(operation.operationKind)}
                                    </h4>
                                    <p className={styles.detailCopy}>
                                      {operation.manifestNodeId ?? "No manifest node reference"}
                                    </p>
                                  </div>
                                  <span className={styles.tag}>
                                    {formatManifestStatusLabel(operation.status)}
                                  </span>
                                </div>
                                <div className={styles.capturedUiMeta}>
                                  <span>Order: {operation.sourceOrder}</span>
                                  <span>
                                    Created node: {operation.createdNodeId ?? "Not created"}
                                  </span>
                                  <span>
                                    Linked key verified:{" "}
                                    {typeof operation.linkedComponentKeyVerified === "boolean"
                                      ? operation.linkedComponentKeyVerified
                                        ? "Yes"
                                        : "No"
                                      : "N/A"}
                                  </span>
                                </div>
                                <p className={styles.capturedUiPreview}>
                                  {operation.diagnostics[0] ??
                                    operation.warnings[0] ??
                                    "Operation completed without additional diagnostics."}
                                </p>
                              </article>
                            ))}
                          </div>
                        ) : (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              No generation operation results were recorded.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Run Generate design in Figma to populate the Phase 7 operation log.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "classification" ? (
                  <>
                    <h3 className={styles.tabTitle}>Classification</h3>
                    <p className={styles.tabText}>
                      Explore the safely structured per-element classification results
                      linked to the captured UI evidence.
                    </p>
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to load the classification explorer.
                        </p>
                      </div>
                    ) : !snapshot.classifiedUiElements ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Detailed classification records are not available yet.
                        </h4>
                        <p className={styles.emptyCopy}>
                          This response only includes the summary count, so the
                          explorer stays in its backward-compatible empty state.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.capturedUiToolbar}>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Search</span>
                            <input
                              type="search"
                              value={classificationSearchQuery}
                              onChange={(event) =>
                                setClassificationSearchQuery(event.target.value)
                              }
                              placeholder="Search type, reasoning, evidence, or linked text"
                              className={styles.capturedUiInput}
                              aria-label="Search classification results"
                            />
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Primary type</span>
                            <select
                              value={classificationPrimaryType}
                              onChange={(event) =>
                                setClassificationPrimaryType(event.target.value)
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter classification by primary type"
                            >
                              <option value="">All primary types</option>
                              {classificationPrimaryTypeOptions.map((type) => (
                                <option key={type} value={type}>
                                  {type}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Confidence</span>
                            <select
                              value={classificationConfidence}
                              onChange={(event) =>
                                setClassificationConfidence(
                                  event.target.value as ClassificationConfidenceFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter classification by confidence"
                            >
                              <option value="all">All confidence levels</option>
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                              <option value="unknown">Unknown</option>
                            </select>
                          </label>

                          <label className={`${styles.capturedUiField} ${styles.capturedUiToggle}`}>
                            <span className={styles.definitionLabel}>Review state</span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={classificationReviewRequiredOnly}
                                onChange={(event) =>
                                  setClassificationReviewRequiredOnly(
                                    event.target.checked
                                  )
                                }
                                aria-label="Show only review-required classifications"
                              />
                              Review required only
                            </span>
                          </label>
                        </div>

                        <div className={styles.inlineList}>
                          <span className={styles.tag}>
                            Total classifications: {classifiedUiElements.length}
                          </span>
                          <span className={styles.tag}>
                            Filtered: {filteredClassifiedUiElements.length}
                          </span>
                        </div>

                        {filteredClassifiedUiElements.length > 0 ? (
                          <div className={styles.capturedUiExplorerGrid}>
                            <div className={styles.capturedUiList}>
                              {filteredClassifiedUiElements.map((classification) => {
                                const linkedCapturedElement = getCapturedUiElementById(
                                  capturedUiElements,
                                  classification.capturedElementId
                                );

                                return (
                                  <button
                                    type="button"
                                    key={classification.id}
                                    className={`${styles.capturedUiCard} ${
                                      selectedClassification?.id === classification.id
                                        ? styles.capturedUiCardSelected
                                        : ""
                                    }`}
                                    onClick={() =>
                                      setSelectedClassificationId(classification.id)
                                    }
                                    aria-pressed={
                                      selectedClassification?.id === classification.id
                                    }
                                    aria-label={`Select classification ${classification.sourceOrder}`}
                                  >
                                    <div className={styles.capturedUiCardHeader}>
                                      <div>
                                        <h4 className={styles.detailTitle}>
                                          {classification.primaryType}
                                        </h4>
                                        <p className={styles.detailCopy}>
                                          {linkedCapturedElement?.textPreview ??
                                            "No linked safe text preview available."}
                                        </p>
                                      </div>
                                      <span
                                        className={`${styles.statusChip} ${
                                          classification.reviewRequired
                                            ? styles.statusPartiallyCompleted
                                            : styles.statusCompleted
                                        }`}
                                      >
                                        {classification.reviewRequired
                                          ? "Review Required"
                                          : "Ready"}
                                      </span>
                                    </div>

                                    <div className={styles.capturedUiMeta}>
                                      <span>
                                        Role:{" "}
                                        {classification.semanticRole ?? "Not provided"}
                                      </span>
                                      <span>
                                        Confidence:{" "}
                                        {formatConfidenceLabel(
                                          classification.confidenceLabel,
                                          classification.confidence
                                        )}
                                      </span>
                                      <span>
                                        Source order: {classification.sourceOrder}
                                      </span>
                                    </div>

                                    <p className={styles.capturedUiPreview}>
                                      {classification.reasoningSummary ??
                                        "No safe reasoning summary available."}
                                    </p>

                                    {classification.alternativeTypes.length > 0 ? (
                                      <div className={styles.inlineList}>
                                        {classification.alternativeTypes.map((type) => (
                                          <span className={styles.tag} key={type}>
                                            Alt: {type}
                                          </span>
                                        ))}
                                      </div>
                                    ) : null}
                                  </button>
                                );
                              })}
                            </div>

                            <aside
                              className={styles.capturedUiDetailsPanel}
                              aria-label="Selected classification details"
                            >
                              {selectedClassification ? (
                                <>
                                  <div className={styles.detailHeader}>
                                    <h4 className={styles.detailTitle}>
                                      Classification details
                                    </h4>
                                    <div className={styles.inlineActionRow}>
                                      <span className={styles.tag}>
                                        #{selectedClassification.sourceOrder}
                                      </span>
                                      {selectedClassificationCapturedElement ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={
                                            handleViewCapturedElementFromClassification
                                          }
                                        >
                                          View captured element
                                        </button>
                                      ) : null}
                                      {selectedClassificationComponentMatch ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={
                                            handleViewComponentMatchFromClassification
                                          }
                                        >
                                          View component match
                                        </button>
                                      ) : null}
                                      {selectedClassificationGap ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={
                                            handleViewDesignSystemGapFromClassification
                                          }
                                        >
                                          View Design System gap
                                        </button>
                                      ) : null}
                                    </div>
                                  </div>

                                  <div className={styles.capturedUiDefinitionGrid}>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Classification ID
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassification.id}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked captured element ID
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassification.capturedElementId}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Captured element text preview
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassificationCapturedElement?.textPreview ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Primary type
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassification.primaryType}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Semantic role
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassification.semanticRole ??
                                          "Not provided"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Confidence
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {formatConfidenceLabel(
                                          selectedClassification.confidenceLabel,
                                          selectedClassification.confidence
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Confidence label
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassification.confidenceLabel}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Classification status
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassification.classificationStatus}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Review required
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {formatCapturedUiFlagLabel(
                                          selectedClassification.reviewRequired
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Safe reasoning summary
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassification.reasoningSummary ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Safe evidence list
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassification.evidence.length > 0
                                          ? selectedClassification.evidence.join(", ")
                                          : "No safe evidence returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Alternative candidate types
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassification.alternativeTypes.length > 0
                                          ? selectedClassification.alternativeTypes.join(
                                              ", "
                                            )
                                          : "No alternatives returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Source order
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedClassification.sourceOrder}
                                      </p>
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <div className={styles.emptyState}>
                                  <h4 className={styles.emptyTitle}>
                                    No classification selected.
                                  </h4>
                                  <p className={styles.emptyCopy}>
                                    Choose a classification to inspect its safe
                                    details.
                                  </p>
                                </div>
                              )}
                            </aside>
                          </div>
                        ) : (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              No classifications match the current filters.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Adjust the search or filters to reveal more
                              classification results.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "component-matches" ? (
                  <>
                    <h3 className={styles.tabTitle}>Component Matches</h3>
                    <p className={styles.tabText}>
                      Explore the safe production-to-Figma matching results linked to
                      captured UI evidence and classifications.
                    </p>
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to load the component matches explorer.
                        </p>
                      </div>
                    ) : !snapshot.componentMatchResults ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Detailed component matches are not available yet.
                        </h4>
                        <p className={styles.emptyCopy}>
                          This response only includes the summary metrics, so the
                          explorer stays in its backward-compatible empty state.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.capturedUiToolbar}>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Search</span>
                            <input
                              type="search"
                              value={componentMatchSearchQuery}
                              onChange={(event) =>
                                setComponentMatchSearchQuery(event.target.value)
                              }
                              placeholder="Search element, classification, component, or action"
                              className={styles.capturedUiInput}
                              aria-label="Search component matches"
                            />
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Match type</span>
                            <select
                              value={componentMatchType}
                              onChange={(event) =>
                                setComponentMatchType(
                                  event.target.value as ComponentMatchTypeFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter component matches by match type"
                            >
                              <option value="all">All match types</option>
                              {componentMatchTypeOptions.map((type) => (
                                <option key={type} value={type.toLowerCase()}>
                                  {formatMatchTypeLabel(type)}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Confidence</span>
                            <select
                              value={componentMatchConfidence}
                              onChange={(event) =>
                                setComponentMatchConfidence(
                                  event.target.value as ClassificationConfidenceFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter component matches by confidence"
                            >
                              <option value="all">All confidence levels</option>
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                              <option value="unknown">Unknown</option>
                            </select>
                          </label>

                          <label className={`${styles.capturedUiField} ${styles.capturedUiToggle}`}>
                            <span className={styles.definitionLabel}>Match flags</span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={componentMatchReviewRequiredOnly}
                                onChange={(event) =>
                                  setComponentMatchReviewRequiredOnly(
                                    event.target.checked
                                  )
                                }
                                aria-label="Show only review-required component matches"
                              />
                              Review required only
                            </span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={componentMatchHasSuggestionOnly}
                                onChange={(event) =>
                                  setComponentMatchHasSuggestionOnly(
                                    event.target.checked
                                  )
                                }
                                aria-label="Show only component matches with suggestions"
                              />
                              Has suggestion only
                            </span>
                          </label>
                        </div>

                        <div className={styles.inlineList}>
                          <span className={styles.tag}>
                            Total matches: {componentMatchResults.length}
                          </span>
                          <span className={styles.tag}>
                            Filtered: {filteredComponentMatchResults.length}
                          </span>
                          <span className={styles.tag}>
                            Exact: Reuse existing component
                          </span>
                          <span className={styles.tag}>
                            Structural: Reuse with close structure
                          </span>
                          <span className={styles.tag}>
                            Partial: Compose or adapt
                          </span>
                          <span className={styles.tag}>
                            Near: Human review needed
                          </span>
                          <span className={styles.tag}>
                            No match: Gap or new candidate needed
                          </span>
                        </div>

                        {filteredComponentMatchResults.length > 0 ? (
                          <div className={styles.capturedUiExplorerGrid}>
                            <div className={styles.capturedUiList}>
                              {filteredComponentMatchResults.map((matchResult) => {
                                const linkedCapturedElement = getCapturedUiElementById(
                                  capturedUiElements,
                                  matchResult.capturedElementId
                                );

                                return (
                                  <button
                                    type="button"
                                    key={matchResult.id}
                                    className={`${styles.capturedUiCard} ${
                                      selectedComponentMatch?.id === matchResult.id
                                        ? styles.capturedUiCardSelected
                                        : ""
                                    }`}
                                    onClick={() =>
                                      setSelectedComponentMatchId(matchResult.id)
                                    }
                                    aria-pressed={
                                      selectedComponentMatch?.id === matchResult.id
                                    }
                                    aria-label={`Select component match ${matchResult.sourceOrder}`}
                                  >
                                    <div className={styles.capturedUiCardHeader}>
                                      <div>
                                        <h4 className={styles.detailTitle}>
                                          {linkedCapturedElement?.textPreview ??
                                            formatCapturedUiElementTypeLabel(
                                              matchResult.productionElementType
                                            )}
                                        </h4>
                                        <p className={styles.detailCopy}>
                                          Classified as{" "}
                                          <strong>{matchResult.classifiedType}</strong>
                                        </p>
                                      </div>
                                      <span
                                        className={`${styles.statusChip} ${
                                          matchResult.matchType === "EXACT"
                                            ? styles.statusCompleted
                                            : matchResult.matchType === "STRUCTURAL"
                                              ? styles.statusRunning
                                              : matchResult.matchType === "PARTIAL"
                                                ? styles.statusPartiallyCompleted
                                                : matchResult.matchType === "NEAR"
                                                  ? styles.statusWarning
                                                  : styles.statusFailed
                                        }`}
                                      >
                                        {formatMatchTypeLabel(matchResult.matchType)}
                                      </span>
                                    </div>

                                    <div className={styles.capturedUiMeta}>
                                      <span>
                                        Suggested component:{" "}
                                        {matchResult.suggestedComponentName ??
                                          "No suggestion"}
                                      </span>
                                      <span>
                                        Confidence:{" "}
                                        {formatConfidenceLabel(
                                          matchResult.confidenceLabel,
                                          matchResult.confidence
                                        )}
                                      </span>
                                      <span>
                                        Review required:{" "}
                                        {formatCapturedUiFlagLabel(
                                          matchResult.reviewRequired
                                        )}
                                      </span>
                                      <span>Source order: {matchResult.sourceOrder}</span>
                                    </div>

                                    <p className={styles.capturedUiPreview}>
                                      {matchResult.reasoningSummary ??
                                        "No safe reasoning summary available."}
                                    </p>
                                  </button>
                                );
                              })}
                            </div>

                            <aside
                              className={styles.capturedUiDetailsPanel}
                              aria-label="Selected component match details"
                            >
                              {selectedComponentMatch ? (
                                <>
                                  <div className={styles.detailHeader}>
                                    <h4 className={styles.detailTitle}>
                                      Component match details
                                    </h4>
                                    <div className={styles.inlineActionRow}>
                                      <span className={styles.tag}>
                                        #{selectedComponentMatch.sourceOrder}
                                      </span>
                                      {selectedComponentMatchCapturedElement ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewCapturedElementFromMatch}
                                        >
                                          View captured element
                                        </button>
                                      ) : null}
                                      {selectedComponentMatchClassification ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewClassificationFromMatch}
                                        >
                                          View classification
                                        </button>
                                      ) : null}
                                      {selectedComponentMatch.designSystemGapId ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewDesignSystemGapFromMatch}
                                        >
                                          View Design System gap
                                        </button>
                                      ) : null}
                                    </div>
                                  </div>

                                  <div className={styles.capturedUiDefinitionGrid}>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Match ID</span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.id}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked captured element
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.capturedElementId}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked classification
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.classificationId}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Production element type
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {formatCapturedUiElementTypeLabel(
                                          selectedComponentMatch.productionElementType
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Classified type
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.classifiedType}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Suggested Figma component
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.suggestedComponentName ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Component-set name
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.suggestedComponentSetName ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Match type</span>
                                      <p className={styles.definitionValue}>
                                        {formatMatchTypeLabel(
                                          selectedComponentMatch.matchType
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Confidence</span>
                                      <p className={styles.definitionValue}>
                                        {formatConfidenceLabel(
                                          selectedComponentMatch.confidenceLabel,
                                          selectedComponentMatch.confidence
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Match status
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.matchStatus}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Review required
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {formatCapturedUiFlagLabel(
                                          selectedComponentMatch.reviewRequired
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Safe reasoning summary
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.reasoningSummary ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Matched properties
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.matchedProperties.length > 0
                                          ? selectedComponentMatch.matchedProperties.join(", ")
                                          : "No matched properties returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Mismatched properties
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.mismatchedProperties.length >
                                        0
                                          ? selectedComponentMatch.mismatchedProperties.join(
                                              ", "
                                            )
                                          : "No mismatched properties returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Alternative components
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.alternativeComponents.length >
                                        0
                                          ? selectedComponentMatch.alternativeComponents.join(
                                              ", "
                                            )
                                          : "No alternatives returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Recommended action
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.recommendedAction ??
                                          "No recommendation returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked Design System gap
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.designSystemGapId ??
                                          "Not linked"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Source order
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedComponentMatch.sourceOrder}
                                      </p>
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <div className={styles.emptyState}>
                                  <h4 className={styles.emptyTitle}>
                                    No component match selected.
                                  </h4>
                                  <p className={styles.emptyCopy}>
                                    Choose a match result to inspect its safe details.
                                  </p>
                                </div>
                              )}
                            </aside>
                          </div>
                        ) : (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              No component matches match the current filters.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Adjust the search or filters to reveal more match results.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "review-queue" ? (
                  <>
                    <h3 className={styles.tabTitle}>Review Queue</h3>
                    <p className={styles.tabText}>
                      Review the safe automated decisions that still need a human
                      decision before broader design-system alignment work.
                    </p>
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to load the Review Queue explorer.
                        </p>
                      </div>
                    ) : !snapshot.reviewQueueItems ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Detailed review queue items are not available yet.
                        </h4>
                        <p className={styles.emptyCopy}>
                          This response only includes the summary count, so the
                          explorer stays in its backward-compatible empty state.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.capturedUiToolbar}>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Search</span>
                            <input
                              type="search"
                              value={reviewQueueSearchQuery}
                              onChange={(event) =>
                                setReviewQueueSearchQuery(event.target.value)
                              }
                              placeholder="Search reason, impact, component, or linked evidence"
                              className={styles.capturedUiInput}
                              aria-label="Search review queue items"
                            />
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Review type</span>
                            <select
                              value={reviewQueueType}
                              onChange={(event) =>
                                setReviewQueueType(
                                  event.target.value as ReviewQueueTypeFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter review queue by review type"
                            >
                              <option value="all">All review types</option>
                              <option value="missing_component">Missing component</option>
                              <option value="candidate_gap_review">
                                Candidate gap review
                              </option>
                              <option value="recommendation_confirmation">
                                Recommendation confirmation
                              </option>
                              <option value="candidate_selection">
                                Candidate selection
                              </option>
                              <option value="property_alignment">
                                Property alignment
                              </option>
                              <option value="design_review">Design review</option>
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Priority</span>
                            <select
                              value={reviewQueuePriority}
                              onChange={(event) =>
                                setReviewQueuePriority(
                                  event.target.value as ReviewQueuePriorityFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter review queue by priority"
                            >
                              <option value="all">All priorities</option>
                              <option value="critical">Critical</option>
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Severity</span>
                            <select
                              value={reviewQueueSeverity}
                              onChange={(event) =>
                                setReviewQueueSeverity(
                                  event.target.value as ReviewQueueSeverityFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter review queue by severity"
                            >
                              <option value="all">All severities</option>
                              <option value="critical">Critical</option>
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Status</span>
                            <select
                              value={reviewQueueStatus}
                              onChange={(event) =>
                                setReviewQueueStatus(
                                  event.target.value as ReviewQueueStatusFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter review queue by status"
                            >
                              <option value="all">All statuses</option>
                              <option value="pending">Pending review</option>
                              <option value="approved">Approved</option>
                              <option value="changed">Changed</option>
                              <option value="rejected">Rejected</option>
                              <option value="deferred">Deferred</option>
                            </select>
                          </label>

                          <label className={`${styles.capturedUiField} ${styles.capturedUiToggle}`}>
                            <span className={styles.definitionLabel}>Queue flags</span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={reviewQueueBlockingOnly}
                                onChange={(event) =>
                                  setReviewQueueBlockingOnly(event.target.checked)
                                }
                                aria-label="Show only blocking review queue items"
                              />
                              Blocking only
                            </span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={reviewQueueLinkedGapOnly}
                                onChange={(event) =>
                                  setReviewQueueLinkedGapOnly(event.target.checked)
                                }
                                aria-label="Show only review queue items linked to design system gaps"
                              />
                              Linked gap only
                            </span>
                          </label>
                        </div>

                        <div className={styles.inlineList}>
                          <span className={styles.tag}>
                            Total review items: {reviewQueueItems.length}
                          </span>
                          <span className={styles.tag}>
                            Filtered: {filteredReviewQueueItems.length}
                          </span>
                          <span className={styles.tag}>
                            Pending human review: needs confirmation
                          </span>
                        </div>

                        {filteredReviewQueueItems.length > 0 ? (
                          <div
                            className={`${styles.capturedUiExplorerGrid} ${styles.reviewQueueExplorerGrid}`}
                          >
                            <div className={styles.capturedUiList}>
                              {filteredReviewQueueItems.map((item) => (
                                <button
                                  type="button"
                                  key={item.id}
                                  className={`${styles.capturedUiCard} ${
                                    selectedReviewQueueItem?.id === item.id
                                      ? styles.capturedUiCardSelected
                                      : ""
                                  }`}
                                  onClick={() => setSelectedReviewQueueItemId(item.id)}
                                  aria-pressed={selectedReviewQueueItem?.id === item.id}
                                  aria-label={`Select review queue item ${item.sourceOrder}`}
                                >
                                  <div className={styles.capturedUiCardHeader}>
                                    <div>
                                      <h4 className={styles.detailTitle}>
                                        {item.textPreview ??
                                          formatCapturedUiElementTypeLabel(
                                            item.productionElementType
                                          )}
                                      </h4>
                                      <p className={styles.detailCopy}>
                                        {formatReviewQueueHeadline(item.classifiedType)}{" "}
                                        ·{" "}
                                        <strong>{item.statusLabel}</strong>
                                      </p>
                                    </div>
                                    <span
                                      className={`${styles.statusChip} ${
                                        item.priority === "Critical" || item.priority === "High"
                                          ? styles.statusFailed
                                          : item.priority === "Medium"
                                            ? styles.statusWarning
                                            : styles.statusPartiallyCompleted
                                      }`}
                                    >
                                      {item.priority}
                                    </span>
                                  </div>

                                  <div className={styles.capturedUiMeta}>
                                    <span>Review type: {item.reviewType}</span>
                                    <span>Severity: {item.severity}</span>
                                    <span>Status: {item.statusLabel}</span>
                                    <span>
                                      Blocking: {formatCapturedUiFlagLabel(item.blocking)}
                                    </span>
                                    <span>
                                      Suggested component:{" "}
                                      {item.suggestedComponentName ?? "No suggestion"}
                                    </span>
                                    <span>
                                      Linked gap:{" "}
                                      {item.designSystemGapId ? "Yes" : "No"}
                                    </span>
                                    <span>Source order: {item.sourceOrder}</span>
                                  </div>

                                  <p className={styles.capturedUiPreview}>
                                    {item.reasonSummary}
                                  </p>
                                </button>
                              ))}
                            </div>

                            <aside
                              className={`${styles.capturedUiDetailsPanel} ${styles.reviewQueueDetailsPanel}`}
                              aria-label="Selected review queue item details"
                            >
                              {selectedReviewQueueItem ? (
                                <>
                                  <div className={styles.detailHeader}>
                                    <h4 className={styles.detailTitle}>
                                      Review item details
                                    </h4>
                                    <div className={styles.inlineActionRow}>
                                      <span className={styles.tag}>
                                        #{selectedReviewQueueItem.sourceOrder}
                                      </span>
                                      {selectedReviewCapturedElement ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewCapturedElementFromReview}
                                        >
                                          View captured element
                                        </button>
                                      ) : null}
                                      {selectedReviewClassification ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewClassificationFromReview}
                                        >
                                          View classification
                                        </button>
                                      ) : null}
                                      {selectedReviewComponentMatch ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewComponentMatchFromReview}
                                        >
                                          View component match
                                        </button>
                                      ) : null}
                                      {selectedReviewQueueItem.designSystemGapId ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewDesignSystemGapFromReview}
                                        >
                                          View Design System gap
                                        </button>
                                      ) : null}
                                    </div>
                                  </div>

                                  <div className={styles.capturedUiDefinitionGrid}>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Review ID</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.id}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Production element type
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {formatCapturedUiElementTypeLabel(
                                          selectedReviewQueueItem.productionElementType
                                        )}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Classified type
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.classifiedType}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Review type
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.reviewType}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Priority</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.priority}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Severity</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.severity}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Status</span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.statusLabel}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Blocking state
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.blocking
                                          ? "Blocking review item"
                                          : "Non-blocking review item"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Suggested component
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.suggestedComponentName ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Recommended component
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.recommendedComponentName ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Safe text preview
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.textPreview ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Recommended action
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.recommendedAction ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Safe reason summary
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.reasonSummary}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Safe impact summary
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.impactSummary}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Decision options
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.decisionOptions.join(", ")}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Evidence summary
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.evidenceSummary.length > 0
                                          ? selectedReviewQueueItem.evidenceSummary.join(", ")
                                          : "No safe evidence summary returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Candidate components
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.candidateComponents.length >
                                        0
                                          ? selectedReviewQueueItem.candidateComponents.join(
                                              ", "
                                            )
                                          : "No candidate components returned"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked captured element
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.capturedElementId}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked classification
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.classificationId}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked component match
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.componentMatchId ??
                                          "Not linked"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked Design System gap
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.designSystemGapId ??
                                          "Not linked"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Source order
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedReviewQueueItem.sourceOrder}
                                      </p>
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <div className={styles.emptyState}>
                                  <h4 className={styles.emptyTitle}>
                                    No review item selected.
                                  </h4>
                                  <p className={styles.emptyCopy}>
                                    Choose a review item to inspect its safe details.
                                  </p>
                                </div>
                              )}
                            </aside>
                          </div>
                        ) : (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              No review items match the current filters.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Adjust the search or filters to reveal more review items.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "design-system-gaps" ? (
                  <>
                    <h3 className={styles.tabTitle}>Design System Gaps</h3>
                    <p className={styles.tabText}>
                      Explore the safe read-only design-system gaps linked to captured
                      UI, classifications, component matches, and review decisions.
                    </p>
                    {!snapshot ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>No analysis executed yet.</h4>
                        <p className={styles.emptyCopy}>
                          Run Fixture Analysis to load the Design System Gaps
                          explorer.
                        </p>
                      </div>
                    ) : !snapshot.designSystemGapItems ? (
                      <div className={styles.emptyState}>
                        <h4 className={styles.emptyTitle}>
                          Detailed gap records are not available yet.
                        </h4>
                        <p className={styles.emptyCopy}>
                          This response only includes the summary count, so the
                          explorer stays in its backward-compatible empty state.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.inlineList}>
                          <span className={styles.tag}>
                            Total gaps: {designSystemGapItems.length}
                          </span>
                          <span className={styles.tag}>
                            High severity:{" "}
                            {
                              designSystemGapItems.filter(
                                (item) =>
                                  item.severity === "High" ||
                                  item.severity === "Critical"
                              ).length
                            }
                          </span>
                          <span className={styles.tag}>
                            Open gaps:{" "}
                            {
                              designSystemGapItems.filter(
                                (item) => item.gapStatus === "Open"
                              ).length
                            }
                          </span>
                          <span className={styles.tag}>
                            Legacy patterns:{" "}
                            {
                              designSystemGapItems.filter((item) => item.legacyPattern)
                                .length
                            }
                          </span>
                        </div>

                        <div className={styles.capturedUiToolbar}>
                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Search</span>
                            <input
                              type="search"
                              value={designSystemGapSearchQuery}
                              onChange={(event) =>
                                setDesignSystemGapSearchQuery(event.target.value)
                              }
                              placeholder="Search gap, candidate, recommendation, or linked record"
                              className={styles.capturedUiInput}
                              aria-label="Search design system gaps"
                            />
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Gap type</span>
                            <select
                              value={designSystemGapType}
                              onChange={(event) =>
                                setDesignSystemGapType(
                                  event.target.value as DesignSystemGapTypeFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter design system gaps by type"
                            >
                              <option value="all">All gap types</option>
                              <option value="missing_component">Missing component</option>
                              <option value="missing_property">Missing property</option>
                              <option value="missing_variant">Missing variant</option>
                              <option value="candidate_component_decision">
                                Candidate component decision
                              </option>
                              <option value="missing_token">Missing token</option>
                              <option value="unsupported_interaction_pattern">
                                Unsupported interaction pattern
                              </option>
                              <option value="legacy_production_pattern">
                                Legacy production pattern
                              </option>
                              <option value="accessibility_gap">
                                Accessibility gap
                              </option>
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Severity</span>
                            <select
                              value={designSystemGapSeverity}
                              onChange={(event) =>
                                setDesignSystemGapSeverity(
                                  event.target.value as ReviewQueueSeverityFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter design system gaps by severity"
                            >
                              <option value="all">All severities</option>
                              <option value="critical">Critical</option>
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Priority</span>
                            <select
                              value={designSystemGapPriority}
                              onChange={(event) =>
                                setDesignSystemGapPriority(
                                  event.target.value as ReviewQueuePriorityFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter design system gaps by priority"
                            >
                              <option value="all">All priorities</option>
                              <option value="critical">Critical</option>
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                            </select>
                          </label>

                          <label className={styles.capturedUiField}>
                            <span className={styles.definitionLabel}>Status</span>
                            <select
                              value={designSystemGapStatus}
                              onChange={(event) =>
                                setDesignSystemGapStatus(
                                  event.target.value as DesignSystemGapStatusFilter
                                )
                              }
                              className={styles.capturedUiSelect}
                              aria-label="Filter design system gaps by status"
                            >
                              <option value="all">All statuses</option>
                              <option value="open">Open</option>
                              <option value="approved">Approved</option>
                              <option value="needs_changes">Needs changes</option>
                              <option value="rejected">Rejected</option>
                              <option value="deferred">Deferred</option>
                              <option value="resolved">Resolved</option>
                            </select>
                          </label>

                          <label className={`${styles.capturedUiField} ${styles.capturedUiToggle}`}>
                            <span className={styles.definitionLabel}>Gap flags</span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={designSystemGapLegacyOnly}
                                onChange={(event) =>
                                  setDesignSystemGapLegacyOnly(event.target.checked)
                                }
                                aria-label="Show only legacy design system gaps"
                              />
                              Legacy only
                            </span>
                            <span className={styles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={designSystemGapHasCandidateOnly}
                                onChange={(event) =>
                                  setDesignSystemGapHasCandidateOnly(event.target.checked)
                                }
                                aria-label="Show only design system gaps with candidate components"
                              />
                              Has candidate
                            </span>
                          </label>
                        </div>

                        {filteredDesignSystemGapItems.length > 0 ? (
                          <div
                            className={`${styles.capturedUiExplorerGrid} ${styles.reviewQueueExplorerGrid}`}
                          >
                            <div className={styles.capturedUiList}>
                              {filteredDesignSystemGapItems.map((gap) => {
                                const linkedCapturedElement = getCapturedUiElementById(
                                  capturedUiElements,
                                  gap.capturedElementId
                                );

                                return (
                                  <button
                                    type="button"
                                    key={gap.id}
                                    className={`${styles.capturedUiCard} ${
                                      selectedDesignSystemGap?.id === gap.id
                                        ? styles.capturedUiCardSelected
                                        : ""
                                    }`}
                                    onClick={() => setSelectedDesignSystemGapId(gap.id)}
                                    aria-pressed={selectedDesignSystemGap?.id === gap.id}
                                    aria-label={`Select design system gap ${gap.sourceOrder}`}
                                  >
                                    <div className={styles.capturedUiCardHeader}>
                                      <div>
                                        <h4 className={styles.detailTitle}>{gap.title}</h4>
                                        <p className={styles.detailCopy}>
                                          {linkedCapturedElement?.textPreview ??
                                            "Linked production element available"}
                                        </p>
                                      </div>
                                      <span
                                        className={`${styles.statusChip} ${
                                          gap.severity === "Critical" || gap.severity === "High"
                                            ? styles.statusFailed
                                            : gap.severity === "Medium"
                                              ? styles.statusWarning
                                              : styles.statusPartiallyCompleted
                                        }`}
                                      >
                                        {gap.severity}
                                      </span>
                                    </div>

                                    <div className={styles.capturedUiMeta}>
                                      <span>Gap type: {gap.gapType}</span>
                                      <span>Priority: {gap.priority}</span>
                                      <span>Status: {gap.gapStatus}</span>
                                      <span>
                                        Candidate:{" "}
                                        {gap.candidateComponentName ?? "No candidate proposed"}
                                      </span>
                                      <span>Source order: {gap.sourceOrder}</span>
                                    </div>

                                    <p className={styles.capturedUiPreview}>
                                      {gap.recommendedAction}
                                    </p>
                                  </button>
                                );
                              })}
                            </div>

                            <aside
                              className={`${styles.capturedUiDetailsPanel} ${styles.reviewQueueDetailsPanel}`}
                              aria-label="Selected design system gap details"
                            >
                              {selectedDesignSystemGap ? (
                                <>
                                  <div className={styles.detailHeader}>
                                    <h4 className={styles.detailTitle}>
                                      Design System gap details
                                    </h4>
                                    <div className={styles.inlineActionRow}>
                                      <span className={styles.tag}>
                                        #{selectedDesignSystemGap.sourceOrder}
                                      </span>
                                      {selectedGapCapturedElement ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewCapturedElementFromGap}
                                        >
                                          View captured element
                                        </button>
                                      ) : null}
                                      {selectedGapClassification ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewClassificationFromGap}
                                        >
                                          View classification
                                        </button>
                                      ) : null}
                                      {selectedGapComponentMatch ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewComponentMatchFromGap}
                                        >
                                          View component match
                                        </button>
                                      ) : null}
                                      {selectedGapReviewQueueItem ? (
                                        <button
                                          type="button"
                                          className={styles.linkButton}
                                          onClick={handleViewReviewQueueFromGap}
                                        >
                                          View review item
                                        </button>
                                      ) : null}
                                    </div>
                                  </div>

                                  <div className={styles.capturedUiDefinitionGrid}>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Gap ID</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.id}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Gap title</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.title}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Gap type</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.gapType}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Description</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.description}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Severity</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.severity}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Priority</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.priority}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>Status</span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.gapStatus}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Recommended action
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.recommendedAction}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Candidate component name
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.candidateComponentName ??
                                          "No candidate proposed"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Candidate variant name
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.candidateVariantName ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Composition suggestion
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.compositionSuggestion ??
                                          "No composition proposed"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Legacy pattern
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.legacyPattern ? "Yes" : "No"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Impact summary
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.impactSummary}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Evidence summary
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.evidenceSummary.length > 0
                                          ? selectedDesignSystemGap.evidenceSummary.join(", ")
                                          : "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Affected properties
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.affectedProperties.length > 0
                                          ? selectedDesignSystemGap.affectedProperties.join(", ")
                                          : "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked captured element
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.capturedElementId ||
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked classification
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.classificationId ||
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked component match
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.componentMatchId ||
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Linked review item
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.reviewItemId ??
                                          "Not available"}
                                      </p>
                                    </div>
                                    <div className={styles.definitionItem}>
                                      <span className={styles.definitionLabel}>
                                        Source order
                                      </span>
                                      <p className={styles.definitionValue}>
                                        {selectedDesignSystemGap.sourceOrder}
                                      </p>
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <div className={styles.emptyState}>
                                  <h4 className={styles.emptyTitle}>
                                    No Design System gap selected.
                                  </h4>
                                  <p className={styles.emptyCopy}>
                                    Choose a gap to inspect its safe details.
                                  </p>
                                </div>
                              )}
                            </aside>
                          </div>
                        ) : (
                          <div className={styles.emptyState}>
                            <h4 className={styles.emptyTitle}>
                              No Design System gaps match the current filters.
                            </h4>
                            <p className={styles.emptyCopy}>
                              Adjust the search or filters to reveal more gap
                              records.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : null}

                {selectedTab === "diagnostics" ? (
                  <>
                    <h3 className={styles.tabTitle}>Diagnostics</h3>
                    <p className={styles.tabText}>
                      Safe run details, failure messages, and raw JSON are available here for debugging.
                    </p>
                    <div className={styles.detailList}>
                      <article className={styles.detailItem}>
                        <div className={styles.detailHeader}>
                          <h4 className={styles.detailTitle}>Run details</h4>
                        </div>
                        <p className={styles.detailCopy}>
                          Run ID: <strong>{snapshot?.runId ?? "—"}</strong>
                        </p>
                        <p className={styles.detailCopy}>
                          Project ID: <strong>{snapshot?.projectId ?? preflight?.resolvedInput.projectId ?? "—"}</strong>
                        </p>
                        <p className={styles.detailCopy}>
                          Product ID: <strong>{snapshot?.productId ?? preflight?.resolvedInput.productId ?? "—"}</strong>
                        </p>
                        <p className={styles.detailCopy}>
                          Production URL:{" "}
                          <strong>
                            {snapshot?.productionUrl ?? preflight?.resolvedInput.productionUrl ?? "—"}
                          </strong>
                        </p>
                      </article>

                      {uiError ? (
                        <article className={styles.detailItem}>
                          <div className={styles.detailHeader}>
                            <h4 className={styles.detailTitle}>{uiError.title}</h4>
                          </div>
                          <p className={styles.detailCopy}>{uiError.message}</p>
                          {uiError.details?.length ? (
                            <div className={styles.detailList}>
                              {uiError.details.map((detail) => (
                                <div className={styles.note} key={detail}>
                                  {detail}
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </article>
                      ) : null}

                      {blockingChecks.length > 0 ? (
                        <article className={styles.detailItem}>
                          <div className={styles.detailHeader}>
                            <h4 className={styles.detailTitle}>Blocking preflight checks</h4>
                          </div>
                          {blockingChecks.map((check) => (
                            <p className={styles.detailCopy} key={check.name}>
                              <strong>{check.name}:</strong> {check.detail}
                            </p>
                          ))}
                        </article>
                      ) : null}

                      {blockingIssueItems.length > 0 ? (
                        <article className={styles.detailItem}>
                          <div className={styles.detailHeader}>
                            <h4 className={styles.detailTitle}>Blocking issues</h4>
                          </div>
                          <div className={styles.detailList}>
                            {blockingIssueItems.map((issue) => (
                              <article className={styles.detailItem} key={issue.id}>
                                <p className={styles.detailCopy}>
                                  <strong>{issue.title}</strong>
                                </p>
                                <p className={styles.detailCopy}>
                                  Stage: <strong>{issue.stage}</strong>
                                </p>
                                <p className={styles.detailCopy}>
                                  Code: <strong>{issue.code}</strong>
                                </p>
                                <p className={styles.detailCopy}>{issue.safeMessage}</p>
                                <p className={styles.detailCopy}>
                                  Severity: <strong>{issue.severity}</strong>
                                </p>
                                <p className={styles.detailCopy}>
                                  Retryable: <strong>{issue.retryable ? "Yes" : "No"}</strong>
                                </p>
                                <p className={styles.detailCopy}>
                                  Recommended action: {issue.recommendedAction}
                                </p>
                              </article>
                            ))}
                          </div>
                        </article>
                      ) : null}

                      {failedStageStatuses.length > 0 ? (
                        <article className={styles.detailItem}>
                          <div className={styles.detailHeader}>
                            <h4 className={styles.detailTitle}>Failed pipeline stages</h4>
                          </div>
                          <div className={styles.detailList}>
                            {failedStageStatuses.map((stage) => (
                              <article className={styles.detailItem} key={stage.stage}>
                                <p className={styles.detailCopy}>
                                  <strong>{stage.stage}</strong>: {stage.status}
                                </p>
                                <p className={styles.detailCopy}>
                                  Attempts: <strong>{stage.attempts}</strong>
                                </p>
                                {stage.failure ? (
                                  <>
                                    <p className={styles.detailCopy}>
                                      Failure code: <strong>{stage.failure.code}</strong>
                                    </p>
                                    <p className={styles.detailCopy}>
                                      Category: <strong>{stage.failure.category}</strong>
                                    </p>
                                    <p className={styles.detailCopy}>
                                      {stage.failure.safeMessage}
                                    </p>
                                    {stage.failure.safeCauseSummary ? (
                                      <p className={styles.detailCopy}>
                                        Cause summary: {stage.failure.safeCauseSummary}
                                      </p>
                                    ) : null}
                                    <p className={styles.detailCopy}>
                                      Retryable:{" "}
                                      <strong>{stage.failure.retryable ? "Yes" : "No"}</strong>
                                    </p>
                                    {stage.failure.environment ? (
                                      <p className={styles.detailCopy}>
                                        Environment: <strong>{stage.failure.environment}</strong>
                                      </p>
                                    ) : null}
                                    {stage.failure.adapter ? (
                                      <p className={styles.detailCopy}>
                                        Adapter: <strong>{stage.failure.adapter}</strong>
                                      </p>
                                    ) : null}
                                  </>
                                ) : (
                                  <p className={styles.detailCopy}>
                                    No additional failure detail was returned for this stage.
                                  </p>
                                )}
                              </article>
                            ))}
                          </div>
                        </article>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      className={styles.rawButton}
                      onClick={() => setShowRawResponse((current) => !current)}
                      disabled={!rawResponse && !snapshot}
                      aria-label="Toggle raw analysis response"
                    >
                      {showRawResponse ? "Hide Raw Response" : "Show Raw Response"}
                    </button>

                    {showRawResponse ? (
                      <div className={styles.rawPanel}>
                        <pre>{rawResponse ?? stringifyRawResponse(snapshot)}</pre>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
