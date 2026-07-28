"use client";

import React from "react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  APPEARANCE_MEDIA_QUERY,
  readStoredAppearance,
  resolveAppearance,
  toggleAppearance,
  writeStoredAppearance,
  type Appearance
} from "../lib/appearance";
import {
  buildAnalysisSetupUrl,
  canSubmitRunSetup,
  clearRunSetupDraft,
  createRunSetupDraft,
  getRunSetupActionStatus,
  maskFigmaFileKey,
  parseFigmaDesignLink,
  readRunSetupDraft,
  validateProductionUrl,
  writeRunSetupDraft,
  type RunSetupAction
} from "../lib/run-setup";
import styles from "./new-run-setup.module.css";

const ACTIONS: Array<{
  id: RunSetupAction;
  title: string;
  description: string;
}> = [
  {
    id: "ANALYZE",
    title: "Analyze & Audit",
    description: "Use the connected Production page and Figma source in one analysis workflow."
  },
  {
    id: "RECONSTRUCT",
    title: "Reconstruct",
    description: "Create an editable reconstruction flow from the same connected sources."
  },
  {
    id: "COMPARE_SYNC",
    title: "Compare & Sync",
    description: "Compare Production and Figma drift in a dedicated sync workflow."
  }
];

const getStatusClassName = (action: RunSetupAction): string => {
  switch (action) {
    case "ANALYZE":
      return styles.statusAvailable ?? "";
    case "RECONSTRUCT":
      return styles.statusComing ?? "";
    case "COMPARE_SYNC":
      return styles.statusPlanned ?? "";
  }
};

const applyAppearance = (appearance: Appearance): void => {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.dataset.appearance = appearance;
  document.documentElement.style.colorScheme = appearance;
};

function WyndromBrand() {
  return (
    <a className={styles.brand} href="/" aria-label="Wyndrom UI home">
      Wyndrom UI
    </a>
  );
}

function AppearanceToggle(props: {
  appearance: Appearance;
  onToggle: () => void;
}) {
  const nextAppearance = props.appearance === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      className={styles.appearanceToggle}
      onClick={props.onToggle}
      aria-pressed={props.appearance === "dark"}
      aria-label={`Switch to ${nextAppearance} appearance`}
    >
      <span className={styles.appearanceLabel}>Appearance</span>
      <span className={styles.appearanceValue}>
        {props.appearance === "dark" ? "Dark" : "Light"}
      </span>
    </button>
  );
}

function SourceInput(props: {
  id: string;
  label: string;
  hint: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error: string | null;
  success: string | null;
}) {
  const descriptionId = props.error ? `${props.id}-error` : `${props.id}-hint`;

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={props.id}>
        {props.label}
      </label>
      <input
        id={props.id}
        className={styles.input}
        type="url"
        inputMode="url"
        placeholder={props.placeholder}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        onBlur={props.onBlur}
        aria-invalid={props.error ? "true" : "false"}
        aria-describedby={descriptionId}
      />
      <p id={`${props.id}-hint`} className={styles.hint}>
        {props.hint}
      </p>
      {props.error ? (
        <p id={`${props.id}-error`} className={styles.error} role="alert">
          {props.error}
        </p>
      ) : null}
      {!props.error && props.success ? (
        <p className={styles.validity}>{props.success}</p>
      ) : null}
    </div>
  );
}

export default function NewRunSetup(props?: {
  initialProductionUrl?: string;
  initialFigmaLink?: string;
  initialSelectedAction?: RunSetupAction;
}) {
  const router = useRouter();
  const [isNavigating, startTransition] = useTransition();
  const [productionUrl, setProductionUrl] = useState(props?.initialProductionUrl ?? "");
  const [figmaLink, setFigmaLink] = useState(props?.initialFigmaLink ?? "");
  const [selectedAction, setSelectedAction] = useState<RunSetupAction>(
    props?.initialSelectedAction ?? "ANALYZE"
  );
  const [appearance, setAppearance] = useState<Appearance>("light");
  const [productionUrlTouched, setProductionUrlTouched] = useState(false);
  const [figmaLinkTouched, setFigmaLinkTouched] = useState(false);
  const [draftMessage, setDraftMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const restored = readRunSetupDraft(window.sessionStorage);
    if (!restored.ok) {
      setDraftMessage(restored.error);
      return;
    }

    if (!restored.value) {
      return;
    }

    setProductionUrl(restored.value.productionUrl);
    setFigmaLink(restored.value.figmaLink);
    setSelectedAction(restored.value.action);
    setDraftMessage("Previous run setup restored for editing.");
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const mediaQuery = window.matchMedia(APPEARANCE_MEDIA_QUERY);
    const syncAppearance = (): void => {
      const storedAppearance = readStoredAppearance(window.localStorage);
      const resolvedAppearance = resolveAppearance({
        storedAppearance,
        prefersDark: mediaQuery.matches
      });

      setAppearance(resolvedAppearance);
      applyAppearance(resolvedAppearance);
    };

    syncAppearance();

    const handleMediaChange = (): void => {
      if (readStoredAppearance(window.localStorage)) {
        return;
      }

      syncAppearance();
    };

    mediaQuery.addEventListener("change", handleMediaChange);

    return () => {
      mediaQuery.removeEventListener("change", handleMediaChange);
    };
  }, []);

  const productionUrlResult = useMemo(
    () => validateProductionUrl(productionUrl),
    [productionUrl]
  );

  const productionUrlError =
    productionUrlTouched && !productionUrlResult.ok && productionUrlResult.error.includes("Production URL")
      ? productionUrlResult.error
      : null;
  const productionUrlSuccess =
    productionUrlTouched && productionUrlResult.ok ? "Production URL looks valid." : null;

  const figmaLinkResult = useMemo(() => parseFigmaDesignLink(figmaLink), [figmaLink]);
  const figmaLinkError = figmaLinkTouched && !figmaLinkResult.ok ? figmaLinkResult.error : null;
  const figmaLinkSuccess =
    figmaLinkTouched && figmaLinkResult.ok ? "Figma Design System link is ready." : null;

  const draftResult = useMemo(
    () =>
      createRunSetupDraft({
        action: selectedAction,
        productionUrl,
        figmaLink
      }),
    [figmaLink, productionUrl, selectedAction]
  );

  const validationIssues = [
    productionUrlTouched && !productionUrlResult.ok ? productionUrlResult.error : null,
    figmaLinkTouched && !figmaLinkResult.ok ? figmaLinkResult.error : null,
    selectedAction !== "ANALYZE" ? "Only Analyze & Audit can be started in this MVP." : null
  ].filter((value): value is string => Boolean(value));

  const canStart = canSubmitRunSetup({
    action: selectedAction,
    productionUrl,
    figmaLink
  });
  const shouldRevealActions = productionUrlResult.ok && figmaLinkResult.ok;

  const reviewHost =
    draftResult.ok
      ? new URL(draftResult.value.productionUrl).host
      : "—";
  const reviewFigmaLabel =
    draftResult.ok
      ? draftResult.value.figmaFileLabel ?? "Figma design system"
      : "—";

  const handleActionSelect = (action: RunSetupAction): void => {
    const status = getRunSetupActionStatus(action);
    if (!status.available) {
      return;
    }

    setSelectedAction(action);
  };

  const handleAppearanceToggle = (): void => {
    if (typeof window === "undefined") {
      return;
    }

    const nextAppearance = toggleAppearance(appearance);
    setAppearance(nextAppearance);
    applyAppearance(nextAppearance);
    writeStoredAppearance(window.localStorage, nextAppearance);
  };

  const handleSubmit = (): void => {
    setProductionUrlTouched(true);
    setFigmaLinkTouched(true);

    if (!draftResult.ok || typeof window === "undefined") {
      return;
    }

    startTransition(() => {
      clearRunSetupDraft(window.sessionStorage);
      writeRunSetupDraft(window.sessionStorage, draftResult.value);
      router.push(buildAnalysisSetupUrl(draftResult.value.action));
    });
  };

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <WyndromBrand />
          <AppearanceToggle appearance={appearance} onToggle={handleAppearanceToggle} />
        </header>

        <section className={styles.stage} aria-labelledby="sources-heading">
          <div className={styles.intro}>
            <p className={styles.kicker}>Source-first workflow</p>
            <h1 id="sources-heading" className={styles.title}>
              Connect your interface
            </h1>
            <p className={styles.lede}>
              Bring your Production UI and Figma Design System into one workflow.
            </p>
          </div>

          <div className={styles.sourceStack}>
            <SourceInput
              id="production-url"
              label="Production URL"
              hint="The implemented page you want Wyndrom to work with."
              placeholder="https://app.example.com"
              value={productionUrl}
              onChange={setProductionUrl}
              onBlur={() => setProductionUrlTouched(true)}
              error={productionUrlError}
              success={productionUrlSuccess}
            />
            <SourceInput
              id="figma-link"
              label="Figma Design System"
              hint="The Design System Wyndrom should use as its source of truth."
              placeholder="https://www.figma.com/design/..."
              value={figmaLink}
              onChange={setFigmaLink}
              onBlur={() => setFigmaLinkTouched(true)}
              error={figmaLinkError}
              success={figmaLinkSuccess}
            />
          </div>

          <div
            className={`${styles.continueArea} ${shouldRevealActions ? styles.continueAreaReady : ""}`}
          >
            {shouldRevealActions ? (
              <section className={styles.actionPanel} aria-labelledby="action-heading">
                <div className={styles.actionPanelHeader}>
                  <div>
                    <p className={styles.actionEyebrow}>Available action</p>
                    <h2 id="action-heading" className={styles.actionHeading}>
                      Choose how to start
                    </h2>
                  </div>
                  <p className={styles.actionNote}>Analyze is live now. Other workflows stay visible as planned follow-ups.</p>
                </div>
                <div className={styles.actionGrid}>
                  {ACTIONS.map((action) => {
                    const status = getRunSetupActionStatus(action.id);
                    const selected = selectedAction === action.id && status.available;
                    return (
                      <button
                        key={action.id}
                        type="button"
                        className={`${styles.actionCard} ${selected ? styles.actionSelected : ""}`}
                        onClick={() => handleActionSelect(action.id)}
                        aria-pressed={selected}
                        aria-disabled={status.available ? "false" : "true"}
                        disabled={!status.available}
                      >
                        <div className={styles.actionHeader}>
                          <div>
                            <h3 className={styles.actionTitle}>{action.title}</h3>
                            <p className={styles.actionDescription}>{action.description}</p>
                          </div>
                          <span
                            className={`${styles.statusPill} ${getStatusClassName(action.id)}`}
                          >
                            {status.statusLabel}
                          </span>
                        </div>
                        {status.disabledReason ? (
                          <p className={styles.metaText}>{status.disabledReason}</p>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                <div className={styles.summaryRow}>
                  <div className={styles.summaryItem}>
                    <span className={styles.summaryLabel}>Production</span>
                    <p className={styles.summaryValue}>{reviewHost}</p>
                  </div>
                  <div className={styles.summaryItem}>
                    <span className={styles.summaryLabel}>Figma source</span>
                    <p className={styles.summaryValue}>{reviewFigmaLabel}</p>
                  </div>
                  <div className={styles.summaryItem}>
                    <span className={styles.summaryLabel}>File reference</span>
                    <p className={styles.summaryValue}>
                      {draftResult.ok ? maskFigmaFileKey(draftResult.value.figmaFileKey) : "—"}
                    </p>
                  </div>
                </div>
              </section>
            ) : (
              <p className={styles.pendingCopy}>
                Add both sources to unlock Analyze &amp; Audit. Future actions will appear here as secondary options.
              </p>
            )}

            {validationIssues.length > 0 ? (
              <div className={styles.validationList}>
                {validationIssues.map((issue) => (
                  <p key={issue} className={styles.error}>
                    {issue}
                  </p>
                ))}
              </div>
            ) : null}

            <div className={styles.buttonRow}>
              <button
                type="button"
                className={styles.button}
                onClick={handleSubmit}
                disabled={!canStart || isNavigating}
              >
                {isNavigating ? "Opening analysis…" : "Continue"}
              </button>
              <a className={styles.ghostButton} href="/analysis">
                Open analysis workspace
              </a>
            </div>

            <div className={styles.liveRegion} aria-live="polite">
              {draftMessage ? <p className={styles.metaText}>{draftMessage}</p> : null}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
