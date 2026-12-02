/** A server that accepts a request and never answers (accounts spec §2, §6.4):
 * the real account query and request code, with only fetch faked. */
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { QueryProvider } from "@/lib/api/QueryProvider";
import { queryClient } from "@/lib/api/queryClient";
import { AccountGate } from "./AccountGate";

vi.mock("@/lib/api/sources", async () => {
  const { liveApiSource } = await import("@/lib/api/apiSource");
  return { dataSource: liveApiSource };
});
vi.mock("./AuthProvider", () => ({ useAuth: () => ({ recording: false }) }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://test.local/graphql");
  // the real one doesn't follow the fake clock
  vi.spyOn(AbortSignal, "timeout").mockImplementation((waitMs) => {
    const controller = new AbortController();
    setTimeout(() => {
      controller.abort(new DOMException("too slow", "TimeoutError"));
    }, waitMs);
    return controller.signal;
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason as Error);
          });
        }),
    ),
  );
});
afterEach(() => {
  queryClient.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

test("a server that never answers ends in the can't-check screen after 10 seconds", async () => {
  const { container } = render(
    <QueryProvider>
      <AccountGate>
        <p>the app</p>
      </AccountGate>
    </QueryProvider>,
  );
  await act(() => vi.advanceTimersByTimeAsync(9_900));
  expect(container).toBeEmptyDOMElement();
  await act(() => vi.advanceTimersByTimeAsync(200));
  expect(
    screen.getByRole("heading", { name: "Couldn't check your account" }),
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledOnce();
});
