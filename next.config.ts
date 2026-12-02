import type { NextConfig } from "next";
import { HEADSHOT_SOURCES } from "./src/lib/headshots";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Player headshots (player spec §6.1, F04): only the allowed https hosts are
  // optimized; cached 24 h; no redirects followed, since a redirect target is
  // not re-checked against remotePatterns.
  images: {
    remotePatterns: HEADSHOT_SOURCES.map((source) => ({
      protocol: "https" as const,
      hostname: source.hostname,
      pathname: `${source.pathPrefix}**`,
    })),
    minimumCacheTTL: 86400,
    maximumRedirects: 0,
  },
  // The app opens on the Players screen (foundation spec §2). A config redirect
  // is answered before any page renders; temporary (307) so browsers don't
  // cache it forever if "/" later becomes a page of its own.
  redirects() {
    return Promise.resolve([
      { source: "/", destination: "/players", permanent: false },
    ]);
  },
};

export default nextConfig;
