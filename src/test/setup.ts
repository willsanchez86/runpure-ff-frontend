/** Test setup: jest-dom matchers + DOM cleanup between tests (auto-cleanup
 * needs explicit registration because Vitest globals are off). */
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
});

// jsdom lacks HTMLDialogElement.showModal/close; real browsers provide them
const dialogProto: object = HTMLDialogElement.prototype;
if (!("showModal" in dialogProto)) {
  Object.defineProperties(dialogProto, {
    showModal: {
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    },
  });
}
