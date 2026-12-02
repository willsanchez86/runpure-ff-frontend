/** What shows when sign-in couldn't finish (accounts spec §6.4). */
import { render, screen, waitFor } from "@testing-library/react";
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

test("a failed Try again keeps the same message up and asks for the account", async () => {
  fake.me.error = new GqlError("Me", "x", 403, "ACCOUNT_REQUIRED");
  let fail: (error: Error) => void = () => {};
  fake.auth.retrySignIn = () =>
    new Promise((_resolve, reject) => {
      fail = reject;
    });
  const { rerender } = show();
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  const button = screen.getByRole("button", { name: "Trying again…" });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute("aria-busy", "true");
  // asking again clears the last error until the answer arrives
  fake.me = { ...fake.me, isLoading: true, error: null };
  rerender(
    <AccountGate>
      <p>the app</p>
    </AccountGate>,
  );
  expect(
    screen.getByRole("heading", { name: "Your account isn't set up yet" }),
  ).toBeInTheDocument();
  const refetch = fake.me.refetch;
  fail(new Error("down"));
  await waitFor(() => {
    expect(refetch).toHaveBeenCalledOnce();
  });
});

test("focus moves to the problem's heading", () => {
  fake.me.error = new TypeError("network");
  show();
  expect(
    screen.getByRole("heading", { name: "Couldn't check your account" }),
  ).toHaveFocus();
});

test("while signIn is being sent, a slow account check shows progress too", () => {
  fake.me.isLoading = true;
  fake.auth.recording = true;
  show();
  expect(screen.getByRole("status")).toHaveTextContent("Signing in…");
});

test("a normal account check shows nothing until it answers", () => {
  fake.me.isLoading = true;
  const { container } = show();
  expect(container).toBeEmptyDOMElement();
});
