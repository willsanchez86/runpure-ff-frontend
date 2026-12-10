/** Progress shown while the session or account is checked (accounts spec §6.5, v1.4). */
import { Spinner } from "./Spinner";
import styles from "./Loading.module.css";

/** A centered spinner with words, announced to screen readers. */
export function Loading({ text }: { text: string }) {
  return (
    <p className={styles.loading} role="status">
      <Spinner /> {text}
    </p>
  );
}
