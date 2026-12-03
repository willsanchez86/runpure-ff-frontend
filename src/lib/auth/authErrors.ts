/** Firebase error → what the person reads (accounts spec §6). */
function codeOf(error: unknown): string {
  return typeof error === "object" && error !== null && "code" in error
    ? String(error.code)
    : "";
}

const OFFLINE = "Can't connect. Check your internet and try again.";

/** The API refused a new sign-in. */
export const SIGN_IN_REFUSED = "We couldn't sign you in. Try again.";

/** The API refused someone who was already signed in. */
export const SESSION_ENDED = "You've been signed out. Sign in again.";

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

/** Google sign-in failed. */
export function googleMessage(error: unknown): string {
  return codeOf(error) === "auth/network-request-failed"
    ? OFFLINE
    : "Google sign-in didn't finish. Try again.";
}

/** The sign-in email couldn't be sent. */
export function sendMessage(error: unknown): string {
  switch (codeOf(error)) {
    case "auth/network-request-failed":
      return OFFLINE;
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/quota-exceeded":
    case "auth/too-many-requests":
      return "We can't send more sign-in emails right now. Use Google, or try again tomorrow.";
    default:
      return "We couldn't send the link. Try again.";
  }
}

/** What the email-link page shows after a failure. */
export type LinkProblem = "wrongEmail" | "expired" | "offline";

/** Why a link couldn't be finished. */
export function linkProblem(error: unknown): LinkProblem {
  switch (codeOf(error)) {
    case "auth/invalid-email":
      return "wrongEmail";
    case "auth/network-request-failed":
      return "offline";
    default:
      return "expired";
  }
}
