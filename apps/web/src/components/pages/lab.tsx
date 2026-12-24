"use client";
/**
 * «Жанр на слух»: сова грає уривки двох справжніх пісень, людина обирає ближчу. Десять пар — і видно, які
 * жанри їй близькі. Назви під час вибору сховані навмисно: обирають вуха, а не звичка чи мода; одразу після
 * відповіді сова каже, що це було, — тож тест заодно знайомить із музикою.
 */
import {
  type Answer,
  EAR_AXES,
  EAR_GENRES,
  type EarAxis,
  type EarId,
  type EarSong,
  earGenre,
  encodeGroove,
  encodeQuiz,
  nextRound,
  type Played,
  presetById,
  ROUNDS,
  type Round,
  tasteOf,
  tasteTraits,
} from "@musicdb/groove";
import {
  ArrowRight,
  Download,
  Headphones,
  Pause,
  Play,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Undo2,
} from "lucide-react";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { OwlFace, SoundEye } from "@/components/lab/owl-eyes";
import { SongLine } from "@/components/lab/song-line";
import { Shelf, TrackCard } from "@/components/music/cards";
import { Button } from "@/components/ui/button";
import Link from "@/components/ui/link";
import { drawCard, saveCard } from "@/lab/card";
import { chosenSongs, clearEar, saveEar, useEar } from "@/lab/ear";
import { loadClip, playExcerpt, stopExcerpt, useExcerpt } from "@/lab/excerpt";
import { genreHue, useGenreName, useStopOnLeave } from "@/lab/hooks";
import { EAR_TRAITS } from "@/lab/texts";
import { useEarTracks } from "@/lab/tracks";
import { cn } from "@/lib/cn";
import { useI18n, useT } from "@/lib/i18n";
import { shareLink } from "@/lib/share";

type Side = "left" | "right";
const SIDES: Side[] = ["left", "right"];
/** Скільки секунд звучить кожна пісня, перш ніж сова передасть слово іншому оку. */
const LISTEN_S = 9;

/** Пара жанрів із піснями: перша — та, що звучатиме, решта — запасні, якщо уривок недоступний. */
type Pair = Round & { songs: Record<Side, EarSong[]> };
type Heard = Played & { songs: Record<Side, EarSong[]> };

function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [out[i], out[k]] = [out[k]!, out[i]!];
  }
  return out;
}
const withSongs = (r: Round): Pair => ({
  ...r,
  songs: { left: shuffled(earGenre(r.a)!.songs), right: shuffled(earGenre(r.b)!.songs) },
});
const INTRO = { a: "house", b: "roots-reggae" } as const satisfies Round;

/** Що людина обрала: для пояснень і полиці «Ваш вибір». */
const picked = (h: Heard): EarSong[] => [
  ...(h.answer === "a" || h.answer === "both" ? [h.songs.left[0]!] : []),
  ...(h.answer === "b" || h.answer === "both" ? [h.songs.right[0]!] : []),
];

export function LabView({ shared }: { shared: Played[] | null }) {
  useStopOnLeave();
  const saved = useEar();
  const [played, setPlayed] = useState<Heard[]>([]);
  const [round, setRound] = useState<Pair | null>(null);
  const [friend, setFriend] = useState(shared);

  const open = (pair: Pair) => {
    setRound(pair);
    playPair(pair, setRound);
  };
  const start = () => {
    setFriend(null);
    setPlayed([]);
    open(withSongs(nextRound([])));
  };
  const answer = (a: Answer, next: Pair) => {
    if (!round) return;
    const list = [...played, { ...round, answer: a }];
    setPlayed(list);
    if (list.length < ROUNDS) return open(next);
    stopExcerpt();
    saveEar(
      list,
      list.flatMap(picked).map((x) => x[0]),
    );
    setRound(null);
    document.getElementById("main-scroll")?.scrollTo({ top: 0 });
  };
  const undo = () => {
    const last = played.at(-1);
    if (!last) return;
    setPlayed(played.slice(0, -1));
    open({ a: last.a, b: last.b, songs: last.songs });
  };

  if (round) return <Quiz round={round} played={played} onAnswer={answer} onUndo={undo} onSongs={setRound} />;
  if (friend) return <Result played={friend} friend onAgain={start} />;
  if (saved) return <Result played={saved.played} onAgain={start} />;
  return <Intro onStart={start} />;
}

/**
 * Грає одне око. Якщо перший уривок недоступний, бере наступну пісню жанру й ставить її першою — щоб після
 * відповіді сова назвала саме те, що звучало.
 */
async function playSide(pair: Pair, side: Side, onSongs: (p: Pair) => void, onEnd?: (p: Pair) => void) {
  let now = pair;
  const id = await playExcerpt(
    side,
    pair.songs[side].map((x) => x[0]),
    { seconds: onEnd ? LISTEN_S : 14, onEnd: () => onEnd?.(now) },
  );
  if (id && id !== pair.songs[side][0]![0]) {
    const songs = pair.songs[side];
    now = {
      ...pair,
      songs: {
        ...pair.songs,
        [side]: [...songs.filter((x) => x[0] === id), ...songs.filter((x) => x[0] !== id)],
      },
    };
    onSongs(now);
  }
  return id;
}

/** Ліве око, потім праве. Поки грає ліве, праве вже вантажиться. */
function playPair(pair: Pair, onSongs: (p: Pair) => void) {
  loadClip(pair.songs.right[0]![0]).catch(() => {});
  void playSide(pair, "left", onSongs, (now) => void playSide(now, "right", onSongs));
}

function usePlaying() {
  const key = useExcerpt((s) => s.key);
  const loading = useExcerpt((s) => s.loading);
  return { playing: key === "left" || key === "right" ? (key as Side) : null, loading };
}

function Intro({ onStart }: { onStart: () => void }) {
  const t = useT();
  const { playing, loading } = usePlaying();
  const [pair, setPair] = useState(() => withSongs(INTRO));
  const listen = async (side: Side) => {
    if (playing === side) return stopExcerpt();
    if (!(await playSide(pair, side, setPair)) && !useExcerpt.getState().key) toast(t("lab.unavailable"));
  };
  return (
    <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 pt-6 pb-14 sm:px-6 lg:min-h-[calc(100dvh-180px)] lg:grid-cols-[1.05fr_1fr] lg:gap-12">
      <div className="order-2 lg:order-1">
        <p className="kicker text-[12px] text-accent">{t("lab.kicker")}</p>
        <h1 className="serif-title mt-3 text-[40px] leading-[1.04] text-balance sm:text-[60px]">
          {t("lab.introPre")} <span className="signal-text">{t("lab.introAccent")}</span>
        </h1>
        <p className="mt-5 max-w-xl text-[16.5px] leading-relaxed text-fg-2">{t("lab.intro")}</p>
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button size="lg" variant="accent" onClick={onStart}>
            <Play className="size-5" fill="currentColor" /> {t("lab.start")}
          </Button>
          <span className="inline-flex items-center gap-2 text-sm text-muted">
            <Headphones className="size-4" /> {t("lab.headphones")}
          </span>
        </div>
        <p className="mt-6 max-w-xl text-sm text-muted">
          {t("lab.noAccount")} {t("lab.source")}
        </p>
        <BeatLink className="mt-6" />
      </div>
      <div className="order-1 lg:order-2">
        <OwlFace playing={playing} loading={loading} onListen={(side) => void listen(side)} />
      </div>
    </div>
  );
}

function BeatLink({ className }: { className?: string }) {
  const t = useT();
  return (
    <Link
      href="/lab/beat"
      className={cn(
        "group flex max-w-xl items-center gap-4 rounded-2xl border border-line bg-surface-2/60 p-4 transition-colors hover:border-accent/60",
        className,
      )}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
        <SlidersHorizontal className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <b className="block">{t("lab.beatLink")}</b>
        <span className="text-sm text-muted">{t("lab.beatLinkText")}</span>
      </span>
      <ArrowRight className="size-5 text-muted transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

function Quiz({
  round,
  played,
  onAnswer,
  onUndo,
  onSongs,
}: {
  round: Pair;
  played: Heard[];
  onAnswer: (a: Answer, next: Pair) => void;
  onUndo: () => void;
  onSongs: (p: Pair) => void;
}) {
  const t = useT();
  const { playing, loading } = usePlaying();
  const last = played.at(-1);
  // Наступну пару рахуємо наперед для двох найімовірніших відповідей: уривок встигає завантажитись, і між
  // парами немає паузи.
  const step = played.length;
  const history = useRef(played);
  history.current = played;
  const next = useMemo(() => {
    const after = (answer: Answer) =>
      withSongs(nextRound([...history.current.slice(0, step), { a: round.a, b: round.b, answer }]));
    return { a: after("a"), b: after("b"), both: after("both"), none: after("none") };
  }, [round.a, round.b, step]);
  useEffect(() => {
    if (step + 1 >= ROUNDS) return;
    const timer = setTimeout(() => {
      for (const p of [next.a, next.b]) loadClip(p.songs.left[0]![0]).catch(() => {});
    }, 3500);
    return () => clearTimeout(timer);
  }, [next, step]);

  const listen = async (side: Side) => {
    if (playing === side) return stopExcerpt();
    if (!(await playSide(round, side, onSongs)) && !useExcerpt.getState().key) toast(t("lab.unavailable"));
  };
  const answer = (a: Answer) => onAnswer(a, next[a]);
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center px-4 pt-4 pb-10 sm:px-6">
      <div className="flex w-full items-center gap-3">
        <div className="flex flex-1 gap-1.5" aria-hidden>
          {Array.from({ length: ROUNDS }, (_, i) => (
            <span
              key={i}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                i < step ? "signal-grad" : i === step ? "bg-fg-2" : "bg-surface-3",
              )}
            />
          ))}
        </div>
        <span className="text-[13px] text-muted tabular-nums" aria-live="polite">
          {t("lab.round", { n: step + 1, total: ROUNDS })}
        </span>
      </div>
      <h1 className="serif-title mt-5 mb-3 text-center text-[32px] sm:text-[42px]">{t("lab.question")}</h1>
      <OwlFace playing={playing} loading={loading} onListen={(side) => void listen(side)} />
      <div className="mt-5 grid w-full max-w-[600px] grid-cols-2 gap-2.5">
        <Button size="lg" variant="accent" onClick={() => answer("a")}>
          {t("lab.left")}
        </Button>
        <Button size="lg" variant="accent" onClick={() => answer("b")}>
          {t("lab.right")}
        </Button>
        <Button variant="outline" onClick={() => answer("both")}>
          {t("lab.both")}
        </Button>
        <Button variant="outline" onClick={() => answer("none")}>
          {t("lab.none")}
        </Button>
      </div>
      {last ? (
        <section className="mt-6 w-full max-w-[600px]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm text-muted">{t("lab.was")}</h2>
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex items-center gap-1.5 py-1.5 text-sm font-semibold text-fg-2 hover:text-fg"
            >
              <Undo2 className="size-4" /> {t("lab.undo")}
            </button>
          </div>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
            {SIDES.map((side) => (
              <SongLine
                key={side}
                song={last.songs[side][0]!}
                genre={side === "left" ? last.a : last.b}
                chosen={last.answer === "both" || last.answer === (side === "left" ? "a" : "b")}
              />
            ))}
          </div>
        </section>
      ) : (
        <p className="mt-6 text-sm text-muted">{t("lab.revealHint")}</p>
      )}
    </div>
  );
}

const AXIS_LABEL = {
  tempo: "lab.axisTempo",
  energy: "lab.axisEnergy",
  electronic: "lab.axisElectronic",
  dance: "lab.axisDance",
  dark: "lab.axisDark",
  rough: "lab.axisRough",
  voice: "lab.axisVoice",
  complexity: "lab.axisComplexity",
} as const satisfies Record<EarAxis, string>;

const songById = new Map(
  EAR_GENRES.flatMap((g) => g.songs.map((song) => [song[0], { song, genre: g.id as EarId }] as const)),
);

function Result({ played, friend, onAgain }: { played: Played[]; friend?: boolean; onAgain: () => void }) {
  const { t, locale } = useI18n();
  const name = useGenreName();
  const taste = useMemo(() => tasteOf(played), [played]);
  const top = taste.genres.slice(0, 3);
  const best = earGenre(top[0]!.id)!;
  const beat = presetById(best.id);
  const key = useExcerpt((s) => s.key);
  const busy = useExcerpt((s) => s.loading);
  const on = key === best.id;
  const [order] = useState(() => shuffled(best.songs));
  const [song, setSong] = useState<EarSong | null>(null);
  const [mine, setMine] = useState<number[]>([]);
  useEffect(() => setMine(friend ? [] : chosenSongs()), [friend]);
  const { tracks, loading } = useEarTracks(taste);
  const [drawing, setDrawing] = useState(false);
  // Кожне натискання — інша пісня жанру: один приклад ще не жанр.
  const turn = useRef(0);
  const listen = async () => {
    if (on) return stopExcerpt();
    const k = turn.current++ % order.length;
    const queue = [...order.slice(k), ...order.slice(0, k)];
    const id = await playExcerpt(
      best.id,
      queue.map((x) => x[0]),
    );
    if (id) setSong(queue.find((x) => x[0] === id)!);
    else if (!useExcerpt.getState().key) toast(t("lab.unavailable"));
  };
  const url = () => `${location.origin}/lab?r=${encodeQuiz(played)}`;

  const share = async () => {
    const text = t("lab.shareText", { genre: name(best.id) });
    if (await shareLink({ title: text, text, url: url() })) toast.success(t("common.linkCopied"));
  };
  const card = async () => {
    setDrawing(true);
    try {
      const blob = await drawCard({
        kicker: t("lab.cardKicker"),
        genres: top.map((g) => ({ ...g, name: name(g.id) })),
        site: `${location.host}/lab`,
      });
      await saveCard(blob, "nowl-ear.png");
    } catch {
      toast.error(t("common.error"));
    }
    setDrawing(false);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 pt-6 pb-14 sm:px-6">
      <section className="grid items-center gap-8 md:grid-cols-[minmax(240px,380px)_1fr] lg:gap-14">
        <button
          type="button"
          onClick={() => void listen()}
          aria-label={`${t(on ? "lab.stop" : "lab.play")}: ${name(best.id)}`}
          aria-busy={on && busy}
          className="group relative mx-auto w-full max-w-[300px] rounded-full md:max-w-none"
        >
          <svg viewBox="0 0 240 240" className="block w-full" aria-hidden>
            <SoundEye active={on && !busy} open />
          </svg>
          <span className="absolute bottom-[4%] left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-fg px-5 py-2.5 text-sm font-bold text-bg shadow-xl transition-transform group-hover:scale-105">
            {on ? (
              <Pause className="size-4" fill="currentColor" />
            ) : (
              <Play className="size-4" fill="currentColor" />
            )}
            {t(on ? "lab.stop" : "lab.play")}
          </span>
        </button>
        <div>
          <p className="kicker text-[12px] text-accent">
            {t(friend ? "lab.resultFriend" : "lab.resultKicker")}
          </p>
          <h1 className="serif-title mt-2 text-[42px] leading-[1.02] sm:text-[68px]">{name(best.id)}</h1>
          {song ? (
            <p className="mt-2 text-sm text-muted" aria-live="polite">
              {song[1]} — {song[2]}
            </p>
          ) : null}
          <ul className="mt-6 max-w-lg space-y-3">
            {top.map((g) => (
              <li key={g.id}>
                <div className="flex items-baseline justify-between gap-3 text-[15px]">
                  <span className="font-semibold">{name(g.id)}</span>
                  <span className="text-muted tabular-nums">{Math.round(g.share * 100)}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3">
                  <div
                    className="h-full origin-left rounded-full bg-[oklch(0.72_0.16_var(--h))]"
                    style={
                      { "--h": genreHue(g.id), width: `${(g.share / top[0]!.share) * 100}%` } as CSSProperties
                    }
                  />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-7 flex flex-wrap gap-2.5">
            {friend ? (
              <Button variant="accent" onClick={onAgain}>
                <Play className="size-4" fill="currentColor" /> {t("lab.tryYourself")}
              </Button>
            ) : (
              <>
                <Button variant="accent" onClick={() => void share()}>
                  <Share2 className="size-4" /> {t("lab.share")}
                </Button>
                <Button variant="outline" onClick={() => void card()} loading={drawing}>
                  <Download className="size-4" /> {t("lab.card")}
                </Button>
              </>
            )}
            {beat ? (
              <Button variant="outline" asChild>
                <Link href={`/lab/beat?b=${encodeGroove(beat.groove)}&s=${beat.id}`}>
                  <SlidersHorizontal className="size-4" /> {t("lab.openBeat")}
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link href={`/atlas/${best.family}${best.sub ? `#${best.sub}` : ""}`}>
                {t("lab.openAtlas")}
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface-1/70 p-6">
          <h2 className="serif-title text-2xl">{t("lab.why")}</h2>
          <p className="mt-3 text-muted">{t("lab.whyText")}</p>
          <ul className="mt-3 space-y-2.5">
            {tasteTraits(taste).map((x) => (
              <li key={x.axis} className="flex gap-3 text-[15.5px]">
                <span className="mt-2 size-2 shrink-0 rounded-full signal-grad" aria-hidden />
                {EAR_TRAITS[x.axis][locale === "uk" ? "uk" : "en"][x.high ? 0 : 1]}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-line bg-surface-1/70 p-6">
          <h2 className="serif-title text-2xl">{t("lab.axes")}</h2>
          <dl className="mt-4 space-y-3">
            {EAR_AXES.map((k) => (
              <div key={k} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 text-sm">
                <dt className="text-fg-2">{t(AXIS_LABEL[k])}</dt>
                <dd className="h-2 overflow-hidden rounded-full bg-surface-3">
                  <span className="sr-only">{Math.round(taste.axes[k] * 100)}%</span>
                  <span
                    className="block h-full rounded-full bg-accent"
                    style={{ width: `${Math.max(4, taste.axes[k] * 100)}%` }}
                  />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {mine.length ? (
        <section>
          <h2 className="serif-title text-2xl">{t("lab.chosen")}</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((id) => {
              const found = songById.get(id);
              return found ? <SongLine key={id} song={found.song} genre={found.genre} /> : null;
            })}
          </div>
        </section>
      ) : null}

      {loading ? (
        <div className="skeleton h-56 rounded-2xl" />
      ) : tracks.length ? (
        <Shelf title={t("lab.tracks")}>
          {tracks.map((x) => (
            <div key={x.id} className="snap-start">
              <TrackCard track={x} />
            </div>
          ))}
        </Shelf>
      ) : (
        <p className="text-muted">{t("lab.noTracks")}</p>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
        <p className="max-w-2xl text-sm text-muted">{t("lab.honest")}</p>
        {friend ? null : (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onAgain}>
              <RotateCcw className="size-4" /> {t("lab.again")}
            </Button>
            <Button variant="ghost" size="sm" onClick={clearEar}>
              {t("lab.clear")}
            </Button>
          </div>
        )}
      </footer>
    </div>
  );
}
