import React from "react";
import type { Appearance } from "../lib/appearance";

import styles from "./wyndrom-logo.module.css";

export default function WyndromLogo(props: {
  appearance: Appearance;
  priority?: "default" | "quiet";
}) {
  const src =
    props.appearance === "dark"
      ? "/brand/wyndrom-mark-white.svg"
      : "/brand/wyndrom-mark.svg";

  return (
    <span
      className={`${styles.logoShell} ${
        props.priority === "quiet" ? styles.logoShellQuiet : ""
      }`}
      role="img"
      aria-label="Wyndrom"
      data-brand-logo="wyndrom"
    >
      <img
        className={styles.logoImage}
        src={src}
        alt=""
        width="160"
        height="120"
        decoding="async"
      />
    </span>
  );
}
