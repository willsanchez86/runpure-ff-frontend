/** Structured browser logging (owner, 2026-12-03): one JSON line per event in
 * the console, in the same shape as the backend's src/lib/log.ts. Nothing is
 * sent anywhere: in production these lines stay in the person's own browser. */

/** Field values a log line may carry. */
export type LogValue = string | number | boolean | null;

/** Writes one JSON line: {ts, level, event, ...fields}. Callers pass only
 * non-secret fields: never a token, email, uid, link, header or request body. */
export function logEvent(
  event: string,
  fields: Record<string, LogValue> = {},
  level: "info" | "warn" | "error" = "info",
): void {
  const ts = new Date().toISOString();
  console[level](JSON.stringify({ ts, level, event, ...fields }));
}

/** What identifies an error without quoting it: its name, code and HTTP status.
 * Never the message, which can hold an email, a link or a token. */
export function errorFields(error: unknown): Record<string, LogValue> {
  const name = error instanceof Error ? error.name : typeof error;
  if (typeof error !== "object" || error === null) {
    return { name, code: null, status: null };
  }
  const code = "code" in error ? error.code : null;
  const status = "status" in error ? error.status : null;
  return {
    name,
    // short codes only, like auth/popup-blocked or ACCOUNT_REQUIRED
    code: typeof code === "string" && /^[\w/-]{1,64}$/.test(code) ? code : null,
    status: typeof status === "number" ? status : null,
  };
}
