/** Sends signIn with automatic retries (accounts spec §5.3). */
import type { Me } from "@/lib/api/contract";
import { GqlError } from "@/lib/api/gql";
import { dataSource } from "@/lib/api/sources";

const WAITS_MS = [1_000, 2_000, 4_000];

/** Network failures, timeouts and 5xx are worth retrying; refusals are not. */
function canRetry(error: unknown): boolean {
  if (!(error instanceof GqlError) || error.status === null) return true;
  return error.status >= 500;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

async function attempt(): Promise<Me> {
  for (let tries = 0; ; tries += 1) {
    try {
      return await dataSource.signIn();
    } catch (error) {
      const ms = WAITS_MS.at(tries);
      if (ms === undefined || !canRetry(error)) throw error;
      console.warn(
        `Recording the sign-in failed; retry ${String(tries + 1)} in ${String(ms)} ms:`,
        error,
      );
      await wait(ms);
    }
  }
}

let running: Promise<Me> | null = null;

/** One call at a time: a second caller gets the first caller's result. */
export function recordSignIn(): Promise<Me> {
  running ??= attempt().finally(() => {
    running = null;
  });
  return running;
}
