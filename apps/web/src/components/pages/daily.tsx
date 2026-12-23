"use client";
/**
 * «Пісня дня»: уривок довшає з кожною спробою — 1, 2, 4, 7, 11, 16 секунд. Кільце навколо платівки поділене на ці
 * шість відрізків, тож без пояснень видно, скільки вже відкрито і скільки лишилось.
 */
import { type DailyAnswer, endpoints } from "@musicdb/contracts/client";
import { DAILY_SECONDS, DAILY_SONGS, type DailySong } from "@musicdb/groove";
import { useEndpoint } from "@musicdb/sdk/react";
import { Check, Pause, Play, Search, Share2, X } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/ui/confetti";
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
  shareText,
  useDaily,
} from "@/lib/daily";
import { useI18n, useT } from "@/lib/i18n";
import { playerStore, usePlayer } from "@/player/store";
import "./stages.css";
import "./daily.css";

const _TOTAL = DAILY_SECONDS.at(-1)!;

export function DailyView() {
  const t = useT();
  useEffect(hydrateDaily, []);
  const {
    data: puzzle,
    error,
    refetch,
  } = useEndpoint(endpoints.daily.today, undefined, {
    staleTime: 8 * 60_000,
    refetchInterval: 9 * 60_000,
  });
  const ready = useDaily((s) => s.ready);
  const games = useDaily((s) => s.games);
  const game = games.find((g) => g.number === puzzle?.number);
  const done = isDone(game);
  const tries = game?.tries ?? [];
  const seconds = done ? 30 : DAILY_SECONDS[tries.length]!;

  const answer = useEndpoint(
    endpoints.daily.answer,
    { params: { number: puzzle?.number ?? 1 } },
    { enabled: done && !!puzzle, staleTime: Number.POSITIVE_INFINITY },
  ).data;
  const clip = useClip(puzzle?.url, seconds, () => void refetch());
  const color = useDominantColor(answer?.coverUrl, "daily");

  // Щойно вгадали — конфеті один раз, а не щоразу, коли людина відкриває зіграний день.
  const [party, setParty] = useState(false);
  const [busy, setBusy] = useState(false);
  const guess = async (song: DailySong) => {
    if (!puzzle || busy) return;
    setBusy(true);
    try {
      const r = await api.daily.guess({ params: { number: puzzle.number }, body: { songId: song.id } });
      const mark: Mark = r.correct ? "hit" : r.sameArtist ? "near" : r.sameGenre ? "genre" : "miss";
      clip.stop();
      if (r.correct) setParty(true);
      addTry(puzzle.number, { mark, songId: song.id });
    } catch {
      toast.error(t("errors.generic"));
    }
    setBusy(false);
  };
  const skip = () => {
    if (!puzzle) return;
    clip.stop();
    addTry(puzzle.number, { mark: "skip" });
  };

  return (
    <div
      className="daily relative isolate -mt-16 -mb-40 min-h-dvh md:-mb-32 overflow-hidden pt-20 pb-44 text-white"
      style={answer ? ({ "--daily": color } as React.CSSProperties) : undefined}
    >
      <div className="mx-auto flex w-full max-w-[560px] flex-col items-center px-4">
        <h1 className="arena-title text-center text-[44px] sm:text-[68px]">{t("nav.daily")}</h1>
        {!done && !tries.length ? <p className="mt-1 text-[16px] text-white/70">{t("daily.lead")}</p> : null}

        <Record
          clip={clip}
          open={done ? DAILY_SECONDS.length : tries.length + 1}
          tries={tries.map((x) => x.mark)}
          answer={done ? answer : undefined}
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
            <Result game={game} answer={answer} nextAt={puzzle.nextAt} onNext={() => refetch()} />
          ) : (
            <>
              <GuessForm key={tries.length} onGuess={guess} onSkip={skip} busy={busy} step={tries.length} />
              <Tries game={game} />
            </>
          )
        ) : null}
      </div>
    </div>
  );
}

// ─── Звук ────────────────────────────────────────────────────────────────

type Clip = { playing: boolean; at: () => number; toggle: () => void; stop: () => void };

/** Уривок грає з початку й сам спиняється на дозволеній секунді; головний плеєр на цей час стає на паузу. */
function useClip(url: string | undefined, seconds: number, onStale: () => void): Clip {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const limit = useRef(seconds);
  limit.current = seconds;
  const stale = useRef(onStale);
  stale.current = onStale;
  const volume = usePlayer((s) => (s.muted ? 0 : s.volume));

  useEffect(() => {
    const el = new Audio();
    el.preload = "auto";
    audio.current = el;
    const off = () => setPlaying(false);
    el.addEventListener("pause", off);
    el.addEventListener("ended", off);
    el.addEventListener("error", () => {
      off();
      // Посилання живе чверть години: сторінка могла довго стояти відкритою.
      if (el.getAttribute("src")) stale.current();
    });
    const unsubscribe = playerStore.subscribe((s, prev) => {
      if (s.status === "playing" && prev.status !== "playing") el.pause();
    });
    return () => {
      unsubscribe();
      el.pause();
      el.removeAttribute("src");
    };
  }, []);

  // Нове посилання на той самий уривок не має переривати звук.
  useEffect(() => {
    const el = audio.current;
    if (el && url && el.paused) el.src = url;
  }, [url]);
  useEffect(() => {
    if (audio.current) audio.current.volume = volume;
  }, [volume]);

  // timeupdate приходить чотири рази на секунду — для уривка в одну секунду це загрубо.
  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      const el = audio.current;
      if (el && el.currentTime >= limit.current) el.pause();
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const stop = useCallback(() => audio.current?.pause(), []);
  const toggle = useCallback(() => {
    const el = audio.current;
    if (!el?.getAttribute("src")) return;
    if (!el.paused) return el.pause();
    playerStore.getState().pause();
    el.currentTime = 0;
    el.play().then(
      () => setPlaying(true),
      () => setPlaying(false),
    );
  }, []);
  // Пауза спрацьовує на кадр пізніше межі — без обмеження засвітилася б крапка наступного відрізка.
  const at = useCallback(() => Math.min(audio.current?.currentTime ?? 0, limit.current), []);
  return { playing, at, toggle, stop };
}

// ─── Платівка ────────────────────────────────────────────────────────────

const R = 150;
const LENGTH = 2 * Math.PI * R;
const GAP = 17;
/** Коротким відрізкам — помітний мінімум: чесна пропорція зробила б першу секунду крапкою. */
const SEGMENTS = (() => {
  const w = DAILY_SECONDS.map((s, i) => Math.sqrt(s - (DAILY_SECONDS[i - 1] ?? 0)));
  const sum = w.reduce((a, b) => a + b, 0);
  let from = 0;
  return w.map((x, i) => {
    const len = (x / sum) * LENGTH;
    const seg = {
      from: from + GAP / 2,
      len: len - GAP,
      t0: DAILY_SECONDS[i - 1] ?? 0,
      t1: DAILY_SECONDS[i]!,
    };
    from += len;
    return seg;
  });
})();

function Record({
  clip,
  open,
  tries,
  answer,
  loading,
  label,
}: {
  clip: Clip;
  open: number;
  tries: Mark[];
  answer: DailyAnswer | undefined;
  loading: boolean;
  label: string;
}) {
  const heads = useRef<(SVGCircleElement | null)[]>([]);
  // Рух кільця — повз React: 60 оновлень стану на секунду тут ні до чого.
  useEffect(() => {
    const paint = (now: number) =>
      SEGMENTS.forEach((s, i) => {
        const part = Math.max(0, Math.min(1, (now - s.t0) / (s.t1 - s.t0)));
        const head = heads.current[i];
        head?.setAttribute("stroke-dasharray", `${part * s.len} ${LENGTH}`);
        // Заокруглений кінець малює крапку навіть за нульової довжини.
        head?.setAttribute("visibility", part > 0 ? "visible" : "hidden");
      });
    const fade = (opacity: string, transition: string) => {
      for (const head of heads.current) if (head) Object.assign(head.style, { opacity, transition });
    };
    // Уривок скінчився — лінія лишається там, куди дійшла, і м'яко гасне.
    if (!clip.playing) {
      paint(clip.at());
      return fade("0", "opacity 500ms ease 250ms");
    }
    fade("1", "none");
    let frame = requestAnimationFrame(function tick() {
      paint(clip.at());
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [clip.playing, clip.at]);

  return (
    <div className="relative mt-5 aspect-square w-[min(78vw,340px)]">
      <svg viewBox="0 0 320 320" className="absolute inset-0 -rotate-90" aria-hidden>
        {SEGMENTS.map((s, i) => (
          <g key={s.t1} fill="none" strokeWidth={9} strokeLinecap="round">
            <circle
              cx={160}
              cy={160}
              r={R}
              strokeDasharray={`${s.len} ${LENGTH}`}
              strokeDashoffset={-s.from}
              className={cn("daily-seg", i < open && "daily-seg-open", tries[i] && `daily-seg-${tries[i]}`)}
            />
            <circle
              ref={(el) => {
                heads.current[i] = el;
              }}
              cx={160}
              cy={160}
              r={R}
              strokeDasharray={`0 ${LENGTH}`}
              strokeDashoffset={-s.from}
              visibility="hidden"
              className="stroke-white"
            />
          </g>
        ))}
      </svg>
      <div className="daily-disc absolute inset-[8.5%] rounded-full" data-playing={clip.playing || undefined}>
        {answer?.coverUrl ? (
          <img
            src={answer.coverUrl}
            alt=""
            className="daily-cover absolute inset-0 size-full rounded-full object-cover"
          />
        ) : null}
      </div>
      <button
        type="button"
        onClick={clip.toggle}
        disabled={loading}
        aria-label={label}
        className="daily-play absolute top-1/2 left-1/2 flex size-[96px] -translate-1/2 items-center justify-center rounded-full disabled:opacity-50"
      >
        {clip.playing ? (
          <Pause className="size-10" fill="currentColor" strokeWidth={0} />
        ) : (
          <Play className="size-10 translate-x-[3px]" fill="currentColor" strokeWidth={0} />
        )}
      </button>
    </div>
  );
}

// ─── Відповідь ───────────────────────────────────────────────────────────

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’"“”().,!?&-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const INDEX = DAILY_SONGS.map((song) => ({ song, title: plain(song.title), artist: plain(song.artist) }));

function find(query: string): DailySong[] {
  const q = plain(query);
  if (q.length < 2) return [];
  const words = q.split(" ");
  return INDEX.filter((x) => words.every((w) => x.title.includes(w) || x.artist.includes(w)))
    .sort((a, b) => Number(b.title.startsWith(q)) - Number(a.title.startsWith(q)))
    .slice(0, 7)
    .map((x) => x.song);
}

function GuessForm({
  onGuess,
  onSkip,
  busy,
  step,
}: {
  onGuess: (s: DailySong) => void;
  onSkip: () => void;
  busy: boolean;
  step: number;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<DailySong | null>(null);
  const [active, setActive] = useState(0);
  const listId = useId();
  const hits = useMemo(() => (picked ? [] : find(query)), [query, picked]);
  const pick = (s: DailySong) => {
    setPicked(s);
    setQuery(`${s.artist} — ${s.title}`);
  };
  const next = DAILY_SECONDS[step + 1];

  return (
    <form
      className="mt-6 w-full"
      onSubmit={(e) => {
        e.preventDefault();
        if (picked) onGuess(picked);
        else if (hits[active]) pick(hits[active]);
      }}
    >
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-white/60" />
        <input
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={hits.length ? `${listId}-${active}` : undefined}
          aria-label={t("daily.placeholder")}
          placeholder={t("daily.placeholder")}
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPicked(null);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (!hits.length || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
            e.preventDefault();
            setActive((i) => (i + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length);
          }}
          className="h-14 w-full rounded-2xl bg-white/12 pr-11 pl-12 text-[17px] font-medium text-white outline-none placeholder:text-white/55 focus:bg-white/16 focus:ring-2 focus:ring-white/70"
        />
        {query ? (
          <button
            type="button"
            aria-label={t("common.close")}
            onClick={() => {
              setQuery("");
              setPicked(null);
            }}
            className="absolute top-1/2 right-2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-white/70 hover:text-white"
          >
            <X className="size-5" />
          </button>
        ) : null}
      </div>
      {hits.length ? (
        <div id={listId} role="listbox" className="mt-2 overflow-hidden rounded-2xl bg-black/45 py-1.5">
          {hits.map((s, i) => (
            <button
              key={s.id}
              id={`${listId}-${i}`}
              type="button"
              role="option"
              aria-selected={i === active}
              tabIndex={-1}
              onClick={() => pick(s)}
              className={cn(
                "flex w-full items-baseline gap-2.5 px-4 py-2.5 text-left hover:bg-white/12",
                i === active && "bg-white/10",
              )}
            >
              <span className="truncate text-[15.5px] font-semibold">{s.title}</span>
              <span className="truncate text-[13.5px] text-white/65">{s.artist}</span>
            </button>
          ))}
        </div>
      ) : query.trim().length > 2 && !picked ? (
        <p className="mt-3 px-1 text-[14.5px] text-white/70">{t("daily.nothing")}</p>
      ) : null}
      <div className="mt-3 flex gap-2.5">
        <button
          type="button"
          onClick={onSkip}
          disabled={busy}
          className="h-13 flex-1 rounded-full bg-white/12 px-4 text-[15.5px] font-semibold whitespace-nowrap transition-[background-color,transform] hover:bg-white/20 active:scale-[0.97]"
        >
          {next ? t("daily.skip") : t("daily.giveUp")}
          {next ? (
            <span className="ml-1.5 font-normal text-white/65">
              {t("daily.more", { n: next - DAILY_SECONDS[step]! })}
            </span>
          ) : null}
        </button>
        <button
          type="submit"
          disabled={!picked || busy}
          className="h-13 flex-1 rounded-full bg-white px-4 text-[15.5px] font-bold text-black transition-[opacity,transform] active:scale-[0.97] disabled:opacity-35"
        >
          {t("daily.check")}
        </button>
      </div>
    </form>
  );
}

const songById = new Map(DAILY_SONGS.map((s) => [s.id, s]));

function Tries({ game }: { game: Game | undefined }) {
  const t = useT();
  if (!game?.tries.length) return null;
  return (
    <ol className="mt-6 w-full space-y-1.5">
      {game.tries.map((x, i) => {
        const song = x.songId ? songById.get(x.songId) : null;
        return (
          <li
            key={i}
            className="flex min-h-11 items-center gap-3 rounded-xl bg-white/8 px-3.5 py-2 text-[15px]"
          >
            <span
              className={cn("daily-mark size-3 shrink-0 rounded-full", `daily-mark-${x.mark}`)}
              aria-hidden
            />
            <span className={cn("min-w-0 flex-1 truncate", !song && "text-white/60")}>
              {song ? `${song.artist} — ${song.title}` : t("daily.skipped")}
            </span>
            {x.mark === "near" || x.mark === "genre" ? (
              <span className="shrink-0 text-[13px] font-semibold text-white/80">
                {x.mark === "near" ? t("daily.sameArtist") : t("daily.sameGenre")}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function Result({
  game,
  answer,
  nextAt,
  onNext,
}: {
  game: Game;
  answer: DailyAnswer | undefined;
  nextAt: string;
  onNext: () => void;
}) {
  const t = useT();
  const games = useDaily((s) => s.games);
  const stats = dailyStats(games, game.number);
  const won = isWon(game);
  const share = async () => {
    const text = shareText(t("nav.daily"), game, `${location.origin}/daily`);
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    await navigator.clipboard.writeText(text).then(
      () => toast(t("daily.copied")),
      () => toast.error(t("errors.generic")),
    );
  };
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
