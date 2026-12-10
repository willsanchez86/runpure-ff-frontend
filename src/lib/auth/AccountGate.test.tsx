/** What shows when sign-in couldn't finish (accounts spec §6.4). */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { GqlError } from "@/lib/api/gql";
import { AccountGate } from "./AccountGate";

type Fake = Record<"me" | "auth", Record<string, unknown>>;
const fake = vi.hoisted((): Fake => ({ me: {}, auth: {} }));
vi.mock("@/lib/api/hooks", () => ({ useMe: () => fake.me }));
vi.mock("./AuthProvider", () => ({ useAuth: () => fake.auth }));

const show = () =>
  render(
    <AccountGate>
      <p>the app</p>
    </AccountGate>,
  );

beforeEach(() => {
  fake.me = { isLoading: false, refetch: vi.fn() };
  fake.auth = { recording: false, retrySignIn: vi.fn(), signOutUser: vi.fn() };
});

test("an account opens the app", () => {
  fake.me.data = { id: "a", isOperator: false };
  show();
  expect(screen.getByText("the app")).toBeInTheDocument();
});

test("no account: says so, hides the app, and Try again sends signIn", async () => {
  fake.me.error = new GqlError("Me", "x", 403, "ACCOUNT_REQUIRED");
  show();
  expect(
    screen.getByRole("heading", { name: "Your account isn't set up yet" }),
  ).toBeInTheDocument();
  expect(screen.queryByText("the app")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(fake.auth.retrySignIn).toHaveBeenCalledOnce();
});

test("server unreachable: says the account couldn't be checked", () => {
  fake.me.error = new TypeError("network");
  show();
  expect(
    screen.getByRole("heading", { name: "Couldn't check your account" }),
  ).toBeInTheDocument();
});

test("while signIn is being sent, no problem is shown yet", () => {
  fake.me.error = new GqlError("Me", "x", 403, "ACCOUNT_REQUIRED");
  fake.auth.recording = true;
  show();
  expect(screen.getByRole("status")).toHaveTextContent("Signing in…");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("the reason shown matches the failure: server error, rate limit", () => {
  fake.me.error = new GqlError("Me", "x", 500, null);
  const { unmount } = show();
  expect(
    screen.getByText("Something went wrong on our side. Try again later."),
  ).toBeInTheDocument();
  unmount();
  fake.me.error = new GqlError("Me", "x", 429, null);
  show();
  expect(
    screen.getByText("Too many requests. Wait a minute, then try again."),
  ).toBeInTheDocument();
});

test("while the account is checked, a loading message shows", () => {
  fake.me.isLoading = true;
  show();
  expect(screen.getByRole("status")).toHaveTextContent("Loading…");
});
