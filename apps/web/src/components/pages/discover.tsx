"use client";
/** «Всі виконавці» й «Рекомендовано для вас». */
import { type Artist, endpoints, type Track } from "@musicdb/contracts/client";
import { useEndpoint, useInfiniteEndpoint, useMe } from "@musicdb/sdk/react";
import { Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { ArtistCard } from "@/components/music/cards";
import { PlayContextButton } from "@/components/music/common";
import { TrackList } from "@/components/music/track-list";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/ui/heading";
import { useI18n, useT } from "@/lib/i18n";

// ─── Всі виконавці ────────────────────────────────────────────────────────

const artistSorts = ["popular", "tracks", "followers", "name", "name_desc", "newest"] as const;

export function ArtistsView() {
  const t = useT();
  const [q, setQ] = useState("");
  const query = useDeferredValue(q.trim());
  const [sort, setSort] = useState<(typeof artistSorts)[number]>("popular");
  const list = useInfiniteEndpoint(endpoints.artists.list, {
    query: { sort, limit: 48, ...(query ? { q: query } : {}) },
  });
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items as Artist[]) ?? [], [list.data]);
  return (
    <div className="pb-10">
      <PageTitle pre={t("artists.headingPre")} accent={t("artists.headingAccent")} />
      <div className="flex flex-wrap items-center gap-2 px-4 pb-4 sm:px-6">
        <label className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("artists.search")}
            className="h-10 w-full rounded-full border border-line bg-surface-2/70 pr-3 pl-9 text-sm outline-none focus:border-accent"
          />
        </label>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          aria-label={t("catalog.sort")}
          className="h-10 rounded-full border border-line bg-surface-2/70 px-3 text-sm outline-none focus:border-accent"
        >
          {artistSorts.map((s) => (
            <option key={s} value={s}>
              {t(`artists.${s}`)}
            </option>
          ))}
        </select>
      </div>
      {!list.isLoading && items.length === 0 ? (
        <p className="px-6 py-16 text-center text-muted">{t("artists.empty")}</p>
      ) : (
        <div className="grid grid-cols-2 px-2.5 sm:grid-cols-3 sm:px-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
          {items.map((a) => (
            <ArtistCard key={a.id} artist={a} />
          ))}
        </div>
      )}
      {list.hasNextPage ? (
        <div className="mt-6 flex justify-center">
          <Button variant="outline" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
            {t("wheel.more")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// ─── Рекомендовано для вас ────────────────────────────────────────────────

export function RecommendationsView() {
  const { t } = useI18n();
  const me = useMe().data;
  const { data, isLoading } = useEndpoint(
    endpoints.discover.recommendations,
    { query: { limit: 50 } },
    {
      enabled: !!me,
    },
  );
  const items = (data?.items ?? []) as (Track & { reason: string })[];
  const context = { type: "recommendations" as const, name: t("nav.recommendations") };
  return (
    <div className="pb-10">
      <PageTitle
        pre={t("rec.headingPre")}
        accent={t("rec.headingAccent")}
        actions={items.length ? <PlayContextButton tracks={items} context={context} size="md" /> : null}
      />
      {!me ? (
        <div className="px-6 py-16 text-center">
          <p className="mx-auto mb-5 max-w-md text-muted">{t("rec.guest")}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="accent" asChild>
              <Link href="/atlas">{t("atlas.open")}</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/login?next=/recommendations">{t("common.signIn")}</Link>
            </Button>
          </div>
        </div>
      ) : isLoading ? (
        <div className="mx-4 h-64 animate-pulse rounded-xl bg-surface-2/60 sm:mx-6" />
      ) : items.length === 0 ? (
        <p className="px-6 py-16 text-center text-muted">{t("rec.empty")}</p>
      ) : (
        <div className="px-2 sm:px-4">
          <TrackList items={items.map((track) => ({ track }))} context={context} />
        </div>
      )}
    </div>
  );
}
