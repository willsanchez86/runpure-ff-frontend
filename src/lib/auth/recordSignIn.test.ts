/** Retry rules for the sign-in call (accounts spec §5.3), with a fake clock. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GqlError } from "@/lib/api/gql";
import { recordSignIn } from "./recordSignIn";

const signIn = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/sources", () => ({ dataSource: { signIn } }));

const me = { id: "u", isOperator: false };
const signInA = { uid: "a", authTime: "t1" };
const always = () => true;
const down = new TypeError("network");

beforeEach(() => {
  vi.useFakeTimers();
  signIn.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

test("retries after 1, 2 and 4 seconds, then succeeds", async () => {
  signIn.mockRejectedValueOnce(down).mockRejectedValueOnce(down);
  signIn.mockRejectedValueOnce(new GqlError("SignIn", "x", 503));
  signIn.mockResolvedValueOnce(me);
  const result = recordSignIn(signInA, always);
  await vi.advanceTimersByTimeAsync(999);
  expect(signIn).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(signIn).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(signIn).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(4_000);
  await expect(result).resolves.toEqual(me);
});

test("stops after 3 retries", async () => {
  signIn.mockRejectedValue(down);
  const result = recordSignIn(signInA, always);
  const failed = expect(result).rejects.toBe(down);
  await vi.advanceTimersByTimeAsync(60_000);
  await failed;
  expect(signIn).toHaveBeenCalledTimes(4);
});

test.each([401, 403, 429])("does not retry %i", async (status) => {
  signIn.mockRejectedValue(new GqlError("SignIn", "no", status));
  await expect(recordSignIn(signInA, always)).rejects.toBeInstanceOf(GqlError);
  expect(signIn).toHaveBeenCalledTimes(1);
});

test("a second call while one runs shares it", async () => {
  signIn.mockResolvedValue(me);
  await Promise.all([
    recordSignIn(signInA, always),
    recordSignIn(signInA, always),
  ]);
  expect(signIn).toHaveBeenCalledTimes(1);
});

test("another sign-in waits its turn and never gets this one's result", async () => {
  let finishFirst: (value: unknown) => void = () => {};
  signIn.mockReturnValueOnce(
    new Promise((resolve) => {
      finishFirst = resolve;
    }),
  );
  signIn.mockResolvedValueOnce({ id: "b", isOperator: false });
  const first = recordSignIn(signInA, always);
  const second = recordSignIn({ uid: "b", authTime: "t1" }, always);
  await vi.advanceTimersByTimeAsync(0);
  expect(signIn).toHaveBeenCalledTimes(1);
  finishFirst(me);
  await expect(first).resolves.toEqual(me);
  await expect(second).resolves.toEqual({ id: "b", isOperator: false });
  expect(signIn).toHaveBeenCalledTimes(2);
});

test("retries stop when the sign-in ends", async () => {
  signIn.mockRejectedValue(down);
  let current = true;
  const result = recordSignIn(signInA, () => current);
  const failed = expect(result).rejects.toThrow("This sign-in has ended.");
  await vi.advanceTimersByTimeAsync(500);
  current = false;
  await vi.advanceTimersByTimeAsync(60_000);
  await failed;
  expect(signIn).toHaveBeenCalledTimes(1);
});

test("trying again after a failure starts a new round", async () => {
  signIn.mockRejectedValueOnce(new GqlError("SignIn", "no", 403));
  await expect(recordSignIn(signInA, always)).rejects.toBeInstanceOf(GqlError);
  signIn.mockResolvedValueOnce(me);
  await expect(recordSignIn(signInA, always)).resolves.toEqual(me);
});
