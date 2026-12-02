/** Sends signIn with automatic retries (accounts spec §5.3). */
import type { Me } from "@/lib/api/contract";
import { GqlError } from "@/lib/api/gql";
import { dataSource } from "@/lib/api/sources";
import { signInText, type SignInKey } from "./signInRecord";

const WAITS_MS = [1_000, 2_000, 4_000];

/** Network failures, timeouts and 5xx are worth retrying; refusals are not. */
function canRetry(error: unknown): boolean {
  if (!(error instanceof GqlError) || error.status === null) return true;
  return error.status >= 500;
}

const wait = (waitMs: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, waitMs);
  });

/** Tries until it works, the waits run out, or this sign-in has ended. */
async function attempt(isCurrent: () => boolean): Promise<Me> {
  for (let tries = 0; ; tries += 1) {
    // the request carries whoever is signed in now, so it must still be them
    if (!isCurrent()) throw new Error("This sign-in has ended.");
    try {
      return await dataSource.signIn();
    } catch (error) {
      const waitMs = WAITS_MS.at(tries);
      if (waitMs === undefined || !canRetry(error)) throw error;
      await wait(waitMs);
    }
  }
}

interface RunningCall {
  /** Which sign-in this call is for. */
  signIn: string;
  result: Promise<Me>;
}

let running: RunningCall | null = null;

/** One call at a time. A second caller for the same sign-in shares the first
 * one's result; a different sign-in waits its turn and never gets that result.
 * Retries stop once `isCurrent` says the sign-in has ended. */
export function recordSignIn(
  signIn: SignInKey,
  isCurrent: () => boolean,
): Promise<Me> {
  const key = signInText(signIn);
  if (running?.signIn === key) return running.result;
  const previous: Promise<unknown> = running?.result ?? Promise.resolve();
  const result = previous
    .catch(() => undefined)
    .then(() => attempt(isCurrent))
    .finally(() => {
      // a later sign-in may already have taken this one's place
      if (running?.result === result) running = null;
    });
  running = { signIn: key, result };
  return result;
}
