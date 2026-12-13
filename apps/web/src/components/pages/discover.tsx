"use client";
/** Сторінки з v1: «Що послухати», «Топ 100», «Всі виконавці», «Рекомендовано для вас». */
import { type Artist, type ChartEntry, endpoints, type Track } from "@musicdb/contracts/client";
import { formatDuration } from "@musicdb/i18n";
import { useEndpoint, useInfiniteEndpoint, useMe } from "@musicdb/sdk/react";
import { Play, Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { ArtistCard } from "@/components/music/cards";
import { ArtistLinks, Equalizer, LikeButton, PlayContextButton } from "@/components/music/common";
import { useTrackMenu } from "@/components/music/track-actions";
import { TrackList } from "@/components/music/track-list";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Cover } from "@/components/ui/cover";
import { PageTitle, Segmented } from "@/components/ui/heading";
import { ContextMenu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { useI18n, useT } from "@/lib/i18n";
import { exploreTiles } from "@/lib/nav";
import { playerStore, usePlayer } from "@/player/store";

// ─── Що послухати ─────────────────────────────────────────────────────────

/**
 * «Що послухати» — покажчик розділів, як табличка в магазині платівок: великі назви й один рядок пояснення,
 * згруповані за тим, навіщо людина прийшла.
 */
const exploreGroups = [
  {
    key: "groupFind",
    hrefs: ["/top", "/recommendations", "/taste", "/artists", "/time-machine", "/catalog"],
  },
  { key: "groupPlay", hrefs: ["/wheel", "/battle"] },
  { key: "groupYou", hrefs: ["/recap", "/stats"] },
] as const;

export function ExploreView() {
  const t = useT();
  const tiles = exploreTiles(t);
  return (
    <div className="pb-10">
      <PageTitle pre={t("explore.headingPre")} accent={t("explore.headingAccent")} />
      <div className="space-y-10 px-4 sm:px-6">
        {exploreGroups.map((g) => {
          const items = g.hrefs.flatMap((h) => tiles.filter((x) => x.href === h));
          if (!items.length) return null;
          return (
            <section key={g.key}>
              <h2 className="mb-1 text-[14px] font-semibold text-muted">{t(`explore.${g.key}`)}</h2>
              <ul className="grid border-t border-line sm:grid-cols-2 sm:gap-x-10">
                {items.map((tile) => (
                  <li key={tile.href} className="border-b border-line">
                    <Link href={tile.href} className="group flex items-baseline justify-between gap-4 py-4">
                      <span className="min-w-0">
                        <span className="title-display block text-[24px] underline-offset-4 group-hover:underline sm:text-[28px]">
                          {tile.title}
                        </span>
                        <span className="mt-1 block max-w-[46ch] text-[14px] text-muted">{tile.sub}</span>
                      </span>
                      <tile.icon className="size-5 shrink-0 text-subtle transition-colors group-hover:text-accent" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

// ─── Топ 100 ──────────────────────────────────────────────────────────────

type ChartTrack = ChartEntry;
const periods = ["day", "week", "month", "all"] as const;
const chartSources = ["all", "catalog", "community"] as const;

export function TopView() {
  const t = useT();
  const [period, setPeriod] = useState<(typeof periods)[number]>("week");
  const [source, setSource] = useState<(typeof chartSources)[number]>("all");
  const [genre, setGenre] = useState<{ slug: string; name: string } | null>(null);
  const genres = useEndpoint(endpoints.genres.list);
  const topGenres = useMemo(
    () => [...(genres.data?.items ?? [])].sort((a, b) => b.trackCount - a.trackCount).slice(0, 14),
    [genres.data],
  );
  const { data, isLoading } = useEndpoint(endpoints.discover.charts, {
    query: {
      period,
      limit: 100,
      ...(source !== "all" ? { source } : {}),
      ...(genre ? { genre: genre.slug } : {}),
    },
  });
  const tracks = (data?.items ?? []) as ChartTrack[];
  const context = {
    type: "chart" as const,
    id: `${period}-${source}-${genre?.slug ?? "all"}`,
    name: [t("nav.top"), t(`top.${period}`), genre?.name].filter(Boolean).join(", "),
  };
  const leader = Math.max(1, tracks[0]?.listeners ?? 0, tracks[0]?.plays ?? 0);
  const value = (x: ChartTrack) => x.listeners || x.plays;
  const play = (i: number) => playerStore.getState().playContext(tracks, i, context);
  return (
    <div className="pb-10">
      <PageTitle
        pre={t("top.headingPre")}
        accent={t("top.headingAccent")}
        sub={t("top.sub")}
        actions={
          <>
            <Segmented
              value={period}
              onChange={setPeriod}
              options={periods.map((p) => ({ value: p, label: t(`top.${p}`) }))}
            />
            <PlayContextButton tracks={tracks} context={context} size="md" />
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 pb-6 sm:px-6">
        <Segmented
          value={source}
          onChange={setSource}
          options={chartSources.map((x) => ({
            value: x,
            label:
              x === "all"
                ? t("top.sourceAll")
                : t(x === "catalog" ? "catalog.sourceCatalog" : "catalog.sourceCommunity"),
          }))}
        />
        <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
          <Chip active={!genre} onClick={() => setGenre(null)}>
            {t("top.allGenres")}
          </Chip>
          {topGenres.map((g) => (
            <Chip
              key={g.id}
              active={genre?.slug === g.slug}
              onClick={() => setGenre(genre?.slug === g.slug ? null : g)}
            >
              {g.name}
            </Chip>
          ))}
        </div>
      </div>
      {isLoading ? (
        <div className="skeleton mx-4 h-72 rounded-md sm:mx-6" />
      ) : tracks.length === 0 ? (
        <p className="px-6 py-16 text-center text-muted">{t("top.empty")}</p>
      ) : (
        <>
          <NumberOne track={tracks[0]!} onPlay={() => play(0)} context={context} />
          <ol className="mt-2 px-2 sm:px-4">
            {tracks.slice(1).map((x, i) => (
              <TopRow
                key={x.id}
                track={x}
                share={value(x) / leader}
                onPlay={() => play(i + 1)}
                context={context}
              />
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

function useCurrent(trackId: string, context: { type: string; id?: string }) {
  return usePlayer(
    (s) =>
      s.current?.track.id === trackId &&
      s.context?.type === context.type &&
      (s.context?.id ?? null) === (context.id ?? null),
  );
}

/** Перше місце — окремо й великим: обкладинка, номер, назва, скільки людей слухали. Решта чарту — списком. */
function NumberOne({
  track,
  onPlay,
  context,
}: {
  track: ChartTrack;
  onPlay: () => void;
  context: { type: string; id?: string };
}) {
  const t = useT();
  const current = useCurrent(track.id, context);
  return (
    <section className="mx-4 flex flex-col gap-6 border-y border-line py-6 sm:mx-6 sm:flex-row sm:items-end">
      <button
        type="button"
        onClick={onPlay}
        className="group relative w-44 shrink-0 sm:w-56"
        aria-label={`${t("common.play")} ${track.title}`}
      >
        <Cover src={track.release?.coverUrl} alt="" size={256} seed={track.id} className="w-full" />
        <span className="absolute right-3 bottom-3 flex size-11 items-center justify-center rounded-full bg-accent text-on-accent opacity-0 transition-opacity group-hover:opacity-100">
          <Play className="size-5 translate-x-[1px]" fill="currentColor" strokeWidth={0} />
        </span>
      </button>
      <div className="min-w-0">
        <div className="flex items-end gap-4">
          <span className="title-display text-[88px] leading-[0.8] text-fg sm:text-[128px]">1</span>
          <Movement track={track} className="mb-2" />
        </div>
        <Link
          href={`/track/${track.id}`}
          className={cn(
            "title-display mt-4 block text-[30px] underline-offset-4 hover:underline sm:text-[40px]",
            current && "text-accent",
          )}
        >
          {track.title}
        </Link>
        <ArtistLinks artists={track.artists} className="mt-1 block text-[15px] text-fg-2" />
        {track.listeners || track.plays ? (
          <p className="mt-2 text-[14px] text-muted">
            {t("top.listeners", { count: track.listeners || track.plays })}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** Рух у чарті відносно попереднього періоду (як у Billboard / Last.fm). */
function Movement({ track, className }: { track: ChartTrack; className?: string }) {
  const t = useT();
  if (track.isNew)
    return (
      <span className={cn("mt-1 text-[11px] font-semibold text-accent", className)}>{t("top.isNew")}</span>
    );
  if (track.previousRank === null) return null;
  const delta = track.previousRank - track.rank;
  if (delta === 0)
    return (
      <span title={t("top.same")} className={cn("mt-1 text-[10px] text-subtle", className)}>
        —
      </span>
    );
  const up = delta > 0;
  return (
    <span
      title={t(up ? "top.up" : "top.down", { count: Math.abs(delta) })}
      className={cn(
        "mt-1 flex items-center text-[10px] font-bold tabular-nums",
        up ? "text-success" : "text-danger",
        className,
      )}
    >
      {up ? "▲" : "▼"}
      {Math.abs(delta)}
    </span>
  );
}

function TopRow({
  track,
  share,
  onPlay,
  context,
}: {
  track: ChartTrack;
  share: number;
  onPlay: () => void;
  context: { type: string; id?: string };
}) {
  const t = useT();
  const current = useCurrent(track.id, context);
  const playing = usePlayer((s) => s.status === "playing");
  const menu = useTrackMenu(track);
  return (
    <ContextMenu items={menu}>
      <li
        className="group grid grid-cols-[40px_48px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line/60 px-2 py-2 hover:bg-surface-1"
        onDoubleClick={onPlay}
      >
        <span className="flex flex-col items-center leading-none">
          <span className="font-display text-[22px] font-bold text-fg-2 tabular-nums">
            {current && playing ? <Equalizer /> : track.rank}
          </span>
          <Movement track={track} />
        </span>
        <button
          type="button"
          onClick={onPlay}
          className="relative"
          aria-label={`${t("common.play")} ${track.title}`}
        >
          <Cover src={track.release?.coverUrl} alt="" size={48} seed={track.id} className="w-12" />
          <span className="absolute inset-0 hidden items-center justify-center rounded-[3px] bg-black/50 group-hover:flex">
            <Play className="size-4 text-white" fill="currentColor" strokeWidth={0} />
          </span>
        </button>
        <div className="min-w-0">
          <Link
            href={`/track/${track.id}`}
            className={cn("block truncate text-[15px] font-medium hover:underline", current && "text-accent")}
          >
            {track.title}
          </Link>
          <ArtistLinks artists={track.artists} className="block truncate text-[13px] text-muted" />
          {/* Смужка — частка слухачів відносно лідера. */}
          <div className="mt-1.5 h-[3px] overflow-hidden bg-surface-3">
            <div className="h-full bg-fg/35" style={{ width: `${Math.max(3, share * 100)}%` }} />
          </div>
        </div>
        <div className="flex items-center gap-3 text-[13px] text-muted">
          {track.listeners || track.plays ? (
            <span className="hidden tabular-nums sm:inline">
              {t("top.listeners", { count: track.listeners || track.plays })}
            </span>
          ) : null}
          <LikeButton track={track} size="sm" />
          <span className="hidden w-10 text-right tabular-nums md:inline">
            {formatDuration(track.durationMs)}
          </span>
        </div>
      </li>
    </ContextMenu>
  );
}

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
            className="h-10 w-full rounded-md border border-line bg-surface-1 pr-3 pl-9 text-sm outline-none focus:border-fg/60"
          />
        </label>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          aria-label={t("catalog.sort")}
          className="h-10 rounded-md border border-line bg-surface-1 px-3 text-sm outline-none focus:border-fg/60"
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
          <p className="mb-4 text-muted">{t("taste.loginHint")}</p>
          <Button asChild>
            <Link href="/login?next=/recommendations">{t("common.signIn")}</Link>
          </Button>
        </div>
      ) : isLoading ? (
        <div className="mx-4 h-64 skeleton rounded-md sm:mx-6" />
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
