/** The watched-only filter on the Players screen, on the world fixture through a test data source
 * (watch-list spec §4.3; WL-12). */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { dataSource } from "@/lib/api/sources";
import { SettingsProvider } from "@/lib/settings/SettingsProvider";
import { PlayersScreen } from "./PlayersScreen";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

// the app's source calls the API; these tests use the fixture source and its season
vi.mock("@/lib/api/sources", async () => {
  const { fixtureSource } = await import("@/test/fixtures/source");
  const { SAMPLE } = await import("@/test/fixtures/world");
  const { seasonsThrough } = await import("@/lib/season");
  return {
    dataSource: fixtureSource,
    CURRENT_SEASON: SAMPLE.season,
    SEASONS: seasonsThrough(SAMPLE.season),
  };
});

function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SettingsProvider>
        <PlayersScreen />
      </SettingsProvider>
    </QueryClientProvider>,
  );
}

/** Opens Columns & filters, sets Watched only, and applies. */
async function setWatchedOnly() {
  await userEvent.click(
    screen.getByRole("button", { name: /Columns & filters/ }),
  );
  const modal = screen.getByRole("dialog", { name: "Columns and filters" });
  await userEvent.click(
    within(modal).getByRole("checkbox", { name: "Watched only" }),
  );
  await userEvent.click(within(modal).getByRole("button", { name: "Apply" }));
}

/** The names in the table's rows. */
const listed = () =>
  screen
    .queryAllByRole("button", { name: /watch list$/ })
    .map((button) => button.getAttribute("aria-label"));

afterEach(async () => {
  for (const id of await dataSource.watchList())
    await dataSource.setWatched(id, false);
  localStorage.clear();
});

test("WL-12: with nothing starred, the filter says so", async () => {
  show();
  await screen.findByText(/players match/);
  await setWatchedOnly();
  expect(
    await screen.findByText("You haven't starred anyone yet"),
  ).toBeInTheDocument();
  expect(screen.queryByText("0 players match", { selector: "b" })).toBeNull();
});

test("WL-12: the filter shows exactly the starred players and team defenses, and counts the missing ones", async () => {
  const season = await dataSource.seasonData(
    (await import("@/lib/api/sources")).CURRENT_SEASON,
  );
  const runner = season.players.find((player) => player.position === "RB");
  const defense = season.players.find((player) => player.position === "DEF");
  if (!runner || !defense) throw new Error("the fixture needs an RB and a DEF");
  for (const id of [runner.id, defense.id, "gone-1"])
    await dataSource.setWatched(id, true);

  show();
  await screen.findByText(/players match/);
  await setWatchedOnly();
  expect(
    await screen.findByText(
      /^2 players match · 1 watched player isn't in the \d{4} list$/,
    ),
  ).toBeInTheDocument();
  expect(listed().sort()).toEqual(
    [runner, defense]
      .map((player) => `Remove ${player.name} from watch list`)
      .sort(),
  );
  // it counts as a filter, combines with the others, and Clear all turns it off
  expect(
    screen.getByRole("button", { name: /Columns & filters\s*1/ }),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "DEF" }));
  await waitFor(() => {
    expect(listed()).toEqual([`Remove ${defense.name} from watch list`]);
  });
  await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
  await waitFor(() => {
    expect(listed().length).toBeGreaterThan(2);
  });
});

test("the filter is session state: it is not in the remembered settings", async () => {
  const view = show();
  await screen.findByText(/players match/);
  await setWatchedOnly();
  await screen.findByText("You haven't starred anyone yet");
  expect(localStorage.getItem("ffw-settings") ?? "").not.toMatch(/watch/i);
  view.unmount();
  show();
  await screen.findByText(/players match/);
  expect(screen.queryByText("You haven't starred anyone yet")).toBeNull();
});

test("the star is on the player card too, and the screen's star follows it", async () => {
  show();
  await screen.findByText(/players match/);
  const firstStar = (
    await screen.findAllByRole("button", { name: /^Add .* list$/ })
  ).at(0);
  const row = firstStar?.closest("tr");
  if (!firstStar || !row) throw new Error("no row");
  const label = firstStar.getAttribute("aria-label") ?? "";
  await userEvent.click(row);
  const card = await screen.findByRole("dialog", { name: /Player card/ });
  await userEvent.click(within(card).getByRole("button", { name: label }));
  await waitFor(() => {
    expect(firstStar).toHaveAttribute("aria-pressed", "true");
  });
});
