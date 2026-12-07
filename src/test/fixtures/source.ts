/** Test double for the app's data source (foundation spec §6.4, v1.1): season data from the world fixture,
 * a watch list kept in memory. Component tests swap it in with vi.mock; the app never imports it. */
import type { DataSource, Freshness } from "@/lib/api/contract";
import { withoutIdp } from "@/lib/api/idp";
import { buildSeason } from "./world";

/** The fixture watch list: in memory, shared by every test in a file. */
const watched = new Set<string>();

/** A data source over the world fixture; freshness is the most recent 06:00 Eastern run. */
export const fixtureSource: DataSource = {
  me: () => Promise.resolve({ id: "zf-test", isOperator: false }),
  signIn: () => Promise.resolve({ id: "zf-test", isOperator: false }),
  seasonData: (season: number) =>
    Promise.resolve(withoutIdp(buildSeason(season))),
  freshness: () => {
    const now = new Date();
    const run = new Date(now);
    run.setUTCHours(11, 0, 0, 0); // 06:00 ET ≈ 11:00 UTC
    if (run.getTime() > now.getTime()) run.setUTCDate(run.getUTCDate() - 1);
    const loadedAt = run.toISOString();
    return Promise.resolve<Freshness>({
      playersLoadedAt: loadedAt,
      statsLoadedAt: loadedAt,
      gamesLoadedAt: loadedAt,
    });
  },
  watchList: () => Promise.resolve([...watched]),
  setWatched: (playerId, isWatched) => {
    if (isWatched) watched.add(playerId);
    else watched.delete(playerId);
    return Promise.resolve([playerId]);
  },
};
