/** 404 page (owner, 2026-11-29): inside the app shell for signed-in users;
 * signed-out visitors are sent to sign-in like any app screen. */
import { render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import NotFound from "./not-found";

const replace = vi.fn();
const auth: { status: string } = vi.hoisted(() => ({ status: "signedIn" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/nope",
}));
vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => ({
    status: auth.status,
    user: { name: "Sample Owner", email: "owner@example.test" },
    signOutUser: vi.fn(),
  }),
}));
vi.mock("@/lib/api/hooks", () => ({
  useFreshness: () => ({ data: undefined }),
}));

beforeEach(() => {
  replace.mockClear();
});

test("signed in: the shell, the message and links to the main screens", () => {
  auth.status = "signedIn";
  render(<NotFound />);
  expect(
    screen.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText("If you typed the address, check it's correct."),
  ).toBeInTheDocument();
  const body = within(screen.getByRole("region", { name: "Page not found" }));
  expect(body.getByRole("link", { name: "Players" })).toHaveAttribute(
    "href",
    "/players",
  );
  expect(
    body.getByRole("link", { name: "NFL scores and schedule" }),
  ).toHaveAttribute("href", "/nfl");
  // the normal app navigation is present
  expect(screen.getByRole("navigation")).toBeInTheDocument();
});

test("signed out: nothing renders and the visitor goes to sign-in", () => {
  auth.status = "signedOut";
  render(<NotFound />);
  expect(screen.queryByText("Page not found")).toBeNull();
  expect(replace).toHaveBeenCalledWith("/sign-in");
});
