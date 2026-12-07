/** Matchup column (owner, 2026-11-29): which week it shows, and the kickoff
 * label in Eastern time. */
import { expect, test } from "vitest";
import { buildSeason, SAMPLE } from "@/test/fixtures/world";
import { buildSeasonModel } from "@/lib/scoring/engine";
import { defaultSettings } from "@/lib/settings/model";
import { kickoffLabel } from "./cells";
import { matchupWeek } from "./columns";

const model = buildSeasonModel(
  buildSeason(SAMPLE.season),
  { fmt: "ppr", tePrem: false, ptd6: false },
  SAMPLE.season,
);

test("a single-week range shows that week; otherwise the current week", () => {
  const single = {
    ...defaultSettings(model.playedWeeks),
    range: "custom" as const,
    cwkFrom: 4,
    cwkTo: 4,
  };
  expect(matchupWeek({ model, settings: single })).toBe(4);
  const span = {
    ...defaultSettings(model.playedWeeks),
    range: "custom" as const,
    cwkFrom: 4,
    cwkTo: 9,
  };
  expect(matchupWeek({ model, settings: span })).toBe(
    model.isCurrent ? model.currentWeek : null,
  );
  const season = {
    ...defaultSettings(model.playedWeeks),
    range: "season" as const,
  };
  expect(matchupWeek({ model, settings: season })).toBe(
    model.isCurrent ? model.currentWeek : null,
  );
});

test("kickoff shows as Eastern day and time", () => {
  // 18:00 UTC on Sunday 29 Nov 2026 is 1:00 PM Eastern (EST)
  expect(kickoffLabel("2026-11-29T18:00:00Z")).toBe("Sun 1:00PM");
  // 00:15 UTC Tuesday is 8:15 PM Monday Eastern
  expect(kickoffLabel("2026-12-01T01:15:00Z")).toBe("Mon 8:15PM");
});
