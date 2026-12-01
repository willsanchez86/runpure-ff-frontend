import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
