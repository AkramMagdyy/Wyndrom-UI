import React from "react";

import type { Appearance } from "../lib/appearance";

import WyndromLogo from "./wyndrom-logo";
import styles from "./source-connection-scene.module.css";

export default function SourceConnectionScene(props: {
  appearance: Appearance;
  productionValid: boolean;
  figmaValid: boolean;
  productionFocused: boolean;
  figmaFocused: boolean;
  productionPulseKey: number;
  figmaPulseKey: number;
  confirmationPulseKey: number;
  sceneReady: boolean;
}) {
  const connectionState = props.productionValid && props.figmaValid
    ? "connected"
    : props.productionValid || props.figmaValid
      ? "partial"
      : "idle";

  return (
    <div
      className={`${styles.scene} ${props.sceneReady ? styles.sceneReady : ""}`}
      data-connection-state={connectionState}
      data-production-valid={props.productionValid ? "true" : "false"}
      data-figma-valid={props.figmaValid ? "true" : "false"}
      data-production-focused={props.productionFocused ? "true" : "false"}
      data-figma-focused={props.figmaFocused ? "true" : "false"}
      aria-hidden="true"
    >
      <div className={styles.ambientCurves}>
        <div className={`${styles.curve} ${styles.curveLeft}`} />
        <div className={`${styles.curve} ${styles.curveRight}`} />
      </div>

      <svg
        className={styles.network}
        viewBox="0 0 1200 540"
        focusable="false"
        aria-hidden="true"
        data-source-network="cinematic"
      >
        <defs>
          <linearGradient id="production-path" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--path-start)" />
            <stop offset="100%" stopColor="var(--path-end)" />
          </linearGradient>
          <linearGradient id="figma-path" x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="var(--path-start)" />
            <stop offset="100%" stopColor="var(--path-end)" />
          </linearGradient>
          <radialGradient id="core-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--core-glow-strong)" />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
        </defs>

        <g className={styles.basePaths}>
          <path className={`${styles.path} ${styles.pathProductionMain}`} d="M118 198 C236 198, 314 190, 430 220 C512 242, 548 252, 600 252" />
          <path className={`${styles.path} ${styles.pathProductionBranch}`} d="M138 256 C258 256, 346 250, 442 282 C516 308, 552 312, 600 300" />
          <path className={`${styles.path} ${styles.pathProductionUpper}`} d="M172 138 C286 138, 362 156, 460 192 C524 214, 560 224, 600 232" />
          <path className={`${styles.path} ${styles.pathFigmaMain}`} d="M1082 198 C964 198, 886 190, 770 220 C688 242, 652 252, 600 252" />
          <path className={`${styles.path} ${styles.pathFigmaBranch}`} d="M1062 256 C942 256, 854 250, 758 282 C684 308, 648 312, 600 300" />
          <path className={`${styles.path} ${styles.pathFigmaUpper}`} d="M1028 138 C914 138, 838 156, 740 192 C676 214, 640 224, 600 232" />
        </g>

        <g className={styles.endpointGroup}>
          <g className={`${styles.endpoint} ${styles.productionEndpoint}`} data-source-endpoint="production">
            <rect x="92" y="173" width="48" height="32" rx="8" />
            <path d="M104 213 h24" />
            <path d="M98 173 h36" />
          </g>
          <g className={`${styles.endpoint} ${styles.figmaEndpoint}`} data-source-endpoint="figma">
            <rect x="1060" y="172" width="40" height="40" rx="12" />
            <circle cx="1072" cy="184" r="5" />
            <circle cx="1088" cy="184" r="5" />
            <circle cx="1072" cy="200" r="5" />
            <circle cx="1088" cy="200" r="5" />
          </g>
        </g>

        <g className={styles.motifGroup}>
          <g className={`${styles.motif} ${styles.browserMotif}`}>
            <rect x="222" y="116" width="88" height="52" rx="10" />
            <path d="M236 130 h26" />
            <path d="M222 144 h88" />
          </g>
          <g className={`${styles.motif} ${styles.domMotif}`}>
            <circle cx="282" cy="308" r="8" />
            <circle cx="326" cy="284" r="8" />
            <circle cx="372" cy="314" r="8" />
            <path d="M290 308 H318" />
            <path d="M333 288 L364 309" />
          </g>
          <g className={`${styles.motif} ${styles.penMotif}`}>
            <circle cx="886" cy="114" r="8" />
            <circle cx="944" cy="154" r="8" />
            <path d="M894 114 C920 120, 934 132, 944 154" />
            <path d="M886 114 L870 96" />
          </g>
          <g className={`${styles.motif} ${styles.componentMotif}`}>
            <rect x="838" y="286" width="74" height="48" rx="10" />
            <rect x="864" y="268" width="74" height="48" rx="10" />
          </g>
          <g className={`${styles.motif} ${styles.cursorMotif}`}>
            <path d="M186 352 L236 398 L212 406 L220 442 L194 448 L186 414 L164 430 Z" />
          </g>
          <g className={`${styles.motif} ${styles.tokenMotif}`}>
            <rect x="948" y="344" width="18" height="18" rx="5" />
            <rect x="976" y="344" width="18" height="18" rx="5" />
            <rect x="1004" y="344" width="18" height="18" rx="5" />
          </g>
        </g>

        <g
          key={`production-pulse-${props.productionPulseKey}`}
          className={`${styles.pulse} ${styles.pulseProduction} ${props.productionValid ? styles.pulseActive : ""}`}
        >
          <circle cx="122" cy="198" r="4.5" />
        </g>
        <g
          key={`figma-pulse-${props.figmaPulseKey}`}
          className={`${styles.pulse} ${styles.pulseFigma} ${props.figmaValid ? styles.pulseActive : ""}`}
        >
          <circle cx="1078" cy="198" r="4.5" />
        </g>
        <g
          key={`confirmation-pulse-${props.confirmationPulseKey}`}
          className={`${styles.confirmationPulse} ${props.productionValid && props.figmaValid ? styles.confirmationActive : ""}`}
        >
          <circle cx="600" cy="252" r="14" />
        </g>

        <circle className={styles.coreGlow} cx="600" cy="252" r="82" fill="url(#core-glow)" />
      </svg>

      <div className={styles.coreShell} data-wyndrom-core="agent">
        <div className={styles.coreOuter}>
          <div className={styles.coreInner}>
            <div className={styles.coreGrid} aria-hidden="true" />
            <div className={styles.coreLogo}>
              <WyndromLogo appearance={props.appearance} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
