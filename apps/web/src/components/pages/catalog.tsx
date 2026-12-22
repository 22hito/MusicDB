"use client";
/**
 * Каталог: мапа жанрів (площа — кількість пісень), смуга десятиліть і таблиця під ними. Заголовок — це
 * поточний відбір словами: «5 320 пісень, рок, 1990-ті», кожне слово можна зняти. Десятиліття рахуються
 * для обраного жанру. Ще: джерело (каталог, ком'юніті, «у фоні»), пошук, сортування колонок, перемішування.
 * Усі фільтри — в адресі сторінки, тож відібраним можна поділитися посиланням.
 */
import { endpoints, type Track } from "@musicdb/contracts/client";
import { formatDuration } from "@musicdb/i18n";
import { useEndpoint, useInfiniteEndpoint } from "@musicdb/sdk/react";
import {
  ArrowDown,
  ArrowUp,
  Disc3,
  Headphones,
  MoreHorizontal,
  Plus,
  Search,
  Shuffle,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { GenreMap } from "@/components/catalog/genre-map";
import { ArtistLinks, Equalizer, ExplicitBadge, LikeButton } from "@/components/music/common";
import { useTrackMenu } from "@/components/music/track-actions";
import { localDate } from "@/components/releases/dates";
import { Button, IconButton } from "@/components/ui/button";
import { Avatar, Cover } from "@/components/ui/cover";
import { CountUp, Segmented } from "@/components/ui/heading";
import { ContextMenu, DropdownMenu } from "@/components/ui/menu";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { GenreName, useGenreName } from "@/lib/genre-name";
import { useI18n, useT } from "@/lib/i18n";
import { useScrollElement } from "@/lib/scroll";
import { useTouchDevice } from "@/lib/use-touch-device";
import { playerStore, usePlayer } from "@/player/store";

type Source = "catalog" | "community" | "background";
type Column = "title" | "artist" | "release" | "duration" | "album" | "plays" | "rating";

const sources: Source[] = ["catalog", "community", "background"];
const columns: Column[] = ["title", "artist", "release", "duration", "album", "plays", "rating"];

function filtersFor(source: Source) {
  return source === "background" ? ({ playable: "audio" } as const) : ({ source, playable: "any" } as const);
}

export function CatalogView() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // «У фоні» має сенс лише на телефоні/планшеті: на комп'ютері у фоні грає все.
  const touch = useTouchDevice();
  const requested = (sources as string[]).includes(params.get("source") ?? "")
    ? (params.get("source") as Source)
    : "catalog";
  const source: Source = requested === "background" && !touch ? "catalog" : requested;
  const genre = params.get("genre") ?? "";
  const decadeParam = Number(params.get("decade"));
  const decade = decadeParam >= 1900 && decadeParam % 10 === 0 ? decadeParam : null;
  const sortParam = params.get("sort")?.split(":") ?? [];
  const sort =
    (columns as string[]).includes(sortParam[0] ?? "") && (sortParam[1] === "asc" || sortParam[1] === "desc")
      ? { column: sortParam[0] as Column, dir: sortParam[1] as "asc" | "desc" }
      : null;

  /** Оновлює параметри адреси (порожнє значення — прибрати), без прокрутки нагору. */
  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const setSource = (s: Source) => setParams({ source: s === "catalog" ? null : s });
  const setGenre = (g: string) => setParams({ genre: g || null });
  const setSort = (s: { column: Column; dir: "asc" | "desc" } | null) =>
    setParams({ sort: s ? `${s.column}:${s.dir}` : null });

  // Пошук — у полі одразу, в адресі — із затримкою.
  const [q, setQ] = useState(params.get("q") ?? "");
  const query = useDeferredValue(q.trim());
  const urlQ = params.get("q") ?? "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: синхронізуємо лише текст пошуку
  useEffect(() => {
    if (query === urlQ) return;
    const id = setTimeout(() => setParams({ q: query || null }), 350);
    return () => clearTimeout(id);
  }, [query, urlQ]);
  const timeline = useEndpoint(endpoints.discover.timeline, { query: genre ? { genre } : {} });

  const stats = useEndpoint(endpoints.discover.stats, { query: filtersFor(source) });
  const genres = useEndpoint(endpoints.genres.list);
  const genreLabel = useGenreName();
  const genreOptions = useMemo(
    () =>
      [...(genres.data?.items ?? [])]
        .filter((g) => g.trackCount > 0)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [genres.data],
  );

  const baseQuery = {
    ...filtersFor(source),
    ...(genre ? { genre } : {}),
    ...(query ? { q: query } : {}),
    ...(decade ? { decade } : {}),
  };
  const list = useInfiniteEndpoint(endpoints.tracks.browse, {
    query: {
      ...baseQuery,
      limit: 50,
      ...(sort ? { column: sort.column, dir: sort.dir } : { sort: "popular" }),
    },
  });
  const tracks = useMemo(() => list.data?.pages.flatMap((p) => p.items as Track[]) ?? [], [list.data]);
  const context = {
    type: "catalog" as const,
    id: source,
    name: t(`catalog.source${source[0]!.toUpperCase()}${source.slice(1)}` as "catalog.sourceCatalog"),
  };

  const toggleSort = (column: Column) => {
    const first = column === "plays" || column === "rating" ? "desc" : "asc";
    setSort(
      sort?.column !== column
        ? { column, dir: first }
        : sort.dir === first
          ? { column, dir: first === "asc" ? "desc" : "asc" }
          : null,
    );
  };

  const shuffle = async () => {
    const seed = Math.random().toString(36).slice(2, 10);
    const res = await api.tracks.browse({ query: { ...baseQuery, sort: "random", seed, limit: 100 } });
    if (res.items.length) playerStore.getState().playContext(res.items, 0, context);
  };

  // Нескінченне підвантаження: сторожовий елемент біля кінця таблиці.
  const sentinel = useRef<HTMLDivElement>(null);
  const root = useScrollElement();
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && list.hasNextPage && !list.isFetchingNextPage)
          void list.fetchNextPage();
      },
      { root, rootMargin: "600px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [root, list.hasNextPage, list.isFetchingNextPage, list.fetchNextPage]);

  const decades = timeline.data?.decades ?? [];
  const most = Math.log(Math.max(1, ...decades.map((d) => d.tracks)) + 1);
  const genreInfo = genreOptions.find((g) => g.slug === genre);
  // Скільки пісень у відборі. Для тексту пошуку точного числа немає — тоді його не показуємо.
  const total =
    query || source !== "catalog"
      ? !query && !genre && !decade
        ? stats.data?.tracks
        : undefined
      : decade
        ? timeline.data && (decades.find((d) => d.decade === decade)?.tracks ?? 0)
        : genre
          ? genreInfo?.trackCount
          : stats.data?.tracks;
  const browsing = source === "catalog";

  return (
    <div className="pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-6">
        <Segmented
          value={source}
          onChange={setSource}
          options={[
            {
              value: "catalog",
              label: (
                <>
                  <Disc3 className="size-4" /> {t("catalog.sourceCatalog")}
                </>
              ),
            },
            {
              value: "community",
              label: (
                <>
                  <Users className="size-4" /> {t("catalog.sourceCommunity")}
                </>
              ),
            },
            ...(touch
              ? [
                  {
                    value: "background" as const,
                    label: (
                      <>
                        <Headphones className="size-4" /> {t("catalog.sourceBackground")}
                      </>
                    ),
                  },
                ]
              : []),
          ]}
        />
        <Button asChild variant={browsing ? "ghost" : "accent"} size="sm">
          <Link href="/upload">
            <Plus className="size-4" /> {source === "community" ? t("catalog.addOwn") : t("catalog.request")}
          </Link>
        </Button>
      </div>

      {/* Відбір словами */}
      <h1 className="serif-title flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 pt-4 text-[30px] leading-[1.15] sm:px-6 sm:text-[44px]">
        <span className="max-sm:basis-full">
          {total === undefined ? (
            t(
              source === "community"
                ? "catalog.fromPeople"
                : query
                  ? "catalog.foundSongs"
                  : "catalog.songsWord",
            )
          ) : (
            <>
              <CountUp value={total} /> {t("catalog.songsOf", { count: total }).replace(/^[\d\s,.]+/u, "")}
            </>
          )}
        </span>
        {genre ? (
          <FilterWord onClear={() => setGenre("")}>{genreLabel(genreInfo?.name ?? genre)}</FilterWord>
        ) : null}
        {decade ? (
          <FilterWord onClear={() => setParams({ decade: null })}>
            {t("catalog.decadeShort", { decade: String(decade) })}
          </FilterWord>
        ) : null}
        {query ? <FilterWord onClear={() => setQ("")}>«{query}»</FilterWord> : null}
      </h1>
      {source !== "catalog" ? (
        <p className="mt-2 max-w-2xl px-4 text-[15px] text-muted sm:px-6">
          {source === "community" ? t("catalog.communityHint") : t("catalog.backgroundHint")}
        </p>
      ) : null}

      {browsing ? (
        <div className="px-4 pt-5 sm:px-6">
          <GenreMap genres={genreOptions} selected={genre} onSelect={setGenre} />
          <div
            className="mt-3 flex h-[92px] items-stretch gap-[3px]"
            role="group"
            aria-label={t("catalog.decade")}
          >
            {decades.map((d) => {
              const on = decade === d.decade;
              return (
                <button
                  key={d.decade}
                  type="button"
                  aria-pressed={on}
                  title={t("release.songs", { count: d.tracks })}
                  onClick={() => setParams({ decade: on ? null : String(d.decade) })}
                  className={cn(
                    "group flex min-w-0 flex-1 flex-col justify-end text-left",
                    decade && !on && "opacity-55 hover:opacity-100",
                  )}
                >
                  <span
                    className={cn(
                      "block w-full transition-[height,background-color] duration-300 ease-[var(--ease-out-expo)]",
                      on ? "bg-accent" : "bg-surface-3 group-hover:bg-line-strong",
                    )}
                    style={{ height: `${8 + (Math.log(d.tracks + 1) / most) * 32}px` }}
                  />
                  <span
                    className={cn("cond mt-1.5 truncate text-[15px] sm:text-[17px]", on && "text-accent")}
                  >
                    <span className="sm:hidden">{`’${String(d.decade).slice(2)}`}</span>
                    <span className="max-sm:hidden">
                      {t("catalog.decadeShort", { decade: String(d.decade) })}
                    </span>
                  </span>
                  <span className="truncate text-[13px] text-muted tabular-nums max-sm:hidden">
                    {d.tracks.toLocaleString(locale)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 px-4 pt-5 pb-3 sm:px-6">
        <label className="relative basis-full sm:min-w-[240px] sm:flex-[2] sm:basis-auto">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("catalog.searchPlaceholder")}
            className="h-11 w-full rounded-full border border-line bg-surface-2/70 pr-9 pl-10 text-[15px] outline-none focus:border-accent"
          />
          {q ? (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label={t("common.close")}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-fg"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </label>
        {/* На мапі — найбільші жанри, у списку — всі. */}
        <select
          value={genre}
          onChange={(e) => setGenre(e.target.value)}
          aria-label={t("catalog.genres")}
          className="h-11 min-w-0 flex-1 rounded-full border border-line bg-surface-2/70 px-4 text-[15px] outline-none focus:border-accent sm:max-w-[260px]"
        >
          <option value="">{t("catalog.allGenresCount", { count: genreOptions.length })}</option>
          {genreOptions.map((g) => (
            <option key={g.id} value={g.slug}>
              {genreLabel(g.name)} ({g.trackCount})
            </option>
          ))}
        </select>
        <Button variant="outline" onClick={shuffle} className="h-11">
          <Shuffle className="size-4" /> {t("common.shuffle")}
        </Button>
      </div>

      <div className="px-2 sm:px-4">
        <div className="overflow-x-auto">
          <table className="w-full table-fixed border-collapse text-sm sm:min-w-[640px]">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-line text-left text-[13px] font-semibold text-muted">
                <th className="w-10 px-2 py-2.5 text-center sm:w-12 sm:px-3">{t("catalog.number")}</th>
                <SortTh
                  label={t("catalog.title")}
                  column="title"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-auto"
                />
                <SortTh
                  label={t("catalog.artist")}
                  column="artist"
                  sort={sort}
                  onSort={toggleSort}
                  className="hidden w-[13%] md:table-cell"
                />
                <SortTh
                  label={t("catalog.album")}
                  column="album"
                  sort={sort}
                  onSort={toggleSort}
                  className="hidden w-[12%] xl:table-cell"
                />
                <th className="hidden w-[14%] px-3 py-2.5 lg:table-cell">{t("catalog.genres")}</th>
                <SortTh
                  label={t("catalog.release")}
                  column="release"
                  sort={sort}
                  onSort={toggleSort}
                  className="hidden w-28 2xl:table-cell"
                />
                <SortTh
                  label={t("catalog.plays")}
                  column="plays"
                  sort={sort}
                  onSort={toggleSort}
                  className="hidden w-24 sm:table-cell"
                  align="right"
                />
                <SortTh
                  label={t("catalog.rating")}
                  column="rating"
                  sort={sort}
                  onSort={toggleSort}
                  className="hidden w-24 md:table-cell"
                  align="right"
                />
                {source === "community" ? (
                  <th className="hidden w-[13%] px-3 py-2.5 lg:table-cell">{t("catalog.submittedBy")}</th>
                ) : null}
                <SortTh
                  label={t("catalog.duration")}
                  column="duration"
                  sort={sort}
                  onSort={toggleSort}
                  className="hidden w-24 sm:table-cell"
                  align="right"
                />
                <th className="w-[76px] px-1 sm:w-20 sm:px-2" />
              </tr>
            </thead>
            <tbody>
              {tracks.map((track, i) => (
                <CatalogRow
                  key={track.id}
                  track={track}
                  index={i}
                  context={context}
                  showUploader={source === "community"}
                  showBackground={touch}
                  onGenre={setGenre}
                  onPlay={() => playerStore.getState().playContext(tracks, i, context)}
                />
              ))}
              {list.isLoading
                ? Array.from({ length: 8 }, (_, i) => (
                    <tr key={i}>
                      <td colSpan={11} className="px-3 py-2">
                        <div className="skeleton h-9 rounded-md" />
                      </td>
                    </tr>
                  ))
                : null}
            </tbody>
          </table>
          {!list.isLoading && tracks.length === 0 ? (
            <p className="px-6 py-14 text-center text-muted">{t("search.noResults", { query: q || "…" })}</p>
          ) : null}
        </div>
        <div ref={sentinel} className="h-8" />
        {list.isFetchingNextPage ? <div className="skeleton mx-2 h-9 rounded-md" /> : null}
      </div>
    </div>
  );
}

/** Слово відбору в заголовку: натискання знімає фільтр. */
function FilterWord({ onClear, children }: { onClear: () => void; children: React.ReactNode }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClear}
      title={t("catalog.removeFilter")}
      className="group inline-flex max-w-full items-baseline gap-2 text-accent"
    >
      <span className="truncate border-b-2 border-accent/50 group-hover:border-accent">{children}</span>
      <X className="size-5 shrink-0 self-center opacity-70 group-hover:opacity-100 sm:size-6" aria-hidden />
      <span className="sr-only">{t("catalog.removeFilter")}</span>
    </button>
  );
}

function SortTh({
  label,
  column,
  sort,
  onSort,
  className,
  align,
}: {
  label: string;
  column: Column;
  sort: { column: Column; dir: "asc" | "desc" } | null;
  onSort: (c: Column) => void;
  className?: string;
  align?: "right";
}) {
  const active = sort?.column === column;
  return (
    <th
      className={cn("px-3 py-2.5", align === "right" && "text-right", className)}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          "inline-flex items-center gap-1 transition-colors hover:text-fg",
          active && "text-accent",
        )}
      >
        {label}
        {active ? (
          sort.dir === "asc" ? (
            <ArrowUp className="size-3.5" />
          ) : (
            <ArrowDown className="size-3.5" />
          )
        ) : null}
      </button>
    </th>
  );
}

/** Оцінка 0–100 кольоровим чипом, як у v1. */
function RatingChip({ value, count }: { value: number | null; count: number }) {
  if (value === null || count === 0) return <span className="text-subtle">—</span>;
  const v = Math.round(value);
  const tone =
    v >= 80
      ? "text-success bg-success/12"
      : v >= 60
        ? "text-accent bg-accent-soft"
        : v >= 40
          ? "text-warning bg-warning/12"
          : "text-danger bg-danger/12";
  return (
    <span
      title={`${count}`}
      className={cn(
        "inline-flex min-w-9 justify-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums",
        tone,
      )}
    >
      {v}
    </span>
  );
}

function CatalogRow({
  track,
  index,
  context,
  showUploader,
  showBackground,
  onGenre,
  onPlay,
}: {
  track: Track;
  index: number;
  context: { type: string; id?: string };
  showUploader: boolean;
  showBackground: boolean;
  onGenre: (slug: string) => void;
  onPlay: () => void;
}) {
  const { t, locale } = useI18n();
  const menu = useTrackMenu(track);
  const current = usePlayer(
    (s) =>
      s.current?.track.id === track.id &&
      s.context?.type === context.type &&
      (s.context?.id ?? null) === (context.id ?? null),
  );
  const playing = usePlayer((s) => s.status === "playing");
  return (
    <ContextMenu items={menu}>
      <tr
        className="group border-b border-line/60 transition-colors last:border-0 hover:bg-surface-2/70"
        onDoubleClick={onPlay}
      >
        <td className="px-2 py-1.5 text-center text-muted tabular-nums sm:px-3">
          <span className="group-hover:hidden">{current && playing ? <Equalizer /> : index + 1}</span>
          <button
            type="button"
            onClick={onPlay}
            aria-label={`${t("common.play")} ${track.title}`}
            className="hidden text-fg group-hover:inline"
          >
            ▶
          </button>
        </td>
        <td className="max-w-0 px-2 py-1.5 sm:px-3">
          <div className="flex min-w-0 items-center gap-3">
            <Cover src={track.release?.coverUrl} alt="" size={40} seed={track.id} className="w-10 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Link
                  href={`/track/${track.id}`}
                  className={cn("truncate font-medium text-fg hover:underline", current && "text-accent")}
                >
                  {track.title}
                </Link>
                {track.explicit ? <ExplicitBadge /> : null}
                {showBackground && track.playback.audio ? (
                  <Headphones
                    className="size-3.5 shrink-0 text-success"
                    aria-label={t("track.backgroundPlayable")}
                  />
                ) : null}
              </div>
              <ArtistLinks
                artists={track.artists}
                className="block truncate text-[13px] text-muted md:hidden"
              />
            </div>
          </div>
        </td>
        <td className="hidden max-w-0 px-3 py-1.5 text-muted md:table-cell">
          <ArtistLinks artists={track.artists} className="block truncate" />
        </td>
        <td className="hidden max-w-0 px-3 py-1.5 text-muted xl:table-cell">
          {track.release ? (
            <Link
              href={`/album/${track.release.id}`}
              className="block truncate hover:text-fg hover:underline"
            >
              {track.release.title}
            </Link>
          ) : (
            <span className="text-subtle">—</span>
          )}
        </td>
        <td className="hidden px-3 py-1.5 lg:table-cell">
          <div className="flex gap-1 overflow-hidden">
            {track.genres.slice(0, 1).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onGenre(g.slug)}
                className="min-w-0 truncate rounded-full border border-line px-2 py-0.5 text-[12px] text-fg-2 transition-colors hover:border-accent hover:text-accent"
              >
                <GenreName name={g.name} />
              </button>
            ))}
            {track.genres.length > 1 ? (
              <span className="self-center text-[12px] text-subtle">+{track.genres.length - 1}</span>
            ) : null}
          </div>
        </td>
        <td className="hidden px-3 py-1.5 text-muted tabular-nums 2xl:table-cell">
          {track.releaseDate
            ? localDate(track.releaseDate).toLocaleDateString(locale === "en" ? "en-GB" : "uk-UA")
            : "—"}
        </td>
        <td className="hidden px-3 py-1.5 text-right text-muted tabular-nums sm:table-cell">
          {track.playCount.toLocaleString(locale)}
        </td>
        <td className="hidden px-3 py-1.5 text-right md:table-cell">
          <RatingChip value={track.rating.average} count={track.rating.count} />
        </td>
        {showUploader ? (
          <td className="hidden max-w-0 px-3 py-1.5 lg:table-cell">
            {track.uploader ? (
              <Link
                href={`/user/${track.uploader.username ?? track.uploader.id}`}
                className="flex min-w-0 items-center gap-2 text-muted hover:text-fg"
              >
                <Avatar src={track.uploader.image} name={track.uploader.name} size={22} />
                <span className="truncate">{track.uploader.name}</span>
              </Link>
            ) : null}
          </td>
        ) : null}
        <td className="hidden px-3 py-1.5 text-right text-muted tabular-nums sm:table-cell">
          {formatDuration(track.durationMs)}
        </td>
        <td className="px-1 py-1.5 sm:px-2">
          <div className="flex items-center justify-end gap-1">
            <LikeButton track={track} size="sm" />
            <DropdownMenu
              items={menu()}
              trigger={
                <IconButton label={t("common.more")} size="sm" className="opacity-60 group-hover:opacity-100">
                  <MoreHorizontal className="size-4" />
                </IconButton>
              }
            />
          </div>
        </td>
      </tr>
    </ContextMenu>
  );
}
