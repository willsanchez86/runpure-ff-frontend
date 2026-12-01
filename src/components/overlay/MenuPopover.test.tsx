/** MenuPopover: the button controls a native popover menu by id, with no
 * script of its own (owner, 2026-11-29). */
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { MenuPopover } from "./MenuPopover";

test("the button targets its popover menu, which the browser opens and closes", () => {
  render(
    <MenuPopover trigger="Scoring">
      <button type="button">Full PPR</button>
    </MenuPopover>,
  );
  const button = screen.getByRole("button", { name: "Scoring" });
  const menu = screen.getByRole("menu", { hidden: true });
  expect(menu).toHaveAttribute("popover", "auto");
  expect(button).toHaveAttribute("popovertarget", menu.id);
  expect(menu.id).toMatch(/^[a-zA-Z0-9_-]+$/);
});
