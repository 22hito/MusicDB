"use client";
/**
 * «Топ 100» — стіна обкладинок: увесь чарт на одному екрані, і що вище місце, то більша платівка.
 * Наведення (або фокус) показує пісню в рядку над стіною, натискання вмикає чарт із цього місця.
 * Нижче — той самий чарт списком. Показуємо лише те, що справді слухали: без «добірок» замість місць.
 */
import { type ChartEntry, endpoints } from "@musicdb/contracts/client";
import { formatDuration } from "@musicdb/i18n";
import { useEndpoint } from "@musicdb/sdk/react";
import { Play } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, useMemo, useState } from "react";
import { ArtistLinks, Equalizer, LikeButton, PlayContextButton } from "@/components/music/common";
import { useTrackMenu } from "@/components/music/track-actions";
import { Button } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import { Segmented } from "@/components/ui/heading";
import { ContextMenu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { useGenreName } from "@/lib/genre-name";
import { useI18n, useT } from "@/lib/i18n";
import { playerStore, usePlayer } from "@/player/store";

const periods = ["day", "week", "month", "all"] as const;
const chartSources = ["all", "catalog", "community"] as const;
type Period = (typeof periods)[number];
type Context = { type: "chart"; id: string; name: string };

const score = (x: ChartEntry) => x.listeners || x.plays;
/** Менше — це ще не чарт за період, а кілька випадкових прослуховувань. */
const ENOUGH = 10;
/** Стіна складається в рівний прямокутник саме зі ста обкладинок (див. slotOf). */
const WALL = 100;

export function TopView() {
  const t = useT();
  const genreLabel = useGenreName();
  const [picked, setPicked] = useState<Period | null>(null);
  const [source, setSource] = useState<(typeof chartSources)[number]>("all");
  const [genre, setGenre] = useState("");
  const [focus, setFocus] = useState<string | null>(null);

  const genres = useEndpoint(endpoints.genres.list);
  const topGenres = useMemo(
    () => [...(genres.data?.items ?? [])].sort((a, b) => b.trackCount - a.trackCount).slice(0, 40),
    [genres.data],
  );
  const filters = { limit: 100, ...(source !== "all" ? { source } : {}), ...(genre ? { genre } : {}) };
  // Доки користувач не обрав період, показуємо тиждень, а якщо за тиждень тихо — увесь час.
  const week = useEndpoint(endpoints.discover.charts, { query: { ...filters, period: "week" } });
  const weekHeard = (week.data?.items ?? []).filter((x) => score(x) > 0).length;
  const period: Period = picked ?? (week.data && weekHeard < ENOUGH ? "all" : "week");
  const chart = useEndpoint(endpoints.discover.charts, { query: { ...filters, period } });
  const tracks = useMemo(() => (chart.data?.items ?? []).filter((x) => score(x) > 0), [chart.data]);
  const loading = chart.isLoading || (!picked && week.isLoading);

  const genreInfo = topGenres.find((g) => g.slug === genre);
  const context: Context = {
    type: "chart",
    id: `${period}-${source}-${genre || "all"}`,
    name: [t("nav.top"), t(`top.${period}`), genreInfo ? genreLabel(genreInfo.name) : ""]
      .filter(Boolean)
      .join(", "),
  };
  const play = (i: number) => playerStore.getState().playContext(tracks, i, context);
  const shown = tracks.find((x) => x.id === focus) ?? tracks[0];

  return (
    <div className="pb-10">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 pt-4 sm:px-6">
        <h1 className="serif-title text-[32px] leading-[1.1] sm:text-[40px]">{t("nav.top")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={period}
            onChange={setPicked}
            options={periods.map((p) => ({ value: p, label: t(`top.${p}`) }))}
          />
          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            aria-label={t("catalog.genres")}
            className="h-10 max-w-44 rounded-full border border-line bg-surface-2/70 px-3 text-sm outline-none focus:border-accent"
          >
            <option value="">{t("top.allGenres")}</option>
            {topGenres.map((g) => (
              <option key={g.id} value={g.slug}>
                {genreLabel(g.name)}
              </option>
            ))}
          </select>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as typeof source)}
            aria-label={t("top.whose")}
            className="h-10 rounded-full border border-line bg-surface-2/70 px-3 text-sm outline-none focus:border-accent"
          >
            {chartSources.map((x) => (
              <option key={x} value={x}>
                {t(x === "all" ? "top.fromAll" : x === "catalog" ? "top.fromCatalog" : "top.fromCommunity")}
              </option>
            ))}
          </select>
        </div>
      </header>

      {loading ? (
        <div className="skeleton mx-4 mt-32 aspect-[20/8] rounded-2xl sm:mx-6" />
      ) : !shown ? (
        <div className="px-6 py-20 text-center">
          <p className="serif-title text-2xl">
            {t(genre || source !== "all" ? "top.emptyFilter" : "top.empty")}
          </p>
          <p className="mx-auto mt-2 max-w-md text-[15px] text-muted">{t("top.emptyHint")}</p>
          {period !== "all" ? (
            <Button className="mt-5" onClick={() => setPicked("all")}>
              {t("top.showAll")}
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <Spotlight track={shown} context={context} tracks={tracks} onPlay={() => play(shown.rank - 1)} />
          <Wall tracks={tracks} context={context} onFocus={setFocus} onPlay={play} />
          <section className="mt-10 px-2 sm:px-4">
            <h2 className="serif-title mb-3 px-2 text-[24px]">{t("top.asList")}</h2>
            <ol className="gap-x-6 @container xl:columns-2">
              {tracks.map((x, i) => (
                <TopRow key={x.id} track={x} onPlay={() => play(i)} context={context} />
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}

/** Рядок над стіною: величезне місце й пісня, на яку зараз дивляться. */
function Spotlight({
  track,
  tracks,
  context,
  onPlay,
}: {
  track: ChartEntry;
  tracks: ChartEntry[];
  context: Context;
  onPlay: () => void;
}) {
  const t = useT();
  const current = useCurrent(track.id, context);
  return (
    <div className="flex h-[116px] items-center gap-4 px-4 sm:h-[132px] sm:gap-6 sm:px-6">
      <span className="stat-num shrink-0 text-[84px] leading-none sm:text-[120px]">{track.rank}</span>
      <div className="min-w-0 flex-1">
        <Link
          href={`/track/${track.id}`}
          className={cn(
            "serif-title line-clamp-2 text-[20px] leading-[1.15] hover:underline sm:line-clamp-1 sm:text-[32px]",
            current && "text-accent",
          )}
        >
          {track.title}
        </Link>
        <ArtistLinks
          artists={track.artists}
          className="block truncate text-[15px] text-fg-2 sm:text-[17px]"
        />
        <div className="mt-1 flex items-center gap-3 text-[14px] text-muted">
          <span>{t("top.listeners", { count: score(track) })}</span>
          <Movement track={track} />
        </div>
      </div>
      <span className="shrink-0 max-sm:hidden">
        <LikeButton track={track} />
      </span>
      {track.rank === 1 ? (
        <PlayContextButton tracks={tracks} context={context} size="md" className="shrink-0" />
      ) : (
        <button
          type="button"
          onClick={onPlay}
          aria-label={`${t("common.play")} ${track.title}`}
          className="accent-grad flex size-12 shrink-0 items-center justify-center rounded-full active:scale-[0.96]"
        >
          <Play className="size-5 translate-x-[1px]" fill="currentColor" strokeWidth={0} />
        </button>
      )}
    </div>
  );
}

/**
 * Розмір плитки за місцем. Широкий екран — 20 стовпчиків: 1-ше місце 6×6, 2–3-тє 3×3, 4–6-те 2×2, решта 1×1;
 * разом 160 клітинок — рівно 8 рядів. Телефон — 5 стовпчиків: перша 4×4, поруч чотири, далі до 20-го місця.
 */
function slotOf(i: number) {
  if (i === 0) return "col-span-4 row-span-4 sm:col-span-6 sm:row-span-6";
  if (i < 3) return "sm:col-span-3 sm:row-span-3";
  if (i < 6) return "sm:col-span-2 sm:row-span-2";
  return i >= 20 ? "max-sm:hidden" : "";
}
const PLACE: Record<number, string> = {
  1: "sm:col-start-7 sm:row-start-1",
  2: "sm:col-start-7 sm:row-start-4",
  3: "sm:col-start-10 sm:row-start-1",
  4: "sm:col-start-10 sm:row-start-3",
  5: "sm:col-start-10 sm:row-start-5",
};

function Wall({
  tracks,
  context,
  onFocus,
  onPlay,
}: {
  tracks: ChartEntry[];
  context: Context;
  onFocus: (id: string | null) => void;
  onPlay: (i: number) => void;
}) {
  const full = tracks.length >= WALL;
  return (
    <div className="px-4 sm:px-6" onPointerLeave={() => onFocus(null)}>
      <div
        className={cn(
          "grid grid-flow-row gap-[3px]",
          full
            ? "grid-cols-5 sm:grid-cols-[repeat(20,minmax(0,1fr))]"
            : "grid-cols-4 sm:grid-cols-[repeat(auto-fill,minmax(104px,1fr))]",
        )}
      >
        {tracks.slice(0, WALL).map((x, i) => (
          <WallTile
            key={x.id}
            track={x}
            context={context}
            size={full ? (i === 0 ? 480 : i < 6 ? 200 : 100) : i === 0 ? 320 : 160}
            className={cn(
              full ? cn(slotOf(i), PLACE[i]) : i === 0 && tracks.length > 6 && "col-span-2 row-span-2",
            )}
            onFocus={() => onFocus(x.id)}
            onPlay={() => onPlay(i)}
          />
        ))}
      </div>
    </div>
  );
}

function WallTile({
  track,
  context,
  size,
  className,
  onFocus,
  onPlay,
}: {
  track: ChartEntry;
  context: Context;
  size: number;
  className?: string | undefined;
  onFocus: () => void;
  onPlay: () => void;
}) {
  const t = useT();
  const current = useCurrent(track.id, context);
  const playing = usePlayer((s) => s.status === "playing");
  const big = size >= 200;
  return (
    <button
      type="button"
      onPointerEnter={(e) => e.pointerType === "mouse" && onFocus()}
      onFocus={onFocus}
      onClick={() => {
        onFocus();
        onPlay();
      }}
      aria-label={`${track.rank}. ${track.title} — ${track.artists.map((a) => a.name).join(", ")}. ${t("common.play")}`}
      className={cn(
        "group relative aspect-square min-w-0 overflow-hidden rounded-[3px] outline-offset-[-3px]",
        className,
      )}
    >
      <Cover
        src={track.release?.coverUrl}
        alt=""
        size={size}
        seed={track.id}
        rounded="none"
        className="size-full transition-[filter] duration-150 group-hover:brightness-110"
      />
      <span className="pointer-events-none absolute inset-0 group-hover:shadow-[inset_0_0_0_3px_var(--n-accent)] group-focus-visible:shadow-[inset_0_0_0_3px_var(--n-accent)]" />
      {current ? (
        <span className="absolute inset-0 flex items-center justify-center bg-black/60">
          {playing ? (
            <Equalizer />
          ) : (
            <Play className="size-5 text-white" fill="currentColor" strokeWidth={0} />
          )}
        </span>
      ) : null}
      {big ? (
        <span
          className="stat-num absolute bottom-0 left-0 bg-bg/85 px-2 leading-[1.15] text-fg"
          style={{ fontSize: size >= 320 ? 44 : 20 } as CSSProperties}
          aria-hidden
        >
          {track.rank}
        </span>
      ) : null}
    </button>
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

/** Рух у чарті відносно попереднього періоду (як у Billboard / Last.fm). */
function Movement({ track }: { track: ChartEntry }) {
  const t = useT();
  if (track.isNew) return <span className="font-semibold text-accent">{t("top.isNew")}</span>;
  if (track.previousRank === null) return null;
  const delta = track.previousRank - track.rank;
  if (delta === 0) return <span className="text-subtle">{t("top.same")}</span>;
  const up = delta > 0;
  return (
    <span
      title={t(up ? "top.up" : "top.down", { count: Math.abs(delta) })}
      className={cn("font-semibold tabular-nums", up ? "text-success" : "text-danger")}
    >
      {up ? "▲" : "▼"} {Math.abs(delta)}
    </span>
  );
}

function TopRow({ track, onPlay, context }: { track: ChartEntry; onPlay: () => void; context: Context }) {
  const { t } = useI18n();
  const current = useCurrent(track.id, context);
  const playing = usePlayer((s) => s.status === "playing");
  const menu = useTrackMenu(track);
  return (
    <ContextMenu items={menu}>
      <li
        className="group grid break-inside-avoid grid-cols-[40px_44px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2/70"
        onDoubleClick={onPlay}
      >
        <span className="text-right font-serif text-[20px] font-semibold text-fg-2 tabular-nums">
          {current && playing ? <Equalizer /> : track.rank}
        </span>
        <button
          type="button"
          onClick={onPlay}
          className="relative"
          aria-label={`${t("common.play")} ${track.title}`}
        >
          <Cover src={track.release?.coverUrl} alt="" size={48} seed={track.id} className="w-11" />
          <span className="absolute inset-0 hidden items-center justify-center rounded-md bg-black/50 group-hover:flex">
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
          <ArtistLinks artists={track.artists} className="block truncate text-[13.5px] text-muted" />
        </div>
        <div className="flex items-center gap-3 text-[13.5px] text-muted">
          <Movement track={track} />
          <span className="hidden tabular-nums sm:inline">{t("top.listeners", { count: score(track) })}</span>
          <LikeButton track={track} size="sm" />
          <span className="hidden w-10 text-right tabular-nums md:inline">
            {formatDuration(track.durationMs)}
          </span>
        </div>
      </li>
    </ContextMenu>
  );
}
