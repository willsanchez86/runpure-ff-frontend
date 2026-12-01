/** Game log (player spec §6.2): season pills 2026→2022; WK · RESULT · OPP ·
 * position stat groups · FPTS · SNP%; cells heat-mapped within their column,
 * polarity position-aware; byes are gap rows; missed weeks show the result,
 * opponent and zeros (owner, 2026-11-29); upcoming weeks are blank
 * rows; every week's OPP carries the opponent's rank in points allowed to the
 * position, e.g. "@ MIA (6th)" (owner, 2026-11-29); traded weeks show the team
 * played for. */
"use client";

import { InfoTip } from "@/components/overlay/InfoTip";
import { Tip } from "@/components/overlay/Tip";
import { SEASONS } from "@/lib/api/sources";
import { opponentMatchup } from "@/lib/scoring/engine";
import type { SeasonModel, WeekEntry, WeekResult } from "@/lib/scoring/types";
import { MatchRank } from "@/features/players/cells";
import pstyles from "@/features/players/players.module.css";
import { useSeasonModel } from "@/features/players/usePlayersModel";
import { logSpec, type LogCol } from "./logSpec";
import styles from "./card.module.css";

/** The tab body: pills + the heat table for the selected season. */
export function GameLog({
  playerId,
  season,
  onSeason,
}: {
  playerId: string;
  season: number;
  onSeason: (year: number) => void;
}) {
  const { model, isLoading } = useSeasonModel(season);
  return (
    <div>
      <div className={styles.pills} role="group" aria-label="Game-log season">
        {[...SEASONS].reverse().map((year) => (
          <button
            key={year}
            type="button"
            className={`${pstyles.pill} ${year === season ? pstyles.pillOn : ""}`}
            aria-pressed={year === season}
            onClick={() => {
              onSeason(year);
            }}
          >
            {year}
          </button>
        ))}
      </div>
      <div style={{ height: 10 }} />
      {isLoading || !model ? (
        <div className={styles.inlineEmpty}>Loading {season}…</div>
      ) : (
        <HeatTable model={model} playerId={playerId} />
      )}
    </div>
  );
}

/** Integer fallback for columns without their own formatter. */
const intFormat = (v: number): string =>
  Number.isInteger(v) ? String(v) : String(Math.round(v));

/** Cell backgrounds for tiers 0-2 (red, yellow, green); the number is always printed. */
const TIER_BG = [
  "rgba(213,81,81,0.38)",
  "rgba(205,178,60,0.32)",
  "rgba(47,174,95,0.42)",
] as const;

/** Each column formats its own value (branch-by-data); null stays a gap. */
const fmtCell = (col: LogCol, v: number | null): string =>
  v == null ? "–" : (col.format ?? intFormat)(v);

/** The team's final score and W/L for a week, or a dash when not final. */
function ResultCell({ res }: { res: WeekResult | undefined }) {
  if (!res) return <span className={pstyles.gap}>—</span>;
  return (
    <>
      <span
        className={`${styles.wl} ${res.wl === "W" ? styles.wlW : res.wl === "L" ? styles.wlL : styles.wlT}`}
      >
        {res.wl}
      </span>{" "}
      <span className="num">
        {res.us}–{res.them}
      </span>
      {res.ot && <span className={styles.otm}> OT</span>}
    </>
  );
}

function HeatTable({
  model,
  playerId,
}: {
  model: SeasonModel;
  playerId: string;
}) {
  const player = model.playerById.get(playerId);
  const weeks = model.weeks.get(playerId);
  const pos = player?.position ?? "WR";
  const spec = logSpec(pos);
  const cols = spec.flatMap(([, cs]) => cs);
  // first column of each stat group gets the visual separator
  const groupStarts = new Set<number>();
  {
    let at = 0;
    for (const [, groupCols] of spec) {
      groupStarts.add(at);
      at += groupCols.length;
    }
  }

  const rows: { week: number; entry: WeekEntry }[] = [];
  if (weeks) {
    for (let week = 1; week <= model.seasonWeeks; week++) {
      const entry = weeks.get(week);
      if (!entry) continue;
      // prior seasons are complete: no upcoming rows
      if (!model.isCurrent && entry.kind === "upcoming") continue;
      rows.push({ week, entry });
    }
  }

  // fixed bands (owner, 2026-11-29): red, yellow, green
  const tierBg = (col: LogCol, value: number | null): string | undefined => {
    if (value == null || !col.tier) return undefined;
    const tier = col.tier(value);
    return tier == null ? undefined : TIER_BG[tier];
  };

  if (!player || !weeks)
    return <div className={styles.inlineEmpty}>No data.</div>;

  return (
    <div className={styles.panelcard}>
      <div className={styles.tw}>
        <table
          className={styles.heatlog}
          aria-label={`${String(model.season)} game log for ${player.name}: result, opponent and per-week stats; played cells graded red, yellow or green on fixed bands; FPTS is not shaded; RANK is the week's rank at the position; each opponent shows its rank in fantasy points allowed to the position; upcoming weeks have blank stats`}
        >
          <thead>
            <tr className="grouprow">
              <th className="blank l" colSpan={3} />
              {spec.map(([gl, gc], i) => (
                <th
                  key={i}
                  className={gl ? "grp" : "blank"}
                  colSpan={gc.length}
                >
                  {gl || "·"}
                </th>
              ))}
            </tr>
            <tr>
              <th className="l">WK</th>
              <th className="l">RESULT</th>
              <th className="l">OPP</th>
              {cols.map((column) => (
                <th
                  key={column.k}
                  className={
                    column.fpts
                      ? "fpts"
                      : column.proj
                        ? styles.projcell
                        : undefined
                  }
                >
                  {column.label}
                  {column.info && (
                    <InfoTip label={column.label}>{column.info}</InfoTip>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ week, entry }) => {
              // byes stay gap rows
              if (entry.kind === "bye") {
                return (
                  <tr key={week} className={styles.gaprow}>
                    <td className="l">Wk {week}</td>
                    <td className="l dim" colSpan={cols.length + 2}>
                      Bye week
                    </td>
                  </tr>
                );
              }
              // a missed week shows the team's result, the opponent and zeros
              // (owner, 2026-11-29); it is still skipped by GP, averages and charts
              if (entry.kind === "missed") {
                return (
                  <tr key={week}>
                    <td className="l" style={{ fontWeight: 600 }}>
                      <Tip tip="Did not play: the team's result, with zeros for this player.">
                        Wk {week}
                      </Tip>
                    </td>
                    <td className="l">
                      <ResultCell
                        res={model.results.get(player.team ?? "")?.get(week)}
                      />
                    </td>
                    <td className="l">
                      {entry.home ? "vs" : "@"} {entry.opponent}{" "}
                      <MatchRank
                        matchup={opponentMatchup(model, entry.opponent, pos)}
                      />
                    </td>
                    {cols.map((column, colIndex) => {
                      const sep = groupStarts.has(colIndex)
                        ? ` ${styles.groupStart}`
                        : "";
                      if (column.proj) {
                        return (
                          <td
                            key={column.k}
                            className={`${styles.projcell}${sep}`}
                          >
                            –
                          </td>
                        );
                      }
                      return (
                        <td
                          key={column.k}
                          className={`${column.fpts ? "fpts" : ""}${sep}`}
                        >
                          <span className="num">
                            {column.rank ? "–" : fmtCell(column, 0)}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              }
              // upcoming rows keep blank stats
              if (entry.kind === "upcoming") {
                return (
                  <tr key={week} className={styles.uprow}>
                    <td className={`l ${styles.wk}`}>
                      <Tip tip="Upcoming: no stats yet.">Wk {week}</Tip>
                    </td>
                    <td className="l">
                      <span className={pstyles.gap}>—</span>
                    </td>
                    <td className="l">
                      {entry.opponent ? (
                        <>
                          {entry.home ? "vs" : "@"} {entry.opponent}{" "}
                          <MatchRank
                            matchup={opponentMatchup(
                              model,
                              entry.opponent,
                              pos,
                            )}
                          />
                        </>
                      ) : (
                        <span className={pstyles.gap}>BYE</span>
                      )}
                    </td>
                    {cols.map((column) => (
                      <td key={column.k}>
                        <span className={pstyles.gap}>–</span>
                      </td>
                    ))}
                  </tr>
                );
              }
              const line = entry.line;
              const res = model.results.get(line.teamPlayedFor)?.get(week);
              // a traded week tags the team actually played for
              const traded = line.teamPlayedFor !== player.team;
              return (
                <tr key={week}>
                  <td className="l" style={{ fontWeight: 600 }}>
                    Wk {week}
                  </td>
                  <td className="l">
                    <ResultCell res={res} />
                  </td>
                  <td className="l">
                    {traded && (
                      <Tip
                        tip={`Played for ${line.teamPlayedFor} that week`}
                        className={styles.tradetag}
                      >
                        {line.teamPlayedFor}
                      </Tip>
                    )}{" "}
                    {line.opponent ? (
                      <>
                        {line.home ? "vs" : "@"} {line.opponent}{" "}
                        <MatchRank
                          matchup={opponentMatchup(model, line.opponent, pos)}
                        />
                      </>
                    ) : (
                      "BYE"
                    )}
                  </td>
                  {cols.map((column, colIndex) => {
                    const sep = groupStarts.has(colIndex)
                      ? ` ${styles.groupStart}`
                      : "";
                    if (column.proj) {
                      return (
                        <td
                          key={column.k}
                          className={`${styles.projcell}${sep}`}
                        >
                          –
                        </td>
                      );
                    }
                    const value = column.fpts
                      ? entry.pts
                      : column.rank
                        ? entry.rank
                        : column.get(line);
                    return (
                      <td
                        key={column.k}
                        className={`${column.fpts ? "fpts" : ""}${sep}`}
                        style={{ background: tierBg(column, value) }}
                      >
                        <span className="num">{fmtCell(column, value)}</span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className={styles.heatnote}>
        RESULT is the team&apos;s final score &amp; W/L that week. Cells are
        graded on fixed bands: red, yellow or green (for interceptions, fumbles,
        sacks and points allowed, fewer is greener). FPTS is not shaded; RANK is
        the week&apos;s rank at the position. The number is always shown, so
        colour is never the only cue. OPP shows the opponent&apos;s current rank
        in fantasy points allowed to this position: red = tough (8th or better),
        green = easy (25th or worse). Upcoming weeks keep blank stats.{" "}
        <span className="dim">PROJ is alpha designed-for stub.</span>
      </div>
    </div>
  );
}
