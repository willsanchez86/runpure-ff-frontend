/** The watch-list star (watch-list spec §4.1): a toggle button. The shape and
 * the label say whether it is on, not the color alone. */
"use client";

import { useWatchList } from "./WatchListProvider";

/** A star for one player or team defense. */
export function StarButton({
  playerId,
  name,
  className,
}: {
  playerId: string;
  name: string;
  /** The look; the caller's own icon-button style. */
  className?: string | undefined;
}) {
  const { watched, status, isBusy, toggle } = useWatchList();
  const on = watched.has(playerId);
  const label =
    status === "ready"
      ? `${on ? "Remove" : "Add"} ${name} ${on ? "from" : "to"} watch list`
      : status === "error"
        ? "Your watch list couldn't be loaded"
        : "Loading your watch list";
  return (
    <button
      type="button"
      className={className}
      aria-pressed={on}
      aria-label={label}
      aria-busy={isBusy(playerId)}
      disabled={status !== "ready"}
      onClick={(event) => {
        // a star in a clickable row must not also open the card
        event.stopPropagation();
        toggle(playerId, name);
      }}
    >
      {on ? "★" : "☆"}
    </button>
  );
}
