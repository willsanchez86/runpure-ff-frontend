/** The app's data source and seasons (foundation spec §6.4, v1.1): the GraphQL API only.
 * Screens never import a source directly — only the hooks. */
import { liveApiSource } from "./apiSource";
import type { DataSource } from "./contract";
import { withoutIdp } from "./idp";
import { currentSeason, seasonsThrough } from "@/lib/season";

/** The live GraphQL source, with individual defensive players removed from season data. */
export const dataSource: DataSource = {
  ...liveApiSource,
  seasonData: (season: number) =>
    liveApiSource.seasonData(season).then(withoutIdp),
};

/** The season in progress when the app loaded (foundation spec §6.4). */
export const CURRENT_SEASON: number = currentSeason();

/** Seasons the card and list can open: 2022 to the current season (ADR-0006; PE2/PE3). */
export const SEASONS: number[] = seasonsThrough(CURRENT_SEASON);
