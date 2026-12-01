/** Overlay manager (foundation spec §10; ADR-0030) on the browser's native modal
 * <dialog>: the browser moves focus in, makes the page behind inert, closes
 * on Escape and returns focus to the opener on close. Scrim clicks close it
 * too. No document listeners or focus-trap code (owner, 2026-11-29). */
"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import styles from "./overlay.module.css";

/** A modal dialog. `centered` shows a 980px panel (compare/columns); default
 * is the right-side 1060px card panel. */
export function Modal({
  label,
  onClose,
  children,
  centered,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  centered?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  // showModal() is the dialog's only way to open as a modal, so it is called
  // once through the ref (ADR-0030). A layout effect so close() runs before React
  // removes the element, which lets the browser return focus to the opener.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      className={`${styles.dialog} ${centered ? styles.centered : styles.side}`}
      onCancel={(event) => {
        // Escape: let the parent unmount the dialog instead of the browser hiding it
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // a click on the dialog element itself is a click on its backdrop (the scrim)
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.content}>{children}</div>
    </dialog>
  );
}
