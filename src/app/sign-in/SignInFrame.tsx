/** Layout shared by the sign-in screens (accounts spec §6.1 to §6.3). */
import type { ReactNode } from "react";
import styles from "./page.module.css";

/** The centered box both sign-in pages share. */
export function SignInFrame({ children }: { children: ReactNode }) {
  return (
    <div className={styles.signin}>
      <div className={styles.box}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden>
            FW
          </span>
          <span>
            <b>Fantasy Workbench</b>
            <span className={styles.brandSub}>Runpure FF · Phase 1</span>
          </span>
        </div>
        <div className={styles.panel}>{children}</div>
      </div>
    </div>
  );
}
