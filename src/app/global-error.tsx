/** Last-resort error page (Next file convention global-error.js): replaces
 * the root layout when it crashes, so it brings its own <html>, <body>, title
 * and styles (Next docs: global styles don't reach it). */
"use client";

import "../styles/tokens.css";
import "./globals.css";
import styles from "./status.module.css";

/** Shown only when the root layout itself fails; `retry` re-renders it. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Fantasy Workbench: error</title>
        <main className={`${styles.page} ${styles.full}`} role="alert">
          <div className={styles.box}>
            <h1>The app hit an error</h1>
            <p>Something went wrong while loading the app.</p>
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
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
