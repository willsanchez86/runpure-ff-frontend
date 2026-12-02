/** Sign-in page with Firebase configured (accounts spec §6.1, §6.2). */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi, type Mock } from "vitest";
import SignInPage from "./page";

interface Fake {
  google: Mock;
  send: Mock;
  status: string;
  redirectError: unknown;
}
const fake = vi.hoisted((): Fake => ({
  google: vi.fn(),
  send: vi.fn(),
  status: "signedOut",
  redirectError: null,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({
    status: fake.status,
    configured: true,
    redirectError: fake.redirectError,
    signInWithGoogle: fake.google,
  }),
}));
vi.mock("@/lib/auth/emailLink", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/emailLink")>()),
  sendLink: fake.send,
  forgetEmail: vi.fn(),
}));

beforeEach(() => {
  fake.status = "signedOut";
  fake.redirectError = null;
  fake.google.mockReset().mockReturnValue(new Promise(() => {}));
  fake.send.mockReset().mockResolvedValue(undefined);
});

const google = () =>
  screen.getByRole("button", { name: /Continue with Google|Signing in/ });

test("a double click signs in once; the button is disabled and busy", async () => {
  render(<SignInPage />);
  await userEvent.dblClick(google());
  expect(fake.google).toHaveBeenCalledOnce();
  expect(google()).toBeDisabled();
  expect(google()).toHaveTextContent("Signing in…");
  expect(google()).toHaveAttribute("aria-busy", "true");
  expect(screen.getByRole("status")).toHaveTextContent("Signing in…");
  expect(screen.getByLabelText("Email")).toBeDisabled();
});

test("the button stays busy while the backend registers the sign-in", () => {
  fake.status = "registering";
  render(<SignInPage />);
  expect(google()).toBeDisabled();
});

test("closing the pop-up is not an error; a failure is", async () => {
  fake.google.mockRejectedValueOnce({ code: "auth/popup-closed-by-user" });
  render(<SignInPage />);
  await userEvent.click(google());
  expect(screen.queryByRole("alert")).toBeNull();
  fake.google.mockRejectedValueOnce({ code: "auth/internal-error" });
  await userEvent.click(google());
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Google sign-in didn't finish. Try again.",
  );
});

test("sends a link, then says to check the email", async () => {
  render(<SignInPage />);
  await userEvent.type(screen.getByLabelText("Email"), " a@x.test ");
  await userEvent.click(
    screen.getByRole("button", { name: "Email me a sign-in link" }),
  );
  expect(fake.send).toHaveBeenCalledWith("a@x.test");
  expect(
    screen.getByRole("heading", { name: "Check your email" }),
  ).toBeInTheDocument();
});

test("a bad address is never sent; the daily limit is explained", async () => {
  render(<SignInPage />);
  const button = screen.getByRole("button", {
    name: "Email me a sign-in link",
  });
  await userEvent.type(screen.getByLabelText("Email"), "nope");
  await userEvent.click(button);
  expect(fake.send).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Enter a valid email address.",
  );
  fake.send.mockRejectedValue({ code: "auth/quota-exceeded" });
  await userEvent.type(screen.getByLabelText("Email"), "@x.test");
  await userEvent.click(button);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "We can't send more sign-in emails right now.",
  );
});

test("after Google finishes the button stays busy until the app opens", async () => {
  fake.google.mockResolvedValueOnce(undefined);
  const { rerender } = render(<SignInPage />);
  await userEvent.click(google());
  // Firebase is done, but the session hasn't reported it yet
  expect(google()).toBeDisabled();
  fake.status = "registering";
  rerender(<SignInPage />);
  expect(google()).toBeDisabled();
  // the backend refused the token
  fake.status = "signedOut";
  rerender(<SignInPage />);
  expect(google()).toBeEnabled();
});

test("signing out later starts from a clean form", async () => {
  const { rerender } = render(<SignInPage />);
  await userEvent.type(screen.getByLabelText("Email"), "a@x.test");
  await userEvent.click(
    screen.getByRole("button", { name: "Email me a sign-in link" }),
  );
  // the link was opened in another tab, which signs this one in too
  fake.status = "signedIn";
  rerender(<SignInPage />);
  fake.status = "signedOut";
  rerender(<SignInPage />);
  expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  expect(screen.getByLabelText("Email")).toHaveValue("");
});

test("focus moves to the new heading, and back, but not on first load", async () => {
  render(<SignInPage />);
  expect(document.body).toHaveFocus();
  await userEvent.type(screen.getByLabelText("Email"), "a@x.test");
  await userEvent.click(
    screen.getByRole("button", { name: "Email me a sign-in link" }),
  );
  expect(
    screen.getByRole("heading", { name: "Check your email" }),
  ).toHaveFocus();
  await userEvent.click(
    screen.getByRole("button", { name: "Use a different email" }),
  );
  expect(screen.getByRole("heading", { name: "Sign in" })).toHaveFocus();
});

test("a failed redirect shows its message", async () => {
  fake.redirectError = { code: "auth/internal-error" };
  render(<SignInPage />);
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Google sign-in didn't finish. Try again.",
    );
  });
});
