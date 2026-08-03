import React from "react";

import type { Appearance } from "../lib/appearance";

import WyndromLogo from "./wyndrom-logo";
import styles from "./source-connection-scene.module.css";

export default function SourceConnectionScene(props: {
  appearance: Appearance;
  productionValid: boolean;
  figmaValid: boolean;
  destinationValid?: boolean;
}) {
  const destinationConfigured = typeof props.destinationValid === "boolean";
  const destinationConnected = props.destinationValid ?? false;
  const requiredConnectionsValid = props.productionValid && props.figmaValid;
  const connectionState = requiredConnectionsValid
    ? destinationConfigured && !destinationConnected
      ? "partial"
      : "connected"
    : props.productionValid || props.figmaValid || destinationConnected
      ? "partial"
      : "idle";

  return (
    <div
      className={styles.scene}
      data-connection-state={connectionState}
      data-production-valid={props.productionValid ? "true" : "false"}
      data-figma-valid={props.figmaValid ? "true" : "false"}
      data-destination-valid={destinationConnected ? "true" : "false"}
      aria-hidden="true"
    >
      <div className={styles.labelRow}>
        <div className={styles.endpoint} data-source-endpoint="production">
          <span className={styles.endpointIcon}>
            <svg viewBox="0 0 24 24" focusable="false">
              <rect x="4" y="6.5" width="16" height="11" rx="3" />
              <path d="M8 20h8" />
            </svg>
          </span>
          <span className={styles.endpointLabel}>Production UI</span>
        </div>

        <svg
          className={styles.network}
          viewBox="0 0 920 168"
          focusable="false"
          aria-hidden="true"
          data-source-network="minimal"
        >
          <defs>
            <linearGradient id="production-path" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="var(--connection-line-soft)" />
              <stop offset="100%" stopColor="var(--connection-line-strong)" />
            </linearGradient>
            <linearGradient id="figma-path" x1="100%" y1="50%" x2="0%" y2="50%">
              <stop offset="0%" stopColor="var(--connection-line-soft)" />
              <stop offset="100%" stopColor="var(--connection-line-strong)" />
            </linearGradient>
          </defs>

          <g className={styles.guideLayer}>
            <path className={`${styles.path} ${styles.pathLeft}`} d="M36 84 C150 84, 222 84, 322 84" />
            <path className={`${styles.path} ${styles.pathRight}`} d="M598 84 C698 84, 770 84, 884 84" />
            <path className={styles.whisperLeft} d="M66 50 C164 50, 214 68, 322 84" />
            <path className={styles.whisperLeft} d="M66 118 C164 118, 214 100, 322 84" />
            <path className={styles.whisperRight} d="M854 50 C756 50, 706 68, 598 84" />
            <path className={styles.whisperRight} d="M854 118 C756 118, 706 100, 598 84" />
            <circle className={styles.dot} cx="226" cy="84" r="5" />
            <circle className={styles.dot} cx="694" cy="84" r="5" />
          </g>
        </svg>

        <div className={styles.coreShell} data-wyndrom-core="minimal">
          <div className={styles.coreOuter}>
            <div className={styles.coreInner}>
              <div className={styles.coreHalo} />
              <div className={styles.coreLogo}>
                <WyndromLogo appearance={props.appearance} priority="quiet" />
              </div>
            </div>
          </div>
        </div>

        <div className={styles.endpoint} data-source-endpoint="figma">
          <span className={styles.endpointIcon}>
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M10 3.5h4a3 3 0 0 1 0 6h-4Z" />
              <path d="M10 9.5h4a3 3 0 0 1 0 6h-4Z" />
              <path d="M10 15.5h4a3 3 0 0 1 0 6h-4Z" />
              <path d="M10 3.5H8a3 3 0 1 0 0 6h2Z" />
              <path d="M10 9.5H8a3 3 0 1 0 0 6h2Z" />
            </svg>
          </span>
          <span className={styles.endpointLabel}>Figma Design System</span>
        </div>
      </div>
    </div>
  );
}
