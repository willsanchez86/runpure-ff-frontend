/** Settings are stored per account (foundation spec §8; ADR-0001). */
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { SettingsProvider, useSettings } from "./SettingsProvider";

const fake = vi.hoisted(() => ({ user: { id: "a" } }));
vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({ user: fake.user }),
}));

function Search() {
  const { settings, update } = useSettings();
  return (
    <input
      value={settings.query}
      onChange={(event) => {
        update({ query: event.target.value });
      }}
    />
  );
}
const app = () => (
  <SettingsProvider>
    <Search />
  </SettingsProvider>
);
const search = () => screen.getByRole("textbox");
// the saved settings arrive just after the first render
const settle = () => act(() => Promise.resolve());

beforeEach(() => {
  localStorage.clear();
  fake.user = { id: "a" };
});

test("another account never sees this one's settings; they are kept for its return", async () => {
  const { rerender } = render(app());
  await userEvent.type(search(), "mahomes");
  fake.user = { id: "b" };
  rerender(app());
  await settle();
  expect(search()).toHaveValue("");
  await userEvent.type(search(), "allen");
  fake.user = { id: "a" };
  rerender(app());
  await settle();
  expect(search()).toHaveValue("mahomes");
});

test("a reload restores this account's settings", async () => {
  const { unmount } = render(app());
  await userEvent.type(search(), "kelce");
  unmount();
  render(app());
  await settle();
  expect(search()).toHaveValue("kelce");
});

test("the old browser-wide settings are removed, not adopted", async () => {
  localStorage.setItem("ffw-settings", JSON.stringify({ query: "old" }));
  render(app());
  await settle();
  expect(search()).toHaveValue("");
  expect(localStorage.getItem("ffw-settings")).toBeNull();
});
