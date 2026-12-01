/** Drop-down menu on the browser's native popover (ADR-0030): the
 * button opens and closes it with no script, and the browser closes it on
 * Escape or a click outside and draws it above everything else. CSS anchor
 * positioning places it under its button. No document listeners. */
"use client";

import { useId, type ReactNode } from "react";
import styles from "./menupopover.module.css";

/** A button plus its menu panel. `align` picks which edge of the panel lines
 * up with the button. */
export function MenuPopover({
  trigger,
  triggerClassName,
  panelClassName,
  align = "start",
  children,
}: {
  trigger: ReactNode;
  triggerClassName?: string;
  panelClassName?: string;
  align?: "start" | "end";
  children: ReactNode;
}) {
  // useId output can hold characters that aren't valid in an id or CSS name
  const id = `menu${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const anchor = `--${id}`;
  return (
    <>
      <button
        type="button"
        className={triggerClassName}
        popoverTarget={id}
        aria-haspopup="menu"
        style={{ anchorName: anchor }}
      >
        {trigger}
      </button>
      <div
        id={id}
        popover="auto"
        role="menu"
        className={`${styles.panel} ${align === "end" ? styles.end : styles.start} ${panelClassName ?? ""}`}
        style={{ positionAnchor: anchor }}
      >
        {children}
      </div>
    </>
  );
}
