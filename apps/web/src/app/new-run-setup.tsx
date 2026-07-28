"use client";

import React from "react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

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
    description:
      "Analyze the implemented Production UI, compare it with the selected Figma Design System, and identify matches, review items, and Design System gaps."
  },
  {
    id: "RECONSTRUCT",
    title: "Reconstruct in Figma",
    description:
      "Rebuild the implemented page as an editable Figma design using approved Design System components."
  },
  {
    id: "COMPARE_SYNC",
    title: "Compare & Sync",
    description:
      "Compare a Production page with an existing Figma design and identify changes or drift."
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

  const productionUrlResult = useMemo(
    () => validateProductionUrl(productionUrl),
    [productionUrl]
  );

  const productionUrlError =
    productionUrlTouched && !productionUrlResult.ok && productionUrlResult.error.includes("Production URL")
      ? productionUrlResult.error
      : null;

  const figmaLinkResult = useMemo(() => parseFigmaDesignLink(figmaLink), [figmaLink]);
  const figmaLinkError = figmaLinkTouched && !figmaLinkResult.ok ? figmaLinkResult.error : null;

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

  const reviewHost =
    draftResult.ok
      ? new URL(draftResult.value.productionUrl).host
      : "—";
  const reviewRoute =
    draftResult.ok
      ? `${new URL(draftResult.value.productionUrl).pathname}${new URL(draftResult.value.productionUrl).search}`
      : "—";
  const reviewFigmaLabel =
    draftResult.ok
      ? draftResult.value.figmaFileLabel ?? "Figma design system"
      : "—";
  const reviewFigmaReference =
    draftResult.ok ? maskFigmaFileKey(draftResult.value.figmaFileKey) : "—";

  const handleActionSelect = (action: RunSetupAction): void => {
    const status = getRunSetupActionStatus(action);
    if (!status.available) {
      return;
    }

    setSelectedAction(action);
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
          <p className={styles.eyebrow}>Wyndrom UI</p>
          <h1 className={styles.title}>Set up a new run.</h1>
          <p className={styles.lede}>
            Connect your Production page and Figma Design System, choose what
            Wyndrom should do, and hand the configuration into the Analysis
            Workspace without exposing any server-side credentials.
          </p>
        </header>

        <div className={styles.grid}>
          <div className={styles.stack}>
            <section className={styles.panel} aria-labelledby="sources-heading">
              <p className={styles.stepLabel}>Step 1</p>
              <h2 id="sources-heading" className={styles.sectionTitle}>
                Connect your sources
              </h2>
              <p className={styles.sectionCopy}>
                Provide the Production URL and the Figma Design System link you
                want Wyndrom to use for this run.
              </p>
              <div className={styles.fieldGrid}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="production-url">
                    Production URL
                  </label>
                  <input
                    id="production-url"
                    className={styles.input}
                    type="url"
                    inputMode="url"
                    placeholder="https://app.example.com/login"
                    value={productionUrl}
                    onChange={(event) => setProductionUrl(event.target.value)}
                    onBlur={() => setProductionUrlTouched(true)}
                    aria-invalid={productionUrlError ? "true" : "false"}
                    aria-describedby={
                      productionUrlError ? "production-url-error" : "production-url-hint"
                    }
                  />
                  <p id="production-url-hint" className={styles.hint}>
                    HTTP and HTTPS URLs are supported. Unsafe local, private,
                    and credentialed targets are blocked.
                  </p>
                  {productionUrlError ? (
                    <p id="production-url-error" className={styles.error}>
                      {productionUrlError}
                    </p>
                  ) : null}
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="figma-link">
                    Figma Design System link
                  </label>
                  <input
                    id="figma-link"
                    className={styles.input}
                    type="url"
                    inputMode="url"
                    placeholder="https://www.figma.com/design/..."
                    value={figmaLink}
                    onChange={(event) => setFigmaLink(event.target.value)}
                    onBlur={() => setFigmaLinkTouched(true)}
                    aria-invalid={figmaLinkError ? "true" : "false"}
                    aria-describedby={figmaLinkError ? "figma-link-error" : "figma-link-hint"}
                  />
                  <p id="figma-link-hint" className={styles.hint}>
                    Supported figma.com design and file links are accepted. The
                    file reference is extracted safely and the access token stays
                    on the server.
                  </p>
                  {figmaLinkError ? (
                    <p id="figma-link-error" className={styles.error}>
                      {figmaLinkError}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            <section className={styles.panel} aria-labelledby="action-heading">
              <p className={styles.stepLabel}>Step 2</p>
              <h2 id="action-heading" className={styles.sectionTitle}>
                What would you like Wyndrom to do?
              </h2>
              <p className={styles.sectionCopy}>
                Analyze is ready now. Reconstruct and Compare &amp; Sync stay
                visible so the workflow can expand without reshaping the entry
                screen later.
              </p>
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
                        <h3 className={styles.actionTitle}>{action.title}</h3>
                        <span className={`${styles.statusPill} ${getStatusClassName(action.id)}`}>
                          {status.statusLabel}
                        </span>
                      </div>
                      <p className={styles.sectionCopy}>{action.description}</p>
                      {status.disabledReason ? (
                        <p className={styles.metaText}>{status.disabledReason}</p>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          <aside className={styles.summaryCard} aria-labelledby="review-heading">
            <p className={styles.stepLabel}>Step 3</p>
            <h2 id="review-heading" className={styles.sectionTitle}>
              Review and start
            </h2>
            <p className={styles.sectionCopy}>
              Confirm the safe run summary before handing the configuration into
              Real Beta analysis.
            </p>
            <div className={styles.summaryList}>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>Production host</span>
                <p className={styles.summaryValue}>{reviewHost}</p>
              </div>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>Production route</span>
                <p className={styles.summaryValue}>{reviewRoute}</p>
              </div>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>Figma source</span>
                <p className={styles.summaryValue}>{reviewFigmaLabel}</p>
              </div>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>Figma file reference</span>
                <p className={styles.summaryValue}>{reviewFigmaReference}</p>
              </div>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>Selected action</span>
                <p className={styles.summaryValue}>Analyze &amp; Audit</p>
              </div>
              <div className={styles.summaryItem}>
                <span className={styles.summaryLabel}>Execution mode</span>
                <p className={styles.summaryValue}>Real Beta</p>
              </div>
            </div>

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
                {isNavigating ? "Opening analysis…" : "Start analysis"}
              </button>
              <a className={styles.ghostButton} href="/analysis">
                Open analysis workspace
              </a>
            </div>

            <div className={styles.liveRegion} aria-live="polite">
              {draftMessage ? <p className={styles.metaText}>{draftMessage}</p> : null}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
