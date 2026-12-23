"use client";
/** «Що старше?»: дві пісні, один дотик, серія до першої помилки. */
import { ArrowRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useClips } from "@/components/games/use-clips";
import { cn } from "@/lib/cn";
import { focusOnMount } from "@/lib/focus";
import { useT } from "@/lib/i18n";
import { olderPairs, type Pair } from "@/lib/quiz";
import { themeName } from "@/lib/themes";
import { QuizStage } from "./quiz-play";
import { QuizResult } from "./quiz-result";

/** Пар на один запит обкладинок. */
const BATCH = 6;

export function QuizOlder() {
  const t = useT();
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [at, setAt] = useState(0);
  const [said, setSaid] = useState<0 | 1 | null>(null);
  const [over, setOver] = useState(false);
  useEffect(() => setPairs(olderPairs(120)), []);

  // Поточна шістка й наступна: обкладинки вже готові, коли до них дійде черга.
  const batch = Math.floor(at / BATCH);
  const ids = (n: number) => pairs.slice(n * BATCH, (n + 1) * BATCH).flatMap((p) => p.songs.map((s) => s.id));
  const now = useClips(ids(batch)).clips;
  const soon = useClips(ids(batch + 1)).clips;
  const cover = (id: number) => (now.get(id) ?? soon.get(id))?.coverUrl ?? null;

  const pair = pairs[at];
  const right = said !== null && said === pair?.older;
  useEffect(() => {
    if (!right) return;
    const id = setTimeout(() => {
      setSaid(null);
      setAt((n) => n + 1);
    }, 1300);
    return () => clearTimeout(id);
  }, [right]);

  const passed = useMemo(() => pairs.slice(Math.max(0, at - 4), at + 1), [pairs, at]);
  if (over || (pairs.length > 0 && !pair))
    return (
      <QuizStage id="older">
        <QuizResult
          id="older"
          score={at}
          total={null}
          songs={passed.flatMap((p) =>
            p.songs.map((song) => ({ song, right: p !== pair, cover: cover(song.id) })),
          )}
          onAgain={() => {
            setPairs(olderPairs(120));
            setAt(0);
            setSaid(null);
            setOver(false);
          }}
        />
      </QuizStage>
    );

  return (
    <QuizStage
      id="older"
      bar={
        <p className="text-[16px] font-semibold">
          {t("quiz.inRow")}{" "}
          <span className="ml-1 font-[family-name:var(--font-cond)] text-[26px] tabular-nums">
            {at + (right ? 1 : 0)}
          </span>
        </p>
      }
    >
      <h1 className="arena-title mt-3 text-center text-[38px] sm:text-[52px]">{t("quiz.older")}</h1>
      <div className="mt-5 grid w-full grid-cols-2 gap-3 sm:gap-4">
        {pair?.songs.map((song, i) => {
          const src = cover(song.id);
          const state =
            said === null ? undefined : i === pair.older ? "right" : i === said ? "wrong" : "rest";
          return (
            <button
              key={song.id}
              type="button"
              disabled={said !== null}
              onClick={() => setSaid(i as 0 | 1)}
              className="group flex min-w-0 flex-col text-left"
            >
              <span
                className={cn(
                  "relative block aspect-square w-full overflow-hidden rounded-2xl bg-white/10 outline-4 -outline-offset-1 outline-transparent transition-[outline-color,scale] duration-150 group-active:scale-[0.98]",
                  state === "right" && "outline-[var(--hit)]",
                  state === "wrong" && "outline-[var(--miss)]",
                )}
              >
                {src ? <img src={src} alt="" className="size-full object-cover" /> : null}
                {state ? (
                  <span className="absolute inset-x-0 bottom-0 bg-black/75 py-2 text-center font-[family-name:var(--font-cond)] text-[27px] font-bold">
                    {themeName(t, String(song.decade))}
                  </span>
                ) : null}
              </span>
              <span className="mt-2.5 line-clamp-2 text-[17px] leading-tight font-bold">{song.title}</span>
              <span className="mt-0.5 truncate text-[15px] text-white/75">{song.artist}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-6 min-h-13">
        {said !== null && !right ? (
          <button
            type="button"
            ref={focusOnMount}
            onClick={() => setOver(true)}
            className="inline-flex h-13 scroll-mb-44 items-center gap-2 rounded-full bg-white px-8 text-[16px] font-bold text-black transition-transform active:scale-[0.97]"
          >
            {t("quiz.finish")} <ArrowRight className="size-5" />
          </button>
        ) : null}
      </div>
    </QuizStage>
  );
}
