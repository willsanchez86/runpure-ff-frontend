/** Email-link sign-in (ADR-0021; accounts spec §5.4). The email is never in
 * the link; the browser that asked for it keeps the email. */
import { getFirebaseAuth } from "./firebase";

const KEY = "ffw-email-for-sign-in";

/** True when the text looks like an email address (checked before it is used). */
export function isEmailAddress(text: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
}

/** The email this browser asked a link for; null when there is none. */
export function savedEmail(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Forgets the saved email. */
export function forgetEmail(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // blocked storage: nothing was saved
  }
}

/** Emails a sign-in link, then saves the address in this browser. */
export async function sendLink(email: string): Promise<void> {
  const auth = await getFirebaseAuth();
  const { sendSignInLinkToEmail } = await import("@firebase/auth");
  await sendSignInLinkToEmail(auth, email, {
    url: `${window.location.origin}/sign-in/email`,
    handleCodeInApp: true,
  });
  try {
    localStorage.setItem(KEY, email);
  } catch {
    // blocked storage: the link page asks for the email
  }
}

/** True when this address is a Firebase sign-in link. */
export async function isLink(href: string): Promise<boolean> {
  const auth = await getFirebaseAuth();
  const { isSignInWithEmailLink } = await import("@firebase/auth");
  return isSignInWithEmailLink(auth, href);
}

/** Finishes sign-in, then forgets the email and the link's code. */
export async function finishLink(email: string, href: string): Promise<void> {
  const auth = await getFirebaseAuth();
  const { signInWithEmailLink } = await import("@firebase/auth");
  await signInWithEmailLink(auth, email, href);
  forgetEmail();
  window.history.replaceState(null, "", "/sign-in/email");
}
