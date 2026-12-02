/** Tells the auth provider when the API refuses a token or an account
 * (accounts spec §5.5). A small event list, so the request layer doesn't import
 * React code. */

/** One refusal: what was refused, and which sign-in's request it was. */
export interface AuthEvent {
  /** unauthorized: the token was refused (401). accountRequired: there is no
   * account (403 ACCOUNT_REQUIRED). */
  kind: "unauthorized" | "accountRequired";
  /** authSession() when the request was sent. A late answer to an earlier
   * sign-in's request must not affect this one, even for the same person. */
  session: number;
}

let session = 0;

/** Identifies the current sign-in. It stays the same when a token refreshes. */
export function authSession(): number {
  return session;
}

/** Called by the auth provider whenever someone signs in or out. */
export function startAuthSession(): void {
  session += 1;
}

type Listener = (event: AuthEvent) => void;

const listeners = new Set<Listener>();

/** Adds a listener; returns the function that removes it. */
export function onAuthEvent(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Called by the request layer. */
export function emitAuthEvent(event: AuthEvent): void {
  for (const listener of listeners) listener(event);
}
