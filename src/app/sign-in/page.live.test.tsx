/** Sign-in page with Firebase configured (accounts spec §6.1, §6.2). */
import { render, screen } from "@testing-library/react";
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

test("busy without a gap from the click to the end, then free again", async () => {
  fake.google.mockResolvedValue(undefined);
  const { rerender } = render(<SignInPage />);
  await userEvent.click(google());
  // Google answered; the session hasn't changed yet
  expect(google()).toBeDisabled();
  fake.status = "registering";
  rerender(<SignInPage />);
  expect(google()).toHaveTextContent("Signing in…");
  // the API refused it
  fake.status = "signedOut";
  fake.problem = "We couldn't sign you in. Try again.";
  rerender(<SignInPage />);
  expect(google()).toBeEnabled();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "We couldn't sign you in. Try again.",
  );
  fake.clearProblem.mockReset();
  await userEvent.click(google());
  expect(fake.clearProblem).toHaveBeenCalledOnce();
});

test.each(["loading", "signedIn"])("%s shows progress", (status) => {
  fake.status = status;
  render(<SignInPage />);
  expect(screen.getByRole("status")).toBeInTheDocument();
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
