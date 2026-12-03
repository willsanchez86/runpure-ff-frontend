/** Columns & filters modal (player spec §7): draft-based — edits stage into a
 * draft; Apply commits (sort preserved), Reset restores defaults, Cancel/ESC
 * discards. Watched only is session state, not a remembered setting (watch-list
 * spec §4.3). Free agents stays visible-but-disabled (no league). */
"use client";

import { useState } from "react";
import { Modal } from "@/components/overlay/Modal";
import { Tip } from "@/components/overlay/Tip";
import type { SeasonModel } from "@/lib/scoring/types";
import {
  colsKeyFor,
  colsOffered,
  defaultSettings,
  type PosFilter,
  type Settings,
} from "@/lib/settings/model";
import { useSettings } from "@/lib/settings/SettingsProvider";
import { CAT_ORDER, COLS, PRESETS } from "@/features/players/columns";
import pstyles from "@/features/players/players.module.css";
import { useWatchList } from "@/features/watchlist/WatchListProvider";
import styles from "./columns.module.css";

// IDP removed from Phase 1 (owner, 2026-11-17)
const POS_OPTIONS: PosFilter[] = [
  "ALL",
  "QB",
  "RB",
  "WR",
  "TE",
  "K",
  "DEF",
  "FLEX",
];

type Draft = Pick<
  Settings,
  | "posFilter"
  | "teamFilter"
  | "injFilter"
  | "byeFilter"
  | "minGp"
  | "range"
  | "cwkFrom"
  | "cwkTo"
  | "rookieOnly"
  | "compact"
  | "cols"
  | "colsK"
  | "colsDEF"
  | "colsIDP"
>;

/** Every distinct status value among the season's players: roster codes
 * first, then game statuses, each as published. */
function statusOptions(model: SeasonModel): string[] {
  const roster = new Set<string>();
  const game = new Set<string>();
  for (const player of model.players) {
    if (player.rosterStatus) roster.add(player.rosterStatus);
    if (player.gameStatus) game.add(player.gameStatus);
  }
  return [...[...roster].sort(), ...[...game].sort()];
}

/** The modal; mounts only while open. */
export function ColumnsModal({
  model,
  watchedOnly,
  onWatchedOnly,
  onClose,
}: {
  model: SeasonModel;
  watchedOnly: boolean;
  onWatchedOnly: (on: boolean) => void;
  onClose: () => void;
}) {
  const { settings, update } = useSettings();
  const watchList = useWatchList();
  const [draftWatchedOnly, setDraftWatchedOnly] = useState(watchedOnly);
  // edits stage into this draft; nothing applies until Apply commits it
  const [draft, setDraft] = useState<Draft>({
    posFilter: settings.posFilter,
    teamFilter: settings.teamFilter,
    injFilter: settings.injFilter,
    byeFilter: settings.byeFilter,
    minGp: settings.minGp,
    range: settings.range,
    cwkFrom: settings.cwkFrom,
    cwkTo: settings.cwkTo,
    rookieOnly: settings.rookieOnly,
    compact: settings.compact,
    cols: [...settings.cols],
    colsK: [...settings.colsK],
    colsDEF: [...settings.colsDEF],
    colsIDP: [...settings.colsIDP],
  });
  const patch = (changes: Partial<Draft>) => {
    setDraft((prev) => ({ ...prev, ...changes }));
  };

  const activeKey = colsKeyFor(draft.posFilter);
  const offered = colsOffered(activeKey);
  const activeCols = draft[activeKey];
  const byes = [
    ...new Set([...model.teamsByAbbr.values()].map((team) => team.byeWeek)),
  ].sort((first, byeWeek) => first - byeWeek);
  const teams = [...model.teamsByAbbr.values()].sort((first, byeWeek) =>
    first.abbr.localeCompare(byeWeek.abbr),
  );

  const toggleCol = (key: string) => {
    const has = activeCols.includes(key);
    const next = has
      ? activeCols.filter((colKey) => colKey !== key)
      : [...activeCols, key];
    // keep catalog order
    // keep catalog order regardless of toggle order
    const ordered = offered.filter((colKey) => next.includes(colKey));
    patch({ [activeKey]: ordered });
  };

  // Apply commits the whole draft at once; sort survives (PRD)
  const apply = () => {
    update(draft); // sort intentionally untouched (PRD: toggling keeps sort)
    onWatchedOnly(draftWatchedOnly);
    onClose();
  };
  // Reset restores factory defaults into the draft (still needs Apply)
  const reset = () => {
    const factory = defaultSettings(model.playedWeeks);
    setDraftWatchedOnly(false);
    setDraft({
      posFilter: "ALL",
      teamFilter: "ALL",
      injFilter: "ALL",
      byeFilter: "ALL",
      minGp: 0,
      range: "season",
      cwkFrom: 1,
      cwkTo: model.playedWeeks,
      rookieOnly: false,
      compact: false,
      cols: [...factory.cols],
      colsK: [...factory.colsK],
      colsDEF: [...factory.colsDEF],
      colsIDP: [...factory.colsIDP],
    });
  };

  return (
    <Modal label="Columns and filters" onClose={onClose} centered>
      <div className={styles.head}>
        <b>Columns &amp; filters</b>
        <button
          type="button"
          className={styles.close}
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>
      </div>
      <div className={styles.body}>
        <div className={styles.grid}>
          <div>
            <h3>Filters</h3>
            <div className={styles.filters}>
              <label className={styles.field}>
                Position
                <select
                  className={pstyles.select}
                  value={draft.posFilter}
                  onChange={(event) => {
                    patch({ posFilter: event.target.value as PosFilter });
                  }}
                >
                  {POS_OPTIONS.map((posOption) => (
                    <option key={posOption} value={posOption}>
                      {posOption === "ALL" ? "All positions" : posOption}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Team
                <select
                  className={pstyles.select}
                  value={draft.teamFilter}
                  onChange={(event) => {
                    patch({ teamFilter: event.target.value });
                  }}
                >
                  <option value="ALL">All teams</option>
                  {teams.map((team) => (
                    <option key={team.abbr} value={team.abbr}>
                      {team.abbr} — {team.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Injury status
                <select
                  className={pstyles.select}
                  value={draft.injFilter}
                  onChange={(event) => {
                    patch({
                      injFilter: event.target.value,
                    });
                  }}
                >
                  <option value="ALL">Any</option>
                  <option value="HEALTHY">Healthy only</option>
                  {/* the statuses in the data, as published (no list of ours) */}
                  {statusOptions(model).map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Bye week
                <select
                  className={pstyles.select}
                  value={String(draft.byeFilter)}
                  onChange={(event) => {
                    patch({
                      byeFilter:
                        event.target.value === "ALL"
                          ? "ALL"
                          : Number(event.target.value),
                    });
                  }}
                >
                  <option value="ALL">Any</option>
                  {byes.map((byeWeek) => (
                    <option key={byeWeek} value={byeWeek}>
                      Week {byeWeek}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Min games played
                <input
                  type="number"
                  className={pstyles.select}
                  min={0}
                  max={model.playedWeeks}
                  value={draft.minGp}
                  onChange={(event) => {
                    patch({ minGp: Number(event.target.value) });
                  }}
                />
              </label>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={draft.rookieOnly}
                  onChange={(event) => {
                    patch({ rookieOnly: event.target.checked });
                  }}
                />
                Rookies only
              </label>
              <span className={`${styles.check} ${styles.soon}`}>
                <label>
                  <input type="checkbox" disabled /> Free agents
                </label>
                <Tip tip="Needs a first connected league (later phase)" muted>
                  <span className={pstyles.soontag}>soon</span>
                </Tip>
              </span>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={draftWatchedOnly}
                  disabled={watchList.status !== "ready"}
                  onChange={(event) => {
                    setDraftWatchedOnly(event.target.checked);
                  }}
                />
                Watched only
              </label>
              {watchList.status === "error" && (
                <span className={styles.check} role="alert">
                  Couldn&apos;t load your watch list.
                  <button
                    type="button"
                    className={pstyles.linkbtn}
                    onClick={watchList.retry}
                  >
                    Retry
                  </button>
                </span>
              )}
            </div>
            <div className={styles.display}>
              <div className={styles.cft}>Display</div>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={draft.compact}
                  onChange={(event) => {
                    patch({ compact: event.target.checked });
                  }}
                />
                Compact rows
              </label>
              <p className={styles.note}>Projections — coming later.</p>
            </div>
          </div>
          <div>
            <h3>Columns</h3>
            <div className={styles.view}>
              <div className={styles.cft}>View preset</div>
              <div className={styles.viewrow}>
                {Object.entries(PRESETS).map(([name, keys]) => (
                  <button
                    key={name}
                    type="button"
                    className={pstyles.pill}
                    onClick={() => {
                      patch({
                        [activeKey]: offered.filter((colKey) =>
                          keys.includes(colKey),
                        ),
                      });
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
            {/* checkboxes grouped by category, limited to the position's columns */}
            {CAT_ORDER.map((cat) => {
              const inCat = offered.filter(
                (colKey) => COLS[colKey]?.cat === cat,
              );
              if (!inCat.length) return null;
              return (
                <div key={cat} className={styles.cat}>
                  <div className={styles.cft}>{cat}</div>
                  <div className={styles.cols}>
                    {inCat.map((colKey) => (
                      <label key={colKey} className={styles.col}>
                        <input
                          type="checkbox"
                          checked={activeCols.includes(colKey)}
                          onChange={() => {
                            toggleCol(colKey);
                          }}
                        />
                        {COLS[colKey]?.lab}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className={styles.actions}>
          <button type="button" className={pstyles.btn} onClick={reset}>
            Reset to defaults
          </button>
          <span style={{ marginLeft: "auto" }} />
          <button type="button" className={pstyles.btn} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={`${pstyles.btn} ${pstyles.btnPrimary}`}
            onClick={apply}
          >
            Apply
          </button>
        </div>
      </div>
    </Modal>
  );
}
