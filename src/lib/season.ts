/** The current NFL season and the seasons the app holds (foundation spec §6.4, v1.1; ADR-0006). Copies the
 * backend's rule (ETL spec D6); the backend's CURRENT_SEASON override does not reach it. */

/** The first season the app holds (ADR-0006). */
export const FIRST_SEASON = 2022;

/** Formats a moment as YYYY-MM-DD in New York time. */
function dateInNewYork(moment: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(moment);
}

/** The Wednesday after Labor Day (the first Monday of September) of a year, as YYYY-MM-DD. */
export function seasonOpenerSwitch(year: number): string {
  const septemberFirst = new Date(Date.UTC(year, 8, 1));
  // days from September 1 to the first Monday (getUTCDay: Sunday 0, Monday 1)
  const toMonday = (1 - septemberFirst.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(year, 8, 1 + toMonday + 2))
    .toISOString()
    .slice(0, 10);
}

/**
 * The season in progress at a moment: this year from the Wednesday after Labor Day (New York date),
 * last year before it.
 *
 * @param now - The moment to evaluate; defaults to the current time.
 * @returns The season's year.
 */
export function currentSeason(now: Date = new Date()): number {
  const today = dateInNewYork(now);
  const year = Number(today.slice(0, 4));
  return today >= seasonOpenerSwitch(year) ? year : year - 1;
}

/**
 * Every season from FIRST_SEASON to a given season, oldest first.
 *
 * @param latest - The last season to include.
 * @returns The seasons in order; empty when `latest` is before FIRST_SEASON.
 */
export function seasonsThrough(latest: number): number[] {
  return Array.from(
    { length: Math.max(0, latest - FIRST_SEASON + 1) },
    (_unused, index) => FIRST_SEASON + index,
  );
}
