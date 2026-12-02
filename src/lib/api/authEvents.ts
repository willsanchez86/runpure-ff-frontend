/** Tells the auth provider when the API refuses a token or an account
 * (accounts spec §5.5). A small event list, so the request layer doesn't import
 * React code. */

/** One refusal: what was refused, and whose request it was. */
export interface AuthEvent {
  /** unauthorized: the token was refused (401). accountRequired: there is no
   * account (403 ACCOUNT_REQUIRED). */
  kind: "unauthorized" | "accountRequired";
  /** Firebase uid the request was sent for; null when it carried no token.
   * A late answer to an earlier user's request must not affect this one. */
  userId: string | null;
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
