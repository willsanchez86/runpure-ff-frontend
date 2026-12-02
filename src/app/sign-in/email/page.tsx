/** Finishes an email link (accounts spec §6.3): automatic in the browser that
 * asked for it; anywhere else it asks for the email. */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type SyntheticEvent } from "react";
import { PanelHeading } from "@/components/PanelHeading";
import { Spinner } from "@/components/Spinner";
import { useAuth } from "@/lib/auth/AuthProvider";
import {
  INVALID_EMAIL,
  linkProblem,
  OFFLINE,
  type LinkProblem,
} from "@/lib/auth/authErrors";
import {
  finishLink,
  isEmailAddress,
  isLink,
  savedEmail,
} from "@/lib/auth/emailLink";
import { SignInFrame } from "../SignInFrame";
import styles from "../page.module.css";

type View = "working" | "ask" | "expired";
/** Why the form is still showing; "invalidEmail" is found before anything is sent. */
type FormProblem = Exclude<LinkProblem, "expired"> | "invalidEmail";

const MESSAGES: Record<FormProblem, string> = {
  wrongEmail: "That isn't the email this link was sent to.",
  offline: OFFLINE,
  invalidEmail: INVALID_EMAIL,
};

/** Opened from the emailed link; goes to the app once sign-in is done. */
export default function EmailLinkPage() {
  const { status, configured } = useAuth();
  const router = useRouter();
  const [view, setView] = useState<View>("working");
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const [email, setEmail] = useState("");
  const started = useRef(false);
  const finishing = useRef(false);
  const wasSignedIn = useRef(false);
  const emailId = useId();

  useEffect(() => {
    if (status === "registering" || status === "signedIn") {
      wasSignedIn.current = true;
    }
    if (status === "signedIn") router.replace("/players");
    if (status !== "signedOut") return;
    // signed in and refused (401), or sample mode: nothing left to finish here
    if (wasSignedIn.current || !configured) router.replace("/sign-in");
  }, [status, configured, router]);

  const finish = async (address: string) => {
    // a link works a single time, so never finish it twice at once
    if (finishing.current) return;
    finishing.current = true;
    setView("working");
    setProblem(null);
    try {
      await finishLink(address, window.location.href);
    } catch (error) {
      const why = linkProblem(error);
      setEmail(address);
      setView(why === "expired" ? "expired" : "ask");
      setProblem(why === "expired" ? null : why);
    }
    finishing.current = false;
  };

  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!isEmailAddress(address)) {
      setProblem("invalidEmail");
      return;
    }
    void finish(address);
  };

  useEffect(() => {
    // once only: a link works a single time
    if (status !== "signedOut" || !configured || started.current) return;
    started.current = true;
    void (async () => {
      const address = savedEmail();
      try {
        if (!(await isLink(window.location.href))) {
          setView("expired");
          return;
        }
      } catch {
        // Firebase's code couldn't be loaded, so the link isn't used up
        setEmail(address ?? "");
        setProblem("offline");
        setView("ask");
        return;
      }
      if (address === null) {
        setView("ask");
        return;
      }
      await finish(address);
    })();
  }, [status, configured]);

  if (status === "loading" || status === "signedIn") return null;

  if (view === "expired") {
    return (
      <SignInFrame>
        <PanelHeading text="Link not valid" />
        <p className={styles.lede}>
          This link has expired or was already used.
        </p>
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
      <PanelHeading text="Confirm your email" />
      <p className={styles.lede}>
        Enter the email address the link was sent to.
      </p>
      <form noValidate onSubmit={onSubmit}>
        <label className={styles.label} htmlFor={emailId}>
          Email
        </label>
        <input
          id={emailId}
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
          {MESSAGES[problem]}
        </p>
      )}
    </SignInFrame>
  );
}
