"use client";
/** Гра на десять питань: звук, обкладинка або текст — і чотири варіанти. */
import { ArrowRight, Pause, Play, X } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAtlas } from "@/atlas/hooks";
import { useClip } from "@/components/games/clip";
import { useClips } from "@/components/games/use-clips";
import { Button } from "@/components/ui/button";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { focusOnMount } from "@/lib/focus";
import { useT } from "@/lib/i18n";
import { makeQuiz, QUIZ_LENGTH, type Question, type QuizId } from "@/lib/quiz";
import { themeName } from "@/lib/themes";
import { quizStyle } from "./quiz";
import { QuizOlder } from "./quiz-older";
import { QuizResult } from "./quiz-result";
import { QuizSongGame } from "./quiz-song";
import "./stages.css";
import "./daily.css";
import "./quiz.css";

export function QuizView({ id }: { id: QuizId }) {
  if (id === "song") return <QuizSongGame />;
  if (id === "older") return <QuizOlder />;
  return <Rounds key={id} id={id} />;
}

export function QuizStage({ id, bar, children }: { id: QuizId; bar?: ReactNode; children: ReactNode }) {
  const t = useT();
  return (
    <div
      style={quizStyle(id)}
      className="quiz-stage relative isolate -mt-topbar -mb-dock min-h-dvh overflow-hidden pt-[calc(var(--topbar)+16px)] pb-[calc(var(--dock)+16px)] text-white"
    >
      <div className="mx-auto flex w-full max-w-[620px] flex-col items-center px-4">
        <div className="flex w-full items-center gap-3">
          <div className="min-w-0 flex-1">{bar}</div>
          <Link
            href="/quiz"
            aria-label={t("quiz.all")}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/12 transition-colors hover:bg-white/22"
          >
            <X className="size-5" />
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}

function Rounds({ id }: { id: Exclude<QuizId, "song" | "older"> }) {
  const t = useT();
  const atlas = useAtlas();
  // Питання випадкові, тож складаємо їх лише в браузері: на сервері вийшов би інший набір.
  const [all, setAll] = useState<Question[]>([]);
  const deal = useCallback(() => setAll(makeQuiz(id, atlas)), [id, atlas]);
  useEffect(deal, [deal]);
  const ids = useMemo(() => all.flatMap((q) => (q.song ? [q.song.id] : [])), [all]);
  const { clips, ready, failed, refetch } = useClips(ids);
  const questions = useMemo(
    () => all.filter((q) => !q.song || !ready || clips.has(q.song.id)).slice(0, QUIZ_LENGTH),
    [all, clips, ready],
  );
  const loaded = questions.length > 0 && (id === "atlas" || ready);

  const [started, setStarted] = useState(id === "atlas" || id === "cover");
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const q = questions[at];
  const said = answers[at];
  const sound = id !== "atlas" && id !== "cover";
  const media = q?.song ? clips.get(q.song.id) : undefined;
  const clip = useClip(sound ? media?.url : undefined, 30, () => void refetch());

  // Нове питання — новий уривок одразу; перший вмикає сама людина, бо без дотику браузер звук не пустить.
  const { play, stop } = clip;
  const url = media?.url;
  const played = useRef(-1);
  useEffect(() => {
    if (!sound || !started || !url || played.current === at) return;
    played.current = at;
    play();
  }, [sound, started, url, at, play]);

  const answer = (option: string) => {
    if (!q || said) return;
    setAnswers((a) => [...a, option]);
  };
  const next = () => {
    stop();
    setAt((n) => n + 1);
  };
  const again = () => {
    setAll([]);
    setAnswers([]);
    setAt(0);
    played.current = -1;
    deal();
  };

  // Клавіші 1–4 — варіант, Enter — далі.
  const keys = useRef({ answer, next, q, said, started });
  keys.current = { answer, next, q, said, started };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current;
      if (!k.q || !k.started || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement).closest("input, textarea, [role=dialog]")) return;
      const option = k.q.options[Number(e.key) - 1];
      if (option) k.answer(option.id);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const marks = questions.map((x, i) => (answers[i] ? answers[i] === x.right : null));
  const bar = (
    <ol
      className="flex gap-1"
      aria-label={t("quiz.progress", { x: Math.min(at + 1, QUIZ_LENGTH), n: QUIZ_LENGTH })}
    >
      {Array.from({ length: QUIZ_LENGTH }, (_, i) => (
        <li
          key={i}
          className={cn(
            "daily-mark h-2 flex-1 rounded-full",
            marks[i] === true && "daily-mark-hit",
            marks[i] === false && "daily-mark-miss",
            i === at && !said && "bg-white",
          )}
        />
      ))}
    </ol>
  );

  if (loaded && at >= questions.length)
    return (
      <QuizStage id={id} bar={bar}>
        <QuizResult
          id={id}
          score={marks.filter(Boolean).length}
          total={questions.length}
          marks={marks.map(Boolean)}
          songs={questions.flatMap((x, i) =>
            x.song
              ? [{ song: x.song, right: !!marks[i], cover: clips.get(x.song.id)?.coverUrl ?? null }]
              : [],
          )}
          onAgain={again}
        />
      </QuizStage>
    );

  return (
    <QuizStage id={id} bar={bar}>
      <h1 className="arena-title mt-3 text-center text-[32px] text-balance sm:text-[44px]">
        {q?.ask
          ? t(`quiz.ask_${q.ask.key}` as "quiz.ask_took", { name: q.ask.name, what: q.ask.what ?? "" })
          : t(`quiz.${id}` as "quiz.who")}
      </h1>

      {id === "cover" ? (
        <div className="mt-5 aspect-square w-[min(56vw,clamp(170px,34dvh,400px))] overflow-hidden rounded-2xl bg-white/10">
          {media?.coverUrl ? (
            <img
              key={media.id}
              src={media.coverUrl}
              alt=""
              className="quiz-cover size-full scale-110 object-cover data-open:scale-100"
              data-open={said ? "" : undefined}
            />
          ) : null}
        </div>
      ) : null}

      {sound ? (
        <div className="relative mt-5 aspect-square w-[min(43vw,clamp(130px,27dvh,330px))]">
          <div className="daily-disc absolute inset-0 rounded-full" data-playing={clip.playing || undefined}>
            {said && media?.coverUrl ? (
              <img
                src={media.coverUrl}
                alt=""
                className="daily-cover absolute inset-0 size-full rounded-full object-cover"
              />
            ) : null}
          </div>
          <button
            type="button"
            disabled={!loaded}
            onClick={() => {
              if (started) return clip.toggle();
              played.current = at;
              setStarted(true);
              clip.play();
            }}
            aria-label={clip.playing ? t("daily.stop") : t("common.play")}
            className="daily-play absolute top-1/2 left-1/2 flex size-[84px] -translate-1/2 items-center justify-center rounded-full disabled:opacity-50"
          >
            {clip.playing ? (
              <Pause className="size-9" fill="currentColor" strokeWidth={0} />
            ) : (
              <Play className="size-9 translate-x-[3px]" fill="currentColor" strokeWidth={0} />
            )}
          </button>
        </div>
      ) : null}

      {failed ? (
        <div className="mt-6 text-center">
          <p className="mb-3 text-white/75">{t("daily.error")}</p>
          <Button onClick={() => refetch()}>{t("common.retry")}</Button>
        </div>
      ) : null}

      <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-2">
        {(loaded && q ? q.options : []).map((o) => (
          <button
            key={o.id}
            type="button"
            disabled={!!said || !started}
            onClick={() => answer(o.id)}
            data-state={said ? (o.id === q!.right ? "right" : o.id === said ? "wrong" : "rest") : undefined}
            className="quiz-option"
          >
            <span className="first-letter:uppercase">
              {id === "genre" || id === "decade" ? themeName(t, o.label) : o.label}
            </span>
            {said && o.note ? <span className="font-medium tabular-nums">{o.note}</span> : null}
          </button>
        ))}
        {loaded ? null : [0, 1, 2, 3].map((i) => <div key={i} className="quiz-option opacity-50" />)}
      </div>

      <div
        className="mt-5 flex min-h-[116px] w-full flex-col items-center gap-3 text-center"
        aria-live="polite"
      >
        {said && q ? (
          <>
            {q.song ? (
              <p className="text-[17px]">
                <b>{q.song.title}</b> <span className="text-white/75">{q.song.artist}</span>
              </p>
            ) : (
              <p className="text-[16px] text-pretty text-white/85">
                {q.fact}{" "}
                {q.href ? (
                  <Link href={q.href} className="font-semibold text-white underline underline-offset-4">
                    {t("quiz.more")}
                  </Link>
                ) : null}
              </p>
            )}
            <button
              type="button"
              ref={focusOnMount}
              onClick={next}
              className="inline-flex h-13 scroll-mb-44 items-center gap-2 rounded-full bg-white px-8 text-[16px] font-bold text-black outline-offset-4 transition-transform active:scale-[0.97]"
            >
              {at + 1 < questions.length ? t("quiz.next") : t("quiz.finish")}{" "}
              <ArrowRight className="size-5" />
            </button>
          </>
        ) : null}
      </div>
    </QuizStage>
  );
}
