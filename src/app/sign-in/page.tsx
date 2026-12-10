/** Sign-in screen (accounts spec §6.1, §6.2): Google or an email link. Without
 * the Firebase settings it says so and offers no sign-in (§5.6, v1.2). */
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Loading } from "@/components/Loading";
import { Spinner } from "@/components/Spinner";
import { useAuth } from "@/lib/auth/AuthProvider";
import {
  EMAIL_FORMAT,
  GOOGLE_DIDNT_FINISH,
  LINK_NOT_SENT,
  firebaseMessage,
  isCancelled,
} from "@/lib/auth/authErrors";
import { forgetEmail, sendLink } from "@/lib/auth/emailLink";
import { SignInFrame } from "./SignInFrame";
import styles from "./page.module.css";

type Busy = "google" | "email" | null;

/** Renders signed out; goes to the app once sign-in is done. */
export default function SignInPage() {
  const { status, configured, problem, clearProblem, signInWithGoogle } =
    useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (status === "signedIn") router.replace("/players");
  }, [status, router]);

  useEffect(() => {
    if (sentTo !== null) heading.current?.focus();
  }, [sentTo]);

  if (status === "loading") return <Loading text="Loading…" />;
  if (status === "signedIn") return <Loading text="Signing in…" />;

  if (!configured) {
    return (
      <SignInFrame>
        <h1>Sign in</h1>
        <p className={styles.err} role="alert">
          This build is missing its Firebase settings, so sign-in is unavailable
          (see .env.example).
        </p>
      </SignInFrame>
    );
  }

  const working: Busy = status === "registering" ? (busy ?? "google") : busy;
  // this page's own error, or why the last sign-in ended (§6.1)
  const alert = error ?? problem;

  const onGoogle = () => {
    setBusy("google");
    setError(null);
    clearProblem();
    signInWithGoogle()
      .catch((err: unknown) => {
        // the person closed the popup: not a failure
        if (isCancelled(err)) return;
        console.error("Google sign-in failed:", err);
        setError(firebaseMessage(err, GOOGLE_DIDNT_FINISH));
      })
      .finally(() => {
        setBusy(null);
      });
  };

  const onEmail = (event: SyntheticEvent) => {
    event.preventDefault();
    const address = email.trim();
    setError(null);
    clearProblem();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError(EMAIL_FORMAT);
      return;
    }
    setBusy("email");
    sendLink(address)
      .then(() => {
        setSentTo(address);
      })
      .catch((err: unknown) => {
        console.error("Sending the sign-in link failed:", err);
        setError(firebaseMessage(err, LINK_NOT_SENT));
      })
      .finally(() => {
        setBusy(null);
      });
  };

  if (sentTo !== null) {
    return (
      <SignInFrame>
        <h1 ref={heading} tabIndex={-1}>
          Check your email
        </h1>
        <p className={styles.lede}>
          We sent a sign-in link to <b>{sentTo}</b>. Open it on this device to
          sign in automatically.
        </p>
        <button
          type="button"
          className={styles.provider}
          onClick={() => {
            forgetEmail();
            setSentTo(null);
          }}
        >
          Use a different email
        </button>
      </SignInFrame>
    );
  }

  return (
    <SignInFrame>
      <h1>Sign in</h1>
      <p className={styles.lede}>New here? This creates your account.</p>
      <button
        type="button"
        className={styles.provider}
        onClick={onGoogle}
        disabled={working !== null}
        aria-busy={working === "google"}
      >
        {working === "google" ? (
          <>
            <Spinner /> Signing in…
          </>
        ) : (
          "Continue with Google"
        )}
      </button>
      <form onSubmit={onEmail} noValidate>
        <p className={styles.or}>or</p>
        <label className={styles.label} htmlFor="email">
          Email
        </label>
        <input
          id="email"
          className={styles.input}
          type="email"
          autoComplete="email"
          value={email}
          disabled={working !== null}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
        />
        <button
          type="submit"
          className={styles.provider}
          disabled={working !== null}
          aria-busy={working === "email"}
        >
          {working === "email" ? (
            <>
              <Spinner /> Sending…
            </>
          ) : (
            "Email me a sign-in link"
          )}
        </button>
      </form>
      {alert && (
        <p className={styles.err} role="alert">
          {alert}
        </p>
      )}
    </SignInFrame>
  );
}
