/** Shown when sign-in couldn't finish (accounts spec §6.4): no account yet, or
 * the account couldn't be checked. No data is fetched behind it. */
"use client";

import { useState, type ReactNode } from "react";
import { Loading } from "@/components/Loading";
import { Spinner } from "@/components/Spinner";
import { GqlError } from "@/lib/api/gql";
import { useMe } from "@/lib/api/hooks";
import { useAuth } from "./AuthProvider";
import { apiMessage } from "./authErrors";
import styles from "./AccountGate.module.css";

/** Sits inside RequireAuth, around the app shell's content. */
export function AccountGate({ children }: { children: ReactNode }) {
  const me = useMe();
  const { recording, retrySignIn, signOutUser } = useAuth();
  const [busy, setBusy] = useState(false);

  if (me.data) return <>{children}</>;
  // no flash of content while the account check runs
  if (me.isLoading && !busy) return <Loading text="Loading…" />;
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

  const noAccount =
    me.error instanceof GqlError && me.error.code === "ACCOUNT_REQUIRED";

  const tryAgain = async () => {
    setBusy(true);
    try {
      await retrySignIn();
    } catch (error) {
      console.error("Try again failed:", error);
      await me.refetch();
    }
    setBusy(false);
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.panel} role="alert">
        <h1>
          {noAccount
            ? "Your account isn't set up yet"
            : "Couldn't check your account"}
        </h1>
        <p>
          {noAccount
            ? "You're signed in, but we couldn't finish creating your account. No data is shown until it's done."
            : apiMessage(me.error)}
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
