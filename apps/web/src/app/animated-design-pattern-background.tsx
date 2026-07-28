import React from "react";

import styles from "./animated-design-pattern-background.module.css";

export default function AnimatedDesignPatternBackground() {
  return (
    <div
      className={styles.background}
      aria-hidden="true"
      data-design-background="animated-pattern"
    >
      <div className={styles.gridLayer} />
      <svg className={`${styles.motif} ${styles.motifNorth}`} viewBox="0 0 220 180">
        <g className={styles.lineGroup}>
          <path d="M32 104 C64 44, 122 34, 176 74" />
          <circle cx="32" cy="104" r="6" />
          <circle cx="176" cy="74" r="6" />
          <path d="M64 44 L48 20" />
          <path d="M122 34 L136 10" />
        </g>
      </svg>
      <svg className={`${styles.motif} ${styles.motifEast}`} viewBox="0 0 240 220">
        <g className={styles.lineGroup}>
          <rect x="54" y="42" width="106" height="74" rx="10" />
          <path d="M40 28 h30" />
          <path d="M40 28 v30" />
          <path d="M144 142 h30" />
          <path d="M174 112 v30" />
          <path d="M92 138 h20" />
          <path d="M104 128 v20" />
        </g>
      </svg>
      <svg className={`${styles.motif} ${styles.motifWest}`} viewBox="0 0 220 220">
        <g className={styles.lineGroup}>
          <path d="M52 162 L110 48 L168 162" />
          <circle cx="110" cy="48" r="7" />
          <circle cx="52" cy="162" r="7" />
          <circle cx="168" cy="162" r="7" />
          <path d="M90 88 L130 108" />
        </g>
      </svg>
      <svg className={`${styles.motif} ${styles.motifSouth}`} viewBox="0 0 260 190">
        <g className={styles.lineGroup}>
          <rect x="54" y="62" width="86" height="52" rx="10" />
          <rect x="108" y="88" width="86" height="52" rx="10" />
          <path d="M42 52 h170" />
          <path d="M42 148 h170" />
        </g>
      </svg>
      <svg className={`${styles.motif} ${styles.motifSwatches}`} viewBox="0 0 180 120">
        <g className={styles.lineGroup}>
          <rect x="18" y="28" width="22" height="22" rx="6" />
          <rect x="52" y="28" width="22" height="22" rx="6" />
          <rect x="86" y="28" width="22" height="22" rx="6" />
          <path d="M20 86 h88" />
          <path d="M124 24 v72" />
          <path d="M140 24 v72" />
        </g>
      </svg>
      <div className={styles.ambientNorth} />
      <div className={styles.ambientSouth} />
    </div>
  );
}
