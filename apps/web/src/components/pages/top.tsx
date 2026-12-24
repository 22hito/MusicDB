"use client";
/**
 * «Топ 100»: перша десятка — полиця обкладинок у кольорі обраної (chart-flow.tsx), під нею весь список.
 * Показуємо лише те, що справді слухали: без «добірок» замість місць.
 */
import { type ChartEntry, endpoints } from "@musicdb/contracts/client";
import { formatDuration } from "@musicdb/i18n/core";
import { useEndpoint } from "@musicdb/sdk/react";
import { Play } from "lucide-react";
import { type CSSProperties, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArtistLinks, Equalizer, LikeButton } from "@/components/music/common";
import { useTrackMenu } from "@/components/music/track-actions";
import { Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { ContextMenu } from "@/components/ui/menu";
import { Picker } from "@/components/ui/picker";
import { cn } from "@/lib/cn";
import { saturation, useDominantColor } from "@/lib/color";
import { useGenreName } from "@/lib/genre-name";
import { useT } from "@/lib/i18n";
import { sized } from "@/lib/image";
import { playerStore, usePlayer } from "@/player/store";
import { ChartFlow } from "./chart-flow";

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
  // Рядки сотні пісень перемальовуються, лише коли змінилися самі: дія й контекст для них незмінні.
  const latest = useRef({ tracks, context });
  latest.current = { tracks, context };
  const play = useCallback((i: number) => {
    const { tracks, context } = latest.current;
    playerStore.getState().playContext(tracks, i, context);
  }, []);
  // Яка обкладинка першої десятки зараз у центрі; новий чарт — знову з першого місця.
  const [at, setAt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: лише зміна чарту повертає на початок
  useEffect(() => setAt(0), [context.id]);
  const leader = tracks[Math.min(at, tracks.length - 1, 9)];
  const color = useStageColor(leader, tracks);

  return (
    <div className="pb-10">
      <section
        className="chart-stage relative isolate overflow-hidden px-4 pt-4 pb-7 text-white sm:px-6 sm:pb-11"
        style={{ "--cover": color } as CSSProperties}
      >
        {leader?.release?.coverUrl ? (
          <img
            src={sized(leader.release.coverUrl, 120) ?? ""}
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
                    "h-9 rounded-full px-3 text-[14px] font-semibold whitespace-nowrap transition-colors max-[359px]:px-2.5 max-[359px]:text-[13px] sm:px-4",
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
          <div className="mt-3 sm:mt-5">
            <ChartFlow
              tracks={tracks.slice(0, 10)}
              at={Math.min(at, tracks.length - 1)}
              onMove={setAt}
              context={context}
              onPlay={play}
            />
          </div>
        )}
      </section>

      {tracks.length ? <ChartRows tracks={tracks} onPlay={play} contextId={context.id} /> : null}
    </div>
  );
}

/** Список окремо від сцени: гортання десятки вгорі не перемальовує сотню рядків. */
const ChartRows = memo(function ChartRows({
  tracks,
  onPlay,
  contextId,
}: {
  tracks: ChartEntry[];
  onPlay: (i: number) => void;
  contextId: string;
}) {
  return (
    <ol className="mt-6 gap-x-8 px-2 sm:px-4 xl:columns-2 ultra:columns-3">
      {tracks.map((x, i) => (
        // Кожен рядок оживає окремо, тож сторінка відгукується, не чекаючи всієї сотні.
        <Suspense key={x.id}>
          <TopRow track={x} index={i} onPlay={onPlay} contextId={contextId} />
        </Suspense>
      ))}
    </ol>
  );
});

/** Колір сцени — з обраної обкладинки; якщо вона чорно-біла, з першої кольорової, інакше бурштин сайту. */
function useStageColor(track: ChartEntry | undefined, tracks: ChartEntry[]) {
  const at = (x: ChartEntry | undefined) => [x?.release?.coverUrl, x?.id ?? "top"] as const;
  const colors = [
    useDominantColor(...at(track)),
    useDominantColor(...at(tracks[0])),
    useDominantColor(...at(tracks[1])),
    useDominantColor(...at(tracks[2])),
  ];
  return colors.find((c) => saturation(c) > 0.35) ?? "rgb(150, 84, 22)";
}

const useCurrent = (trackId: string, contextId: string) =>
  usePlayer(
    (s) => s.current?.track.id === trackId && s.context?.type === "chart" && s.context.id === contextId,
  );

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

const TopRow = memo(function TopRow({
  track,
  index,
  onPlay,
  contextId,
}: {
  track: ChartEntry;
  index: number;
  onPlay: (i: number) => void;
  contextId: string;
}) {
  const t = useT();
  const current = useCurrent(track.id, contextId);
  const playing = usePlayer((s) => current && s.status === "playing");
  const menu = useTrackMenu(track);
  return (
    <ContextMenu items={menu}>
      <li
        className="group grid break-inside-avoid grid-cols-[52px_64px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2/70 sm:gap-4 [contain-intrinsic-size:auto_80px] [content-visibility:auto]"
        onDoubleClick={() => onPlay(index)}
      >
        <span
          className={cn(
            "flex justify-center font-serif leading-none font-semibold tabular-nums",
            track.rank <= 10 ? "text-[42px] text-accent" : "text-[24px] text-fg-2",
          )}
        >
          {current && playing ? <Equalizer /> : track.rank}
        </span>
        <button
          type="button"
          onClick={() => onPlay(index)}
          className="relative"
          aria-label={`${t("common.play")} ${track.title}`}
        >
          <Cover src={track.release?.coverUrl} alt="" size={120} seed={track.id} className="w-16" />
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
});
