"use client";
/**
 * «Пісня дня»: уривок довшає з кожною спробою — 1, 2, 4, 7, 11, 16 секунд. Кільце навколо платівки поділене на ці
 * шість відрізків, тож без пояснень видно, скільки вже відкрито і скільки лишилось. Українська гра — окрема сторінка
 * з тими самими правилами.
 */
import { type DailyAnswer, type DailyStats, endpoints } from "@musicdb/contracts/client";
import { DAILY_SECONDS, DAILY_SONGS, type DailyMode, type DailySong, UA_SONGS } from "@musicdb/groove";
import { invalidate, useEndpoint, useMe } from "@musicdb/sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Play, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DailyBoard } from "@/components/games/board";
import { useClip } from "@/components/games/clip";
import { GuessForm, Tries } from "@/components/games/guess";
import { Record } from "@/components/games/record";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/ui/confetti";
import Link from "@/components/ui/link";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useDominantColor } from "@/lib/color";
import {
  addTry,
  dailyStats,
  type Game,
  hydrateDaily,
  isDone,
  isWon,
  type Mark,
  markSent,
  shareText,
  useDaily,
} from "@/lib/daily";
import { useI18n, useT } from "@/lib/i18n";
import { playerKey } from "@/lib/player-key";
import { rem } from "@/lib/rem";
import { shareTextOut } from "@/lib/share-text";
import { playerStore } from "@/player/store";
import "./stages.css";
import "./daily.css";

const PATH = { all: "/daily", ua: "/daily/ua" } as const;

export function DailyView({ mode = "all" }: { mode?: DailyMode }) {
  const t = useT();
  useEffect(hydrateDaily, []);
  const query = { mode };
  const {
    data: puzzle,
    error,
    refetch,
  } = useEndpoint(endpoints.daily.today, { query }, { staleTime: 8 * 60_000, refetchInterval: 9 * 60_000 });
  const ready = useDaily((s) => s.ready);
  const games = useDaily((s) => s[mode]);
  const game = games.find((g) => g.number === puzzle?.number);
  const done = isDone(game);
  const tries = game?.tries ?? [];
  const seconds = done ? 30 : DAILY_SECONDS[tries.length]!;
  const songs = mode === "ua" ? UA_SONGS : DAILY_SONGS;

  const answer = useEndpoint(
    endpoints.daily.answer,
    { params: { number: puzzle?.number ?? 1 }, query },
    { enabled: done && !!puzzle, staleTime: Number.POSITIVE_INFINITY },
  ).data;
  const crowd = useCrowd(mode, done ? game : undefined, puzzle?.number);
  const clip = useClip(puzzle?.url, seconds, () => void refetch());
  const color = useDominantColor(answer?.coverUrl, "daily");

  // Щойно вгадали — конфеті один раз, а не щоразу, коли людина відкриває зіграний день.
  const [party, setParty] = useState(false);
  const [busy, setBusy] = useState(false);
  const guess = async (song: DailySong) => {
    if (!puzzle || busy) return;
    setBusy(true);
    try {
      const r = await api.daily.guess({
        params: { number: puzzle.number },
        query,
        body: { songId: song.id },
      });
      const mark: Mark = r.correct ? "hit" : r.sameArtist ? "near" : r.sameGenre ? "genre" : "miss";
      clip.stop();
      if (r.correct) setParty(true);
      addTry(mode, puzzle.number, { mark, songId: song.id });
    } catch {
      toast.error(t("errors.generic"));
    }
    setBusy(false);
  };
  const skip = () => {
    if (!puzzle) return;
    clip.stop();
    addTry(mode, puzzle.number, { mark: "skip" });
  };

  return (
    <div
      className="daily relative isolate -mt-topbar -mb-dock min-h-dvh overflow-hidden pt-[calc(var(--topbar)+16px)] pb-[calc(var(--dock)+16px)] text-white"
      data-mode={mode}
      style={answer ? ({ "--daily": color } as React.CSSProperties) : undefined}
    >
      <div className="mx-auto flex w-full max-w-[560px] flex-col items-center px-4">
        <h1 className="arena-title text-center text-[44px] sm:text-[68px] low:text-[36px]">
          {t("nav.daily")}
        </h1>
        <nav className="mt-2 flex rounded-full bg-white/10 p-1" aria-label={t("nav.daily")}>
          {(["all", "ua"] as const).map((m) => (
            <Link
              key={m}
              href={PATH[m]}
              aria-current={m === mode ? "page" : undefined}
              className={cn(
                "flex h-10 items-center rounded-full px-5 text-[15px] font-semibold transition-colors",
                m === mode ? "bg-white text-black" : "text-white/80 hover:text-white",
              )}
            >
              {t(m === "all" ? "daily.modeAll" : "daily.modeUa")}
            </Link>
          ))}
        </nav>

        <Record
          clip={clip}
          open={done ? DAILY_SECONDS.length : tries.length + 1}
          tries={tries.map((x) => x.mark)}
          coverUrl={done ? answer?.coverUrl : undefined}
          loading={!puzzle || !ready}
          label={clip.playing ? t("daily.stop") : t("daily.play", { n: seconds })}
        />
        {party ? <Confetti count={60} top="300px" /> : null}

        {error && !puzzle ? (
          <div className="mt-6 text-center">
            <p className="mb-3 text-white/75">{t("daily.error")}</p>
            <Button onClick={() => refetch()}>{t("common.retry")}</Button>
          </div>
        ) : null}

        {puzzle && ready ? (
          done && game ? (
            <Result
              mode={mode}
              game={game}
              answer={answer}
              crowd={crowd}
              nextAt={puzzle.nextAt}
              onNext={() => refetch()}
            />
          ) : (
            <>
              <GuessForm
                key={`${mode}-${tries.length}`}
                songs={songs}
                onGuess={guess}
                onSkip={skip}
                busy={busy}
                step={tries.length}
              />
              <Tries tries={tries} songs={songs} />
            </>
          )
        ) : null}
        <DailyBoard mode={mode} />
      </div>
    </div>
  );
}

/** Надсилає підсумок дня один раз (і ще раз після входу — вже від імені акаунта) та повертає, як зіграли інші. */
function useCrowd(mode: DailyMode, game: Game | undefined, number: number | undefined) {
  const me = useMe();
  const qc = useQueryClient();
  const [fresh, setFresh] = useState<{ key: string; stats: DailyStats } | null>(null);
  const as = me.isLoading ? null : (me.data?.id ?? "guest");
  const due = !!game && !!as && (as === "guest" ? !game.sent : game.sent !== as);
  const key = `${mode}-${number}`;
  useEffect(() => {
    if (!due || !game || !as) return;
    let live = true;
    api.daily
      .result({
        params: { number: game.number },
        query: { mode },
        body: { player: playerKey(), tries: game.tries.map((x) => x.songId ?? 0) },
      })
      .then(
        (stats) => {
          markSent(mode, game, as);
          if (live) setFresh({ key: `${mode}-${game.number}`, stats });
          invalidate(qc, endpoints.daily.board);
        },
        // Немає зв'язку або день щойно змінився: гра не залежить від цього запиту.
        () => {},
      );
    return () => {
      live = false;
    };
  }, [due, game, as, mode, qc]);
  const old = useEndpoint(
    endpoints.daily.stats,
    { params: { number: number ?? 1 }, query: { mode } },
    { enabled: !!game && !due, staleTime: 60_000 },
  ).data;
  return fresh?.key === key ? fresh.stats : old;
}

/** Скільки людей із якої спроби вгадали; свій стовпчик — яскравий. */
function Crowd({ stats, mine }: { stats: DailyStats; mine: number }) {
  const t = useT();
  const won = stats.solved.reduce((a, b) => a + b, 0);
  const rows = [...stats.solved, stats.players - won];
  const max = Math.max(1, ...rows);
  return (
    <section className="mt-9 w-full">
      <h3 className="text-[17px] font-semibold">{t("daily.crowd", { won, n: stats.players })}</h3>
      <ol className="mt-3 flex h-32 items-end gap-1.5">
        {rows.map((n, i) => (
          <li key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <span className="text-[14px] font-semibold tabular-nums">{n || ""}</span>
            <span
              className={cn(
                "w-full rounded-md",
                i !== mine ? "bg-white/22" : mine < 6 ? "bg-[var(--hit)]" : "bg-[var(--miss)]",
              )}
              style={{ height: rem(Math.max(4, (n / max) * 72)) }}
            />
            <span className="text-[13.5px] text-white/70">{i < 6 ? i + 1 : "×"}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Result({
  mode,
  game,
  answer,
  crowd,
  nextAt,
  onNext,
}: {
  mode: DailyMode;
  game: Game;
  answer: DailyAnswer | undefined;
  crowd: DailyStats | undefined;
  nextAt: string;
  onNext: () => void;
}) {
  const t = useT();
  const games = useDaily((s) => s[mode]);
  const stats = dailyStats(games, game.number);
  const won = isWon(game);
  const share = () =>
    shareTextOut(
      shareText(t(mode === "ua" ? "daily.titleUa" : "nav.daily"), game, `${location.origin}${PATH[mode]}`),
    ).then(
      (copied) => copied && toast(t("daily.copied")),
      () => toast.error(t("errors.generic")),
    );
  return (
    <div className="mt-6 flex w-full flex-col items-center text-center">
      <p className="flex items-center gap-2 text-[15.5px] font-semibold text-white/80">
        {won ? <Check className="size-5" strokeWidth={3} /> : null}
        {won ? t("daily.won", { n: game.tries.length }) : t("daily.lost")}
      </p>
      <h2 className="mt-1 min-h-9 text-[27px] leading-tight font-bold text-balance sm:text-[32px]">
        {answer?.title ?? "\u00a0"}
      </h2>
      <p className="min-h-6 text-[17px] text-white/75">{answer?.artist ?? "\u00a0"}</p>

      <ol
        className="mt-5 flex gap-1.5"
        aria-label={won ? t("daily.won", { n: game.tries.length }) : t("daily.lost")}
      >
        {DAILY_SECONDS.map((s, i) => (
          <li
            key={s}
            className={cn("daily-mark size-8 rounded-lg", `daily-mark-${game.tries[i]?.mark ?? "none"}`)}
          />
        ))}
      </ol>

      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          onClick={share}
          className="inline-flex h-13 items-center gap-2 rounded-full bg-white px-7 text-[16px] font-bold text-black transition-transform active:scale-[0.97]"
        >
          <Share2 className="size-5" /> {t("daily.share")}
        </button>
        {answer?.track ? (
          <button
            type="button"
            onClick={() => playerStore.getState().playContext([answer.track!], 0, { type: "catalog" })}
            className="inline-flex h-13 items-center gap-2 rounded-full bg-white/14 px-6 text-[16px] font-semibold transition-[background-color,transform] hover:bg-white/22 active:scale-[0.97]"
          >
            <Play className="size-4.5" fill="currentColor" strokeWidth={0} /> {t("daily.whole")}
          </button>
        ) : null}
      </div>

      <dl className="mt-9 grid w-full grid-cols-3 border-y border-white/15 py-4">
        {[
          [stats.streak, t("daily.streak")],
          [stats.best, t("daily.best")],
          [`${stats.won}/${stats.played}`, t("daily.wins")],
        ].map(([value, name]) => (
          <div key={name} className="flex flex-col-reverse">
            <dt className="text-[13.5px] text-white/65">{name}</dt>
            <dd className="font-[family-name:var(--font-cond)] text-[30px] leading-tight font-semibold tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {crowd?.players ? <Crowd stats={crowd} mine={won ? game.tries.length - 1 : 6} /> : null}
      <NextSong at={nextAt} onNext={onNext} />
    </div>
  );
}

function NextSong({ at, onNext }: { at: string; onNext: () => void }) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.floor((Date.parse(at) - now) / 1000));
  if (!left)
    return (
      <Button className="mt-6" size="lg" onClick={onNext}>
        {t("daily.fresh")}
      </Button>
    );
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    <p className="mt-5 text-[15px] text-white/70">
      {t("daily.next")}{" "}
      <span className="font-semibold text-white tabular-nums">
        {p(Math.floor(left / 3600))}:{p(Math.floor(left / 60) % 60)}:{p(left % 60)}
      </span>
    </p>
  );
}
