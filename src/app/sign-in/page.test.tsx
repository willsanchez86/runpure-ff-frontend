/** Sign-in screen without the Firebase settings (accounts spec §5.6, v1.2): no sign-in is offered. */
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import SignInPage from "./page";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
}));

test("without the Firebase settings it says so and offers no way to sign in", async () => {
  render(
    <AuthProvider>
      <SignInPage />
    </AuthProvider>,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "This build is missing its Firebase settings",
  );
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(replace).not.toHaveBeenCalled();
});
