/** The signed-in account's watch list for the screens (watch-list spec §4):
 * one query, one optimistic star change per player, and a rule that a late
 * reply never overwrites newer state. Server state lives in TanStack Query
 * under the account's ID, so it goes with the account. */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMe } from "@/lib/api/hooks";
import { dataSource } from "@/lib/api/sources";

/** One star change being sent. */
interface Change {
  playerId: string;
  name: string;
  watched: boolean;
}

/** What the screens read and do. */
export interface WatchList {
  /** IDs shown as watched, including changes still being sent. */
  watched: ReadonlySet<string>;
  /** loading and error: stars and the filter are disabled; never shown as an empty list. */
  status: "loading" | "error" | "ready";
  /** Why the last change failed; null when none did. */
  failure: string | null;
  /** True while this player's change is being sent. */
  isBusy: (playerId: string) => boolean;
  toggle: (playerId: string, name: string) => void;
  /** Loads the list again after a failure. */
  retry: () => void;
  dismissFailure: () => void;
}

const WatchListContext = createContext<WatchList | null>(null);

/** Counts star changes, so a list read that overlapped one is read again. */
let changeCount = 0;

/** Reads the list; a read that a change overlapped may be older than it, so it repeats. */
async function readSettledList(): Promise<string[]> {
  for (;;) {
    const countBefore = changeCount;
    const ids = await dataSource.watchList();
    if (changeCount === countBefore) return ids;
  }
}

/** The list with the given IDs on it, or off it. */
function withState(
  list: readonly string[],
  ids: readonly string[],
  watched: boolean,
): string[] {
  const rest = list.filter((id) => !ids.includes(id));
  return watched ? [...rest, ...ids] : rest;
}

/** Mounts around the screens that show stars. */
export function WatchListProvider({ children }: { children: ReactNode }) {
  const accountId = useMe().data?.id ?? null;
  const client = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const queryKey = useMemo(() => ["watchList", accountId], [accountId]);

  const query = useQuery({
    queryKey,
    queryFn: readSettledList,
    enabled: accountId !== null,
  });
  const { refetch } = query;

  const { mutate } = useMutation({
    mutationKey: queryKey,
    mutationFn: (change: Change) =>
      dataSource.setWatched(change.playerId, change.watched),
    onMutate: () => {
      changeCount += 1;
      setFailure(null);
    },
    onSuccess: (ids, change) => {
      // only this reply's own IDs change, and only in this account's list
      client.setQueryData<string[]>(
        queryKey,
        (list) => list && withState(list, ids, change.watched),
      );
    },
    onError: (_error, change) => {
      setFailure(
        `Couldn't ${change.watched ? "add" : "remove"} ${change.name}. Your watch list is shown as last saved.`,
      );
      // the change may have reached the server: ask for the saved list
      void client.invalidateQueries({ queryKey });
    },
    onSettled: () => {
      changeCount += 1;
    },
  });

  const sending = useMutationState<Change>({
    filters: { mutationKey: queryKey, status: "pending" },
    select: (mutation) => mutation.state.variables as Change,
  });

  const watched = useMemo(() => {
    let list: readonly string[] = query.data ?? [];
    for (const change of sending)
      list = withState(list, [change.playerId], change.watched);
    return new Set(list);
  }, [query.data, sending]);

  const status = query.data ? "ready" : query.isError ? "error" : "loading";

  const isBusy = useCallback(
    (playerId: string) =>
      client.isMutating({
        mutationKey: queryKey,
        predicate: (mutation) =>
          (mutation.state.variables as Change | undefined)?.playerId ===
          playerId,
      }) > 0,
    [client, queryKey],
  );

  const toggle = useCallback(
    (playerId: string, name: string) => {
      // asked of the cache, not of render state: two fast clicks can't both pass
      if (status !== "ready" || isBusy(playerId)) return;
      mutate({ playerId, name, watched: !watched.has(playerId) });
    },
    [status, isBusy, mutate, watched],
  );

  const value = useMemo<WatchList>(
    () => ({
      watched,
      status,
      failure,
      isBusy,
      toggle,
      retry: () => {
        void refetch();
      },
      dismissFailure: () => {
        setFailure(null);
      },
    }),
    [watched, status, failure, isBusy, toggle, refetch],
  );

  return (
    <WatchListContext.Provider value={value}>
      {children}
    </WatchListContext.Provider>
  );
}

/** Reads the watch list; throws outside WatchListProvider (a wiring bug). */
export function useWatchList(): WatchList {
  const value = useContext(WatchListContext);
  if (!value)
    throw new Error("useWatchList must be used inside <WatchListProvider>");
  return value;
}
