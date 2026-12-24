"use client";
import { type CSSProperties, type ReactNode, useEffect } from "react";
import { Owl } from "@/components/atlas/owl";
/** Розділ квізів: плитка — це гра. Великий знак на плитці каже, про що вона, без пояснень. */
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { QUIZ_LENGTH, QUIZZES, type QuizId } from "@/lib/quiz";
import { hydrateBest, useBest } from "@/lib/quiz-best";
import "./stages.css";
import "./daily.css";
import "./quiz.css";

/** Колір гри: на плитці й на сцені той самий. */
export const QUIZ_HUE: Record<QuizId, number> = {
  song: 195,
  who: 18,
  ua: 255,
  cover: 330,
  decade: 75,
  genre: 145,
  older: 295,
  atlas: 100,
};
export const quizStyle = (id: QuizId) => ({ "--quiz": QUIZ_HUE[id] }) as CSSProperties;

/** Широкі плитки: сітка виходить рівною і на телефоні, і на комп'ютері. */
const WIDE = new Set<QuizId>(["song", "genre", "older", "atlas"]);

const SIGN: Record<QuizId, ReactNode> = {
  song: (
    <span className="daily-disc quiz-disc" aria-hidden>
      <span className="quiz-disc-label" />
    </span>
  ),
  who: "?",
  ua: "Ї",
  cover: (
    <span className="quiz-pixels" aria-hidden>
      {Array.from({ length: 16 }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  ),
  decade: "80",
  genre: "#",
  older: "70<90",
  atlas: <Owl level={3} size={150} />,
};

export function QuizHubView() {
  const t = useT();
  useEffect(hydrateBest, []);
  const best = useBest((s) => s.best);
  return (
    <div className="px-4 pt-4 pb-10 sm:px-6">
      <h1 className="arena-title text-[54px] sm:text-[92px] low:text-[48px]">{t("nav.quiz")}</h1>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {QUIZZES.map((id) => (
          <li key={id} className={cn(WIDE.has(id) && "col-span-2")}>
            <Link href={`/quiz/${id}`} style={quizStyle(id)} className="quiz-tile group">
              <span className="quiz-sign" data-id={id} aria-hidden>
                {SIGN[id]}
              </span>
              <span className="relative mt-auto block">
                <span className="arena-title block text-[min(23px,15cqw)] sm:text-[min(32px,15cqw)] wide:text-[min(40px,15cqw)]">
                  {t(`quiz.${id}` as "quiz.who")}
                </span>
                <span className="mt-0.5 block min-h-5 text-[14.5px] font-medium">
                  {best[id]
                    ? t("quiz.best", {
                        n: id === "older" || id === "song" ? best[id] : `${best[id]}/${QUIZ_LENGTH}`,
                      })
                    : t(`quiz.${id}Sub` as "quiz.whoSub")}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
