/** Sign-in page with Firebase configured (accounts spec §6.1, §6.2). */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import SignInPage from "./page";

const fake = vi.hoisted(() => ({
  google: vi.fn(),
  send: vi.fn(),
  status: "signedOut",
  problem: null as string | null,
  clearProblem: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({
    status: fake.status,
    configured: true,
    problem: fake.problem,
    clearProblem: fake.clearProblem,
    signInWithGoogle: fake.google,
  }),
}));
vi.mock("@/lib/auth/emailLink", () => ({
  sendLink: fake.send,
  forgetEmail: vi.fn(),
}));

beforeEach(() => {
  fake.status = "signedOut";
  fake.problem = null;
  fake.clearProblem.mockReset();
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
  fake.google.mockRejectedValueOnce({ code: "auth/missing-or-invalid-nonce" });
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
    "Enter an email address in the correct format, like name@example.com",
  );
  fake.send.mockRejectedValue({ code: "auth/quota-exceeded" });
  await userEvent.type(screen.getByLabelText("Email"), "@x.test");
  await userEvent.click(button);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "We can't send more sign-in emails right now.",
  );
});

test("why the last sign-in ended is shown; a new attempt clears it", async () => {
  fake.problem = "We couldn't sign you in. Try again.";
  render(<SignInPage />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "We couldn't sign you in. Try again.",
  );
  await userEvent.click(google());
  expect(fake.clearProblem).toHaveBeenCalled();
});

test("while the session is checked, a loading message shows instead of a blank page", () => {
  fake.status = "loading";
  render(<SignInPage />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading…");
});

test("the Google button stays busy until sign-in ends", async () => {
  let finish: () => void = () => {};
  fake.google.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  render(<SignInPage />);
  await userEvent.click(google());
  expect(google()).toBeDisabled();
  expect(google()).toHaveTextContent("Signing in…");
  finish();
  await waitFor(() => {
    expect(google()).toBeEnabled();
  });
});
