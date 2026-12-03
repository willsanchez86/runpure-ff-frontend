/** Finishes an email link (accounts spec §6.3): automatic in the browser that
 * asked for it; anywhere else it asks for the email. */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Spinner } from "@/components/Spinner";
import { useAuth } from "@/lib/auth/AuthProvider";
import { linkProblem, type LinkProblem } from "@/lib/auth/authErrors";
import { finishLink, isLink, savedEmail } from "@/lib/auth/emailLink";
import { errorFields, logEvent } from "@/lib/log";
import { SignInFrame } from "../SignInFrame";
import styles from "../page.module.css";

type View = "working" | "ask" | "expired";

/** Opened from the emailed link; goes to the app once sign-in is done. */
export default function EmailLinkPage() {
  const { status, configured, problem: refused } = useAuth();
  const router = useRouter();
  const [view, setView] = useState<View>("working");
  const [problem, setProblem] = useState<LinkProblem | null>(null);
  const [email, setEmail] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (status === "signedIn") router.replace("/players");
    // a refused sign-in ends on the sign-in page, which says why
    if (status === "signedOut" && (!configured || refused !== null))
      router.replace("/sign-in");
  }, [status, configured, refused, router]);

  const finish = async (address: string) => {
    setView("working");
    setProblem(null);
    try {
      await finishLink(address, window.location.href);
    } catch (error) {
      logEvent("auth.link_failed", errorFields(error), "error");
      const why = linkProblem(error);
      setProblem(why);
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
    })().catch((error: unknown) => {
      // Firebase didn't load, so the link wasn't checked or used
      logEvent("auth.link_check_failed", errorFields(error), "error");
      setProblem("offline");
      setView("ask");
    });
  }, [status, configured]);

  // not while a session answers or the app opens
  const waiting = status !== "signedOut";
  if (view === "expired" && !waiting) {
    return (
      <SignInFrame>
        <h1>Link not valid</h1>
        <p className={styles.lede}>
          This link has expired or was already used.
        </p>
        <Link className={styles.provider} href="/sign-in">
          Get a new link
        </Link>
      </SignInFrame>
    );
  }

  if (view === "working" || waiting) {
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
            ? "That isn't the email this link was sent to."
            : "Can't connect. Check your internet and try again."}
        </p>
      )}
    </SignInFrame>
  );
}
