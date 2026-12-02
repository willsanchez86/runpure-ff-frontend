/** Where player headshots may be loaded from (player spec §6.1, tracker F04).
 * The single list behind both `next.config.ts` `images.remotePatterns` and the
 * Avatar's own check, so a URL is only ever requested from an allowed host. */

/** One allowed headshot origin: https host plus a path prefix. */
export interface HeadshotSource {
  hostname: string;
  pathPrefix: string;
}

/** nflverse headshot URLs point at NFL.com, occasionally ESPN (data dictionary). */
export const HEADSHOT_SOURCES: readonly HeadshotSource[] = [
  { hostname: "static.www.nfl.com", pathPrefix: "/image/" },
  { hostname: "a.espncdn.com", pathPrefix: "/i/headshots/" },
];

/** The URL when it is https on an allowed host and path, else null (initials show). */
export function allowedHeadshot(url: string | null | undefined): string | null {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.port !== "") return null;
  const allowed = HEADSHOT_SOURCES.some(
    (source) =>
      parsed.hostname === source.hostname &&
      parsed.pathname.startsWith(source.pathPrefix),
  );
  return allowed ? url : null;
}
