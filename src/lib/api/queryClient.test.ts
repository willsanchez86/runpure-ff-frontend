/** Query retry rule (accounts spec §5.5): the API's refusals are final. */
import { afterEach, expect, test, vi } from "vitest";
import { GqlError } from "./gql";
import { queryClient } from "./queryClient";

afterEach(() => {
  queryClient.clear();
  vi.useRealTimers();
});

test.each([
  [403, 1],
  [429, 1],
  [503, 2],
])("HTTP %i is asked %i time(s)", async (status, calls) => {
  vi.useFakeTimers();
  const queryFn = vi.fn(() => Promise.reject(new GqlError("Me", "x", status)));
  // query() doesn't retry unless asked to, so use the client's own rule
  const retry = queryClient.getDefaultOptions().queries?.retry;
  const asked = queryClient
    .query({ queryKey: ["test", status], queryFn, retry })
    .catch(() => undefined);
  await vi.advanceTimersByTimeAsync(10_000);
  await asked;
  expect(queryFn).toHaveBeenCalledTimes(calls);
});

test("a timeout isn't asked again", async () => {
  vi.useFakeTimers();
  const queryFn = vi.fn(() =>
    Promise.reject(new DOMException("too slow", "TimeoutError")),
  );
  const retry = queryClient.getDefaultOptions().queries?.retry;
  const asked = queryClient
    .query({ queryKey: ["test", "timeout"], queryFn, retry })
    .catch(() => undefined);
  await vi.advanceTimersByTimeAsync(10_000);
  await asked;
  expect(queryFn).toHaveBeenCalledOnce();
});
