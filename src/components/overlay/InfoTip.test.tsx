/** InfoTip (owner, 2026-11-29): the button opens a native popover holding the
 * explanation; the hover/focus preview is CSS only and hidden from screen
 * readers, so the explanation is announced once. */
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { InfoTip } from "./InfoTip";

test("the button targets a popover holding the explanation", () => {
  render(<InfoTip label="WOPR">Weighted Opportunity Rating</InfoTip>);
  const button = screen.getByRole("button", { name: "What is WOPR?" });
  const tip = screen.getByRole("tooltip", { hidden: true });
  expect(tip).toHaveAttribute("popover", "auto");
  expect(button).toHaveAttribute("popovertarget", tip.id);
  expect(tip).toHaveTextContent("Weighted Opportunity Rating");
});

test("the hover preview is hidden from screen readers", () => {
  render(<InfoTip label="WOPR">Weighted Opportunity Rating</InfoTip>);
  const copies = screen.getAllByText("Weighted Opportunity Rating");
  expect(copies).toHaveLength(2);
  expect(
    copies.filter((copy) => copy.getAttribute("aria-hidden") === "true"),
  ).toHaveLength(1);
});
