/** Modal on the native <dialog> (owner, 2026-11-29): opens as a modal,
 * Escape (the dialog's cancel event) and backdrop clicks call onClose. */
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Modal } from "./Modal";

test("opens as a dialog labelled for screen readers", () => {
  render(
    <Modal label="Player card" onClose={vi.fn()}>
      <button type="button">inside</button>
    </Modal>,
  );
  const dialog = screen.getByRole("dialog", { name: "Player card" });
  expect(dialog).toHaveAttribute("open");
});

test("Escape (cancel) and a backdrop click close it; a click inside doesn't", () => {
  const onClose = vi.fn();
  render(
    <Modal label="Compare" onClose={onClose} centered>
      <button type="button">inside</button>
    </Modal>,
  );
  const dialog = screen.getByRole("dialog", { name: "Compare" });
  fireEvent.click(screen.getByRole("button", { name: "inside" }));
  expect(onClose).not.toHaveBeenCalled();
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(onClose).toHaveBeenCalledTimes(1);
  fireEvent.click(dialog);
  expect(onClose).toHaveBeenCalledTimes(2);
});
