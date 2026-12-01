/** Error boundary for the signed-in screens (Next file convention error.js):
 * a crash inside a screen shows this inside the app shell, so the nav stays
 * and the user can retry or move on (foundation spec §5 error state). */
"use client";

import Link from "next/link";
import styles from "../status.module.css";

/** Replaces the crashed screen; `retry` re-renders it (Next 16.3+). */
export default function ScreenError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  // Server errors carry a digest to match server logs; client errors may not be Error objects
  const digest =
    error instanceof Error && "digest" in error ? String(error.digest) : null;
  return (
    <div className={styles.page} role="alert">
      <div className={styles.box}>
        <h1>This screen hit an error</h1>
        <p>
          Something went wrong while showing this screen. Your settings are
          safe.{digest ? ` Reference: ${digest}.` : ""}
        </p>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primary}
            onClick={() => {
              retry();
            }}
          >
            Try again
          </button>
          <Link className={styles.secondary} href="/players">
            Go to Players
          </Link>
        </div>
      </div>
    </div>
  );
}
