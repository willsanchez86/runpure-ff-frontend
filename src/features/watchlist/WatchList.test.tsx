/** Star behavior (watch-list spec §4.1, §4.2; WL-11, WL-13, WL-14): optimistic
 * change, rollback, replies out of order, a failed load, and an account change. */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";
import { StarButton } from "./StarButton";
import { WatchListMessages } from "./WatchListMessages";
import { useWatchList, WatchListProvider } from "./WatchListProvider";

const fake = vi.hoisted(() => ({
  accountId: "ana",
  watchList: vi.fn<() => Promise<string[]>>(),
  setWatched: vi.fn<(id: string, on: boolean) => Promise<string[]>>(),
}));
vi.mock("@/lib/api/hooks", () => ({
  useMe: () => ({ data: { id: fake.accountId, isOperator: false } }),
}));
vi.mock("@/lib/api/sources", () => ({
  dataSource: {
    watchList: () => fake.watchList(),
    setWatched: (id: string, on: boolean) => fake.setWatched(id, on),
  },
}));

/** A promise the test settles by hand. */
function deferred<Value>() {
  let resolve!: (value: Value) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Value>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function Names() {
  const { status, watched } = useWatchList();
  return (
    <p>
      {status}: {[...watched].sort().join(",")}
    </p>
  );
}

function app(client: QueryClient) {
  return (
    <QueryClientProvider client={client}>
      <WatchListProvider>
        <StarButton playerId="p1" name="Ann One" />
        <StarButton playerId="DEF-KC" name="Kansas City Chiefs" />
        <WatchListMessages />
        <Names />
      </WatchListProvider>
    </QueryClientProvider>
  );
}

let client: QueryClient;
const show = () => render(app(client));
const star = (name: RegExp) => screen.getByRole("button", { name });

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  fake.accountId = "ana";
  fake.watchList.mockReset().mockResolvedValue([]);
  fake.setWatched.mockReset().mockImplementation((id) => Promise.resolve([id]));
});

test("WL-11: a star is a labelled toggle that is remembered by the API", async () => {
  fake.watchList.mockResolvedValue(["DEF-KC"]);
  show();
  await screen.findByText("ready: DEF-KC");
  expect(star(/Remove Kansas City Chiefs from watch list/)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(star(/Add Ann One to watch list/)).toHaveTextContent("☆");

  await userEvent.click(star(/Add Ann One/));
  await screen.findByText("ready: DEF-KC,p1");
  expect(star(/Remove Ann One from watch list/)).toHaveTextContent("★");
  expect(fake.setWatched).toHaveBeenCalledExactlyOnceWith("p1", true);

  await userEvent.click(star(/Remove Kansas City Chiefs/));
  await screen.findByText("ready: p1");
  expect(fake.setWatched).toHaveBeenLastCalledWith("DEF-KC", false);
});

test("a click changes the star at once, and clicks while it is sent are ignored", async () => {
  const reply = deferred<string[]>();
  fake.setWatched.mockReturnValue(reply.promise);
  show();
  await screen.findByText("ready:");
  await userEvent.click(star(/Add Ann One/));
  expect(screen.getByText("ready: p1")).toBeInTheDocument();
  expect(star(/Ann One/)).toHaveAttribute("aria-busy", "true");
  await userEvent.click(star(/Ann One/));
  await userEvent.click(star(/Ann One/));
  expect(fake.setWatched).toHaveBeenCalledOnce();
  await act(async () => {
    reply.resolve(["p1"]);
    await reply.promise;
  });
  await waitFor(() => {
    expect(star(/Ann One/)).toHaveAttribute("aria-busy", "false");
  });
  expect(screen.getByText("ready: p1")).toBeInTheDocument();
});

test("a star never triggers the row it sits in", async () => {
  const rowClicked = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <WatchListProvider>
        <div onClick={rowClicked}>
          <StarButton playerId="p1" name="Ann One" />
        </div>
      </WatchListProvider>
    </QueryClientProvider>,
  );
  await userEvent.click(
    await screen.findByRole("button", { name: /Add Ann One/ }),
  );
  expect(fake.setWatched).toHaveBeenCalledOnce();
  expect(rowClicked).not.toHaveBeenCalled();
});

test("WL-13: a failed change goes back, says so, and reloads the saved list", async () => {
  fake.setWatched.mockRejectedValue(new Error("offline"));
  show();
  await screen.findByText("ready:");
  await userEvent.click(star(/Add Ann One/));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn't add Ann One",
  );
  expect(screen.getByText("ready:")).toBeInTheDocument();
  await waitFor(() => {
    expect(fake.watchList).toHaveBeenCalledTimes(2);
  });
  await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("WL-13: a change that failed here but was saved there shows as saved", async () => {
  fake.watchList.mockResolvedValueOnce([]).mockResolvedValue(["p1"]);
  fake.setWatched.mockRejectedValue(new Error("timed out"));
  show();
  await screen.findByText("ready:");
  await userEvent.click(star(/Add Ann One/));
  await screen.findByText("ready: p1");
});

test("WL-13: replies that arrive out of order leave the newest state", async () => {
  const first = deferred<string[]>();
  const second = deferred<string[]>();
  fake.setWatched
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  show();
  await screen.findByText("ready:");
  await userEvent.click(star(/Add Ann One/));
  await userEvent.click(star(/Add Kansas City Chiefs/));
  await act(async () => {
    second.resolve(["DEF-KC"]);
    await second.promise;
  });
  // the older request answers last and must not undo the newer change
  await act(async () => {
    first.resolve(["p1"]);
    await first.promise;
  });
  expect(screen.getByText("ready: DEF-KC,p1")).toBeInTheDocument();
});

test("WL-13: a list read that started before a change does not undo it", async () => {
  fake.watchList.mockResolvedValueOnce([]);
  show();
  await screen.findByText("ready:");
  const oldRead = deferred<string[]>();
  fake.watchList.mockReturnValueOnce(oldRead.promise).mockResolvedValue(["p1"]);
  act(() => {
    void client.invalidateQueries({ queryKey: ["watchList"] });
  });
  await userEvent.click(star(/Add Ann One/));
  await act(async () => {
    oldRead.resolve([]); // what the server held before the change
    await oldRead.promise;
  });
  await waitFor(() => {
    expect(fake.watchList).toHaveBeenCalledTimes(3);
  });
  expect(screen.getByText("ready: p1")).toBeInTheDocument();
});

test("WL-13: a failed load is not an empty list: stars are off and Retry loads it", async () => {
  fake.watchList.mockRejectedValueOnce(new Error("down"));
  fake.watchList.mockResolvedValue(["p1"]);
  show();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn't load your watch list",
  );
  for (const button of screen.getAllByRole("button", {
    name: "Your watch list couldn't be loaded",
  }))
    expect(button).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("ready: p1");
});

test("WL-14: another account never sees the last one's list, even from a late reply", async () => {
  const late = deferred<string[]>();
  fake.watchList.mockResolvedValueOnce(["DEF-KC"]).mockResolvedValue([]);
  fake.setWatched.mockReturnValue(late.promise);
  const view = show();
  await screen.findByText("ready: DEF-KC");
  await userEvent.click(star(/Add Ann One/));

  // what AuthProvider does when the Firebase user changes
  client.clear();
  fake.accountId = "ben";
  view.rerender(app(client));
  await screen.findByText("ready:");
  await act(async () => {
    late.resolve(["p1"]);
    await late.promise;
  });
  expect(screen.getByText("ready:")).toBeInTheDocument();
  expect(client.getQueryData(["watchList", "ana"])).toBeUndefined();
});
