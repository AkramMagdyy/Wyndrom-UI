"use client";

import React from "react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  readStoredAppearance,
  resolveAppearance,
  toggleAppearance,
  writeStoredAppearance,
  type Appearance
} from "../lib/appearance";
import AnimatedDesignPatternBackground from "./animated-design-pattern-background";
import SourceConnectionScene from "./source-connection-scene";
import WyndromLogo from "./wyndrom-logo";
import {
  buildAnalysisSetupUrl,
  canSubmitRunSetup,
  clearRunSetupDraft,
  createRunSetupDraft,
  parseFigmaDesignLink,
  readRunSetupDraft,
  validateProductionUrl,
  writeRunSetupDraft,
  type RunSetupDraft,
  type RunSetupAction
} from "../lib/run-setup";
import styles from "./new-run-setup.module.css";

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
      <span className={styles.appearanceTrack} aria-hidden="true">
        <span
          className={`${styles.appearanceOption} ${!isDark ? styles.appearanceOptionActive : ""}`}
        >
          <svg viewBox="0 0 24 24" focusable="false">
            <circle cx="12" cy="12" r="4.5" />
            <path d="M12 1.8v2.4M12 19.8v2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M1.8 12h2.4M19.8 12h2.4M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7" />
          </svg>
        </span>
        <span
          className={`${styles.appearanceOption} ${isDark ? styles.appearanceOptionActive : ""}`}
        >
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="M12.2 3.2a1 1 0 0 0-1.1 1.4 7.7 7.7 0 0 1-1 7.7 7.8 7.8 0 0 1-6.8 3.1 1 1 0 0 0-.9 1.6 10.3 10.3 0 1 0 9.8-13.8Z" />
          </svg>
        </span>
      </span>
      <span className={styles.srOnly}>
        {isDark ? "Dark appearance active" : "Light appearance active"}
      </span>
    </button>
  );
}

function SourceInput(props: {
  id: string;
  icon: React.ReactNode;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error: string | null;
}) {
  const descriptionId = props.error ? `${props.id}-error` : undefined;

  return (
    <div className={styles.field}>
      <div className={styles.fieldRow}>
        <div className={styles.fieldIcon} aria-hidden="true">
          {props.icon}
        </div>
        <div className={styles.fieldBody}>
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
        </div>
      </div>
      {props.error ? (
        <p id={`${props.id}-error`} className={styles.error} role="alert">
          {props.error}
        </p>
      ) : null}
    </div>
  );
}

export default function NewRunSetup(props?: {
  initialProductionUrl?: string;
  initialFigmaLink?: string;
  initialDestinationLink?: string;
  initialSelectedAction?: RunSetupAction;
  heading?: string;
  subheading?: React.ReactNode;
  submitLabel?: string;
  pendingSubmitLabel?: string;
  submitting?: boolean;
  inlineError?: string | null;
  onSubmitDraft?: (draft: RunSetupDraft) => void | Promise<void>;
}) {
  const router = useRouter();
  const [isNavigating, startTransition] = useTransition();
  const [productionUrl, setProductionUrl] = useState(props?.initialProductionUrl ?? "");
  const [figmaLink, setFigmaLink] = useState(props?.initialFigmaLink ?? "");
  const [destinationLink, setDestinationLink] = useState(props?.initialDestinationLink ?? "");
  const [selectedAction, setSelectedAction] = useState<RunSetupAction>(
    props?.initialSelectedAction ?? "ANALYZE"
  );
  const [appearance, setAppearance] = useState<Appearance>("dark");
  const [productionUrlTouched, setProductionUrlTouched] = useState(false);
  const [figmaLinkTouched, setFigmaLinkTouched] = useState(false);
  const [destinationLinkTouched, setDestinationLinkTouched] = useState(false);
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
    setDestinationLink(restored.value.destinationLink ?? "");
    setSelectedAction(restored.value.action);
    setDraftMessage("Previous run setup restored for editing.");
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const storedAppearance = readStoredAppearance(window.localStorage);
    const resolvedAppearance = resolveAppearance({
      storedAppearance,
      prefersDark: false
    });

    setAppearance(resolvedAppearance);
    applyAppearance(resolvedAppearance);
  }, []);

  const productionUrlResult = useMemo(
    () => validateProductionUrl(productionUrl),
    [productionUrl]
  );

  const productionUrlError =
    productionUrlTouched && !productionUrlResult.ok && productionUrlResult.error.includes("Production URL")
      ? productionUrlResult.error
      : null;

  const figmaLinkResult = useMemo(
    () => parseFigmaDesignLink(figmaLink, "Figma Design System"),
    [figmaLink]
  );
  const figmaLinkError = figmaLinkTouched && !figmaLinkResult.ok ? figmaLinkResult.error : null;
  const destinationLinkResult = useMemo(
    () => parseFigmaDesignLink(destinationLink, "Destination Figma File"),
    [destinationLink]
  );
  const destinationLinkError =
    destinationLinkTouched && !destinationLinkResult.ok ? destinationLinkResult.error : null;
  const productionValid = productionUrlResult.ok;
  const figmaValid = figmaLinkResult.ok;
  const destinationValid =
    destinationLink.trim().length > 0 && destinationLinkResult.ok && figmaLinkResult.ok
      ? destinationLinkResult.value.fileKey !== figmaLinkResult.value.fileKey
      : undefined;
  const sameFileError =
    destinationLinkTouched &&
    figmaLinkResult.ok &&
    destinationLinkResult.ok &&
    figmaLinkResult.value.fileKey === destinationLinkResult.value.fileKey
      ? "Destination Figma File must be different from the Figma Design System file."
      : null;

  const draftResult = useMemo(
    () =>
      createRunSetupDraft({
        action: selectedAction,
        productionUrl,
        figmaLink,
        destinationLink
      }),
    [destinationLink, figmaLink, productionUrl, selectedAction]
  );

  const validationIssues = [
    productionUrlTouched && !productionUrlResult.ok ? productionUrlResult.error : null,
    figmaLinkTouched && !figmaLinkResult.ok ? figmaLinkResult.error : null,
    destinationLinkTouched && !destinationLinkResult.ok ? destinationLinkResult.error : null,
    sameFileError,
    selectedAction !== "ANALYZE" ? "Only Analyze & Audit can be started in this MVP." : null
  ].filter((value): value is string => Boolean(value));

  const canStart = canSubmitRunSetup({
    action: selectedAction,
    productionUrl,
    figmaLink,
    destinationLink
  });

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
    setDestinationLinkTouched(true);

    if (!draftResult.ok || typeof window === "undefined") {
      return;
    }

    writeRunSetupDraft(window.sessionStorage, draftResult.value);

    if (props?.onSubmitDraft) {
      void props.onSubmitDraft(draftResult.value);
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
      <AnimatedDesignPatternBackground />
      <div className={styles.shell}>
        <header className={styles.header}>
          <a className={styles.brand} href="/" aria-label="Wyndrom home">
            <WyndromLogo appearance={appearance} priority="quiet" />
            <span className={styles.brandText}>Wyndrom UI</span>
          </a>
          <AppearanceToggle appearance={appearance} onToggle={handleAppearanceToggle} />
        </header>

        <section className={styles.stage} aria-label="Run setup">
          <div className={styles.heroCopy}>
            <h1 className={styles.heading}>
              {props?.heading ?? "Turn your live interface into an editable Figma design."}
            </h1>
            <p className={styles.subheading}>
              {props?.subheading ?? (
                <>
                  Connect the page, your Design System, and the Figma file where{" "}
                  <span className={styles.highlight}>Wyndrom</span> should build the
                  result.
                </>
              )}
            </p>
          </div>

          <SourceConnectionScene
            appearance={appearance}
            productionValid={productionValid}
            figmaValid={figmaValid}
            {...(typeof destinationValid === "boolean"
              ? { destinationValid }
              : {})}
          />

          <div className={styles.formFrame}>
            <div className={styles.sourceStack}>
              <SourceInput
                id="production-url"
                icon={
                  <svg viewBox="0 0 24 24" focusable="false">
                    <circle cx="12" cy="12" r="8.5" />
                    <path d="M3.5 12h17" />
                    <path d="M12 3.5a13 13 0 0 1 0 17" />
                    <path d="M12 3.5a13 13 0 0 0 0 17" />
                  </svg>
                }
                label="Production URL"
                placeholder="https://your-production-app.com"
                value={productionUrl}
                onChange={setProductionUrl}
                onBlur={() => {
                  setProductionUrlTouched(true);
                }}
                error={productionUrlError}
              />
              <SourceInput
                id="figma-link"
                icon={
                  <svg viewBox="0 0 24 24" focusable="false">
                    <path d="M12 3.5 5 7.8 12 12l7-4.2L12 3.5Z" />
                    <path d="M5 11.8 12 16l7-4.2" />
                    <path d="M5 15.8 12 20l7-4.2" />
                  </svg>
                }
                label="Figma Design System"
                placeholder="https://www.figma.com/design/..."
                value={figmaLink}
                onChange={setFigmaLink}
                onBlur={() => {
                  setFigmaLinkTouched(true);
                }}
                error={figmaLinkError}
              />
              <SourceInput
                id="destination-link"
                icon={
                  <svg viewBox="0 0 24 24" focusable="false">
                    <path d="M10 3.5h4a3 3 0 0 1 0 6h-4Z" />
                    <path d="M10 9.5h4a3 3 0 0 1 0 6h-4Z" />
                    <path d="M10 15.5h4a3 3 0 0 1 0 6h-4Z" />
                    <path d="M10 3.5H8a3 3 0 1 0 0 6h2Z" />
                    <path d="M10 9.5H8a3 3 0 1 0 0 6h2Z" />
                  </svg>
                }
                label="Destination Figma File"
                placeholder="https://www.figma.com/design/..."
                value={destinationLink}
                onChange={setDestinationLink}
                onBlur={() => {
                  setDestinationLinkTouched(true);
                }}
                error={destinationLinkError ?? sameFileError}
              />

              {validationIssues.length > 0 ? (
                <div className={styles.validationList}>
                  {validationIssues.map((issue) => (
                    <p key={issue} className={styles.error}>
                      {issue}
                    </p>
                  ))}
                </div>
              ) : null}

              {props?.inlineError ? (
                <div className={styles.validationList}>
                  <p className={styles.error}>{props.inlineError}</p>
                </div>
              ) : null}

              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.button}
                  onClick={handleSubmit}
                  disabled={!canStart || isNavigating || Boolean(props?.submitting)}
                >
                  {props?.submitting
                    ? (props.pendingSubmitLabel ?? "Starting analysis…")
                    : isNavigating
                      ? "Opening workspace…"
                    : (props?.submitLabel ?? "Analyze interface")}
                </button>
              </div>

              <p className={styles.privacyNote}>Your data is private and secure.</p>

              <div className={styles.liveRegion} aria-live="polite">
                {draftMessage ? <p className={styles.metaText}>{draftMessage}</p> : null}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
