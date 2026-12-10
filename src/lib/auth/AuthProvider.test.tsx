/** Session behavior (accounts spec §5), with Firebase and the API faked. */
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { emitAuthEvent } from "@/lib/api/authEvents";
import { queryClient } from "@/lib/api/queryClient";
import { AuthProvider, useAuth } from "./AuthProvider";

const fake = vi.hoisted(() => ({
  listener: null as null | ((user: unknown) => void),
  signOut: vi.fn(),
  record: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("./firebase", () => ({
  isFirebaseConfigured: true,
  getFirebaseAuth: () => Promise.resolve({}),
}));
vi.mock("@firebase/auth", () => ({
  onAuthStateChanged: (_auth: unknown, listener: (user: unknown) => void) => {
    fake.listener = listener;
    return () => {};
  },
  signOut: fake.signOut,
  getRedirectResult: fake.redirect,
}));
vi.mock("./recordSignIn", () => ({ recordSignIn: fake.record }));

const person = (uid: string, authTime = "t1") => ({
  uid,
  displayName: uid,
  email: `${uid}@x.test`,
  getIdTokenResult: () => Promise.resolve({ authTime }),
});

function Status() {
  const { status, problem } = useAuth();
  return (
    <>
      <p>{status}</p>
      <p data-testid="problem">{problem ?? ""}</p>
    </>
  );
}

async function start(firstUser: unknown) {
  render(
    <AuthProvider>
      <Status />
    </AuthProvider>,
  );
  await waitFor(() => {
    expect(fake.listener).not.toBeNull();
  });
  await change(firstUser);
}
async function change(user: unknown) {
  await act(async () => {
    fake.listener?.(user);
    await Promise.resolve();
  });
}

beforeEach(() => {
  fake.listener = null;
  fake.signOut.mockReset();
  fake.redirect.mockReset().mockResolvedValue(null);
  fake.record.mockReset().mockResolvedValue({ id: "a", isOperator: false });
  localStorage.clear();
  queryClient.clear();
});

test("a fresh sign-in waits for the backend, then is signed in", async () => {
  let done: (me: unknown) => void = () => {};
  fake.record.mockReturnValue(
    new Promise((resolve) => {
      done = resolve;
    }),
  );
  await start(null);
  expect(screen.getByText("signedOut")).toBeInTheDocument();
  await change(person("a"));
  await screen.findByText("registering");
  act(() => {
    done({ id: "a", isOperator: false });
  });
  await screen.findByText("signedIn");
  expect(queryClient.getQueryData(["me"])).toEqual({
    id: "a",
    isOperator: false,
  });
});

test("a reload after success sends nothing; a new sign-in sends again", async () => {
  await start(person("a"));
  await waitFor(() => {
    expect(fake.record).toHaveBeenCalledTimes(1);
  });
  await change(person("a"));
  expect(fake.record).toHaveBeenCalledTimes(1);
  await change(person("a", "t2"));
  await waitFor(() => {
    expect(fake.record).toHaveBeenCalledTimes(2);
  });
});

test("a reload after a failure opens the app and sends again", async () => {
  fake.record.mockRejectedValue(new Error("down"));
  await start(person("a"));
  await screen.findByText("signedIn");
  await waitFor(() => {
    expect(fake.record).toHaveBeenCalledTimes(1);
  });
  expect(localStorage.length).toBe(0);
});

test("changing user clears the last user's data", async () => {
  await start(person("a"));
  queryClient.setQueryData(["private"], "a's data");
  await change(person("b"));
  expect(queryClient.getQueryData(["private"])).toBeUndefined();
});

test("a refused token signs out and clears data", async () => {
  await start(person("a"));
  queryClient.setQueryData(["private"], "a's data");
  act(() => {
    emitAuthEvent("unauthorized");
  });
  await waitFor(() => {
    expect(fake.signOut).toHaveBeenCalledOnce();
  });
  expect(queryClient.getQueryData(["private"])).toBeUndefined();
});

const problem = () => screen.getByTestId("problem");

test("a refusal while the sign-in is recorded says the sign-in was refused", async () => {
  fake.record.mockReturnValue(new Promise(() => {}));
  await start(null);
  await change(person("a"));
  await screen.findByText("registering");
  act(() => {
    emitAuthEvent("unauthorized");
  });
  await waitFor(() => {
    expect(problem()).toHaveTextContent("We couldn't sign you in. Try again.");
  });
});

test("a refusal after sign-in says the session ended", async () => {
  await start(person("a"));
  await screen.findByText("signedIn");
  act(() => {
    emitAuthEvent("unauthorized");
  });
  await waitFor(() => {
    expect(problem()).toHaveTextContent(
      "Your session has ended. Sign in again.",
    );
  });
});

test("a failed Google redirect says so; a cancelled one doesn't", async () => {
  fake.redirect.mockRejectedValue({ code: "auth/internal-error" });
  await start(null);
  await waitFor(() => {
    expect(problem()).toHaveTextContent(
      "Something went wrong on our side. Try again later.",
    );
  });
});

test("a cancelled Google redirect shows nothing", async () => {
  fake.redirect.mockRejectedValue({ code: "auth/popup-closed-by-user" });
  await start(null);
  expect(problem()).toHaveTextContent("");
});

test("signing in clears the last problem", async () => {
  await start(person("a"));
  await screen.findByText("signedIn");
  act(() => {
    emitAuthEvent("unauthorized");
  });
  await waitFor(() => {
    expect(problem()).not.toHaveTextContent(/^$/);
  });
  await change(person("a", "t2"));
  await waitFor(() => {
    expect(problem()).toHaveTextContent(/^$/);
  });
});
