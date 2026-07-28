"use client";

import React from "react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  APPEARANCE_MEDIA_QUERY,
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
  const nextAppearance = props.appearance === "dark" ? "light" : "dark";
  const isDark = props.appearance === "dark";

  return (
    <button
      type="button"
      className={styles.appearanceToggle}
      onClick={props.onToggle}
      aria-pressed={isDark}
      aria-label={`Switch to ${nextAppearance} appearance`}
    >
      <span className={styles.srOnly}>
        {isDark ? "Dark appearance active" : "Light appearance active"}
      </span>
      <span className={styles.appearanceIcon} aria-hidden="true">
        {isDark ? (
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="M12.2 3.2a1 1 0 0 0-1.1 1.4 7.7 7.7 0 0 1-1 7.7 7.8 7.8 0 0 1-6.8 3.1 1 1 0 0 0-.9 1.6 10.3 10.3 0 1 0 9.8-13.8Z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" focusable="false">
            <circle cx="12" cy="12" r="4.5" />
            <path d="M12 1.8v2.4M12 19.8v2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M1.8 12h2.4M19.8 12h2.4M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7" />
          </svg>
        )}
      </span>
    </button>
  );
}

function SourceInput(props: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  onFocus: () => void;
  error: string | null;
}) {
  const descriptionId = props.error ? `${props.id}-error` : undefined;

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
        onFocus={props.onFocus}
        onBlur={props.onBlur}
        aria-invalid={props.error ? "true" : "false"}
        aria-describedby={descriptionId}
      />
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
  const [productionFocused, setProductionFocused] = useState(false);
  const [figmaFocused, setFigmaFocused] = useState(false);
  const [draftMessage, setDraftMessage] = useState<string | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [productionPulseKey, setProductionPulseKey] = useState(0);
  const [figmaPulseKey, setFigmaPulseKey] = useState(0);
  const [confirmationPulseKey, setConfirmationPulseKey] = useState(0);
  const previousProductionValidRef = useRef(false);
  const previousFigmaValidRef = useRef(false);
  const previousBothValidRef = useRef(false);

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

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const mediaQuery = window.matchMedia(APPEARANCE_MEDIA_QUERY);
    if (mediaQuery.matches && !readStoredAppearance(window.localStorage)) {
      setSceneReady(true);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setSceneReady(true);
    }, 60);

    return () => {
      window.clearTimeout(timeoutId);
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

  const figmaLinkResult = useMemo(() => parseFigmaDesignLink(figmaLink), [figmaLink]);
  const figmaLinkError = figmaLinkTouched && !figmaLinkResult.ok ? figmaLinkResult.error : null;
  const productionValid = productionUrlResult.ok;
  const figmaValid = figmaLinkResult.ok;
  const bothValid = productionValid && figmaValid;

  useEffect(() => {
    const previousValue = previousProductionValidRef.current;
    if (!previousValue && productionValid) {
      setProductionPulseKey((value) => value + 1);
    }

    previousProductionValidRef.current = productionValid;
  }, [productionValid]);

  useEffect(() => {
    const previousValue = previousFigmaValidRef.current;
    if (!previousValue && figmaValid) {
      setFigmaPulseKey((value) => value + 1);
    }

    previousFigmaValidRef.current = figmaValid;
  }, [figmaValid]);

  useEffect(() => {
    const previousValue = previousBothValidRef.current;
    if (!previousValue && bothValid) {
      setConfirmationPulseKey((value) => value + 1);
    }

    previousBothValidRef.current = bothValid;
  }, [bothValid]);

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
          <SourceConnectionScene
            appearance={appearance}
            productionValid={productionValid}
            figmaValid={figmaValid}
            productionFocused={productionFocused}
            figmaFocused={figmaFocused}
            productionPulseKey={productionPulseKey}
            figmaPulseKey={figmaPulseKey}
            confirmationPulseKey={confirmationPulseKey}
            sceneReady={sceneReady}
          />
          <div className={styles.formFrame}>
            <div className={styles.formHalo} aria-hidden="true" />
            <div className={styles.sourceStack}>
              <p className={styles.formEyebrow}>Production meets Design System</p>
              <SourceInput
                id="production-url"
                label="Production URL"
                placeholder="Paste your Production page URL"
                value={productionUrl}
                onChange={setProductionUrl}
                onFocus={() => {
                  setProductionFocused(true);
                  setFigmaFocused(false);
                }}
                onBlur={() => {
                  setProductionUrlTouched(true);
                  setProductionFocused(false);
                }}
                error={productionUrlError}
              />
              <SourceInput
                id="figma-link"
                label="Figma Design System"
                placeholder="Paste your Figma Design System link"
                value={figmaLink}
                onChange={setFigmaLink}
                onFocus={() => {
                  setFigmaFocused(true);
                  setProductionFocused(false);
                }}
                onBlur={() => {
                  setFigmaLinkTouched(true);
                  setFigmaFocused(false);
                }}
                error={figmaLinkError}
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

              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.button}
                  onClick={handleSubmit}
                  disabled={!canStart || isNavigating}
                >
                  {isNavigating ? "Opening analysis…" : "Continue"}
                </button>
              </div>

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
