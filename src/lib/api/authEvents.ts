/** Tells the auth provider when the API refuses a token or an account. A small
 * event list, so the request layer doesn't import React code. */
export type AuthEvent = "unauthorized" | "accountRequired";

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
