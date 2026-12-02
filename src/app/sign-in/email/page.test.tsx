/** Email-link page (accounts spec §6.3). */
import { render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import EmailLinkPage from "./page";

const link = vi.hoisted(() => ({
  isLink: vi.fn(),
  savedEmail: vi.fn(),
  finishLink: vi.fn(),
}));
const fake = vi.hoisted(() => ({ status: "signedOut", replace: vi.fn() }));
vi.mock("@/lib/auth/emailLink", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/emailLink")>()),
  ...link,
}));
const router = { replace: fake.replace };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({ status: fake.status, configured: true }),
}));

beforeEach(() => {
  fake.status = "signedOut";
  fake.replace.mockReset();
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
    "That isn't the email this link was sent to.",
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

test("StrictMode's double effects finish the link once", async () => {
  link.savedEmail.mockReturnValue("a@x.test");
  render(
    <StrictMode>
      <EmailLinkPage />
    </StrictMode>,
  );
  await waitFor(() => {
    expect(link.finishLink).toHaveBeenCalled();
  });
  await Promise.resolve();
  expect(link.finishLink).toHaveBeenCalledOnce();
});

test("an already signed-in person goes to the app; the link isn't used", () => {
  fake.status = "signedIn";
  link.savedEmail.mockReturnValue("a@x.test");
  render(<EmailLinkPage />);
  expect(fake.replace).toHaveBeenCalledWith("/players");
  expect(link.finishLink).not.toHaveBeenCalled();
});

test("signing in through the link, then being refused, goes to sign-in", async () => {
  link.savedEmail.mockReturnValue("a@x.test");
  const { rerender } = render(<EmailLinkPage />);
  await waitFor(() => {
    expect(link.finishLink).toHaveBeenCalledOnce();
  });
  fake.status = "registering";
  rerender(<EmailLinkPage />);
  fake.status = "signedOut";
  rerender(<EmailLinkPage />);
  expect(fake.replace).toHaveBeenCalledWith("/sign-in");
  expect(link.finishLink).toHaveBeenCalledOnce();
});

test("an empty email is caught before the link is used", async () => {
  render(<EmailLinkPage />);
  await userEvent.click(await screen.findByRole("button", { name: "Sign in" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Enter a valid email address.",
  );
  expect(link.finishLink).not.toHaveBeenCalled();
});

test("no connection: says so and Try again finishes the link", async () => {
  link.savedEmail.mockReturnValue("a@x.test");
  link.finishLink.mockRejectedValueOnce({
    code: "auth/network-request-failed",
  });
  render(<EmailLinkPage />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Can't connect.");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(link.finishLink).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("status")).toHaveTextContent("Signing in…");
});

test("Firebase not loading is a connection problem, not an old link", async () => {
  link.isLink.mockRejectedValue(new Error("Loading chunk failed"));
  render(<EmailLinkPage />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Can't connect.");
});

test("focus moves to the heading when a panel appears", async () => {
  render(<EmailLinkPage />);
  expect(
    await screen.findByRole("heading", { name: "Confirm your email" }),
  ).toHaveFocus();
});
