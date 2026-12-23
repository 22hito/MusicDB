"use client";
import { endpoints, type GameClip } from "@musicdb/contracts/client";
import { useEndpoint } from "@musicdb/sdk/react";
import { useMemo } from "react";

/** Уривки й обкладинки до дванадцяти пісень. Посилання на звук живе чверть години, тож оновлюємо завчасно. */
export function useClips(ids: readonly number[]) {
  const q = useEndpoint(
    endpoints.games.clips,
    { query: { ids: ids.join(",") } },
    { enabled: ids.length > 0, staleTime: 8 * 60_000, refetchInterval: 9 * 60_000 },
  );
  const clips = useMemo(
    () => new Map<number, GameClip>((q.data?.items ?? []).map((c) => [c.id, c])),
    [q.data],
  );
  return { clips, ready: !!q.data, failed: !!q.error && !q.data, refetch: q.refetch };
}
