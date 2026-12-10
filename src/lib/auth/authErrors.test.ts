/** Every approved sign-in message (accounts spec §6, v1.4); Firebase's own text never shows. */
import { expect, test } from "vitest";
import { GqlError } from "@/lib/api/gql";
import {
  GOOGLE_DIDNT_FINISH,
  LINK_EXPIRED,
  OFFLINE,
  OUR_SIDE,
  apiMessage,
  firebaseMessage,
  isCancelled,
  linkProblem,
} from "./authErrors";

const firebase = (code: string) => ({
  code,
  message: `Firebase: Error (${code}).`,
});

test.each([
  ["auth/network-request-failed", OFFLINE],
  [
    "auth/too-many-requests",
    "Too many sign-in attempts. Wait a few minutes, then try again.",
  ],
  [
    "auth/quota-exceeded",
    "We can't send more sign-in emails right now. Use Google, or try again tomorrow.",
  ],
  ["auth/user-disabled", "This account has been disabled."],
  ["auth/expired-action-code", LINK_EXPIRED],
  ["auth/invalid-action-code", LINK_EXPIRED],
  [
    "auth/web-storage-unsupported",
    "This browser is blocking sign-in. Allow cookies for this site, or use another browser.",
  ],
  ["auth/unauthorized-domain", OUR_SIDE],
  ["auth/operation-not-allowed", OUR_SIDE],
  ["auth/internal-error", OUR_SIDE],
  ["auth/something-new", GOOGLE_DIDNT_FINISH],
])("%s shows its message", (code, message) => {
  const shown = firebaseMessage(firebase(code), GOOGLE_DIDNT_FINISH);
  expect(shown).toBe(message);
  expect(shown).not.toContain("Firebase");
});

test("a closed or replaced popup is a cancellation, not an error", () => {
  expect(isCancelled(firebase("auth/popup-closed-by-user"))).toBe(true);
  expect(isCancelled(firebase("auth/cancelled-popup-request"))).toBe(true);
  expect(isCancelled(firebase("auth/internal-error"))).toBe(false);
});

test("API failures: rate limit, server error, no answer", () => {
  expect(apiMessage(new GqlError("Me", "x", 429, null))).toBe(
    "Too many requests. Wait a minute, then try again.",
  );
  expect(apiMessage(new GqlError("Me", "x", 500, "SIGN_IN_FAILED"))).toBe(
    OUR_SIDE,
  );
  expect(apiMessage(new TypeError("Failed to fetch"))).toBe(OFFLINE);
  expect(apiMessage(new DOMException("signal timed out", "TimeoutError"))).toBe(
    OFFLINE,
  );
});

test("link problems choose the email-link page's view", () => {
  expect(linkProblem(firebase("auth/invalid-email"))).toBe("wrongEmail");
  expect(linkProblem(firebase("auth/network-request-failed"))).toBe("offline");
  expect(linkProblem(firebase("auth/expired-action-code"))).toBe("expired");
  expect(linkProblem(firebase("auth/too-many-requests"))).toBe("other");
  expect(linkProblem(firebase("auth/something-new"))).toBe("expired");
});
