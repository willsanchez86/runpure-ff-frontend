import { afterEach, expect, test, vi } from "vitest";
import { errorFields, logEvent } from "./log";

afterEach(() => {
  vi.restoreAllMocks();
});

test("writes one JSON line at the given level", () => {
  const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
  logEvent("auth.test", { status: 401 }, "warn");
  const line = JSON.parse(String(spy.mock.calls[0]?.[0])) as unknown;
  expect(line).toMatchObject({
    level: "warn",
    event: "auth.test",
    status: 401,
  });
});

test("an error's message is never included", () => {
  const error = Object.assign(new Error("secret a@x.test"), {
    code: "auth/popup-blocked",
    status: 403,
  });
  expect(errorFields(error)).toEqual({
    name: "Error",
    code: "auth/popup-blocked",
    status: 403,
  });
});

test.each([["a@x.test"], ["x".repeat(65)], [{ token: "t" }], [42]])(
  "a code that isn't a short code is dropped: %j",
  (code) => {
    expect(errorFields({ code }).code).toBeNull();
  },
);

test.each([[null], [undefined], ["a@x.test"]])("handles %j", (thrown) => {
  expect(JSON.stringify(errorFields(thrown))).not.toContain("a@x.test");
});
