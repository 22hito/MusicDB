"use client";
/** «Вгадай пісню»: правила «Пісні дня», але скільки завгодно пісень і з вибором жанру чи десятиліття. */
import { DAILY_SECONDS, type DailySong, dailyMark } from "@musicdb/groove";
import { ArrowRight, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useClip } from "@/components/games/clip";
import { GuessForm, Tries } from "@/components/games/guess";
import { playGameSong } from "@/components/games/play-song";
import { Record } from "@/components/games/record";
import { useClips } from "@/components/games/use-clips";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { Try } from "@/lib/daily";
import { focusOnMount } from "@/lib/focus";
import { useT } from "@/lib/i18n";
import { SONG_FILTERS, type SongFilter, shuffle, songPool } from "@/lib/quiz";
import { saveBest } from "@/lib/quiz-best";
import { themeName } from "@/lib/themes";
import { QuizStage } from "./quiz-play";

export function QuizSongGame() {
  const t = useT();
  const [filter, setFilter] = useState<SongFilter>("all");
  const [queue, setQueue] = useState<DailySong[]>([]);
  const [at, setAt] = useState(0);
  const [tries, setTries] = useState<Try[]>([]);
  const [streak, setStreak] = useState(0);
  useEffect(() => {
    setQueue(shuffle(songPool(filter).songs));
    setAt(0);
    setTries([]);
  }, [filter]);

  const page = Math.floor(at / 6);
  const { clips, ready, failed, refetch } = useClips(queue.slice(page * 6, page * 6 + 12).map((s) => s.id));
  const song = queue[at];
  const media = song ? clips.get(song.id) : undefined;
  // Уривок прибрали — тихо беремо наступну пісню.
  useEffect(() => {
    if (ready && song && !media) setAt((n) => (n + 1) % queue.length);
  }, [ready, song, media, queue.length]);

  const won = tries.at(-1)?.mark === "hit";
  const done = won || tries.length >= DAILY_SECONDS.length;
  const seconds = done ? 30 : DAILY_SECONDS[tries.length]!;
  const clip = useClip(media?.url, seconds, () => void refetch());
  const choices = useMemo(() => songPool(filter).choices, [filter]);

  const add = (x: Try) => {
    clip.stop();
    const next = [...tries, x];
    setTries(next);
    if (x.mark === "hit") {
      setStreak(streak + 1);
      saveBest("song", streak + 1);
    } else if (next.length >= DAILY_SECONDS.length) setStreak(0);
  };
  const next = () => {
    clip.stop();
    setTries([]);
    setAt((n) => (n + 1) % queue.length);
  };

  return (
    <QuizStage
      id="song"
      bar={
        streak ? (
          <p className="text-[16px] font-semibold">
            {t("quiz.inRow")}{" "}
            <span className="ml-1 font-[family-name:var(--font-cond)] text-[26px] tabular-nums">
              {streak}
            </span>
          </p>
        ) : null
      }
    >
      <h1 className="arena-title mt-1 text-center text-[42px] sm:text-[60px]">{t("quiz.song")}</h1>
      <div className="no-scrollbar -mx-4 mt-3 w-screen max-w-[calc(100%+32px)] overflow-x-auto px-4 sm:overflow-visible">
        <div className="flex w-max gap-1.5 sm:w-auto sm:flex-wrap sm:justify-center">
          {SONG_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={f === filter}
              onClick={() => setFilter(f)}
              className={cn(
                "h-10 rounded-full px-4 text-[15px] font-semibold whitespace-nowrap transition-colors",
                f === filter ? "bg-white text-black" : "bg-white/12 hover:bg-white/22",
              )}
            >
              {themeName(t, f)}
            </button>
          ))}
        </div>
      </div>

      <Record
        clip={clip}
        open={done ? DAILY_SECONDS.length : tries.length + 1}
        tries={tries.map((x) => x.mark)}
        coverUrl={done ? media?.coverUrl : undefined}
        loading={!media}
        label={clip.playing ? t("daily.stop") : t("daily.play", { n: seconds })}
      />
      {failed ? (
        <div className="mt-6 text-center">
          <p className="mb-3 text-white/75">{t("daily.error")}</p>
          <Button onClick={() => refetch()}>{t("common.retry")}</Button>
        </div>
      ) : null}

      {song && done ? (
        <div className="mt-6 flex w-full flex-col items-center text-center" aria-live="polite">
          <p className="text-[15.5px] font-semibold text-white/80">
            {won ? t("daily.won", { n: tries.length }) : t("daily.lost")}
          </p>
          <h2 className="mt-1 text-[27px] leading-tight font-bold text-balance">{song.title}</h2>
          <p className="text-[17px] text-white/75">{song.artist}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              ref={focusOnMount}
              onClick={next}
              className="inline-flex h-13 scroll-mb-44 items-center gap-2 rounded-full bg-white px-8 text-[16px] font-bold text-black transition-transform active:scale-[0.97]"
            >
              {t("quiz.next")} <ArrowRight className="size-5" />
            </button>
            <button
              type="button"
              onClick={() =>
                playGameSong(song.id).then(
                  (ok) => ok || toast(t("quiz.noTrack")),
                  () => toast.error(t("errors.generic")),
                )
              }
              className="inline-flex h-13 items-center gap-2 rounded-full bg-white/14 px-6 text-[16px] font-semibold transition-[background-color,transform] hover:bg-white/22 active:scale-[0.97]"
            >
              <Play className="size-4.5" fill="currentColor" strokeWidth={0} /> {t("daily.whole")}
            </button>
          </div>
        </div>
      ) : song ? (
        <>
          <GuessForm
            key={`${song.id}-${tries.length}`}
            songs={choices}
            busy={!media}
            step={tries.length}
            onSkip={() => add({ mark: "skip" })}
            onGuess={(said) => add({ mark: dailyMark(said, song), songId: said.id })}
          />
          <Tries tries={tries} songs={choices} />
        </>
      ) : null}
    </QuizStage>
  );
}
