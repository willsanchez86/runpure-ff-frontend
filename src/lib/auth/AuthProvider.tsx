/** Auth context (foundation spec §5; accounts spec §5): Google and email-link
 * sign-in via Firebase, then the backend's signIn call. Without the Firebase
 * settings nobody can sign in (accounts spec §5.6, v1.2). */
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
import {
  GOOGLE_DIDNT_FINISH,
  SESSION_ENDED,
  SIGN_IN_REFUSED,
  firebaseMessage,
  isCancelled,
  isPopupBlocked,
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
  /** False when the build lacks the Firebase settings; the sign-in screen says so. */
  configured: boolean;
  /** Why the last sign-in ended; /sign-in shows it until the next attempt (§6.1). */
  problem: string | null;
  /** Clears `problem`; called when a new sign-in attempt starts. */
  clearProblem: () => void;
  signInWithGoogle: () => Promise<void>;
  /** Sends signIn again (the "Try again" button). */
  retrySignIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SIGNED_OUT: Session = {
  status: "signedOut",
  user: null,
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
  const current = useRef<User | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // the status the 401 handler reads: it runs outside React's render
  const status = useRef<AuthStatus>("loading");
  useEffect(() => {
    status.current = session.status;
  }, [session.status]);
  const clearProblem = useCallback(() => {
    setProblem(null);
  }, []);

  const onUser = useCallback(async (user: User | null, first: boolean) => {
    // a different user, or none: the last one's data must not stay (ADR-0001)
    if (current.current && current.current.uid !== user?.uid)
      clearSessionCache();
    current.current = user;
    if (!user) {
      setSession(SIGNED_OUT);
      return;
    }
    // a signed-in user has no sign-in problem left to show
    setProblem(null);
    const display = displayOf(user);
    const isCurrent = () => current.current?.uid === user.uid;
    const { authTime } = await user.getIdTokenResult();
    if (!isCurrent()) return;
    const confirmed = isConfirmed({ uid: user.uid, authTime });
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
      // AccountGate asks for `me` and shows what went wrong
      console.error("Recording the sign-in failed:", error);
    }
    if (isCurrent())
      setSession({ status: "signedIn", user: display, recording: false });
  }, []);

  const signOutUser = useCallback(async () => {
    // A second account in this browser must never see this one's data
    // (ADR-0001; foundation spec §6.3).
    clearSessionCache();
    forgetEmail();
    if (!isFirebaseConfigured) {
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
        // no Firebase settings: nobody can sign in
        await Promise.resolve();
        if (!flags.cancelled) setSession(SIGNED_OUT);
        return;
      }
      const auth = await getFirebaseAuth();
      const { onAuthStateChanged, getRedirectResult } =
        await import("@firebase/auth");
      if (flags.cancelled) return;
      // a Google sign-in that fell back to a redirect reports its failure here
      getRedirectResult(auth).catch((error: unknown) => {
        if (flags.cancelled || isCancelled(error)) return;
        console.error("Google sign-in redirect failed:", error);
        setProblem(firebaseMessage(error, GOOGLE_DIDNT_FINISH));
      });
      let first = true;
      unsubscribe = onAuthStateChanged(auth, (user) => {
        void onUser(user, first);
        first = false;
      });
    })();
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
          console.warn("The API refused the token; signing out");
          // a sign-in still being recorded was refused; otherwise the session ended
          setProblem(
            status.current === "registering" ? SIGN_IN_REFUSED : SESSION_ENDED,
          );
          void signOutUser();
        }
        // the API has no account: let AccountGate ask again and show its screen
        else if (queryClient.getQueryState(["me"])?.status === "success")
          void queryClient.resetQueries({ queryKey: ["me"] });
      }),
    [signOutUser],
  );

  const signInWithGoogle = useCallback(async () => {
    // throws when the Firebase settings are missing
    const auth = await getFirebaseAuth();
    const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } =
      await import("@firebase/auth");
    const google = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, google);
    } catch (error) {
      if (!isPopupBlocked(error)) throw error;
      console.warn("Google sign-in popup blocked; using a redirect instead");
      // the page reloads after the redirect, so there is nothing to wait for
      await signInWithRedirect(auth, google);
      return;
    }
    // Sign-in ends when our server has recorded it. onUser started that call, so
    // this joins it (one at a time); onUser and AccountGate report a failure.
    await recordSignIn().catch(() => undefined);
  }, []);

  const retrySignIn = useCallback(async () => {
    const user = current.current;
    if (user) await register(user, () => current.current?.uid === user.uid);
  }, []);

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
