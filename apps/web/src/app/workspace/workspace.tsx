"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

import type {
  DashboardSnapshot,
  GenerationJobSnapshot,
  RealModePreflightReport
} from "../../lib/analysis-dashboard";
import {
  AnalysisRequestManager,
  buildRealModeRequestPath,
  createSafeErrorFromHttp,
  isDashboardSnapshot,
  type AnalysisUiError,
  type WorkspaceMode
} from "../../lib/analysis-interface";
import {
  APPEARANCE_STORAGE_KEY,
  readStoredAppearance,
  resolveAppearance,
  type Appearance
} from "../../lib/appearance";
import {
  createAgentExperienceViewModel,
  type AgentReviewItemViewModel
} from "../../lib/agent-experience";
import {
  createRunSetupSourceFingerprint,
  writeRunSetupDraft,
  readRunSetupDraft,
  type RunSetupDraft
} from "../../lib/run-setup";
import AnimatedDesignPatternBackground from "../animated-design-pattern-background";
import NewRunSetup from "../new-run-setup";
import WyndromLogo from "../wyndrom-logo";
import styles from "./workspace.module.css";

const REAL_RUN_TIMEOUT_MS = 210_000;
const FIXTURE_RUN_TIMEOUT_MS = 60_000;
const REAL_GENERATION_JOB_STORAGE_KEY = "wyndrom:real-generation-job-id";
const REAL_ANALYSIS_SNAPSHOT_STORAGE_KEY = "wyndrom:real-analysis-snapshot";
const REAL_ANALYSIS_ACTIVE_STORAGE_KEY = "wyndrom:real-analysis-active";

interface StoredAnalysisSession {
  runId: string;
  draft: RunSetupDraft;
  snapshot: DashboardSnapshot;
  savedAt: string;
}

const haveMatchingDraftSources = (
  left: Pick<
    RunSetupDraft,
    "productionUrl" | "figmaLink" | "figmaFileKey" | "destinationLink" | "destinationFileKey"
  >,
  right: {
    productionUrl: string;
    figmaLink: string;
    destinationLink?: string;
  }
): boolean => {
  const leftFingerprint = createRunSetupSourceFingerprint(left);
  const rightFingerprint = createRunSetupSourceFingerprint({
    productionUrl: right.productionUrl,
    figmaLink: right.figmaLink,
    ...(right.destinationLink ? { destinationLink: right.destinationLink } : {}),
    figmaFileKey: left.figmaFileKey,
    ...(left.destinationFileKey ? { destinationFileKey: left.destinationFileKey } : {})
  });

  return JSON.stringify(leftFingerprint) === JSON.stringify(rightFingerprint);
};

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

const writeStoredAnalysisSession = (
  storage: Storage,
  input: StoredAnalysisSession
): void => {
  storage.setItem(REAL_ANALYSIS_SNAPSHOT_STORAGE_KEY, JSON.stringify(input));
};

const clearStoredAnalysisSession = (storage: Storage): void => {
  storage.removeItem(REAL_ANALYSIS_SNAPSHOT_STORAGE_KEY);
};

const readActiveAnalysisDraft = (storage: Storage): RunSetupDraft | null => {
  const raw = storage.getItem(REAL_ANALYSIS_ACTIVE_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as { draft?: unknown };
    return parsed?.draft && typeof parsed.draft === "object"
      ? (parsed.draft as RunSetupDraft)
      : null;
  } catch {
    return null;
  }
};

const writeActiveAnalysisDraft = (
  storage: Storage,
  draft: RunSetupDraft
): void => {
  storage.setItem(
    REAL_ANALYSIS_ACTIVE_STORAGE_KEY,
    JSON.stringify({
      draft,
      startedAt: new Date().toISOString()
    })
  );
};

const clearActiveAnalysisDraft = (storage: Storage): void => {
  storage.removeItem(REAL_ANALYSIS_ACTIVE_STORAGE_KEY);
};

export const buildWorkspaceRunUrl = (runId?: string | null): string =>
  runId ? `/workspace?source=setup&runId=${encodeURIComponent(runId)}` : "/workspace?source=setup";

const applyAppearance = (appearance: Appearance): void => {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.dataset.appearance = appearance;
  document.documentElement.style.colorScheme = appearance;
};

function AppearanceToggle(props: {
  appearance: Appearance;
  onToggle: () => void;
}) {
  const isDark = props.appearance === "dark";

  return (
    <button
      type="button"
      className={styles.appearanceToggle}
      onClick={props.onToggle}
      aria-label={`Switch to ${isDark ? "light" : "dark"} appearance`}
    >
      <span className={styles.appearanceOption} data-active={!isDark ? "true" : "false"}>
        <svg viewBox="0 0 24 24" focusable="false">
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 1.8v2.4M12 19.8v2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M1.8 12h2.4M19.8 12h2.4M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7" />
        </svg>
      </span>
      <span className={styles.appearanceOption} data-active={isDark ? "true" : "false"}>
        <svg viewBox="0 0 24 24" focusable="false">
          <path d="M12.2 3.2a1 1 0 0 0-1.1 1.4 7.7 7.7 0 0 1-1 7.7 7.8 7.8 0 0 1-6.8 3.1 1 1 0 0 0-.9 1.6 10.3 10.3 0 1 0 9.8-13.8Z" />
        </svg>
      </span>
    </button>
  );
}

function ProductPreview(props: {
  screenshotDataUrl?: string;
  screenshotMessage?: string;
  summaryChips: string[];
}) {
  return (
    <section className={styles.previewPanel} aria-label="Production preview">
      <div className={styles.panelHeader}>
        <div>
          <p className={styles.eyebrow}>Preview</p>
          <h2 className={styles.panelTitle}>Live interface snapshot</h2>
        </div>
      </div>
      <div className={styles.previewFrame}>
        {props.screenshotDataUrl ? (
          <img
            src={props.screenshotDataUrl}
            alt="Captured production page preview"
            className={styles.previewImage}
          />
        ) : (
          <div className={styles.previewPlaceholder}>
            <div className={styles.previewOutline} />
            <div className={styles.previewOutlineSoft} />
            <p>{props.screenshotMessage ?? "A safe production preview will appear here when available."}</p>
          </div>
        )}
      </div>
      {props.summaryChips.length > 0 ? (
        <div className={styles.summaryChipList}>
          {props.summaryChips.map((chip) => (
            <span key={chip} className={styles.summaryChip}>
              {chip}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function MilestoneList(props: {
  items: ReturnType<typeof createAgentExperienceViewModel>["milestones"];
}) {
  return (
    <section className={styles.milestonePanel} aria-label="Workflow progress">
      <div className={styles.panelHeader}>
        <div>
          <p className={styles.eyebrow}>Workflow</p>
          <h2 className={styles.panelTitle}>Agent progress</h2>
        </div>
      </div>
      <ol className={styles.milestoneList}>
        {props.items.map((item) => (
          <li key={item.id} className={styles.milestoneItem} data-status={item.status}>
            <span className={styles.milestoneDot} aria-hidden="true" />
            <div className={styles.milestoneBody}>
              <div className={styles.milestoneRow}>
                <strong>{item.label}</strong>
                <span className={styles.milestoneStatus}>{item.status}</span>
              </div>
              <p>{item.description}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ReviewCards(props: {
  items: AgentReviewItemViewModel[];
  selectedId: string | null;
  onSelect: (itemId: string) => void;
}) {
  if (props.items.length === 0) {
    return (
      <section className={styles.reviewPanel}>
        <div className={styles.panelHeader}>
          <div>
            <p className={styles.eyebrow}>Review</p>
            <h2 className={styles.panelTitle}>No review items</h2>
          </div>
        </div>
        <p className={styles.mutedText}>
          Strong matches were accepted automatically and no additional review items are
          currently required.
        </p>
      </section>
    );
  }

  return (
    <section className={styles.reviewPanel} aria-label="Review items">
      <div className={styles.panelHeader}>
        <div>
          <p className={styles.eyebrow}>Review</p>
          <h2 className={styles.panelTitle}>Important decisions</h2>
        </div>
      </div>
      <div className={styles.reviewCardList}>
        {props.items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={styles.reviewCard}
            data-selected={props.selectedId === item.id ? "true" : "false"}
            onClick={() => props.onSelect(item.id)}
          >
            <div className={styles.reviewCardHeader}>
              <strong>{item.title}</strong>
              <span className={styles.reviewBadge}>{item.statusLabel}</span>
            </div>
            <p className={styles.reviewSubtitle}>{item.subtitle}</p>
            <div className={styles.reviewMetaRow}>
              <span>{item.severityLabel} severity</span>
              <span>{item.priorityLabel} priority</span>
              <span>{item.blockingLabel}</span>
            </div>
            <p className={styles.reviewReason}>{item.reasonSummary}</p>
          </button>
        ))}
      </div>
    </section>
  );
}

function ReviewDetails(props: {
  item: AgentReviewItemViewModel | null;
}) {
  return (
    <section className={styles.detailsPanel} aria-label="Selected review details">
      <div className={styles.panelHeader}>
        <div>
          <p className={styles.eyebrow}>Selected decision</p>
          <h2 className={styles.panelTitle}>
            {props.item ? props.item.title : "Choose a review item"}
          </h2>
        </div>
      </div>
      {props.item ? (
        <div className={styles.detailsStack}>
          <div className={styles.definitionGrid}>
            <div>
              <span className={styles.definitionLabel}>Review type</span>
              <p>{props.item.raw.reviewType.replaceAll("_", " ")}</p>
            </div>
            <div>
              <span className={styles.definitionLabel}>Severity</span>
              <p>{props.item.severityLabel}</p>
            </div>
            <div>
              <span className={styles.definitionLabel}>Blocking</span>
              <p>{props.item.blockingLabel}</p>
            </div>
            <div>
              <span className={styles.definitionLabel}>Recommended component</span>
              <p>{props.item.raw.recommendedComponentName ?? "Editable layout fallback"}</p>
            </div>
          </div>

          <div className={styles.detailBlock}>
            <span className={styles.definitionLabel}>Reason</span>
            <p>{props.item.reasonSummary}</p>
          </div>

          <div className={styles.detailBlock}>
            <span className={styles.definitionLabel}>Impact</span>
            <p>{props.item.raw.impactSummary}</p>
          </div>

          {props.item.recommendedAction ? (
            <div className={styles.detailBlock}>
              <span className={styles.definitionLabel}>Recommended action</span>
              <p>{props.item.recommendedAction}</p>
            </div>
          ) : null}

          {props.item.raw.decisionOptions.length > 0 ? (
            <div className={styles.detailBlock}>
              <span className={styles.definitionLabel}>Decision options</span>
              <div className={styles.optionList}>
                {props.item.raw.decisionOptions.map((option) => (
                  <span key={option} className={styles.optionPill}>
                    {option}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <p className={styles.mutedText}>
          Review details will appear here when you select an item from the queue.
        </p>
      )}
    </section>
  );
}

function GuidancePanel(props: {
  state: ReturnType<typeof createAgentExperienceViewModel>;
  onPrimaryAction: () => void;
  onSecondaryAction: () => void;
}) {
  return (
    <section className={styles.guidancePanel}>
      <div className={styles.statusRow}>
        <span className={styles.statusPill}>{props.state.statusPill}</span>
        {props.state.productionUrlLabel ? (
          <span className={styles.contextText}>{props.state.productionUrlLabel}</span>
        ) : null}
      </div>

      <div className={styles.guidanceCopy}>
        <h1 className={styles.heading}>{props.state.title}</h1>
        <p className={styles.subheading}>{props.state.description}</p>
      </div>

      <div className={styles.activityCard}>
        <p className={styles.activityLabel}>Current activity</p>
        <strong>{props.state.currentActivity}</strong>
      </div>

      {props.state.pairingCode ? (
        <div className={styles.pairingPanel}>
          <p className={styles.pairingLabel}>Pairing code</p>
          <code className={styles.pairingCode}>{props.state.pairingCode}</code>
          <ol className={styles.stepList}>
            <li>Open the destination Figma file.</li>
            <li>Run the Wyndrom Bridge plugin.</li>
            <li>Enter the pairing code to continue.</li>
          </ol>
        </div>
      ) : null}

      {props.state.blockers.length > 0 ? (
        <div className={styles.alertPanel} data-tone="danger">
          <p className={styles.alertTitle}>Attention needed</p>
          <ul className={styles.alertList}>
            {props.state.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {props.state.warnings.length > 0 ? (
        <div className={styles.alertPanel} data-tone="warning">
          <p className={styles.alertTitle}>Warnings</p>
          <ul className={styles.alertList}>
            {props.state.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className={styles.actionRow}>
        {props.state.primaryActionLabel ? (
          <button type="button" className={styles.primaryButton} onClick={props.onPrimaryAction}>
            {props.state.primaryActionLabel}
          </button>
        ) : null}
        {props.state.secondaryActionLabel ? (
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={props.onSecondaryAction}
          >
            {props.state.secondaryActionLabel}
          </button>
        ) : null}
      </div>
    </section>
  );
}

export default function AgentWorkspace(props: {
  nodeEnv?: string;
  initialSetupDraft?: RunSetupDraft | null;
  initialSnapshot?: DashboardSnapshot | null;
  initialPreflight?: RealModePreflightReport | null;
  initialGenerationJob?: GenerationJobSnapshot | null;
  initialMode?: WorkspaceMode;
}) {
  const requestManagerRef = useRef<AnalysisRequestManager | null>(null);
  const analysisStartInFlightRef = useRef(false);

  if (!requestManagerRef.current && typeof window !== "undefined") {
    requestManagerRef.current = new AnalysisRequestManager(window.fetch.bind(window));
  }

  const [appearance, setAppearance] = useState<Appearance>("dark");
  const [mode, setMode] = useState<WorkspaceMode>(
    props.initialMode ?? (props.initialSetupDraft ? "real" : "real")
  );
  const [setupDraft, setSetupDraft] = useState<RunSetupDraft | null>(
    props.initialSetupDraft ?? null
  );
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(
    props.initialSnapshot ?? null
  );
  const [preflight, setPreflight] = useState<RealModePreflightReport | null>(
    props.initialPreflight ?? null
  );
  const [generationJob, setGenerationJob] = useState<GenerationJobSnapshot | null>(
    props.initialGenerationJob ?? null
  );
  const [uiError, setUiError] = useState<AnalysisUiError | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [selectedReviewItemId, setSelectedReviewItemId] = useState<string | null>(null);
  const [autoAnalyzeRequested, setAutoAnalyzeRequested] = useState(false);
  const [developerDetailsOpen, setDeveloperDetailsOpen] = useState(false);

  const runtimeOverrides = useMemo(
    () =>
      setupDraft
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
        : null,
    [setupDraft]
  );

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const storedAppearance = readStoredAppearance(window.localStorage);
    const resolved = resolveAppearance({
      storedAppearance,
      prefersDark: false
    });
    setAppearance(resolved);
    applyAppearance(resolved);
  }, []);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 250);

    return () => window.clearInterval(timer);
  }, [isRunning]);

  useEffect(() => {
    if (typeof window === "undefined" || props.initialSetupDraft) {
      return;
    }

    const currentSearchParams = new URLSearchParams(window.location.search);
    const runId = currentSearchParams.get("runId");
    const storedSession = readStoredAnalysisSession(window.sessionStorage);
    if (
      runId &&
      storedSession?.runId === runId &&
      haveMatchingDraftSources(storedSession.draft, {
        productionUrl:
          storedSession.snapshot.sourceBinding?.productionUrl ??
          storedSession.snapshot.productionUrl,
        figmaLink:
          storedSession.snapshot.sourceBinding?.designSystem.originalUrl ??
          storedSession.draft.figmaLink,
        ...(storedSession.snapshot.sourceBinding?.destination?.originalUrl
          ? {
              destinationLink: storedSession.snapshot.sourceBinding.destination.originalUrl
            }
          : storedSession.draft.destinationLink
            ? { destinationLink: storedSession.draft.destinationLink }
            : {})
      })
    ) {
      setSetupDraft(storedSession.draft);
      setSnapshot(storedSession.snapshot);
      setMode("real");
      return;
    }

    if (
      currentSearchParams.get("source") === "setup" &&
      currentSearchParams.get("action") === "ANALYZE"
    ) {
      const restored = readRunSetupDraft(window.sessionStorage);
      if (!restored.ok) {
        setUiError({
          title: "Run setup could not be restored.",
          message: restored.error
        });
        return;
      }

      if (!restored.value) {
        return;
      }

      window.history.replaceState({}, "", buildWorkspaceRunUrl());
      setSetupDraft(restored.value);
      setMode("real");
      setAutoAnalyzeRequested(true);
      return;
    }

    const activeDraft = readActiveAnalysisDraft(window.sessionStorage);
    if (activeDraft) {
      setSetupDraft(activeDraft);
    }
  }, [props.initialSetupDraft]);

  async function loadPreflight(
    nextOverrides: typeof runtimeOverrides
  ): Promise<RealModePreflightReport | null> {
    if (!nextOverrides) {
      return null;
    }

    const response = await fetch(
      buildRealModeRequestPath("/api/analysis/preflight", nextOverrides),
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
      return null;
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(text);
    } catch {
      setUiError({
        title: "Preflight returned invalid JSON.",
        message: "The readiness check response could not be parsed safely."
      });
      return null;
    }

    if (!response.ok) {
      setUiError(createSafeErrorFromHttp(response.status, parsed));
      return null;
    }

    const nextPreflight = parsed as RealModePreflightReport;
    setPreflight(nextPreflight);
    return nextPreflight;
  }

  async function runAnalysis(options?: {
    reusePreflight?: RealModePreflightReport | null;
    draftOverride?: RunSetupDraft | null;
  }): Promise<void> {
    const manager = requestManagerRef.current;
    if (!manager) {
      analysisStartInFlightRef.current = false;
      setUiError({
        title: "Workspace is not ready.",
        message: "The browser request manager could not be initialized."
      });
      return;
    }

    const draft = options?.draftOverride ?? setupDraft;
    const nextMode = draft ? "real" : mode;
    setMode(nextMode);
    const nextRuntimeOverrides = draft
      ? {
          productionUrl: draft.productionUrl,
          figmaLink: draft.figmaLink,
          figmaFileKey: draft.figmaFileKey,
          ...(draft.destinationLink ? { destinationLink: draft.destinationLink } : {}),
          ...(draft.destinationFileKey ? { destinationFileKey: draft.destinationFileKey } : {})
        }
      : null;

    if (typeof window !== "undefined" && draft) {
      writeRunSetupDraft(window.sessionStorage, draft);
      writeActiveAnalysisDraft(window.sessionStorage, draft);
      window.history.replaceState({}, "", buildWorkspaceRunUrl());
    }

    setIsRunning(true);
    setElapsedMs(0);
    setUiError(null);
    setSnapshot(null);
    setGenerationJob(null);
    let confirmedPreflight = options?.reusePreflight ?? preflight;
    if (nextMode === "real") {
      confirmedPreflight = confirmedPreflight ?? (await loadPreflight(nextRuntimeOverrides));
      if (!confirmedPreflight || !confirmedPreflight.ready) {
        if (typeof window !== "undefined") {
          clearActiveAnalysisDraft(window.sessionStorage);
        }
        setIsRunning(false);
        return;
      }
    }

    try {
      const result = await manager.run({
        mode: nextMode,
        timeoutMs: nextMode === "fixture" ? FIXTURE_RUN_TIMEOUT_MS : REAL_RUN_TIMEOUT_MS,
        runtimeOverrides: nextRuntimeOverrides
      });

      setElapsedMs(result.durationMs);
      if (result.ok) {
        setSnapshot(result.snapshot);
        setSelectedReviewItemId(result.snapshot.reviewQueueItems?.[0]?.id ?? null);
        if (typeof window !== "undefined" && draft) {
          writeStoredAnalysisSession(window.sessionStorage, {
            runId: result.snapshot.runId,
            draft,
            snapshot: result.snapshot,
            savedAt: new Date().toISOString()
          });
          clearActiveAnalysisDraft(window.sessionStorage);
          window.history.replaceState({}, "", buildWorkspaceRunUrl(result.snapshot.runId));
        }
        return;
      }

      if (typeof window !== "undefined") {
        clearActiveAnalysisDraft(window.sessionStorage);
      }
      setUiError(result.error);
    } finally {
      analysisStartInFlightRef.current = false;
      setIsRunning(false);
    }
  }

  async function startGeneration(): Promise<void> {
    const manager = requestManagerRef.current;
    if (!manager) {
      setUiError({
        title: "Workspace is not ready.",
        message: "The browser request manager could not be initialized."
      });
      return;
    }

    setUiError(null);
    setIsRunning(true);

    try {
      if (mode === "fixture") {
        const result = await manager.generate({
          mode: "fixture",
          timeoutMs: FIXTURE_RUN_TIMEOUT_MS
        });

        if (result.ok) {
          setSnapshot(result.snapshot);
          setGenerationJob(null);
          return;
        }

        setUiError(result.error);
        return;
      }

      const result = await manager.startRealGenerationJob({
        timeoutMs: REAL_RUN_TIMEOUT_MS,
        runtimeOverrides,
        analysisRunId: snapshot?.runId ?? null
      });

      if (result.ok) {
        setSnapshot(result.session.snapshot);
        setGenerationJob(result.session.job);
        window.localStorage.setItem(REAL_GENERATION_JOB_STORAGE_KEY, result.session.job.jobId);
        return;
      }

      setUiError(result.error);
    } finally {
      setIsRunning(false);
    }
  }

  useEffect(() => {
    if (
      !autoAnalyzeRequested ||
      !setupDraft ||
      isRunning ||
      snapshot ||
      generationJob
    ) {
      return;
    }

    setAutoAnalyzeRequested(false);
    void runAnalysis();
  }, [autoAnalyzeRequested, generationJob, isRunning, setupDraft, snapshot]);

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
          timeoutMs: 10_000
        })
        .then((result) => {
          if (!result.ok) {
            setUiError((current) => current ?? result.error);
            return;
          }

          setSnapshot(result.session.snapshot);
          setGenerationJob(result.session.job);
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
      });
  }, [generationJob, isRunning, mode, preflight]);

  const viewModel = createAgentExperienceViewModel({
    mode,
    setupDraft,
    snapshot,
    preflight,
    generationJob,
    running: isRunning,
    elapsedMs,
    error: uiError,
    selectedReviewItemId
  });

  const handlePrimaryAction = (): void => {
    switch (viewModel.state) {
      case "ANALYSIS_FAILED":
      case "ACTION_REQUIRED":
        if (setupDraft) {
          void runAnalysis();
        }
        return;
      case "REVIEW_REQUIRED":
      case "READY_TO_CONNECT_FIGMA":
      case "READY_TO_GENERATE":
        void startGeneration();
        return;
      case "GENERATION_COMPLETED":
      case "GENERATION_COMPLETED_WITH_WARNINGS":
        if (viewModel.resultUrl) {
          window.open(viewModel.resultUrl, "_blank", "noopener,noreferrer");
        }
        return;
      case "GENERATION_FAILED":
      case "ROLLED_BACK":
        void startGeneration();
        return;
      default:
        return;
    }
  };

  const handleSetupSubmit = async (draft: RunSetupDraft): Promise<void> => {
    if (isRunning || analysisStartInFlightRef.current) {
      return;
    }

    analysisStartInFlightRef.current = true;
    setSetupDraft(draft);
    setMode("real");
    clearStoredAnalysisSession(window.sessionStorage);
    void runAnalysis({
      draftOverride: draft
    });
  };

  const handleSecondaryAction = (): void => {
    if (viewModel.secondaryActionLabel === "Developer details") {
      setDeveloperDetailsOpen((current) => !current);
      return;
    }

    if (viewModel.secondaryActionLabel === "Start another page") {
      window.location.assign("/");
      return;
    }

    setDeveloperDetailsOpen(true);
  };

  if (viewModel.state === "SETUP") {
    return (
      <NewRunSetup
        heading="Turn your live interface into an editable Figma design."
        subheading={
          <>
            Connect the page, your Design System, and the Figma file where{" "}
            <span>Wyndrom</span> should build the result.
          </>
        }
        submitLabel="Analyze interface"
        pendingSubmitLabel="Starting analysis…"
        submitting={isRunning}
        inlineError={uiError?.message ?? null}
        onSubmitDraft={handleSetupSubmit}
      />
    );
  }

  return (
    <main className={styles.page}>
      <AnimatedDesignPatternBackground />
      <div className={styles.shell}>
        <header className={styles.header}>
          <a className={styles.brand} href="/" aria-label="Wyndrom home">
            <WyndromLogo appearance={appearance} priority="quiet" />
            <span className={styles.brandText}>Wyndrom UI</span>
          </a>
          <div className={styles.headerMeta}>
            <div className={styles.headerStatus}>
              <span className={styles.headerStatusLabel}>{viewModel.statusPill}</span>
              {viewModel.productionUrlLabel ? (
                <span className={styles.headerContext}>{viewModel.productionUrlLabel}</span>
              ) : null}
            </div>
            <AppearanceToggle
              appearance={appearance}
              onToggle={() => {
                const nextAppearance = appearance === "dark" ? "light" : "dark";
                setAppearance(nextAppearance);
                applyAppearance(nextAppearance);
                window.localStorage.setItem(APPEARANCE_STORAGE_KEY, nextAppearance);
              }}
            />
          </div>
        </header>

        <div className={styles.contentGrid}>
          <GuidancePanel
            state={viewModel}
            onPrimaryAction={handlePrimaryAction}
            onSecondaryAction={handleSecondaryAction}
          />
          <ProductPreview
            summaryChips={viewModel.summaryChips}
            {...(viewModel.screenshotDataUrl
              ? { screenshotDataUrl: viewModel.screenshotDataUrl }
              : {})}
            {...(viewModel.screenshotMessage
              ? { screenshotMessage: viewModel.screenshotMessage }
              : {})}
          />
        </div>

        <div className={styles.detailGrid}>
          <MilestoneList items={viewModel.milestones} />
          <ReviewCards
            items={viewModel.reviewItems}
            selectedId={selectedReviewItemId}
            onSelect={setSelectedReviewItemId}
          />
        </div>

        <ReviewDetails item={viewModel.selectedReviewItem} />

        <details
          className={styles.developerDetails}
          open={developerDetailsOpen}
          onToggle={(event) => {
            setDeveloperDetailsOpen((event.currentTarget as HTMLDetailsElement).open);
          }}
        >
          <summary>Developer details</summary>
          <div className={styles.developerBody}>
            <p>
              The full technical workspace, fixture controls, diagnostics, and detailed
              stage results remain available separately.
            </p>
            <a className={styles.developerLink} href={viewModel.developerDetailsHref}>
              Open technical analysis workspace
            </a>
            {snapshot?.stageStatuses.length ? (
              <ul className={styles.stageList}>
                {snapshot.stageStatuses.map((stage) => (
                  <li key={stage.stage}>
                    <strong>{stage.stage.replaceAll("_", " ")}</strong>
                    <span>{stage.status}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </details>
      </div>
    </main>
  );
}
