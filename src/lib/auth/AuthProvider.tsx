/** Auth context (foundation spec §5; accounts spec §5): Google and email-link
 * sign-in via Firebase, then the backend's signIn call. A labelled stub session
 * stands in when Firebase env is absent (local sample mode, spec §6.4). */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@firebase/auth";
import { onAuthEvent } from "@/lib/api/authEvents";
import { clearSessionCache, queryClient } from "@/lib/api/queryClient";
import { errorFields, logEvent } from "@/lib/log";
import {
  googleMessage,
  isCancelled,
  isPopupBlocked,
  SESSION_ENDED,
  SIGN_IN_REFUSED,
} from "./authErrors";
import { forgetEmail } from "./emailLink";
import { getFirebaseAuth, isFirebaseConfigured } from "./firebase";
import { recordSignIn } from "./recordSignIn";
import { isConfirmed, saveConfirmed } from "./signInRecord";

/** The signed-in account as the shell displays it. */
export interface AuthUser {
  name: string;
  email: string;
}

/** loading: not known yet. registering: signed in to Firebase, backend call running. */
export type AuthStatus = "loading" | "signedOut" | "registering" | "signedIn";

interface Session {
  status: AuthStatus;
  user: AuthUser | null;
  /** True while signIn is being sent in the background (after a reload). */
  recording: boolean;
}

interface AuthContextValue extends Session {
  /** False in sample mode (no Firebase env); the sign-in screen says so. */
  configured: boolean;
  /** Why the person is signed out when they didn't ask to be; else null. */
  problem: string | null;
  clearProblem: () => void;
  signInWithGoogle: () => Promise<void>;
  /** Sends signIn again (the "Try again" button). */
  retrySignIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STUB_KEY = "ffw-stub-session";
const STUB_USER: AuthUser = { name: "Sample Owner", email: "sample@local" };
const SIGNED_OUT: Session = {
  status: "signedOut",
  user: null,
  recording: false,
};
const STUB_SESSION: Session = {
  status: "signedIn",
  user: STUB_USER,
  recording: false,
};

const displayOf = (user: User): AuthUser => ({
  name: user.displayName ?? user.email ?? "Account",
  email: user.email ?? "",
});

/** Records the sign-in and fills the `me` cache, unless the user changed meanwhile. */
async function register(user: User, isCurrent: () => boolean): Promise<void> {
  const { authTime } = await user.getIdTokenResult();
  const me = await recordSignIn();
  if (!isCurrent()) return;
  logEvent("auth.sign_in_recorded");
  saveConfirmed({ uid: user.uid, authTime });
  queryClient.setQueryData(["me"], me);
}

/** Mounts once in the root layout; every screen reads auth through useAuth(). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({
    status: "loading",
    user: null,
    recording: false,
  });
  const [problem, setProblem] = useState<string | null>(null);
  const current = useRef<User | null>(null);
  // true while signIn is being sent: a refusal then is a failed sign-in
  const sending = useRef(false);

  const clearProblem = useCallback(() => {
    setProblem(null);
  }, []);

  const send = useCallback(async (user: User) => {
    sending.current = true;
    try {
      await register(user, () => current.current?.uid === user.uid);
    } finally {
      sending.current = false;
    }
  }, []);

  const onUser = useCallback(
    async (user: User | null, first: boolean) => {
      // a different user, or none: the last one's data must not stay (ADR-0001)
      if (current.current && current.current.uid !== user?.uid)
        clearSessionCache();
      current.current = user;
      if (!user) {
        logEvent("auth.state", { signedIn: false, firstCheck: first });
        setSession(SIGNED_OUT);
        return;
      }
      setProblem(null);
      const display = displayOf(user);
      const isCurrent = () => current.current?.uid === user.uid;
      let authTime: string;
      try {
        ({ authTime } = await user.getIdTokenResult());
      } catch (error) {
        // no token (often offline): AccountGate asks for `me` and says so
        logEvent("auth.token_unavailable", errorFields(error), "error");
        if (isCurrent())
          setSession({ status: "signedIn", user: display, recording: false });
        return;
      }
      if (!isCurrent()) return;
      const confirmed = isConfirmed({ uid: user.uid, authTime });
      logEvent("auth.state", { signedIn: true, firstCheck: first, confirmed });
      // a reload opens the app at once; only a fresh sign-in waits for the backend
      setSession({
        status: confirmed || first ? "signedIn" : "registering",
        user: display,
        recording: !confirmed,
      });
      if (confirmed) return;
      try {
        await send(user);
      } catch (error) {
        // AccountGate asks for `me` and shows what went wrong
        logEvent("auth.sign_in_failed", errorFields(error), "error");
      }
      if (isCurrent())
        setSession({ status: "signedIn", user: display, recording: false });
    },
    [send],
  );

  const signOutUser = useCallback(async () => {
    // A second account in this browser must never see this one's data
    // (ADR-0001; foundation spec §6.3).
    clearSessionCache();
    forgetEmail();
    if (!isFirebaseConfigured) {
      sessionStorage.removeItem(STUB_KEY);
      setSession(SIGNED_OUT);
      return;
    }
    const auth = await getFirebaseAuth();
    const { signOut } = await import("@firebase/auth");
    await signOut(auth);
  }, []);

  useEffect(() => {
    // Subscription-style resolution: state updates happen in async callbacks,
    // never synchronously in the effect body (react-hooks/set-state-in-effect).
    const flags = { cancelled: false };
    let unsubscribe = () => {};
    void (async () => {
      if (!isFirebaseConfigured) {
        // stub mode: a session flag stands in for Firebase until config exists
        const hasStub = sessionStorage.getItem(STUB_KEY) === "1";
        await Promise.resolve();
        if (!flags.cancelled) {
          setSession(hasStub ? STUB_SESSION : SIGNED_OUT);
        }
        return;
      }
      const auth = await getFirebaseAuth();
      const { getRedirectResult, onAuthStateChanged } =
        await import("@firebase/auth");
      if (flags.cancelled) return;
      // a Google redirect (pop-up blocked) that failed comes back here
      getRedirectResult(auth).catch((error: unknown) => {
        logEvent("auth.google_redirect_failed", errorFields(error), "error");
        if (!flags.cancelled && !isCancelled(error))
          setProblem(googleMessage(error));
      });
      let first = true;
      unsubscribe = onAuthStateChanged(auth, (user) => {
        void onUser(user, first);
        first = false;
      });
    })().catch((error: unknown) => {
      // Firebase didn't start: show the sign-in screen, not an endless spinner
      logEvent("auth.start_failed", errorFields(error), "error");
      if (flags.cancelled) return;
      setProblem(googleMessage(error));
      setSession(SIGNED_OUT);
    });
    return () => {
      flags.cancelled = true;
      unsubscribe();
    };
  }, [onUser]);

  useEffect(
    () =>
      onAuthEvent((event) => {
        // the API refused the token: sign out, which leads to /sign-in
        if (event === "unauthorized") {
          logEvent("auth.signed_out_by_api", {}, "error");
          // later refusals of the same sign-out have no user and say nothing new
          if (current.current)
            setProblem(sending.current ? SIGN_IN_REFUSED : SESSION_ENDED);
          signOutUser().catch((error: unknown) => {
            logEvent("auth.sign_out_failed", errorFields(error), "error");
          });
        }
        // the API has no account: let AccountGate ask again and show its screen
        else if (queryClient.getQueryState(["me"])?.status === "success")
          void queryClient.resetQueries({ queryKey: ["me"] });
      }),
    [signOutUser],
  );

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured) {
      sessionStorage.setItem(STUB_KEY, "1");
      setSession(STUB_SESSION);
      return;
    }
    const auth = await getFirebaseAuth();
    const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } =
      await import("@firebase/auth");
    const google = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, google);
    } catch (error) {
      if (!isPopupBlocked(error)) throw error;
      logEvent("auth.google_popup_blocked", {}, "warn");
      await signInWithRedirect(auth, google);
    }
  }, []);

  const retrySignIn = useCallback(async () => {
    const user = current.current;
    if (user) await send(user);
  }, [send]);

  const value = useMemo(
    () => ({
      ...session,
      configured: isFirebaseConfigured,
      problem,
      clearProblem,
      signInWithGoogle,
      retrySignIn,
      signOutUser,
    }),
    [
      session,
      problem,
      clearProblem,
      signInWithGoogle,
      retrySignIn,
      signOutUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Reads the auth context; throws outside AuthProvider (a wiring bug). */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
