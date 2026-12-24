"use client";
/** Кінець гри: рахунок, поділитися, ще раз і всі пісні, які щойно звучали. */
import { Check, Play, RotateCcw, Share2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { Level } from "@/atlas/data";
import { Owl } from "@/components/atlas/owl";
import { playGameSong } from "@/components/games/play-song";
import { Confetti } from "@/components/ui/confetti";
import { Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import type { QuizId, QuizSong } from "@/lib/quiz";
import { saveBest } from "@/lib/quiz-best";
import { shareTextOut } from "@/lib/share-text";

/** Після десятого питання телефон прокручено вниз — рахунок має бути перед очима. */
const toTop = (el: HTMLElement | null) => el?.scrollIntoView({ block: "start" });

export function QuizResult({
  id,
  score,
  total,
  marks,
  songs,
  onAgain,
}: {
  id: QuizId;
  score: number;
  /** null — гра без межі, лічимо серію. */
  total: number | null;
  marks?: boolean[];
  songs: { song: QuizSong; right: boolean; cover: string | null }[];
  onAgain: () => void;
}) {
  const t = useT();
  const [record, setRecord] = useState(false);
  useEffect(() => setRecord(saveBest(id, score)), [id, score]);
  const good = total ? score / total : Math.min(1, score / 12);
  const level: Level = good < 0.4 ? 0 : good < 0.7 ? 1 : good < 0.9 ? 2 : 3;
  const title = t(`quiz.${id}` as "quiz.who");
  const share = () => {
    const row = marks ? `${marks.map((m) => (m ? "🟩" : "🟥")).join("")}\n` : "";
    return shareTextOut(
      `🦉 N'Owl · ${title} · ${total ? `${score}/${total}` : t("quiz.streak", { n: score })}\n${row}${location.origin}/quiz/${id}`,
    ).then(
      (copied) => copied && toast(t("daily.copied")),
      () => toast.error(t("errors.generic")),
    );
  };
  return (
    <div ref={toTop} className="flex w-full scroll-mt-36 flex-col items-center">
      {good >= 0.8 ? <Confetti count={60} top="220px" /> : null}
      <Owl level={level} size={132} className="mt-4" />
      <h1 className="mt-2 text-[17px] font-semibold text-white/85">{title}</h1>
      <p className="font-[family-name:var(--font-cond)] text-[92px] leading-[1.05] font-bold tabular-nums">
        {score}
        {total ? <span className="text-white/45">/{total}</span> : null}
      </p>
      {total ? null : <p className="text-[16px] text-white/80">{t("quiz.inRow")}</p>}
      {record ? <p className="mt-1 text-[16px] font-bold text-[var(--near)]">{t("quiz.record")}</p> : null}
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          onClick={onAgain}
          className="inline-flex h-13 items-center gap-2 rounded-full bg-white px-7 text-[16px] font-bold text-black transition-transform active:scale-[0.97]"
        >
          <RotateCcw className="size-5" /> {t("quiz.again")}
        </button>
        <button
          type="button"
          onClick={share}
          className="inline-flex h-13 items-center gap-2 rounded-full bg-white/14 px-6 text-[16px] font-semibold transition-[background-color,transform] hover:bg-white/22 active:scale-[0.97]"
        >
          <Share2 className="size-5" /> {t("daily.share")}
        </button>
      </div>
      {songs.length ? (
        <ol className="mt-8 w-full">
          {songs.map(({ song, right, cover }) => (
            <li key={song.id}>
              <button
                type="button"
                onClick={() =>
                  playGameSong(song.id).then(
                    (ok) => ok || toast(t("quiz.noTrack")),
                    () => toast.error(t("errors.generic")),
                  )
                }
                className="group flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-white/10"
              >
                <span className="relative">
                  <Cover src={cover} alt="" size={48} seed={String(song.id)} className="w-12" />
                  <Play
                    className="absolute inset-0 m-auto size-5 opacity-0 group-hover:opacity-100"
                    fill="currentColor"
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15.5px] font-semibold">{song.title}</span>
                  <span className="block truncate text-[14px] text-white/70">{song.artist}</span>
                </span>
                {right ? (
                  <Check className="size-5 text-[var(--hit)]" strokeWidth={3} aria-label={t("quiz.right")} />
                ) : (
                  <X className="size-5 text-[var(--miss)]" strokeWidth={3} aria-label={t("quiz.wrong")} />
                )}
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      <Link
        href="/quiz"
        className={cn("mt-7 text-[16px] font-semibold underline underline-offset-4", !songs.length && "mt-9")}
      >
        {t("quiz.all")}
      </Link>
    </div>
  );
}
