/** Route guard (foundation spec §2; accounts spec §5.1). */
import { render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { RequireAuth } from "./RequireAuth";

const fake = vi.hoisted(() => ({ status: "loading", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: fake.replace }),
}));
vi.mock("./AuthProvider", () => ({ useAuth: () => ({ status: fake.status }) }));

beforeEach(() => {
  fake.replace.mockReset();
});

test.each([
  ["loading", false, false, false],
  ["signedOut", false, false, true],
  ["registering", false, true, false],
  ["signedIn", true, false, false],
])("%s", (status, app, progress, redirected) => {
  fake.status = status;
  render(
    <RequireAuth>
      <p>the app</p>
    </RequireAuth>,
  );
  expect(screen.queryByText("the app") !== null).toBe(app);
  expect(screen.queryByRole("status") !== null).toBe(progress);
  expect(fake.replace.mock.calls).toEqual(redirected ? [["/sign-in"]] : []);
});
