/** Sample mode (no Firebase settings; accounts spec §5.6). */
import { act, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { expect, test } from "vitest";
import { authSession, emitAuthEvent } from "@/lib/api/authEvents";
import { AuthProvider, useAuth } from "./AuthProvider";

let auth: ReturnType<typeof useAuth>;
function Status() {
  const value = useAuth();
  useEffect(() => {
    auth = value;
  }, [value]);
  return <p>{value.status}</p>;
}

test("a refusal signs out; a late one from before doesn't", async () => {
  render(
    <AuthProvider>
      <Status />
    </AuthProvider>,
  );
  await screen.findByText("signedOut");
  await act(() => auth.signInWithGoogle());
  expect(auth.user?.id).toBe("sample");
  const session = authSession();
  act(() => {
    emitAuthEvent({ kind: "unauthorized", session });
  });
  expect(screen.getByText("signedOut")).toBeInTheDocument();
  await act(() => auth.signInWithGoogle());
  act(() => {
    emitAuthEvent({ kind: "unauthorized", session });
  });
  expect(screen.getByText("signedIn")).toBeInTheDocument();
});
