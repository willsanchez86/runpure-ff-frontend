/** Explanation tip (foundation spec §10; ADR-0030; owner 2026-11-29): any
 * element that explains itself on hover does so the same way everywhere.
 * Hover or keyboard focus shows a preview (CSS only); a click or tap opens the
 * explanation as a native popover, which the browser closes on Escape, a
 * second click, or a click or tap anywhere else. The trigger is a button, so
 * it is reachable by keyboard and touch. No React state, DOM queries or
 * document listeners. */
"use client";

import { useId, type ReactNode } from "react";
import styles from "./tip.module.css";

/** Wraps `children` (the visible trigger) with its explanation `tip`. */
export function Tip({
  tip,
  children,
  className,
  label,
  muted,
  align = "start",
}: {
  /** The explanation. */
  tip: ReactNode;
  /** What the reader sees and clicks. */
  children: ReactNode;
  /** Extra class for the trigger button (its look); unstyled by default. */
  className?: string;
  /** Accessible name when the visible content isn't one (e.g. an "i"). */
  label?: string;
  /** Marks a later-phase control: it explains itself but does nothing else. */
  muted?: boolean;
  /** Which side of the trigger the explanation lines up with. */
  align?: "start" | "end";
}) {
  // useId output can hold characters that aren't valid in an id or CSS name
  const id = `tip${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const anchor = `--${id}`;
  const side = align === "end" ? styles.end : styles.start;
  return (
    <span className={styles.wrap}>
      <button
        type="button"
        className={`${styles.trigger} ${className ?? ""}`}
        aria-label={label}
        aria-disabled={muted ? true : undefined}
        popoverTarget={id}
        style={{ anchorName: anchor }}
        onClick={(event) => {
          // opening a tip inside a clickable row or header must not also act on it
          event.stopPropagation();
        }}
      >
        {children}
      </button>
      {/* hover and focus preview: shown by CSS only; screen readers use the popover */}
      <span
        className={`${styles.preview} ${side}`}
        style={{ positionAnchor: anchor }}
        aria-hidden
      >
        {tip}
      </span>
      <span
        id={id}
        popover="auto"
        role="tooltip"
        className={`${styles.bubble} ${side}`}
        style={{ positionAnchor: anchor }}
      >
        {tip}
      </span>
    </span>
  );
}
