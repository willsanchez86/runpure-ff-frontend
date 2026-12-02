/** Shown when sign-in couldn't finish (accounts spec §6.4): no account yet, or
 * the account couldn't be checked. No data is fetched behind it. */
"use client";

import { useState, type ReactNode } from "react";
import { PanelHeading } from "@/components/PanelHeading";
import { Spinner } from "@/components/Spinner";
import { GqlError } from "@/lib/api/gql";
import { useMe } from "@/lib/api/hooks";
import { useAuth } from "./AuthProvider";
import styles from "./AccountGate.module.css";

/** Sits inside RequireAuth, around the app shell's content. */
export function AccountGate({ children }: { children: ReactNode }) {
  const me = useMe();
  const { recording, retrySignIn, signOutUser } = useAuth();
  const [busy, setBusy] = useState(false);
  // the last answer, kept on screen while "Try again" asks for a new one
  const [wasNoAccount, setWasNoAccount] = useState(false);

  if (me.data) return <>{children}</>;
  // signIn is still being sent: wait for it before saying anything is wrong
  if (recording) {
    return (
      <div className={styles.wrap}>
        <p role="status">
          <Spinner /> Signing in…
        </p>
      </div>
    );
  }

  // no flash of content while the account check runs
  if (me.isLoading && !busy) return null;

  const isNoAccount =
    me.error instanceof GqlError && me.error.code === "ACCOUNT_REQUIRED";
  const noAccount = busy ? wasNoAccount : isNoAccount;

  const tryAgain = async () => {
    setWasNoAccount(isNoAccount);
    setBusy(true);
    try {
      await retrySignIn();
    } catch {
      await me.refetch();
    }
    setBusy(false);
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.panel} role="alert">
        <PanelHeading
          text={
            noAccount
              ? "Your account isn't set up yet"
              : "Couldn't check your account"
          }
        />
        <p>
          {noAccount
            ? "You're signed in, but we couldn't finish creating your account. No data is shown until it's done."
            : "The app can't reach the server."}
        </p>
        <p className="sr-only" role="status">
          {busy && "Trying again…"}
        </p>
        <button
          type="button"
          className={styles.btn}
          disabled={busy}
          aria-busy={busy}
          onClick={() => {
            void tryAgain();
          }}
        >
          {busy ? (
            <>
              <Spinner /> Trying again…
            </>
          ) : (
            "Try again"
          )}
        </button>{" "}
        <button
          type="button"
          className={styles.btn}
          disabled={busy}
          onClick={() => {
            void signOutUser();
          }}
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
