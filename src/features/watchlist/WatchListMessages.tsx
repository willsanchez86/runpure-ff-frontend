/** What went wrong with the watch list, in words (watch-list spec §4.1, §4.2). */
"use client";

import styles from "@/features/players/players.module.css";
import { useWatchList } from "./WatchListProvider";

/** A failed load with Retry, or a failed change; nothing when all is well. */
export function WatchListMessages() {
  const { status, failure, retry, dismissFailure } = useWatchList();
  if (status !== "error" && failure === null) return null;
  const failedLoad = status === "error";
  return (
    <div className={`${styles.banner} ${styles.bannerErr}`} role="alert">
      {failedLoad
        ? "Couldn't load your watch list. Stars are off until it loads."
        : failure}
      <button
        type="button"
        className={styles.btn}
        style={{ marginLeft: "auto" }}
        onClick={failedLoad ? retry : dismissFailure}
      >
        {failedLoad ? "Retry" : "Dismiss"}
      </button>
    </div>
  );
}
