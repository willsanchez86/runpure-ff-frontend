/** Email-link rules (accounts spec §5.4), with Firebase faked. */
import { beforeEach, expect, test, vi } from "vitest";
import { finishLink, savedEmail, sendLink } from "./emailLink";

const fire = vi.hoisted(() => ({
  sendSignInLinkToEmail: vi.fn(),
  signInWithEmailLink: vi.fn(),
}));
vi.mock("./firebase", () => ({ getFirebaseAuth: () => Promise.resolve({}) }));
vi.mock("@firebase/auth", () => fire);

beforeEach(() => {
  localStorage.clear();
  fire.sendSignInLinkToEmail.mockReset().mockResolvedValue(undefined);
  fire.signInWithEmailLink.mockReset().mockResolvedValue(undefined);
});

test("the link never holds the email; this browser keeps it", async () => {
  await sendLink("a@x.test");
  const settings = fire.sendSignInLinkToEmail.mock.calls[0]?.[2] as {
    url: string;
  };
  expect(settings.url).toBe(`${window.location.origin}/sign-in/email`);
  expect(savedEmail()).toBe("a@x.test");
});

test("nothing is saved when the email couldn't be sent", async () => {
  fire.sendSignInLinkToEmail.mockRejectedValue(new Error("no"));
  await expect(sendLink("a@x.test")).rejects.toThrow();
  expect(savedEmail()).toBeNull();
});

test("finishing forgets the email and removes the code from the address", async () => {
  await sendLink("a@x.test");
  window.history.replaceState(null, "", "/sign-in/email?oobCode=secret");
  await finishLink("a@x.test", window.location.href);
  expect(savedEmail()).toBeNull();
  expect(window.location.href).not.toContain("oobCode");
});
