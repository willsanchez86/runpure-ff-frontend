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
import {
  authSession,
  onAuthEvent,
  startAuthSession,
} from "@/lib/api/authEvents";
import { GqlError } from "@/lib/api/gql";
import { clearSessionCache, queryClient } from "@/lib/api/queryClient";
import { isPopupBlocked } from "./authErrors";
import { forgetEmail } from "./emailLink";
import { getFirebaseAuth, isFirebaseConfigured } from "./firebase";
import { recordSignIn } from "./recordSignIn";
import { isConfirmed, saveConfirmed } from "./signInRecord";

/** The signed-in account as the shell displays it. */
export interface AuthUser {
  /** Firebase uid; "sample" in sample mode. */
  id: string;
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
  /** Why a Google redirect sign-in failed, after the page came back; else null. */
  redirectError: unknown;
  signInWithGoogle: () => Promise<void>;
  /** Sends signIn again (the "Try again" button). */
  retrySignIn: () => Promise<void>;
  /** Always ends signed out, and never rejects. */
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STUB_KEY = "ffw-stub-session";
const STUB_USER: AuthUser = {
  id: "sample",
  name: "Sample Owner",
  email: "sample@local",
};
const LOADING: Session = { status: "loading", user: null, recording: false };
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
  id: user.uid,
  name: user.displayName ?? user.email ?? "Account",
  email: user.email ?? "",
});

/** True when the API refused the token. */
const isTokenRefused = (error: unknown): boolean =>
  error instanceof GqlError && error.status === 401;

/** Records the sign-in and fills the `me` cache, unless the user changed meanwhile. */
async function register(user: User, isCurrent: () => boolean): Promise<void> {
  const { authTime } = await user.getIdTokenResult();
  const signIn = { uid: user.uid, authTime };
  const me = await recordSignIn(signIn, isCurrent);
  if (!isCurrent()) return;
  saveConfirmed(signIn);
  queryClient.setQueryData(["me"], me);
  // ask again for anything refused while there was no account yet
  void queryClient.refetchQueries({
    type: "active",
    predicate: (query) => query.state.status === "error",
  });
}

/** Mounts once in the root layout; every screen reads auth through useAuth(). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(LOADING);
  const [redirectError, setRedirectError] = useState<unknown>(null);
  const current = useRef<User | null>(null);

  // set when Firebase couldn't sign this user out: the app already did
  const abandoned = useRef<User | null>(null);

  const signOutUser = useCallback(async () => {
    const leaving = current.current;
    // A second account in this browser must never see this one's data
    // (ADR-0001; foundation spec §6.3).
    clearSessionCache();
    forgetEmail();
    if (!isFirebaseConfigured) {
      startAuthSession();
      sessionStorage.removeItem(STUB_KEY);
      setSession(SIGNED_OUT);
      return;
    }
    try {
      const auth = await getFirebaseAuth();
      const { signOut } = await import("@firebase/auth");
      await signOut(auth);
    } catch {
      // Firebase won't report this sign-out, so end the session here
      if (current.current !== leaving) return;
      abandoned.current = leaving;
      current.current = null;
      startAuthSession();
      clearSessionCache();
      setSession(SIGNED_OUT);
    }
  }, []);

  const onUser = useCallback(
    async (user: User | null, first: boolean) => {
      startAuthSession();
      // a different user, or none: the last one's data must not stay (ADR-0001)
      if (current.current && current.current.uid !== user?.uid) {
        clearSessionCache();
        // and the last one's screens must not stay up either
        setSession(LOADING);
      }
      current.current = user;
      if (!user) {
        setSession(SIGNED_OUT);
        return;
      }
      const display = displayOf(user);
      // the object, not the uid: the same person may sign out and in again
      const isCurrent = () => current.current === user;
      let confirmed: boolean;
      try {
        const { authTime } = await user.getIdTokenResult();
        confirmed = isConfirmed({ uid: user.uid, authTime });
      } catch {
        // No token, for example offline: AccountGate shows what went wrong.
        if (isCurrent())
          setSession({ status: "signedIn", user: display, recording: false });
        return;
      }
      if (!isCurrent()) return;
      // a reload opens the app at once; only a fresh sign-in waits for the backend
      setSession({
        status: confirmed || first ? "signedIn" : "registering",
        user: display,
        recording: !confirmed,
      });
      if (confirmed) return;
      try {
        await register(user, isCurrent);
      } catch (error) {
        // opening the app now would flash it before the sign-in screen
        if (isTokenRefused(error)) {
          if (isCurrent()) await signOutUser();
          return;
        }
        // AccountGate asks for `me` and shows what went wrong. An answer from
        // before the retries is out of date (spec §2), so it is asked again.
        if (
          isCurrent() &&
          queryClient.getQueryState(["me"])?.status === "error"
        )
          await queryClient.refetchQueries({ queryKey: ["me"] });
      }
      if (isCurrent())
        setSession({ status: "signedIn", user: display, recording: false });
    },
    [signOutUser],
  );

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
      const { getRedirectResult, onIdTokenChanged } =
        await import("@firebase/auth");
      if (flags.cancelled) return;
      let first = true;
      // onAuthStateChanged stays silent when the same person signs in again
      // after a sign-out that failed; this one reports every sign-in
      unsubscribe = onIdTokenChanged(auth, (user) => {
        // a refreshed token brings the same user object: nothing has changed
        if (!first && user === current.current) return;
        if (user !== null && user === abandoned.current) return;
        void onUser(user, first);
        first = false;
      });
      // a redirect's success arrives above; its failure is only reported here
      try {
        await getRedirectResult(auth);
      } catch (error) {
        setRedirectError(error);
      }
    })();
    return () => {
      flags.cancelled = true;
      unsubscribe();
    };
  }, [onUser]);

  useEffect(
    () =>
      onAuthEvent((event) => {
        // a late answer to an earlier sign-in changes nothing
        if (event.session !== authSession()) return;
        if (isFirebaseConfigured && current.current === null) return;
        // the API refused the token: sign out, which leads to /sign-in
        if (event.kind === "unauthorized") {
          void signOutUser();
          return;
        }
        // the API has no account: let AccountGate ask again and show its screen
        if (queryClient.getQueryData(["me"]))
          void queryClient.resetQueries({ queryKey: ["me"] });
      }),
    [signOutUser],
  );

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured) {
      startAuthSession();
      sessionStorage.setItem(STUB_KEY, "1");
      setSession(STUB_SESSION);
      return;
    }
    setRedirectError(null);
    const auth = await getFirebaseAuth();
    const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } =
      await import("@firebase/auth");
    const google = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, google);
    } catch (error) {
      if (!isPopupBlocked(error)) throw error;
      await signInWithRedirect(auth, google);
    }
  }, []);

  const retrySignIn = useCallback(async () => {
    const user = current.current;
    if (user) await register(user, () => current.current === user);
  }, []);

  const value = useMemo(
    () => ({
      ...session,
      configured: isFirebaseConfigured,
      redirectError,
      signInWithGoogle,
      retrySignIn,
      signOutUser,
    }),
    [session, redirectError, signInWithGoogle, retrySignIn, signOutUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Reads the auth context; throws outside AuthProvider (a wiring bug). */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
