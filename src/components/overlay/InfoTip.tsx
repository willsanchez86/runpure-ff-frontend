/** Info tip (foundation spec §10; ADR-0030): a small circled "i" beside a
 * header or label whose explanation follows the shared Tip pattern (hover or
 * focus preview; click or tap opens it). */
"use client";

import type { ReactNode } from "react";
import { Tip } from "./Tip";
import styles from "./infotip.module.css";

/** The "i" button explaining `label` with `children`. */
export function InfoTip({
  label,
  children,
}: {
  /** What the tip explains, for the button's accessible name. */
  label: string;
  /** The explanation. */
  children: ReactNode;
}) {
  return (
    <span className={styles.wrap}>
      <Tip
        tip={children}
        label={`What is ${label}?`}
        className={styles.button}
        align="end"
      >
        i
      </Tip>
    </span>
  );
}
