"use client";
/** Пісні каталогу до портрета слуху: жанри найближчих родин атласу, упереміш. */
import type { Track } from "@musicdb/contracts";
import { endpoints } from "@musicdb/contracts/client";
import type { Taste } from "@musicdb/groove";
import { useEndpoint } from "@musicdb/sdk/react";
import { useQuery } from "@tanstack/react-query";
import { familyBySlug } from "@/atlas/data";
import { familyGenres } from "@/atlas/play";
import { api } from "@/lib/api";

export function useEarTracks(taste: Taste | null | undefined, limit = 16) {
  const genres = useEndpoint(endpoints.genres.list, undefined, { enabled: !!taste });
  const list = genres.data?.items;
  const day = new Date().toISOString().slice(0, 10);
  // Дві-три провідні родини; якщо в каталозі для родини порожньо, беремо наступну.
  const picks =
    taste && list
      ? taste.families
          .map((f) => ({
            ...f,
            genres: familyGenres(familyBySlug(f.slug)!, list).filter((g) => g.trackCount),
          }))
          .filter((f) => f.genres.length && f.share > 0.02)
          .slice(0, 3)
      : [];
  const key = picks.map((p) => p.slug).join(",");
  const query = useQuery({
    queryKey: ["ear-tracks", key, day, limit],
    enabled: picks.length > 0,
    staleTime: 60 * 60_000,
    queryFn: async () => {
      const total = picks.reduce((s, p) => s + p.share, 0);
      const pages = await Promise.all(
        picks.map((p) =>
          api.tracks.browse({
            query: {
              genre: p.genres[0]!.slug,
              sort: "random",
              seed: `${day}${p.slug}`.replace(/[^a-z0-9]/g, "").slice(0, 24),
              limit: 25,
            },
          }),
        ),
      );
      const out: Track[] = [];
      const seen = new Set<string>();
      const quota = picks.map((p) => Math.max(2, Math.round((p.share / total) * limit)));
      for (let i = 0; i < 25 && out.length < limit; i++)
        for (const [n, page] of pages.entries()) {
          const t = page.items[i] as Track | undefined;
          if (!t || i >= quota[n]! || seen.has(t.id) || out.length >= limit) continue;
          seen.add(t.id);
          out.push(t);
        }
      return out;
    },
  });
  return { tracks: query.data ?? [], loading: genres.isLoading || (picks.length > 0 && query.isLoading) };
}
