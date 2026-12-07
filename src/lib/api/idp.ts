/** Individual defensive players are out of Phase 1 (owner, 2026-11-17); removed where season data enters
 * the app (foundation spec §6.4). */
import type { SeasonData } from "./contract";

/** Individual defensive player positions. */
const IDP = new Set(["DB", "LB", "DL"]);

/** Removes individual defensive players and their stat lines from a season's data. */
export function withoutIdp(data: SeasonData): SeasonData {
  return {
    ...data,
    players: data.players.filter((player) => !IDP.has(player.position)),
    statLines: data.statLines.filter((line) => !IDP.has(line.position)),
  };
}
