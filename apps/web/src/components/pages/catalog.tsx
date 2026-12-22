"use client";
/**
 * Каталог: сцена з фото обраної родини жанрів і пошуком, під нею родини, їхні жанри й десятиліття, далі
 * пісні обкладинками або таблицею (із сортуванням колонок). Ще джерела: ком'юніті й «у фоні» (на телефоні).
 * Усі фільтри — в адресі сторінки, тож відібраним можна поділитися посиланням.
 */
import { endpoints, type Genre, type Track } from "@musicdb/contracts/client";
import { formatDuration } from "@musicdb/i18n";
import { useEndpoint, useInfiniteEndpoint } from "@musicdb/sdk/react";
import {
  ArrowDown,
  ArrowUp,
  Headphones,
  LayoutGrid,
  MoreHorizontal,
  Play,
  Plus,
  Rows3,
  Search,
  Shuffle,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { familyOf } from "@/atlas/family-of";
import { useAtlas } from "@/atlas/hooks";
import { ArtistLinks, Equalizer, ExplicitBadge, LikeButton } from "@/components/music/common";
import { useTrackMenu } from "@/components/music/track-actions";
import { localDate } from "@/components/releases/dates";
import { Button, IconButton } from "@/components/ui/button";
import { Avatar, Cover } from "@/components/ui/cover";
import { ContextMenu, DropdownMenu } from "@/components/ui/menu";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { GenreName, useGenreName } from "@/lib/genre-name";
import { useI18n, useT } from "@/lib/i18n";
import { sized } from "@/lib/image";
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
  const t = useT();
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
  const table = params.get("view") === "list";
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
  const setGenre = (g: string) => setParams({ genre: g || null, family: null });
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
  const { families, photos } = useAtlas();
  const genres = useEndpoint(endpoints.genres.list);
  const genreLabel = useGenreName();
  const genreOptions = useMemo(
    () => (genres.data?.items ?? []).filter((g) => g.trackCount > 0),
    [genres.data],
  );
  const byFamily = useMemo(() => {
    const map = new Map<string, Genre[]>();
    for (const g of genreOptions) {
      const slug = familyOf(g, families)?.slug;
      if (slug) map.set(slug, [...(map.get(slug) ?? []), g]);
    }
    return map;
  }, [genreOptions, families]);
  const genreInfo = genreOptions.find((g) => g.slug === genre);
  // Родина — обрана напряму або та, до якої належить обраний жанр.
  const family =
    families.find((f) => f.slug === params.get("family")) ??
    (genreInfo ? familyOf(genreInfo, families) : null);
  const familyGenres = family ? (byFamily.get(family.slug) ?? []) : [];
  const wanted =
    genre ||
    familyGenres
      .slice(0, 24)
      .map((g) => g.slug)
      .join(",");
  // Родину вже обрано, а список жанрів ще вантажиться: без нього показали б увесь каталог.
  const waiting = !!params.get("family") && !genres.data;

  const timeline = useEndpoint(
    endpoints.discover.timeline,
    { query: wanted ? { genre: wanted } : {} },
    { enabled: !waiting },
  );
  const stats = useEndpoint(endpoints.discover.stats, { query: filtersFor(source) });

  const baseQuery = {
    ...filtersFor(source),
    ...(wanted ? { genre: wanted } : {}),
    ...(query ? { q: query } : {}),
    ...(decade ? { decade } : {}),
  };
  const list = useInfiniteEndpoint(
    endpoints.tracks.browse,
    {
      query: {
        ...baseQuery,
        limit: 50,
        ...(sort ? { column: sort.column, dir: sort.dir } : { sort: "popular" }),
      },
    },
    { enabled: !waiting },
  );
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
  const all = source === "catalog";
  // Для тексту пошуку й чужих джерел із фільтром точного числа немає — тоді його не показуємо.
  const total = query
    ? undefined
    : all
      ? decade
        ? timeline.data && (decades.find((d) => d.decade === decade)?.tracks ?? 0)
        : timeline.data?.total
      : wanted || decade
        ? undefined
        : stats.data?.tracks;
  const title = genreInfo
    ? genreLabel(genreInfo.name)
    : (family?.name ??
      t(source === "community" ? "catalog.fromPeople" : all ? "catalog.whole" : "catalog.sourceBackground"));
  const photo = family ? photos[family.photos[0]] : null;

  return (
    <div className="pb-10">
      <section className="relative isolate overflow-hidden bg-[#0b0b10] px-4 pt-4 pb-5 text-white sm:px-6 sm:pb-7">
        {photo ? (
          <Image
            key={photo.src}
            src={photo.src}
            alt=""
            fill
            priority
            sizes="100vw"
            className="-z-20 animate-fade-in object-cover"
          />
        ) : (
          <CoverRow tracks={tracks} />
        )}
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(8_8_12/0.94),rgb(8_8_12/0.45)_60%,rgb(8_8_12/0.6))]" />
        <label className="relative block max-w-2xl">
          <Search className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-black/60" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("catalog.searchPlaceholder")}
            aria-label={t("catalog.searchPlaceholder")}
            className="h-13 w-full rounded-full bg-white pr-12 pl-13 text-[16px] font-medium text-black outline-offset-4 placeholder:text-black/55"
          />
          {q ? (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label={t("common.close")}
              className="absolute top-1/2 right-2 flex size-10 -translate-y-1/2 items-center justify-center text-black/60 hover:text-black"
            >
              <X className="size-5" />
            </button>
          ) : null}
        </label>
        <div className="flex min-h-[170px] flex-wrap items-end justify-between gap-4 pt-10 sm:min-h-[230px]">
          <div className="min-w-0">
            <h1 className="serif-title text-[44px] leading-[1] text-balance first-letter:uppercase sm:text-[76px]">
              {title}
            </h1>
            <p className="mt-2 h-6 text-[16px] text-white/85 sm:text-[18px]">
              {total === undefined ? "" : t("release.songs", { count: total })}
            </p>
          </div>
          <button
            type="button"
            onClick={shuffle}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-black transition-transform active:scale-[0.97]"
          >
            <Shuffle className="size-4" /> {t("common.shuffle")}
          </button>
        </div>
      </section>

      {/* Родини */}
      <nav
        aria-label={t("catalog.genres")}
        className="no-scrollbar flex gap-x-6 overflow-x-auto px-4 pt-5 sm:flex-wrap sm:gap-y-1 sm:px-6"
      >
        {[null, ...families.filter((f) => byFamily.has(f.slug))].map((f) => {
          const on = (family?.slug ?? null) === (f?.slug ?? null);
          return (
            <button
              key={f?.slug ?? "all"}
              type="button"
              aria-pressed={on}
              onClick={() => setParams({ family: f?.slug ?? null, genre: null })}
              className={cn(
                "serif-title shrink-0 border-b-2 py-1 text-[20px] whitespace-nowrap transition-colors sm:text-[22px]",
                on ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg",
              )}
            >
              {f?.name ?? t("catalog.everything")}
            </button>
          );
        })}
      </nav>

      {familyGenres.length > 1 ? (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pt-4 sm:flex-wrap sm:px-6">
          {familyGenres.slice(0, 14).map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={genre === g.slug}
              onClick={() =>
                genre === g.slug
                  ? setParams({ genre: null, family: family?.slug ?? null })
                  : setParams({ genre: g.slug, family: family?.slug ?? null })
              }
              className={cn(
                "h-10 shrink-0 rounded-full border px-4 text-[14.5px] font-medium whitespace-nowrap transition-colors",
                genre === g.slug
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line text-fg-2 hover:border-line-strong hover:text-fg",
              )}
            >
              {genreLabel(g.name)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 px-4 pt-4 pb-4 sm:px-6">
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 max-sm:basis-[calc(100%+32px)] sm:mx-0 sm:px-0">
          <Select
            label={t("catalog.decade")}
            value={decade ? String(decade) : ""}
            onChange={(v) => setParams({ decade: v || null })}
          >
            <option value="">{t("catalog.allDecades")}</option>
            {[...decades].reverse().map((d) => (
              <option key={d.decade} value={d.decade}>
                {t("catalog.decadeShort", { decade: String(d.decade) })}
              </option>
            ))}
          </Select>
          <Select
            label={t("catalog.sort")}
            value={sort ? `${sort.column}:${sort.dir}` : ""}
            onChange={(v) => setParams({ sort: v || null })}
          >
            <option value="">{t("catalog.sortPopular")}</option>
            <option value="release:desc">{t("catalog.sortNew")}</option>
            <option value="release:asc">{t("catalog.sortOld")}</option>
            <option value="title:asc">{t("catalog.sortTitle")}</option>
            {sort && !["release:desc", "release:asc", "title:asc"].includes(`${sort.column}:${sort.dir}`) ? (
              <option value={`${sort.column}:${sort.dir}`}>{t("catalog.sortColumn")}</option>
            ) : null}
          </Select>
          <Select label={t("catalog.source")} value={source} onChange={(v) => setSource(v as Source)}>
            <option value="catalog">{t("catalog.sourceAll")}</option>
            <option value="community">{t("catalog.fromPeople")}</option>
            {touch ? <option value="background">{t("catalog.sourceBackground")}</option> : null}
          </Select>
        </div>
        <div className="flex items-center gap-1 max-sm:w-full sm:ml-auto">
          <IconButton
            label={t("catalog.viewCovers")}
            aria-pressed={!table}
            onClick={() => setParams({ view: null })}
            className={cn(!table && "bg-surface-2 text-accent")}
          >
            <LayoutGrid className="size-5" />
          </IconButton>
          <IconButton
            label={t("catalog.viewTable")}
            aria-pressed={table}
            onClick={() => setParams({ view: "list" })}
            className={cn(table && "bg-surface-2 text-accent")}
          >
            <Rows3 className="size-5" />
          </IconButton>
          <Button asChild variant="outline" size="sm" className="ml-auto sm:ml-1">
            <Link href="/upload">
              <Plus className="size-4" /> {t("catalog.add")}
            </Link>
          </Button>
        </div>
      </div>

      {!list.isLoading && !waiting && tracks.length === 0 ? (
        <p className="px-6 py-16 text-center text-[16px] text-muted">
          {query ? t("search.noResults", { query }) : t("catalog.nothing")}
        </p>
      ) : table ? (
        <div className="overflow-x-auto px-2 sm:px-4">
          <table className="w-full table-fixed border-collapse text-[14.5px] sm:min-w-[640px]">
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
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 px-4 sm:grid-cols-3 sm:gap-x-4 sm:px-6 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {tracks.map((track, i) => (
            <TrackTile
              key={track.id}
              track={track}
              context={context}
              onPlay={() => playerStore.getState().playContext(tracks, i, context)}
            />
          ))}
          {list.isLoading || waiting || list.isFetchingNextPage
            ? Array.from({ length: 10 }, (_, i) => (
                <div key={i}>
                  <div className="skeleton aspect-square rounded-lg" />
                  <div className="mt-3 h-10" />
                </div>
              ))
            : null}
        </div>
      )}
      <div ref={sentinel} className="h-8" />
    </div>
  );
}

/** Тло сцени, коли родину не обрано: обкладинки перших пісень відбору великим рядом. */
function CoverRow({ tracks }: { tracks: Track[] }) {
  const covers = [...new Set(tracks.map((x) => x.release?.coverUrl).filter((x) => !!x))].slice(
    0,
    10,
  ) as string[];
  return (
    <div className="absolute inset-0 -z-20 flex flex-wrap content-start overflow-hidden" aria-hidden>
      {covers.map((src) => (
        <img
          key={src}
          src={sized(src, 400) ?? src}
          alt=""
          className="aspect-square w-1/3 animate-fade-in object-cover sm:w-1/5"
        />
      ))}
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 max-w-52 rounded-full border border-line bg-surface-2/70 px-3.5 text-[14.5px] font-medium outline-none focus-visible:border-accent"
    >
      {children}
    </select>
  );
}

/** Пісня обкладинкою: натискання на обкладинку грає, на назву — відкриває. */
function TrackTile({
  track,
  context,
  onPlay,
}: {
  track: Track;
  context: { type: string; id?: string };
  onPlay: () => void;
}) {
  const t = useT();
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
      <div className="group min-w-0">
        <button
          type="button"
          onClick={() => (current ? playerStore.getState().togglePlay() : onPlay())}
          aria-label={`${t("common.play")} ${track.title}`}
          className="relative block w-full rounded-lg outline-offset-4 transition-transform active:scale-[0.98]"
        >
          <Cover
            src={track.release?.coverUrl}
            alt=""
            size={400}
            seed={track.id}
            rounded="lg"
            className="w-full"
          />
          <span
            className={cn(
              "absolute inset-0 flex items-center justify-center rounded-lg bg-black/45 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100",
              current && "opacity-100",
            )}
          >
            {current && playing ? (
              <Equalizer />
            ) : (
              <Play className="size-10" fill="currentColor" strokeWidth={0} />
            )}
          </span>
        </button>
        <div className="mt-2.5 flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <Link
              href={`/track/${track.id}`}
              className={cn(
                "block truncate text-[15.5px] font-semibold hover:underline",
                current && "text-accent",
              )}
            >
              {track.title}
            </Link>
            <ArtistLinks artists={track.artists} className="block truncate text-[14px] text-muted" />
          </div>
          <LikeButton track={track} size="sm" />
        </div>
      </div>
    </ContextMenu>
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
