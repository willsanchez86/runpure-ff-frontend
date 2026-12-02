/** Remembers the last sign-in the backend confirmed, so a reload isn't a new
 * sign-in and a failed one is sent again (accounts spec §5.2). Storage may be
 * blocked; then every load sends, and the database ignores repeats. */
const KEY = "ffw-confirmed-sign-in";

/** One sign-in: who, and when (the token's auth_time). */
export interface SignInKey {
  uid: string;
  authTime: string;
}

/** One text per sign-in, for storing and comparing. */
export function signInText(key: SignInKey): string {
  return `${key.uid}|${key.authTime}`;
}

/** True when the backend has confirmed this sign-in. */
export function isConfirmed(key: SignInKey): boolean {
  try {
    return localStorage.getItem(KEY) === signInText(key);
  } catch {
    return false;
  }
}

/** Saves a confirmed sign-in. */
export function saveConfirmed(key: SignInKey): void {
  try {
    localStorage.setItem(KEY, signInText(key));
  } catch {
    // blocked storage: the next load sends again
  }
}
