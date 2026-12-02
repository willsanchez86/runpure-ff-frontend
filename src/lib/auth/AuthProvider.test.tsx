/** Session behavior (accounts spec §5), with Firebase and the API faked. */
import { act, render, screen, waitFor } from "@testing-library/react";
import { StrictMode, useEffect } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { emitAuthEvent } from "@/lib/api/authEvents";
import { GqlError } from "@/lib/api/gql";
import { queryClient } from "@/lib/api/queryClient";
import { AuthProvider, useAuth } from "./AuthProvider";

const fake = vi.hoisted(() => ({
  listener: null as null | ((user: unknown) => void),
  signOut: vi.fn(),
  redirectResult: vi.fn(),
  popup: vi.fn(),
  redirect: vi.fn(),
  record: vi.fn(),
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
  getRedirectResult: fake.redirectResult,
  GoogleAuthProvider: vi.fn(),
  signInWithPopup: fake.popup,
  signInWithRedirect: fake.redirect,
}));
vi.mock("./recordSignIn", () => ({ recordSignIn: fake.record }));

const person = (uid: string, authTime = "t1") => ({
  uid,
  displayName: uid,
  email: `${uid}@x.test`,
  getIdTokenResult: () => Promise.resolve({ authTime }),
});

let auth: ReturnType<typeof useAuth>;
const seen: string[] = [];
function Status() {
  const value = useAuth();
  useEffect(() => {
    auth = value;
    seen.push(value.status);
  }, [value]);
  return <p>{value.status}</p>;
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
  fake.redirectResult.mockReset().mockResolvedValue(null);
  fake.popup.mockReset();
  fake.redirect.mockReset();
  seen.length = 0;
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
    emitAuthEvent({ kind: "unauthorized", userId: "a" });
  });
  await waitFor(() => {
    expect(fake.signOut).toHaveBeenCalledOnce();
  });
  expect(queryClient.getQueryData(["private"])).toBeUndefined();
});

test("a late refusal of an earlier user's request changes nothing", async () => {
  await start(person("a"));
  await change(person("b"));
  queryClient.setQueryData(["private"], "b's data");
  act(() => {
    emitAuthEvent({ kind: "unauthorized", userId: "a" });
    emitAuthEvent({ kind: "unauthorized", userId: null });
  });
  await act(() => Promise.resolve());
  expect(fake.signOut).not.toHaveBeenCalled();
  expect(queryClient.getQueryData(["private"])).toBe("b's data");
});

test("a missing account makes the app ask for the account again", async () => {
  await start(person("a"));
  await waitFor(() => {
    expect(queryClient.getQueryData(["me"])).toBeDefined();
  });
  act(() => {
    emitAuthEvent({ kind: "accountRequired", userId: "a" });
  });
  expect(queryClient.getQueryData(["me"])).toBeUndefined();
});

test("a token refused during sign-in never opens the app", async () => {
  await start(null);
  fake.record.mockRejectedValue(new GqlError("SignIn", "x", 401));
  await change(person("a"));
  await screen.findByText("registering");
  await change(null);
  await screen.findByText("signedOut");
  expect(seen).not.toContain("signedIn");
});

test("no token on reload (offline) still reaches the account check", async () => {
  const offline = {
    ...person("a"),
    getIdTokenResult: () =>
      Promise.reject(new Error("auth/network-request-failed")),
  };
  await start(offline);
  await screen.findByText("signedIn");
  expect(fake.record).not.toHaveBeenCalled();
});

test("signing out and in again during the call confirms only the new sign-in", async () => {
  const finish: ((me: unknown) => void)[] = [];
  fake.record.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish.push(resolve);
      }),
  );
  await start(null);
  await change(person("a", "t1"));
  await change(null);
  await change(person("a", "t2"));
  await waitFor(() => {
    expect(finish).toHaveLength(2);
  });
  await act(async () => {
    finish[0]?.({ id: "a", isOperator: false });
    await Promise.resolve();
  });
  expect(screen.getByText("registering")).toBeInTheDocument();
  expect(localStorage.length).toBe(0);
  act(() => {
    finish[1]?.({ id: "a", isOperator: false });
  });
  await screen.findByText("signedIn");
  expect(localStorage.getItem("ffw-confirmed-sign-in")).toBe("a|t2");
});

test("a changed user takes the last one's screens down at once", async () => {
  await start(person("a"));
  await screen.findByText("signedIn");
  seen.length = 0;
  const waiting = {
    ...person("b"),
    getIdTokenResult: () => new Promise(() => {}),
  };
  await change(waiting);
  expect(screen.getByText("loading")).toBeInTheDocument();
});

test("blocked storage: sign-in still works and is sent every time", async () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  const get = vi
    .spyOn(Storage.prototype, "getItem")
    .mockImplementation(blocked);
  const set = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(blocked);
  await start(person("a"));
  await screen.findByText("signedIn");
  await waitFor(() => {
    expect(queryClient.getQueryData(["me"])).toBeDefined();
  });
  await change(person("a"));
  expect(fake.record).toHaveBeenCalledTimes(2);
  get.mockRestore();
  set.mockRestore();
});

test("signing out forgets the saved email", async () => {
  localStorage.setItem("ffw-email-for-sign-in", "a@x.test");
  await start(person("a"));
  await act(() => auth.signOutUser());
  expect(localStorage.getItem("ffw-email-for-sign-in")).toBeNull();
});

test("a blocked pop-up falls back to the redirect; other failures don't", async () => {
  await start(null);
  fake.popup.mockRejectedValueOnce({ code: "auth/popup-blocked" });
  await act(() => auth.signInWithGoogle());
  expect(fake.redirect).toHaveBeenCalledOnce();
  fake.popup.mockRejectedValueOnce({ code: "auth/internal-error" });
  await expect(auth.signInWithGoogle()).rejects.toEqual({
    code: "auth/internal-error",
  });
  expect(fake.redirect).toHaveBeenCalledOnce();
});

test("a failed redirect is reported once the page is back", async () => {
  fake.redirectResult.mockRejectedValue({ code: "auth/internal-error" });
  await start(null);
  await waitFor(() => {
    expect(auth.redirectError).toEqual({ code: "auth/internal-error" });
  });
});

test("StrictMode's double effects still send one sign-in", async () => {
  render(
    <StrictMode>
      <AuthProvider>
        <Status />
      </AuthProvider>
    </StrictMode>,
  );
  await waitFor(() => {
    expect(fake.listener).not.toBeNull();
  });
  await change(null);
  await change(person("a"));
  await screen.findByText("signedIn");
  expect(fake.record).toHaveBeenCalledOnce();
});

test("after the retries fail, an earlier account check is asked again", async () => {
  let fail: (error: Error) => void = () => {};
  fake.record.mockReturnValue(
    new Promise((_resolve, reject) => {
      fail = reject;
    }),
  );
  await start(person("a"));
  await queryClient
    .query({
      queryKey: ["me"],
      queryFn: () => Promise.reject(new Error("down")),
    })
    .catch(() => undefined);
  expect(queryClient.getQueryState(["me"])?.status).toBe("error");
  await act(async () => {
    fail(new Error("down"));
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(queryClient.getQueryState(["me"])?.status).toBe("pending");
  });
});
