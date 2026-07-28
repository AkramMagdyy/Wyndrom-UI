import React from "react";

import styles from "./animated-design-pattern-background.module.css";

export default function AnimatedDesignPatternBackground() {
  return (
    <div
      className={styles.background}
      aria-hidden="true"
      data-design-background="animated-pattern"
    >
      <div className={styles.softMesh} />
      <div className={`${styles.dotField} ${styles.dotFieldLeft}`} />
      <div className={`${styles.dotField} ${styles.dotFieldRight}`} />

      <svg className={`${styles.whisperMark} ${styles.whisperWest}`} viewBox="0 0 120 120">
        <g className={styles.lineGroup}>
          <path d="M24 72 48 48 72 72" />
          <path d="M58 34v52" />
        </g>
      </svg>
      <svg className={`${styles.whisperMark} ${styles.whisperEast}`} viewBox="0 0 120 120">
        <g className={styles.lineGroup}>
          <rect x="34" y="34" width="52" height="52" rx="10" />
          <path d="M50 20v18" />
          <path d="M70 20v18" />
        </g>
      </svg>
      <svg className={`${styles.whisperMark} ${styles.whisperSouthLeft}`} viewBox="0 0 120 120">
        <g className={styles.lineGroup}>
          <path d="M34 78 60 40 86 78" />
        </g>
      </svg>
      <svg className={`${styles.whisperMark} ${styles.whisperSouthRight}`} viewBox="0 0 120 120">
        <g className={styles.lineGroup}>
          <path d="M28 60h64" />
          <path d="M60 28v64" />
        </g>
      </svg>
    </div>
  );
}
