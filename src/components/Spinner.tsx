import styles from "./Spinner.module.css";

/** A small busy mark; always shown beside words, so it is hidden from readers. */
export function Spinner() {
  return <span className={styles.spinner} aria-hidden />;
}
