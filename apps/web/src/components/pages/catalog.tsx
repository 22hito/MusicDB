"use client";
/**
 * Каталог: заголовок-речення, у якому кожне слово — фільтр («Рок, 1990-ті, спершу нові»), пошук і стіна
 * обкладинок або таблиця. Сторінку підсвічує обкладинка під курсором або та, що грає. «Що показати» — це весь каталог, родина жанрів, окремий жанр, ком'юніті чи
 * пісні «у фоні» (на телефоні). Усі фільтри — в адресі сторінки, тож відібраним можна поділитися.
 */
import { endpoints, type Genre, type Track } from "@musicdb/contracts/client";
import { formatDuration } from "@musicdb/i18n/core";
import { useEndpoint, useInfiniteEndpoint } from "@musicdb/sdk/react";
import {
  ArrowDown,
  ArrowUp,
  Headphones,
  LayoutGrid,
  MoreHorizontal,
  Pause,
  Play,
  Rows3,
  Search,
  Shuffle,
  X,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  type CSSProperties,
  memo,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useFamilyList } from "@/atlas/family-list";
import { familyOf } from "@/atlas/family-of";
import { ArtistLinks, Equalizer, ExplicitBadge, LikeButton } from "@/components/music/common";
import { useTrackMenu } from "@/components/music/track-actions";
import { localDate } from "@/components/releases/dates";
import { IconButton } from "@/components/ui/button";
import { Avatar, Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { ContextMenu, DropdownMenu } from "@/components/ui/menu";
import { Near } from "@/components/ui/near";
import { Picker } from "@/components/ui/picker";
import { Vinyl } from "@/components/ui/vinyl";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { saturation, useDominantColor } from "@/lib/color";
import { GenreName, useGenreName } from "@/lib/genre-name";
import { useI18n, useT } from "@/lib/i18n";
import { useScrollElement } from "@/lib/scroll";
import { useTouchDevice } from "@/lib/use-touch-device";
import { playerStore, usePlayer } from "@/player/store";
import "./stages.css";

type Source = "catalog" | "community" | "background";
type Column = "title" | "artist" | "release" | "duration" | "album" | "plays" | "rating";

const sources: Source[] = ["catalog", "community", "background"];
const columns: Column[] = ["title", "artist", "release", "duration", "album", "plays", "rating"];

function filtersFor(source: Source) {
  return source === "background" ? ({ playable: "audio" } as const) : ({ source, playable: "any" } as const);
}

/** Скільки рядків таблиці з'являється й зникає разом. */
const ROWS = 25;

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
  const families = useFamilyList();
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
  // Плитки перемальовуються, лише коли змінилися самі: наведення на одну не чіпає решту.
  const latest = useRef({ tracks, context });
  latest.current = { tracks, context };
  const playAt = useCallback((i: number) => {
    const { tracks, context } = latest.current;
    playerStore.getState().playContext(tracks, i, context);
  }, []);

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
  // Один список замість трьох рядів кнопок: спершу джерела й родини, далі жанри кожної родини.
  const show = useMemo(() => {
    const songs = t("catalog.groupSongs");
    return [
      { value: "all", label: t("catalog.sourceAll"), group: songs },
      { value: "community", label: t("catalog.fromPeople"), group: songs },
      ...(touch ? [{ value: "background", label: t("catalog.sourceBackground"), group: songs }] : []),
      ...families
        .filter((f) => byFamily.has(f.slug))
        .flatMap((f) => {
          const list = byFamily.get(f.slug) ?? [];
          return [
            { value: `family:${f.slug}`, label: t("catalog.wholeFamily", { name: f.name }), group: f.name },
            ...list.slice(0, 24).map((g) => ({
              value: `genre:${g.slug}`,
              label: genreLabel(g.name),
              group: f.name,
              hint: g.trackCount.toLocaleString(locale),
            })),
          ];
        }),
    ];
  }, [families, byFamily, genreLabel, touch, t, locale]);
  const shownNow = genre
    ? `genre:${genre}`
    : params.get("family")
      ? `family:${params.get("family")}`
      : source === "catalog"
        ? "all"
        : source;
  const setShow = (v: string) => {
    const [kind, slug] = v.split(":");
    setParams({
      family: kind === "family" ? (slug ?? null) : null,
      genre: kind === "genre" ? (slug ?? null) : null,
      source: v === "community" || v === "background" ? v : null,
    });
  };

  // Світло сторінки: обкладинка під курсором, інакше та, що грає, інакше колір родини, інакше перша пісня.
  const [hovered, setHovered] = useState<Track | null>(null);
  const nowPlaying = usePlayer((s) => (s.context?.type === "catalog" ? s.current?.track : null));
  const lit = hovered ?? nowPlaying ?? tracks[0];
  const litColor = useDominantColor(lit?.release?.coverUrl, lit?.id ?? "catalog");
  // Чорно-біла обкладинка світила б сірим — тоді колір родини або бурштин сайту.
  const own = family ? `oklch(0.6 0.16 ${family.hue})` : "rgb(176, 104, 30)";
  const glow = (family && !hovered && !nowPlaying) || saturation(litColor) < 0.35 ? own : litColor;

  return (
    <div className="relative isolate pb-10" style={{ "--cover": glow } as CSSProperties}>
      <div className="catalog-glow" aria-hidden />
      {/* Заголовок і є фільтром: кожне підкреслене слово можна змінити. */}
      <header className="px-4 pt-6 sm:px-6 sm:pt-9">
        <h1 className="sr-only">{title}</h1>
        <div className="serif-title flex flex-wrap items-baseline gap-x-[0.3em] text-[clamp(27px,8.6vw,33px)] leading-[1.22] sm:text-[clamp(48px,5.4vw,88px)] sm:leading-[1.1]">
          <Picker
            tone="headline"
            label={t("catalog.what")}
            value={shownNow}
            onChange={setShow}
            options={show}
          />
          <Picker
            tone="headline"
            label={t("catalog.decade")}
            value={decade ? String(decade) : ""}
            onChange={(v) => setParams({ decade: v || null })}
            options={[
              { value: "", label: t("catalog.allDecades").toLowerCase() },
              ...[...decades].reverse().map((d) => ({
                value: String(d.decade),
                label: t("catalog.decadeShort", { decade: String(d.decade) }),
              })),
            ]}
          />
          <Picker
            tone="headline"
            label={t("catalog.sort")}
            placeholder={t("catalog.sortColumn").toLowerCase()}
            value={sort ? `${sort.column}:${sort.dir}` : ""}
            onChange={(v) => setParams({ sort: v || null })}
            options={[
              { value: "", label: t("catalog.sortPopular").toLowerCase() },
              { value: "release:desc", label: t("catalog.sortNew").toLowerCase() },
              { value: "release:asc", label: t("catalog.sortOld").toLowerCase() },
              { value: "title:asc", label: t("catalog.sortTitle").toLowerCase() },
            ]}
          />
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2.5 px-4 pt-6 pb-7 sm:px-6">
        <button
          type="button"
          onClick={shuffle}
          className="accent-grad inline-flex h-12 shrink-0 items-center gap-2.5 rounded-full px-6 text-[16px] font-bold transition-transform outline-offset-4 active:scale-[0.97] max-sm:order-1 max-sm:px-5 max-sm:text-[15px]"
        >
          <Shuffle className="size-5" /> {t("common.shuffle")}
        </button>
        <label className="relative min-w-0 flex-1 max-sm:basis-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("catalog.find")}
            aria-label={t("catalog.find")}
            className="h-12 w-full rounded-full bg-surface-2/80 pr-10 pl-11 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          {q ? (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label={t("common.close")}
              className="absolute top-1/2 right-1 flex size-10 -translate-y-1/2 items-center justify-center text-muted hover:text-fg"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </label>
        <span className="ml-auto flex items-center gap-3 max-sm:order-2">
          <span className="text-[16px] text-fg-2 tabular-nums max-sm:text-[14.5px]">
            {total === undefined ? "" : t("release.songs", { count: total })}
          </span>
          <IconButton
            label={t(table ? "catalog.viewCovers" : "catalog.viewTable")}
            onClick={() => setParams({ view: table ? null : "list" })}
            className="size-12 bg-surface-2/80"
          >
            {table ? <LayoutGrid className="size-5" /> : <Rows3 className="size-5" />}
          </IconButton>
        </span>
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
                <th className="hidden w-[14%] px-3 py-2.5 @min-[56rem]/page:table-cell">
                  {t("catalog.genres")}
                </th>
                <SortTh
                  label={t("catalog.release")}
                  column="release"
                  sort={sort}
                  onSort={toggleSort}
                  className="hidden w-28 xxl:table-cell"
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
                  <th className="hidden w-[13%] px-3 py-2.5 @min-[56rem]/page:table-cell">
                    {t("catalog.submittedBy")}
                  </th>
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
            {Array.from({ length: Math.ceil(tracks.length / ROWS) }, (_, part) => (
              <Near key={part} as="tbody" initially={part === 0}>
                {tracks.slice(part * ROWS, (part + 1) * ROWS).map((track, k) => {
                  const i = part * ROWS + k;
                  return (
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
                  );
                })}
              </Near>
            ))}
            <tbody>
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
        <div className="wall grid-cols-2 gap-x-3 gap-y-6 px-4 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-7 sm:px-6 md:grid-cols-4 xl:grid-cols-5 xxl:grid-cols-6 wide:grid-cols-7 ultra:grid-cols-9">
          <Tiles tracks={tracks} contextId={source} onHover={setHovered} onPlay={playAt} />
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

/** Стіна окремо від заголовка й фільтрів: їхні зміни не перемальовують сотні плиток. */
const Tiles = memo(function Tiles({
  tracks,
  contextId,
  onHover,
  onPlay,
}: {
  tracks: Track[];
  contextId: string;
  onHover: (t: Track | null) => void;
  onPlay: (i: number) => void;
}) {
  return tracks.map((track, i) => (
    <Near key={track.id} initially={i < 24}>
      {/* Кожна плитка оживає окремо, тож сторінка відгукується, не чекаючи всієї стіни. */}
      <Suspense>
        <TrackTile
          track={track}
          index={i}
          big={i % 18 === 0 || i % 18 === 10}
          contextId={contextId}
          onHover={onHover}
          onPlay={onPlay}
        />
      </Suspense>
    </Near>
  ));
});

/** Пісня обкладинкою: натискання на обкладинку грає, на назву — відкриває. */
const TrackTile = memo(function TrackTile({
  track,
  index,
  big,
  contextId,
  onHover,
  onPlay,
}: {
  track: Track;
  index: number;
  /** Подвійна плитка (розмір ставить .wall): більша картинка й назва. */
  big: boolean;
  onHover: (t: Track | null) => void;
  contextId: string;
  onPlay: (i: number) => void;
}) {
  const t = useT();
  const menu = useTrackMenu(track);
  const current = usePlayer(
    (s) => s.current?.track.id === track.id && s.context?.type === "catalog" && s.context.id === contextId,
  );
  const playing = usePlayer((s) => current && s.status === "playing");
  return (
    <ContextMenu items={menu}>
      <div
        className="sleeve group relative min-w-0"
        data-on={current || undefined}
        onPointerEnter={(e) => e.pointerType === "mouse" && onHover(track)}
        onPointerLeave={() => onHover(null)}
      >
        <button
          type="button"
          onClick={() => (current ? playerStore.getState().togglePlay() : onPlay(index))}
          aria-label={`${t("common.play")} ${track.title}`}
          className="relative block w-full rounded-sm outline-offset-4 transition-transform active:scale-[0.98]"
        >
          <Vinyl
            src={track.release?.coverUrl}
            seed={track.id}
            playing={current && playing}
            onHover
            className="sleeve-disc absolute top-[3%] left-[3%] aspect-square w-[94%]"
          />
          <Cover
            src={track.release?.coverUrl}
            alt=""
            size={500}
            priority={index < 3}
            sizes="(min-width: 1536px) 17vw, (min-width: 768px) 25vw, 50vw"
            seed={track.id}
            rounded="sm"
            className="relative w-full"
          />
          <span
            className={cn(
              "absolute right-3 bottom-3 flex size-12 scale-90 items-center justify-center rounded-full bg-white text-black opacity-0 transition-[opacity,scale] duration-150 group-hover:scale-100 group-hover:opacity-100",
              current && "scale-100 opacity-100",
            )}
          >
            {current && playing ? (
              <Pause className="size-5" fill="currentColor" strokeWidth={0} />
            ) : (
              <Play className="size-5 translate-x-px" fill="currentColor" strokeWidth={0} />
            )}
          </span>
        </button>
        <div className="mt-2.5 flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <Link
              href={`/track/${track.id}`}
              className={cn(
                "block hover:underline",
                big
                  ? "serif-title line-clamp-2 pb-0.5 text-[22px] leading-[1.12] sm:text-[28px]"
                  : "truncate text-[15.5px] font-semibold",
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
});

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
        className="group border-b border-line/60 transition-colors hover:bg-surface-2/70"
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
        <td className="hidden px-3 py-1.5 @min-[56rem]/page:table-cell">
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
        <td className="hidden px-3 py-1.5 text-muted tabular-nums xxl:table-cell">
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
          <td className="hidden max-w-0 px-3 py-1.5 @min-[56rem]/page:table-cell">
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
