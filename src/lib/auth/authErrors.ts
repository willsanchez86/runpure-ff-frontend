/** Firebase and API errors → what the person reads (accounts spec §6, v1.4).
 * Firebase's own text is never shown; the console has it. */
import { GqlError } from "@/lib/api/gql";

function codeOf(error: unknown): string {
  return typeof error === "object" && error !== null && "code" in error
    ? String(error.code)
    : "";
}

/** No connection, or no answer in time. */
export const OFFLINE =
  "Can't connect. Check your internet connection and try again.";

/** A setup problem in Firebase, or a server error. */
export const OUR_SIDE = "Something went wrong on our side. Try again later.";

/** The API refused a new sign-in (HTTP 401). */
export const SIGN_IN_REFUSED = "We couldn't sign you in. Try again.";

/** The API refused someone who was already signed in (HTTP 401). */
export const SESSION_ENDED = "Your session has ended. Sign in again.";

/** The sign-in page's own format check failed. */
export const EMAIL_FORMAT =
  "Enter an email address in the correct format, like name@example.com";

/** The sign-in link expired or was already used. */
export const LINK_EXPIRED =
  "This sign-in link has expired or was already used. Send yourself a new one.";

/** The email typed on the link page isn't the one the link was sent to. */
export const WRONG_EMAIL =
  "That email doesn't match the sign-in link. Enter the email the link was sent to.";

/** Google sign-in failed for a reason with no message of its own. */
export const GOOGLE_DIDNT_FINISH = "Google sign-in didn't finish. Try again.";

/** Sending the link failed for a reason with no message of its own. */
export const LINK_NOT_SENT = "We couldn't send the link. Try again.";

/** Firebase codes with a message of their own. */
const FIREBASE: Record<string, string> = {
  "auth/network-request-failed": OFFLINE,
  "auth/too-many-requests":
    "Too many sign-in attempts. Wait a few minutes, then try again.",
  "auth/quota-exceeded":
    "We can't send more sign-in emails right now. Use Google, or try again tomorrow.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/expired-action-code": LINK_EXPIRED,
  "auth/invalid-action-code": LINK_EXPIRED,
  "auth/web-storage-unsupported":
    "This browser is blocking sign-in. Allow cookies for this site, or use another browser.",
  "auth/unauthorized-domain": OUR_SIDE,
  "auth/operation-not-allowed": OUR_SIDE,
  "auth/internal-error": OUR_SIDE,
};

/** True when the person closed the Google pop-up themselves. */
export function isCancelled(error: unknown): boolean {
  const code = codeOf(error);
  return (
    code === "auth/popup-closed-by-user" ||
    code === "auth/cancelled-popup-request"
  );
}

/** True when the browser refused the pop-up. */
export function isPopupBlocked(error: unknown): boolean {
  return codeOf(error) === "auth/popup-blocked";
}

/**
 * The message for a failed Firebase step.
 *
 * @param error - What Firebase rejected with.
 * @param fallback - The message for a code with none of its own.
 */
export function firebaseMessage(error: unknown, fallback: string): string {
  return FIREBASE[codeOf(error)] ?? fallback;
}

/** The message for a failed API request: rate limit, server error, or no answer. */
export function apiMessage(error: unknown): string {
  if (error instanceof GqlError && error.status === 429)
    return "Too many requests. Wait a minute, then try again.";
  if (error instanceof GqlError && error.status !== null) return OUR_SIDE;
  // no response: offline, the API is down, or no answer within 15 seconds
  return OFFLINE;
}

/** What the email-link page shows after a failure. */
export type LinkProblem = "wrongEmail" | "expired" | "offline" | "other";

/** Why a link couldn't be finished. */
export function linkProblem(error: unknown): LinkProblem {
  const code = codeOf(error);
  if (code === "auth/invalid-email") return "wrongEmail";
  if (code === "auth/network-request-failed") return "offline";
  if (
    code === "auth/expired-action-code" ||
    code === "auth/invalid-action-code"
  )
    return "expired";
  // a code with its own message is shown as it is; anything else is an old link
  return code in FIREBASE ? "other" : "expired";
}
