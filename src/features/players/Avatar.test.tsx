/** Player avatar (player spec §6.1, §11; tracker F04): the headshot over an
 * initials disc; initials alone when there is no allowed photo or it fails. */
import { fireEvent, render } from "@testing-library/react";
import { expect, test } from "vitest";
import { allowedHeadshot } from "@/lib/headshots";
import { Avatar, avatarHue } from "./Avatar";

const NFL_URL =
  "https://static.www.nfl.com/image/private/f_auto,q_auto/league/abc123";

test("an allowed headshot renders as a decorative image over the initials", () => {
  const { container } = render(
    <Avatar
      name="Patrick Mahomes"
      id="00-0033873"
      size={72}
      headshotUrl={NFL_URL}
    />,
  );
  const img = container.querySelector("img");
  expect(img).not.toBeNull();
  expect(img).toHaveAttribute("alt", "");
  expect(img).toHaveAttribute("loading", "lazy");
  expect(img?.getAttribute("src")).toContain(encodeURIComponent(NFL_URL));
  expect(container).toHaveTextContent("PM");
});

test("no headshot, a disallowed host or plain http show initials only", () => {
  for (const headshotUrl of [
    null,
    "https://evil.example.com/image/x.png",
    "http://static.www.nfl.com/image/x.png",
  ]) {
    const { container, unmount } = render(
      <Avatar name="Kansas City" id="DEF-KC" headshotUrl={headshotUrl} />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container).toHaveTextContent("KC");
    unmount();
  }
});

test("a photo that fails to load falls back to initials", () => {
  const { container } = render(
    <Avatar name="Travis Kelce" id="00-0030506" headshotUrl={NFL_URL} />,
  );
  const img = container.querySelector("img");
  expect(img).not.toBeNull();
  if (img) fireEvent.error(img);
  expect(container.querySelector("img")).toBeNull();
  expect(container).toHaveTextContent("TK");
});

test("the initials hue is a stable number for non-numeric nflverse ids", () => {
  const hue = avatarHue("00-0033873");
  expect(Number.isFinite(hue)).toBe(true);
  expect(hue).toBeGreaterThanOrEqual(0);
  expect(hue).toBeLessThan(360);
  expect(avatarHue("00-0033873")).toBe(hue);
});

test("allowedHeadshot accepts only https on the listed hosts and paths", () => {
  expect(allowedHeadshot(NFL_URL)).toBe(NFL_URL);
  expect(
    allowedHeadshot("https://a.espncdn.com/i/headshots/nfl/players/full/1.png"),
  ).not.toBeNull();
  expect(allowedHeadshot("https://static.www.nfl.com/other/x.png")).toBeNull();
  expect(
    allowedHeadshot("https://static.www.nfl.com:8443/image/x.png"),
  ).toBeNull();
  expect(allowedHeadshot("javascript:alert(1)")).toBeNull();
  expect(allowedHeadshot("")).toBeNull();
  expect(allowedHeadshot(undefined)).toBeNull();
});
