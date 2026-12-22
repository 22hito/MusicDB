"use client";
/**
 * «Жанр на слух»: сова грає два ритми, людина обирає ближчий. Вісім пар — і видно, які жанри їй близькі.
 * Назви жанрів під час вибору сховані навмисно: обирають вуха, а не звичка чи мода.
 */
import {
  type Answer,
  barSeconds,
  encodeGroove,
  encodeQuiz,
  nextRound,
  type Played,
  presetById,
  ROUNDS,
  type Round,
  type Taste,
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
import Link from "next/link";
import { type CSSProperties, useMemo, useState } from "react";
import { toast } from "sonner";
import { BeatEye, OwlFace } from "@/components/lab/owl-eyes";
import { Shelf, TrackCard } from "@/components/music/cards";
import { Button } from "@/components/ui/button";
import { drawCard, saveCard } from "@/lab/card";
import { clearEar, saveEar, useEar } from "@/lab/ear";
import { genreHue, useGenreName, useStopOnLeave, useTraitText } from "@/lab/hooks";
import { playPreset, stopBeat, useBeat } from "@/lab/player";
import { useEarTracks } from "@/lab/tracks";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { shareLink } from "@/lib/share";

const INTRO: Round = { a: "house", b: "roots-reggae" };

export function LabView({ shared }: { shared: Played[] | null }) {
  useStopOnLeave();
  const saved = useEar();
  const [played, setPlayed] = useState<Played[]>([]);
  const [round, setRound] = useState<Round | null>(null);
  const [friend, setFriend] = useState(shared);

  const start = () => {
    setFriend(null);
    setPlayed([]);
    const first = nextRound([]);
    setRound(first);
    playPair(first);
  };
  const answer = (a: Answer) => {
    if (!round) return;
    const next = [...played, { ...round, answer: a }];
    setPlayed(next);
    if (next.length >= ROUNDS) {
      stopBeat();
      saveEar(next);
      setRound(null);
      document.getElementById("main-scroll")?.scrollTo({ top: 0 });
      return;
    }
    const pair = nextRound(next);
    setRound(pair);
    playPair(pair);
  };
  const undo = () => {
    const last = played.at(-1);
    if (!last) return;
    setPlayed(played.slice(0, -1));
    const pair = { a: last.a, b: last.b };
    setRound(pair);
    playPair(pair);
  };

  if (round) return <Quiz round={round} played={played} onAnswer={answer} onUndo={undo} />;
  if (friend) return <Result played={friend} friend onAgain={start} />;
  if (saved) return <Result played={saved.played} onAgain={start} />;
  return <Intro onStart={start} />;
}

/** Ліве око, потім праве — приблизно по чотири з половиною секунди, цілими тактами. */
function playPair(pair: Round) {
  const bars = (id: Round["a"]) =>
    Math.min(4, Math.max(1, Math.round(4.5 / barSeconds(presetById(id)!.groove.bpm))));
  playPreset(pair.a, {
    key: "left",
    bars: bars(pair.a),
    onEnd: () => playPreset(pair.b, { key: "right", bars: bars(pair.b) }),
  });
}

function usePair(pair: Round) {
  const key = useBeat((s) => s.key);
  const step = useBeat((s) => s.step);
  const playing = key === "left" || key === "right" ? key : null;
  const listen = (side: "left" | "right") => {
    if (playing === side) stopBeat();
    else playPreset(side === "left" ? pair.a : pair.b, { key: side });
  };
  return {
    playing,
    step,
    listen,
    left: presetById(pair.a)!.groove,
    right: presetById(pair.b)!.groove,
  } as const;
}

function Intro({ onStart }: { onStart: () => void }) {
  const t = useT();
  const pair = usePair(INTRO);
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
          {t("lab.noAccount")} {t("lab.synth")}
        </p>
        <BeatLink className="mt-6" />
      </div>
      <div className="order-1 lg:order-2">
        <OwlFace
          left={pair.left}
          right={pair.right}
          playing={pair.playing}
          step={pair.step}
          onListen={pair.listen}
        />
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
}: {
  round: Round;
  played: Played[];
  onAnswer: (a: Answer) => void;
  onUndo: () => void;
}) {
  const t = useT();
  const name = useGenreName();
  const pair = usePair(round);
  const last = played.at(-1);
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center px-4 pt-4 pb-10 sm:px-6">
      <div className="flex w-full items-center gap-3">
        <div className="flex flex-1 gap-1.5" aria-hidden>
          {Array.from({ length: ROUNDS }, (_, i) => (
            <span
              key={i}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                i < played.length ? "signal-grad" : i === played.length ? "bg-fg-2" : "bg-surface-3",
              )}
            />
          ))}
        </div>
        <span className="text-[13px] text-muted tabular-nums" aria-live="polite">
          {t("lab.round", { n: played.length + 1, total: ROUNDS })}
        </span>
      </div>
      <h1 className="serif-title mt-5 mb-3 text-center text-[32px] sm:text-[42px]">{t("lab.question")}</h1>
      <OwlFace
        left={pair.left}
        right={pair.right}
        playing={pair.playing}
        step={pair.step}
        onListen={pair.listen}
      />
      <div className="mt-5 grid w-full max-w-[600px] grid-cols-2 gap-2.5">
        <Button size="lg" variant="accent" onClick={() => onAnswer("a")}>
          {t("lab.left")}
        </Button>
        <Button size="lg" variant="accent" onClick={() => onAnswer("b")}>
          {t("lab.right")}
        </Button>
        <Button variant="outline" onClick={() => onAnswer("both")}>
          {t("lab.both")}
        </Button>
        <Button variant="outline" onClick={() => onAnswer("none")}>
          {t("lab.none")}
        </Button>
      </div>
      <div className="mt-5 flex min-h-9 flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-muted">
        {last ? (
          <>
            <span>{t("lab.was", { a: name(last.a), b: name(last.b) })}</span>
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex items-center gap-1.5 py-1.5 font-semibold text-fg-2 hover:text-fg"
            >
              <Undo2 className="size-4" /> {t("lab.undo")}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

const AXES = [
  ["tempo", "lab.axisTempo"],
  ["swing", "lab.axisSwing"],
  ["syncopation", "lab.axisSyncopation"],
  ["density", "lab.axisDensity"],
  ["drive", "lab.axisDrive"],
  ["space", "lab.axisSpace"],
] as const satisfies readonly (readonly [keyof Taste["axes"], string])[];

function Result({ played, friend, onAgain }: { played: Played[]; friend?: boolean; onAgain: () => void }) {
  const t = useT();
  const name = useGenreName();
  const trait = useTraitText();
  const taste = useMemo(() => tasteOf(played), [played]);
  const top = taste.genres.slice(0, 3);
  const best = presetById(top[0]!.id)!;
  const key = useBeat((s) => s.key);
  const step = useBeat((s) => s.step);
  const { tracks, loading } = useEarTracks(taste);
  const [drawing, setDrawing] = useState(false);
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
          onClick={() => (key === best.id ? stopBeat() : playPreset(best.id))}
          aria-label={`${t(key === best.id ? "lab.stop" : "lab.play")}: ${name(best.id)}`}
          className="group relative mx-auto w-full max-w-[300px] rounded-full md:max-w-none"
        >
          <svg viewBox="0 0 240 240" className="block w-full" aria-hidden>
            <BeatEye groove={best.groove} step={key === best.id ? step : -1} open />
          </svg>
          <span className="absolute bottom-[4%] left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-fg px-5 py-2.5 text-sm font-bold text-bg shadow-xl transition-transform group-hover:scale-105">
            {key === best.id ? (
              <Pause className="size-4" fill="currentColor" />
            ) : (
              <Play className="size-4" fill="currentColor" />
            )}
            {t(key === best.id ? "lab.stop" : "lab.play")}
          </span>
        </button>
        <div>
          <p className="kicker text-[12px] text-accent">
            {t(friend ? "lab.resultFriend" : "lab.resultKicker")}
          </p>
          <h1 className="serif-title mt-2 text-[42px] leading-[1.02] sm:text-[68px]">{name(best.id)}</h1>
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
            <Button variant="outline" asChild>
              <Link href={`/lab/beat?b=${encodeGroove(best.groove)}&s=${best.id}`}>
                <SlidersHorizontal className="size-4" /> {t("lab.openBeat")}
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/atlas/${best.family}`}>{t("lab.openAtlas")}</Link>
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
              <li key={x} className="flex gap-3 text-[15.5px]">
                <span className="mt-2 size-2 shrink-0 rounded-full signal-grad" aria-hidden />
                {trait(x)}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-line bg-surface-1/70 p-6">
          <h2 className="serif-title text-2xl">{t("lab.axes")}</h2>
          <dl className="mt-4 space-y-3">
            {AXES.map(([k, label]) => (
              <div key={k} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 text-sm">
                <dt className="text-fg-2">{t(label)}</dt>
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
