import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GqlError } from "@/lib/api/gql";
import { recordSignIn } from "./recordSignIn";

const signIn = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/sources", () => ({ dataSource: { signIn } }));

const me = { id: "u", isOperator: false };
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
  const result = recordSignIn();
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
  const result = recordSignIn();
  const failed = expect(result).rejects.toBe(down);
  await vi.advanceTimersByTimeAsync(60_000);
  await failed;
  expect(signIn).toHaveBeenCalledTimes(4);
});

test.each([401, 403, 429])("does not retry %i", async (status) => {
  signIn.mockRejectedValue(new GqlError("SignIn", "no", status));
  await expect(recordSignIn()).rejects.toBeInstanceOf(GqlError);
  expect(signIn).toHaveBeenCalledTimes(1);
});

test("a second call while one runs shares it", async () => {
  signIn.mockResolvedValue(me);
  await Promise.all([recordSignIn(), recordSignIn()]);
  expect(signIn).toHaveBeenCalledTimes(1);
});
