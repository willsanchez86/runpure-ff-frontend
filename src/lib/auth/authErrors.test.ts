/** Which message each Firebase error becomes (accounts spec §6). */
import { expect, test } from "vitest";
import { googleMessage, linkProblem, OFFLINE, sendMessage } from "./authErrors";

const firebaseError = (code: string) => ({ code: `auth/${code}` });

test.each([
  [firebaseError("network-request-failed"), OFFLINE],
  [firebaseError("internal-error"), "Google sign-in didn't finish. Try again."],
])("Google: %j", (error, message) => {
  expect(googleMessage(error)).toBe(message);
});

test.each([
  ["network-request-failed", OFFLINE],
  ["invalid-email", "Enter a valid email address."],
  ["internal-error", "We couldn't send the link. Try again."],
  [
    "too-many-requests",
    "We can't send more sign-in emails right now. Use Google, or try again tomorrow.",
  ],
])("sending a link: %s", (code, message) => {
  expect(sendMessage(firebaseError(code))).toBe(message);
});

test.each([
  [firebaseError("invalid-email"), "wrongEmail"],
  [firebaseError("network-request-failed"), "offline"],
  [firebaseError("expired-action-code"), "expired"],
  [firebaseError("invalid-action-code"), "expired"],
  // Firebase's code didn't load
  [new Error("Loading chunk failed"), "offline"],
])("finishing a link: %j", (error, problem) => {
  expect(linkProblem(error)).toBe(problem);
});
