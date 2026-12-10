/** Finishes an email link (accounts spec §6.3): automatic in the browser that
 * asked for it; anywhere else it asks for the email. */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Loading } from "@/components/Loading";
import { Spinner } from "@/components/Spinner";
import { useAuth } from "@/lib/auth/AuthProvider";
import {
  LINK_EXPIRED,
  OFFLINE,
  WRONG_EMAIL,
  firebaseMessage,
  linkProblem,
  type LinkProblem,
} from "@/lib/auth/authErrors";
import { finishLink, isLink, savedEmail } from "@/lib/auth/emailLink";
import { SignInFrame } from "../SignInFrame";
import styles from "../page.module.css";

type View = "working" | "ask" | "expired";

/** Opened from the emailed link; goes to the app once sign-in is done. */
export default function EmailLinkPage() {
  const { status, configured, problem: signInProblem } = useAuth();
  const router = useRouter();
  const [view, setView] = useState<View>("working");
  const [problem, setProblem] = useState<LinkProblem | null>(null);
  // the message for a problem of kind "other"
  const [otherMessage, setOtherMessage] = useState("");
  const [email, setEmail] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (status === "signedIn") router.replace("/players");
    if (status === "signedOut" && !configured) router.replace("/sign-in");
    // the API refused the sign-in after the link worked: /sign-in says why
    if (status === "signedOut" && signInProblem && started.current)
      router.replace("/sign-in");
  }, [status, configured, signInProblem, router]);

  const finish = async (address: string) => {
    setView("working");
    setProblem(null);
    try {
      await finishLink(address, window.location.href);
    } catch (error) {
      console.error("Email link sign-in failed:", error);
      const why = linkProblem(error);
      setProblem(why);
      setOtherMessage(firebaseMessage(error, LINK_EXPIRED));
      setView(why === "expired" ? "expired" : "ask");
      setEmail(address);
    }
  };

  useEffect(() => {
    // once only: a link works a single time
    if (status !== "signedOut" || !configured || started.current) return;
    started.current = true;
    void (async () => {
      if (!(await isLink(window.location.href))) {
        setView("expired");
        return;
      }
      const address = savedEmail();
      if (address === null) setView("ask");
      else await finish(address);
    })();
  }, [status, configured]);

  if (status === "loading") return <Loading text="Loading…" />;
  if (status === "signedIn") return <Loading text="Signing in…" />;

  if (view === "expired") {
    return (
      <SignInFrame>
        <h1>Link not valid</h1>
        <p className={styles.lede}>{LINK_EXPIRED}</p>
        <Link className={styles.provider} href="/sign-in">
          Get a new link
        </Link>
      </SignInFrame>
    );
  }

  if (view === "working" || status === "registering") {
    return (
      <SignInFrame>
        <p className={styles.working} role="status">
          <Spinner /> Signing in…
        </p>
      </SignInFrame>
    );
  }

  return (
    <SignInFrame>
      <h1>Confirm your email</h1>
      <p className={styles.lede}>
        Enter the email address the link was sent to.
      </p>
      <form
        noValidate
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault();
          void finish(email.trim());
        }}
      >
        <label className={styles.label} htmlFor="email">
          Email
        </label>
        <input
          id="email"
          className={styles.input}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
        />
        <button type="submit" className={styles.provider}>
          {problem === "offline" ? "Try again" : "Sign in"}
        </button>
      </form>
      {problem !== null && (
        <p className={styles.err} role="alert">
          {problem === "wrongEmail"
            ? WRONG_EMAIL
            : problem === "offline"
              ? OFFLINE
              : otherMessage}
        </p>
      )}
    </SignInFrame>
  );
}
