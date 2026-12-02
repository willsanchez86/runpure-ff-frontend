/** The app's single TanStack Query client (foundation spec §6.3, ADR-0019).
 * Phase 1 data changes once a day, so nothing revalidates in the background:
 * staleness is reported by the API's dataFreshness field, never cache age. */
import { QueryClient } from "@tanstack/react-query";
import { GqlError } from "./gql";

/** One retry, except when the API refused the request (4xx) or took too long:
 * a second full wait would only keep the person waiting. */
function retryOnce(failureCount: number, error: Error): boolean {
  if (error.name === "TimeoutError") return false;
  const status = error instanceof GqlError ? error.status : null;
  const refused = status !== null && status >= 400 && status < 500;
  return !refused && failureCount < 1;
}

/** Shared client; mounted once by QueryProvider, cleared on sign-out. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Infinity,
      refetchOnWindowFocus: false,
      retry: retryOnce,
    },
  },
});

/** Sign-out wipe: a second account in the same browser must never see the
 * first account's data (ADR-0001; called by the auth provider). */
export function clearSessionCache(): void {
  queryClient.clear();
}
