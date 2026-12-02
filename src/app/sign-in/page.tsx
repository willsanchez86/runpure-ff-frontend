/** Sign-in screen (accounts spec §6.1, §6.2): Google or an email link. Sample
 * mode (no Firebase env) starts a labelled stub session instead. */
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type SyntheticEvent } from "react";
import { PanelHeading } from "@/components/PanelHeading";
import { Spinner } from "@/components/Spinner";
import { useAuth } from "@/lib/auth/AuthProvider";
import {
  googleMessage,
  INVALID_EMAIL,
  isCancelled,
  sendMessage,
} from "@/lib/auth/authErrors";
import { forgetEmail, isEmailAddress, sendLink } from "@/lib/auth/emailLink";
import { SignInFrame } from "./SignInFrame";
import styles from "./page.module.css";

type Busy = "google" | "email" | null;

/** Renders signed out; goes to the app once sign-in is done. */
export default function SignInPage() {
  const { status, configured, redirectError, signInWithGoogle } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  // true after "Use a different email": the form is a panel the person came back to
  const [cameBack, setCameBack] = useState(false);
  const emailId = useId();

  // Next keeps this page's state while the app is open (cacheComponents), so
  // each return to signed out starts clean.
  const [lastStatus, setLastStatus] = useState(status);
  if (status !== lastStatus) {
    setLastStatus(status);
    if (status === "signedOut") {
      setBusy(null);
      setEmail("");
      setSentTo(null);
      setCameBack(false);
    }
  }

  // a redirect's failure arrives after the page is back
  const [lastRedirectError, setLastRedirectError] = useState<unknown>(null);
  if (redirectError !== lastRedirectError) {
    setLastRedirectError(redirectError);
    if (redirectError && !isCancelled(redirectError)) {
      setError(googleMessage(redirectError));
    }
  }

  useEffect(() => {
    if (status === "signedIn") router.replace("/players");
  }, [status, router]);

  if (status === "loading" || status === "signedIn") return null;

  const working: Busy = status === "registering" ? (busy ?? "google") : busy;

  const onGoogle = () => {
    setBusy("google");
    setError(null);
    // on success the button stays busy until the app opens
    signInWithGoogle().catch((problem: unknown) => {
      setBusy(null);
      if (!isCancelled(problem)) setError(googleMessage(problem));
    });
  };

  const onEmail = (event: SyntheticEvent) => {
    event.preventDefault();
    const address = email.trim();
    setError(null);
    if (!isEmailAddress(address)) {
      setError(INVALID_EMAIL);
      return;
    }
    setBusy("email");
    sendLink(address)
      .then(() => {
        setSentTo(address);
      })
      .catch((problem: unknown) => {
        setError(sendMessage(problem));
      })
      .finally(() => {
        setBusy(null);
      });
  };

  if (sentTo !== null) {
    return (
      <SignInFrame>
        <PanelHeading text="Check your email" />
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
            setCameBack(true);
          }}
        >
          Use a different email
        </button>
      </SignInFrame>
    );
  }

  return (
    <SignInFrame>
      <PanelHeading text="Sign in" moveFocus={cameBack} />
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
          <label className={styles.label} htmlFor={emailId}>
            Email
          </label>
          <input
            id={emailId}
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
      <p className="sr-only" role="status">
        {working === "google" && "Signing in…"}
        {working === "email" && "Sending…"}
      </p>
      {error && (
        <p className={styles.err} role="alert">
          {error}
        </p>
      )}
    </SignInFrame>
  );
}
