/** Top bar (foundation spec §10): data-freshness note and the account chip
 * with its menu. Freshness shows a placeholder until the data layer lands
 * (spec §6.3 wires it to the contract's dataFreshness field). */
"use client";

import { MenuPopover } from "@/components/overlay/MenuPopover";
import { Tip } from "@/components/overlay/Tip";
import { useFreshness } from "@/lib/api/hooks";
import { IS_SAMPLE_MODE } from "@/lib/api/sources";
import { useAuth } from "@/lib/auth/AuthProvider";
import styles from "./TopBar.module.css";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Renders the freshness note from the contract's dataFreshness field
 * (foundation spec §6.3): last-load time, amber when older than 24 h. */
function freshnessText(loadedAt: string | null | undefined): {
  text: string;
  stale: boolean;
} {
  if (!loadedAt) return { text: "Data freshness unavailable", stale: true };
  const at = new Date(loadedAt);
  // stale = older than the daily 06:00 ET run should ever leave it
  const stale = Date.now() - at.getTime() > DAY_MS;
  const when = at.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  });
  const prefix = IS_SAMPLE_MODE ? "Sample data" : "NFL data";
  return { text: `${prefix} · updated ${when} ET`, stale };
}

/** The freshness note (always visible, foundation spec §10). */
function FreshNote() {
  const freshness = useFreshness();
  const { text, stale } = freshnessText(freshness.data?.statsLoadedAt);
  const note = (
    <span className={stale ? `${styles.fresh} ${styles.stale}` : styles.fresh}>
      <span className={styles.dot} aria-hidden />
      <span className={styles.freshTxt}>
        {text}
        {stale ? " · stale" : ""}
      </span>
    </span>
  );
  if (!stale) return note;
  return (
    <Tip tip="Data is older than 24 hours: the daily 06:00 Eastern load hasn't run since.">
      {note}
    </Tip>
  );
}

/** Sticky bar above every screen; collapses per the prototype's breakpoints. */
export function TopBar() {
  const { user, signOutUser } = useAuth();

  // initials from the first letters of up to two name parts
  const initials = (user?.name ?? "?")
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className={styles.topbar}>
      <FreshNote />
      <span className={styles.spacer} />
      <MenuPopover
        align="end"
        triggerClassName={styles.acct}
        panelClassName={styles.menu}
        trigger={
          <>
            <span className={styles.avatar} aria-hidden>
              {initials}
            </span>
            <span className={styles.who}>
              {user?.name}
              <small>{user?.email}</small>
            </span>
          </>
        }
      >
        <div className={styles.menuHead}>
          <b>{user?.name}</b>
          <small>{user?.email}</small>
        </div>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            void signOutUser();
          }}
        >
          Sign out
        </button>
      </MenuPopover>
    </header>
  );
}
