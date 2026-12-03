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
const fake = vi.hoisted(() => ({
  replace: vi.fn(),
  problem: null as string | null,
}));
vi.mock("next/navigation", () => {
  const router = { replace: fake.replace };
  return { useRouter: () => router };
});
vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({
    status: "signedOut",
    configured: true,
    problem: fake.problem,
  }),
}));

beforeEach(() => {
  fake.replace.mockReset();
  fake.problem = null;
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

test("a refused sign-in goes to the sign-in page, not an endless spinner", async () => {
  link.savedEmail.mockReturnValue("a@x.test");
  const { rerender } = render(<EmailLinkPage />);
  await waitFor(() => {
    expect(link.finishLink).toHaveBeenCalledOnce();
  });
  expect(fake.replace).not.toHaveBeenCalled();
  fake.problem = "We couldn't sign you in. Try again.";
  rerender(<EmailLinkPage />);
  expect(fake.replace).toHaveBeenCalledWith("/sign-in");
});

test("a link that can't be checked says so", async () => {
  link.isLink.mockRejectedValue(new Error("offline"));
  render(<EmailLinkPage />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Can't connect.");
});

test("an old link offers a new one", async () => {
  link.savedEmail.mockReturnValue("a@x.test");
  link.finishLink.mockRejectedValue({ code: "auth/invalid-action-code" });
  render(<EmailLinkPage />);
  expect(
    await screen.findByRole("link", { name: "Get a new link" }),
  ).toHaveAttribute("href", "/sign-in");
});
