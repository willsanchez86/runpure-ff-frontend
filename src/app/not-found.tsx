/** Not-found page (Next file convention): every unknown URL, or a notFound()
 * call. It follows the common 404 pattern (owner, 2026-11-29; GOV.UK "Page
 * not found", NN/g error-page guidance): the normal app shell stays, a plain
 * heading, the likely cause without blame, and links to the main screens.
 * The root not-found renders inside the root layout only, so it wraps itself
 * in the same guard and shell as the signed-in screens (Next docs,
 * not-found.js). Signed-out visitors go to sign-in, as on any app screen. */
import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/shell/AppShell";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import styles from "./status.module.css";

/** The browser tab title for the 404 page. */
export const metadata: Metadata = {
  title: "Page not found · Fantasy Workbench",
};

/** Shown for any URL the app doesn't have; Next answers it with HTTP 404. */
export default function NotFound() {
  return (
    <RequireAuth>
      <AppShell>
        <section className={styles.notFound} aria-labelledby="not-found-title">
          <h1 id="not-found-title">Page not found</h1>
          <p>If you typed the address, check it&apos;s correct.</p>
          <p>If you followed a link, the page may have moved.</p>
          <ul>
            <li>
              <Link href="/players">Players</Link>
            </li>
            <li>
              <Link href="/nfl">NFL scores and schedule</Link>
            </li>
          </ul>
        </section>
      </AppShell>
    </RequireAuth>
  );
}
