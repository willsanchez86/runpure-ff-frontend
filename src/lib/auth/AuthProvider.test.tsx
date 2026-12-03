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
      <p data-testid="problem">{problem}</p>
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
  fake.signOut.mockReset().mockResolvedValue(undefined);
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

test("every step of a refused sign-in is logged, without who it was", async () => {
  const lines: string[] = [];
  const capture = (line: unknown) => {
    lines.push(String(line));
  };
  const info = vi.spyOn(console, "info").mockImplementation(capture);
  const error = vi.spyOn(console, "error").mockImplementation(capture);
  fake.record.mockImplementation(() => {
    emitAuthEvent("unauthorized");
    return Promise.reject(
      Object.assign(new Error("private"), { name: "GqlError", status: 401 }),
    );
  });
  await start(null);
  await change(person("uid-private"));
  await waitFor(() => {
    expect(lines.join()).toContain("auth.sign_in_failed");
  });
  info.mockRestore();
  error.mockRestore();
  const events = lines.map(
    (line) => (JSON.parse(line) as { event: string }).event,
  );
  expect(events).toEqual([
    "auth.state",
    "auth.state",
    "auth.signed_out_by_api",
    "auth.sign_in_failed",
  ]);
  expect(lines.join()).toContain('"status":401');
  expect(lines.join()).not.toMatch(/private|x\.test/);
});

test("a refused new sign-in says so; signing in again clears it", async () => {
  fake.signOut.mockImplementation(() => {
    fake.listener?.(null);
    return Promise.resolve();
  });
  fake.record.mockImplementationOnce(() => {
    emitAuthEvent("unauthorized");
    return Promise.reject(new Error("401"));
  });
  await start(null);
  await change(person("a"));
  await screen.findByText("We couldn't sign you in. Try again.");
  await screen.findByText("signedOut");
  await change(person("a", "t2"));
  await screen.findByText("signedIn");
  expect(screen.getByTestId("problem")).toBeEmptyDOMElement();
});

test("a refusal after sign-in says the person was signed out", async () => {
  await start(null);
  await change(person("a"));
  await screen.findByText("signedIn");
  act(() => {
    emitAuthEvent("unauthorized");
  });
  expect(
    screen.getByText("You've been signed out. Sign in again."),
  ).toBeInTheDocument();
});

test("a failed Google redirect is explained", async () => {
  fake.redirect.mockRejectedValue({ code: "auth/internal-error" });
  await start(null);
  expect(
    await screen.findByText("Google sign-in didn't finish. Try again."),
  ).toBeInTheDocument();
});

test("no token (offline): the app opens so AccountGate can say so", async () => {
  await start(null);
  await change({
    ...person("a"),
    getIdTokenResult: () => Promise.reject(new Error("offline")),
  });
  await screen.findByText("signedIn");
  expect(fake.record).not.toHaveBeenCalled();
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
