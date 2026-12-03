/** Sign-in screen (accounts spec §6.1, §6.2): Google or an email link. Sample
 * mode (no Firebase env) starts a labelled stub session instead. */
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Loading } from "@/components/Loading";
import { Spinner } from "@/components/Spinner";
import { useAuth } from "@/lib/auth/AuthProvider";
import { googleMessage, isCancelled, sendMessage } from "@/lib/auth/authErrors";
import { forgetEmail, sendLink } from "@/lib/auth/emailLink";
import { errorFields, logEvent } from "@/lib/log";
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

  // the button stays busy from the click until sign-in ends; a refused one
  // comes back here as signed out
  const [lastStatus, setLastStatus] = useState(status);
  if (status !== lastStatus) {
    setLastStatus(status);
    if (status === "signedOut") setBusy(null);
  }

  useEffect(() => {
    if (status === "signedIn") router.replace("/players");
  }, [status, router]);

  useEffect(() => {
    if (sentTo !== null) heading.current?.focus();
  }, [sentTo]);

  if (status === "loading") return <Loading text="Loading…" />;
  if (status === "signedIn") return <Loading text="Signing in…" />;

  const alert = error ?? problem;
  const working: Busy = status === "registering" ? (busy ?? "google") : busy;

  const onGoogle = () => {
    logEvent("auth.google_started");
    setBusy("google");
    setError(null);
    clearProblem();
    signInWithGoogle().catch((err: unknown) => {
      const cancelled = isCancelled(err);
      logEvent(
        cancelled ? "auth.google_cancelled" : "auth.google_failed",
        errorFields(err),
        cancelled ? "info" : "error",
      );
      setBusy(null);
      if (!cancelled) setError(googleMessage(err));
    });
  };

  const onEmail = (event: SyntheticEvent) => {
    event.preventDefault();
    const address = email.trim();
    setError(null);
    clearProblem();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy("email");
    sendLink(address)
      .then(() => {
        setSentTo(address);
      })
      .catch((err: unknown) => {
        logEvent("auth.link_send_failed", errorFields(err), "error");
        setError(sendMessage(err));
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
        ) : configured ? (
          "Continue with Google"
        ) : (
          "Continue (sample mode)"
        )}
      </button>
      {configured ? (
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
      ) : (
        <p className={styles.hint}>
          Firebase isn&apos;t configured in this build; a labelled sample
          session is used instead (see .env.example).
        </p>
      )}
      {alert && (
        <p className={styles.err} role="alert">
          {alert}
        </p>
      )}
    </SignInFrame>
  );
}
