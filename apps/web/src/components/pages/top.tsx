"use client";
/**
 * «Топ 100»: перше місце — на всю сцену в кольорі своєї обкладинки, поруч друге — п'яте, далі список.
 * Показуємо лише те, що справді слухали: без «добірок» замість місць.
 */
import { type ChartEntry, endpoints } from "@musicdb/contracts/client";
import { formatDuration } from "@musicdb/i18n";
import { useEndpoint } from "@musicdb/sdk/react";
import { Pause, Play } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, useMemo, useState } from "react";
import { ArtistLinks, Equalizer, LikeButton } from "@/components/music/common";
import { useTrackMenu } from "@/components/music/track-actions";
import { Cover } from "@/components/ui/cover";
import { ContextMenu } from "@/components/ui/menu";
import { Picker } from "@/components/ui/picker";
import { Vinyl } from "@/components/ui/vinyl";
import { cn } from "@/lib/cn";
import { useDominantColor } from "@/lib/color";
import { useGenreName } from "@/lib/genre-name";
import { useT } from "@/lib/i18n";
import { sized } from "@/lib/image";
import { playerStore, usePlayer } from "@/player/store";

const periods = ["day", "week", "month", "all"] as const;
type Period = (typeof periods)[number];
type Context = { type: "chart"; id: string; name: string };

const score = (x: ChartEntry) => x.listeners || x.plays;
/** Менше — це ще не чарт за період, а кілька випадкових прослуховувань. */
const ENOUGH = 10;

export function TopView() {
  const t = useT();
  const genreLabel = useGenreName();
  const [picked, setPicked] = useState<Period | null>(null);
  const [genre, setGenre] = useState("");

  const genres = useEndpoint(endpoints.genres.list);
  const topGenres = useMemo(
    () => [...(genres.data?.items ?? [])].sort((a, b) => b.trackCount - a.trackCount).slice(0, 40),
    [genres.data],
  );
  const filters = { limit: 100, ...(genre ? { genre } : {}) };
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
    id: `${period}-${genre || "all"}`,
    name: [t("nav.top"), t(`top.${period}`), genreInfo ? genreLabel(genreInfo.name) : ""]
      .filter(Boolean)
      .join(", "),
  };
  const play = (i: number) => playerStore.getState().playContext(tracks, i, context);
  const leader = tracks[0];
  const color = useStageColor(tracks);

  return (
    <div className="pb-10">
      <section
        className="chart-stage relative isolate overflow-hidden px-4 pt-4 pb-7 text-white sm:px-6 sm:pb-11"
        style={{ "--cover": color } as CSSProperties}
      >
        {leader?.release?.coverUrl ? (
          <img
            src={sized(leader.release.coverUrl, 500) ?? ""}
            alt=""
            aria-hidden
            className="absolute inset-0 -z-10 size-full scale-125 object-cover opacity-25 blur-[60px] saturate-150"
          />
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h1 className="serif-title text-[32px] leading-[1.1] sm:text-[40px]">{t("nav.top")}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full bg-black/25 p-1" role="tablist">
              {periods.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={period === p}
                  onClick={() => setPicked(p)}
                  className={cn(
                    "h-9 rounded-full px-3 text-[14px] font-semibold transition-colors sm:px-4",
                    period === p ? "bg-white text-black" : "text-white/85 hover:text-white",
                  )}
                >
                  {t(`top.${p}`)}
                </button>
              ))}
            </div>
            <Picker
              tone="stage"
              align="end"
              label={t("catalog.genres")}
              value={genre}
              onChange={setGenre}
              options={[
                { value: "", label: t("top.allGenres") },
                ...topGenres.map((g) => ({ value: g.slug, label: genreLabel(g.name) })),
              ]}
            />
          </div>
        </div>

        {loading ? (
          <div className="h-[420px]" />
        ) : !leader ? (
          <div className="flex min-h-[320px] flex-col items-start justify-end">
            <p className="serif-title text-[34px] leading-tight sm:text-[52px]">
              {t(genre ? "top.emptyFilter" : "top.empty")}
            </p>
            {period !== "all" ? (
              <button
                type="button"
                onClick={() => setPicked("all")}
                className="mt-5 h-12 rounded-full bg-white px-6 text-[15px] font-semibold text-black active:scale-[0.97]"
              >
                {t("top.showAll")}
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-7 lg:mt-9 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-center">
            <Leader track={leader} tracks={tracks} context={context} />
            <ol className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
              {tracks.slice(1, 5).map((x, i) => (
                <Runner key={x.id} track={x} context={context} onPlay={() => play(i + 1)} />
              ))}
            </ol>
          </div>
        )}
      </section>

      {tracks.length > 5 ? (
        <ol className="mt-5 gap-x-8 px-2 sm:px-4 xl:columns-2">
          {tracks.slice(5).map((x, i) => (
            <TopRow key={x.id} track={x} onPlay={() => play(i + 5)} context={context} />
          ))}
        </ol>
      ) : null}
    </div>
  );
}

/** Насиченість кольору «rgb(r, g, b)»: 0 — сірий. */
function saturation(color: string) {
  const [r = 0, g = 0, b = 0] = color.match(/\d+/g)?.map(Number) ?? [];
  const max = Math.max(r, g, b);
  return max < 28 ? 0 : (max - Math.min(r, g, b)) / max;
}

/**
 * Колір сцени — з обкладинки лідера; якщо вона чорно-біла, з найближчої кольорової серед перших п'яти,
 * інакше сцена зливалася б із тлом сайту.
 */
function useStageColor(tracks: ChartEntry[]) {
  const at = (i: number) => [tracks[i]?.release?.coverUrl, tracks[i]?.id ?? "top"] as const;
  const colors = [
    useDominantColor(...at(0)),
    useDominantColor(...at(1)),
    useDominantColor(...at(2)),
    useDominantColor(...at(3)),
    useDominantColor(...at(4)),
  ];
  return colors.find((c) => saturation(c) > 0.35) ?? "rgb(150, 84, 22)";
}

/** Перше місце: велика обкладинка й назва, кнопка вмикає весь чарт. */
function Leader({ track, tracks, context }: { track: ChartEntry; tracks: ChartEntry[]; context: Context }) {
  const t = useT();
  const active = usePlayer((s) => s.context?.type === context.type && s.context?.id === context.id);
  const playing = usePlayer((s) => s.status === "playing" || s.status === "loading") && active;
  return (
    <div className="flex min-w-0 flex-col gap-5 sm:flex-row sm:items-end sm:gap-7">
      <Link
        href={`/track/${track.id}`}
        className="relative block w-[72%] shrink-0 sm:mr-[88px] sm:w-[260px] xl:mr-[116px] xl:w-[340px]"
        tabIndex={-1}
        aria-hidden
      >
        <Vinyl
          src={track.release?.coverUrl}
          seed={track.id}
          playing={playing}
          imageSize={600}
          className="absolute top-[3%] left-[36%] aspect-square w-[94%]"
        />
        <Cover
          src={track.release?.coverUrl}
          alt=""
          size={600}
          seed={track.id}
          rounded="sm"
          priority
          className="relative w-full shadow-[14px_0_40px_-8px_rgb(0_0_0/0.75)]"
        />
      </Link>
      <div className="min-w-0">
        <span className="flex items-end gap-3">
          <span className="serif-title text-[92px] leading-[0.78] sm:text-[132px]">1</span>
          <span className="pb-0.5 text-[15px] font-medium text-white/80">
            {t("top.listeners", { count: score(track) })}
          </span>
        </span>
        <Link
          href={`/track/${track.id}`}
          className="serif-title mt-4 line-clamp-3 pb-1 text-[34px] leading-[1.05] text-balance hover:underline sm:text-[44px]"
        >
          {track.title}
        </Link>
        <ArtistLinks artists={track.artists} className="mt-1 block truncate text-[17px] text-white/85" />
        <button
          type="button"
          onClick={() =>
            active
              ? playerStore.getState().togglePlay()
              : playerStore.getState().playContext(tracks, 0, context)
          }
          className="mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-black transition-transform active:scale-[0.97]"
        >
          {playing ? (
            <Pause className="size-4" fill="currentColor" />
          ) : (
            <Play className="size-4" fill="currentColor" />
          )}
          {playing ? t("common.pause") : t("top.playChart")}
        </button>
      </div>
    </div>
  );
}

/** Друге — п'яте місця на сцені. */
function Runner({ track, context, onPlay }: { track: ChartEntry; context: Context; onPlay: () => void }) {
  const t = useT();
  const current = useCurrent(track.id, context);
  const playing = usePlayer((s) => s.status === "playing");
  return (
    <li className="group relative flex items-center gap-4 rounded-2xl bg-black/20 p-2 transition-colors hover:bg-black/35">
      <span className="serif-title w-10 shrink-0 text-center text-[40px] leading-none">{track.rank}</span>
      <button
        type="button"
        onClick={onPlay}
        className="relative shrink-0 after:absolute after:inset-0"
        aria-label={`${t("common.play")} ${track.title}`}
      >
        <Cover
          src={track.release?.coverUrl}
          alt=""
          size={160}
          seed={track.id}
          className="w-[72px] sm:w-[84px]"
        />
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center rounded-md bg-black/50 opacity-0 group-hover:opacity-100",
            current && "opacity-100",
          )}
        >
          {current && playing ? (
            <Equalizer />
          ) : (
            <Play className="size-6" fill="currentColor" strokeWidth={0} />
          )}
        </span>
      </button>
      <span className="min-w-0 flex-1">
        <Link
          href={`/track/${track.id}`}
          className="block truncate text-[17px] font-semibold hover:underline sm:text-[19px]"
        >
          {track.title}
        </Link>
        <ArtistLinks artists={track.artists} className="block truncate text-[15px] text-white/80" />
      </span>
      <span className="shrink-0 pr-2 text-[14px] text-white/75 max-sm:hidden">
        {t("top.listeners", { count: score(track) })}
      </span>
    </li>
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
  const t = useT();
  const current = useCurrent(track.id, context);
  const playing = usePlayer((s) => s.status === "playing");
  const menu = useTrackMenu(track);
  return (
    <ContextMenu items={menu}>
      <li
        className="group grid break-inside-avoid grid-cols-[48px_56px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2/70 sm:gap-4"
        onDoubleClick={onPlay}
      >
        <span
          className={cn(
            "flex justify-center font-serif leading-none font-semibold tabular-nums",
            track.rank <= 10 ? "text-[32px] text-accent" : "text-[24px] text-fg-2",
          )}
        >
          {current && playing ? <Equalizer /> : track.rank}
        </span>
        <button
          type="button"
          onClick={onPlay}
          className="relative"
          aria-label={`${t("common.play")} ${track.title}`}
        >
          <Cover src={track.release?.coverUrl} alt="" size={120} seed={track.id} className="w-14" />
          <span className="absolute inset-0 hidden items-center justify-center rounded-md bg-black/50 group-hover:flex">
            <Play className="size-5 text-white" fill="currentColor" strokeWidth={0} />
          </span>
        </button>
        <div className="min-w-0">
          <Link
            href={`/track/${track.id}`}
            className={cn(
              "block truncate text-[16px] font-semibold hover:underline",
              current && "text-accent",
            )}
          >
            {track.title}
          </Link>
          <ArtistLinks artists={track.artists} className="block truncate text-[14.5px] text-muted" />
        </div>
        <div className="flex items-center gap-3 text-[14px] text-muted">
          <Movement track={track} />
          <span className="tabular-nums max-sm:hidden">{t("top.listeners", { count: score(track) })}</span>
          <LikeButton track={track} size="sm" />
          <span className="hidden w-11 text-right tabular-nums sm:inline">
            {formatDuration(track.durationMs)}
          </span>
        </div>
      </li>
    </ContextMenu>
  );
}
