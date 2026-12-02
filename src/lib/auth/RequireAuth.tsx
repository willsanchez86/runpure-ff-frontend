/** Route guard (foundation spec §2 states; accounts spec §5.1): signed-out
 * visitors to any app screen are sent to /sign-in; no data is fetched until the
 * session answers. */
"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Spinner } from "@/components/Spinner";
import styles from "./AccountGate.module.css";
import { useAuth } from "./AuthProvider";

/** Wraps the authenticated (app) layout. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "signedOut") router.replace("/sign-in");
  }, [status, router]);

  // another account signed in while this screen was open (for example in a
  // second tab): say so instead of showing a blank page
  if (status === "registering") {
    return (
      <div className={styles.wrap}>
        <p role="status">
          <Spinner /> Signing in…
        </p>
      </div>
    );
  }
  // nothing renders (and nothing fetches) until the session answers
  if (status !== "signedIn") return null;
  return <>{children}</>;
}
