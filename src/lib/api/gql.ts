/** Hand-written GraphQL request layer (foundation spec §6.1, ADR-0019):
 * fetch + Firebase ID token + persisted-operation hash + errors-in-200 unwrap.
 * Caching belongs to TanStack Query; this module only performs one request. */
import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import type { User } from "@firebase/auth";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/auth/firebase";
import { authSession, emitAuthEvent } from "./authEvents";

/** A GraphQL error entry as the endpoint reports it. */
interface GraphQLErrorShape {
  message: string;
  extensions?: { code?: string };
}

/** Thrown when the endpoint reports errors — including inside an HTTP 200
 * (ADR-0017); callers surface `message` in the screen's error state. */
export class GqlError extends Error {
  /** Operation name, for logging (system design §4). */
  readonly operation: string;
  /** HTTP status; null when no response arrived. */
  readonly status: number | null;
  /** The API's error code, when it sent one. */
  readonly code: string | null;
  constructor(
    operation: string,
    message: string,
    status: number | null = null,
    code: string | null = null,
  ) {
    super(message);
    this.name = "GqlError";
    this.operation = operation;
    this.status = status;
    this.code = code;
  }
}

/** Read at call time so tests can stub it; Next inlines it in app builds. */
function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? "";
}

/** The generated documents carry `__meta__.hash` ("sha256:<hex>") when the
 * persisted-documents preset is on; narrow it here without `any`. */
function documentMeta(document: unknown): { hash?: string } {
  if (
    typeof document === "object" &&
    document !== null &&
    "__meta__" in document
  ) {
    return (document as { __meta__: { hash?: string } }).__meta__;
  }
  return {};
}

function operationName(document: unknown): string {
  const doc = document as {
    definitions?: { name?: { value?: string } }[];
  };
  return doc.definitions?.[0]?.name?.value ?? "unknown";
}

/** The first error code in a failed response; null when there is none. */
async function errorCode(res: Response): Promise<string | null> {
  try {
    const body = (await res.json()) as { errors?: GraphQLErrorShape[] };
    return body.errors?.[0]?.extensions?.code ?? null;
  } catch {
    return null;
  }
}

/** The Firebase user this request is sent for; null in sample mode or signed out. */
async function firebaseUser(): Promise<User | null> {
  if (!isFirebaseConfigured) return null;
  const auth = await getFirebaseAuth();
  return auth.currentUser;
}

/**
 * Executes one persisted GraphQL operation and returns its typed data.
 * Sends the APQ extension (`extensions.persistedQuery.sha256Hash`, hex without
 * the manifest's "sha256:" prefix) — the format the backend's store expects.
 * With `timeoutMs`, the request fails if it takes longer than that.
 */
export async function gqlRequest<TData, TVariables>(
  document: TypedDocumentNode<TData, TVariables>,
  variables?: TVariables,
  options: { timeoutMs?: number } = {},
): Promise<TData> {
  const op = operationName(document);
  // manifest keys carry a "sha256:" prefix; APQ wants bare hex
  const hash = documentMeta(document).hash?.replace(/^sha256:/, "");
  if (!hash) throw new GqlError(op, "Operation has no persisted hash.");
  const url = apiUrl();
  if (!url) throw new GqlError(op, "NEXT_PUBLIC_API_URL is not set.");

  const user = await firebaseUser();
  // read together with the user: the token below belongs to this sign-in
  const session = authSession();
  const token = user ? await user.getIdToken() : null;
  const res = await fetch(url, {
    method: "POST",
    ...(options.timeoutMs === undefined
      ? {}
      : { signal: AbortSignal.timeout(options.timeoutMs) }),
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      ...(variables === undefined ? {} : { variables }),
      extensions: { persistedQuery: { version: 1, sha256Hash: hash } },
    }),
  });

  if (!res.ok) {
    const code = await errorCode(res);
    if (res.status === 401) emitAuthEvent({ kind: "unauthorized", session });
    if (res.status === 403 && code === "ACCOUNT_REQUIRED") {
      emitAuthEvent({ kind: "accountRequired", session });
    }
    throw new GqlError(
      op,
      `API responded ${String(res.status)}.`,
      res.status,
      code,
    );
  }
  const envelope = (await res.json()) as {
    data?: TData;
    errors?: GraphQLErrorShape[];
  };
  if (envelope.errors && envelope.errors.length > 0) {
    // GraphQL can fail inside an HTTP 200 — log by operation name (ADR-0017).
    console.error(`GraphQL errors in ${op}:`, envelope.errors);
    throw new GqlError(
      op,
      envelope.errors[0]?.message ?? "Request failed.",
      res.status,
      envelope.errors[0]?.extensions?.code ?? null,
    );
  }
  if (envelope.data === undefined) {
    throw new GqlError(op, "Empty response.");
  }
  return envelope.data;
}
