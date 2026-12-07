/** Current-season rule (foundation spec §6.4, v1.1): it matches the backend's (ETL spec D6). */
import { expect, test } from "vitest";
import {
  currentSeason,
  FIRST_SEASON,
  seasonOpenerSwitch,
  seasonsThrough,
} from "./season";

test("the switch is the Wednesday after Labor Day", () => {
  // Labor Day: 2 Sep 2024, 1 Sep 2025, 7 Sep 2026
  expect(seasonOpenerSwitch(2024)).toBe("2024-09-04");
  expect(seasonOpenerSwitch(2025)).toBe("2025-09-03");
  expect(seasonOpenerSwitch(2026)).toBe("2026-09-09");
});

test("before the switch it is last year's season; from the switch, this year's", () => {
  expect(currentSeason(new Date("2026-03-01T12:00:00Z"))).toBe(2025);
  expect(currentSeason(new Date("2026-09-08T16:00:00Z"))).toBe(2025);
  expect(currentSeason(new Date("2026-09-09T16:00:00Z"))).toBe(2026);
  expect(currentSeason(new Date("2026-12-06T12:00:00Z"))).toBe(2026);
});

test("the date is read in New York time", () => {
  // 03:00 UTC on 9 Sep is still 8 Sep (11 PM) in New York
  expect(currentSeason(new Date("2026-09-09T03:00:00Z"))).toBe(2025);
  // 05:00 UTC on 9 Sep is 1 AM on 9 Sep in New York
  expect(currentSeason(new Date("2026-09-09T05:00:00Z"))).toBe(2026);
});

test("seasons run from 2022 to the given season", () => {
  expect(FIRST_SEASON).toBe(2022);
  expect(seasonsThrough(2026)).toEqual([2022, 2023, 2024, 2025, 2026]);
  expect(seasonsThrough(2022)).toEqual([2022]);
  expect(seasonsThrough(2021)).toEqual([]);
});
