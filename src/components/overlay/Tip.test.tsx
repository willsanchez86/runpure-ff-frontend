/** Tip (owner, 2026-11-29): every explanation uses one pattern; the trigger
 * is a button that targets a native popover, and opening it never triggers
 * the row or header it sits in. */
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Tip } from "./Tip";

test("the trigger is a button targeting a popover with the explanation", () => {
  render(<Tip tip="Practice: Limited">QUES</Tip>);
  const trigger = screen.getByRole("button", { name: "QUES" });
  const tip = screen.getByRole("tooltip", { hidden: true });
  expect(tip).toHaveAttribute("popover", "auto");
  expect(trigger).toHaveAttribute("popovertarget", tip.id);
  expect(tip).toHaveTextContent("Practice: Limited");
});

test("a later-phase control is marked disabled but still explains itself", () => {
  render(
    <Tip tip="Watchlist: arrives in a later phase" label="Watchlist" muted>
      ★
    </Tip>,
  );
  expect(screen.getByRole("button", { name: "Watchlist" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("clicking the trigger doesn't reach the clickable row around it", () => {
  const onRowClick = vi.fn();
  render(
    <div onClick={onRowClick}>
      <Tip tip="Played for KC that week">KC</Tip>
    </div>,
  );
  fireEvent.click(screen.getByRole("button", { name: "KC" }));
  expect(onRowClick).not.toHaveBeenCalled();
});
