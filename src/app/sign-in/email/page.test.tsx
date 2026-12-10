/** Email-link page (accounts spec §6.3). */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import EmailLinkPage from "./page";

const link = vi.hoisted(() => ({
  isLink: vi.fn(),
  savedEmail: vi.fn(),
  finishLink: vi.fn(),
}));
vi.mock("@/lib/auth/emailLink", () => link);
const auth = vi.hoisted(() => ({
  replace: vi.fn(),
  problem: null as string | null,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: auth.replace }),
}));
vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({
    status: "signedOut",
    configured: true,
    problem: auth.problem,
  }),
}));

beforeEach(() => {
  auth.replace.mockReset();
  auth.problem = null;
  link.isLink.mockReset().mockResolvedValue(true);
  link.savedEmail.mockReset().mockReturnValue(null);
  link.finishLink.mockReset().mockResolvedValue(undefined);
});

test("the same browser finishes with no click", async () => {
  link.savedEmail.mockReturnValue("a@x.test");
  render(<EmailLinkPage />);
  await waitFor(() => {
    expect(link.finishLink).toHaveBeenCalledWith(
      "a@x.test",
      expect.any(String),
    );
  });
  expect(link.finishLink).toHaveBeenCalledOnce();
  expect(screen.getByRole("status")).toHaveTextContent("Signing in…");
});

test("another browser asks for the email; a wrong one is refused", async () => {
  link.finishLink.mockRejectedValueOnce({ code: "auth/invalid-email" });
  render(<EmailLinkPage />);
  await userEvent.type(await screen.findByLabelText("Email"), "b@x.test");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "That email doesn't match the sign-in link. Enter the email the link was sent to.",
  );
  expect(screen.getByLabelText("Email")).toHaveValue("b@x.test");
});

test("an old link offers a new one", async () => {
  link.savedEmail.mockReturnValue("a@x.test");
  link.finishLink.mockRejectedValue({ code: "auth/invalid-action-code" });
  render(<EmailLinkPage />);
  expect(
    await screen.findByRole("link", { name: "Get a new link" }),
  ).toHaveAttribute("href", "/sign-in");
});

test("a sign-in the API refused after the link worked goes to /sign-in", async () => {
  link.savedEmail.mockReturnValue("a@x.test");
  const { rerender } = render(<EmailLinkPage />);
  await waitFor(() => {
    expect(link.finishLink).toHaveBeenCalledOnce();
  });
  auth.problem = "We couldn't sign you in. Try again.";
  rerender(<EmailLinkPage />);
  await waitFor(() => {
    expect(auth.replace).toHaveBeenCalledWith("/sign-in");
  });
});

test("a refusal with its own message shows that message", async () => {
  link.finishLink.mockRejectedValueOnce({ code: "auth/too-many-requests" });
  render(<EmailLinkPage />);
  await userEvent.type(await screen.findByLabelText("Email"), "a@x.test");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Too many sign-in attempts. Wait a few minutes, then try again.",
  );
});
