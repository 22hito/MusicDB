"use client";
/** «Пісня дня» смугою: чи зіграно сьогодні й серія — видно без переходу. */
import { DAILY_SECONDS, dailyNumber } from "@musicdb/groove/clock";
import { Play } from "lucide-react";
import { useEffect } from "react";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { dailyStats, hydrateDaily, isDone, useDaily } from "@/lib/daily";
import { useT } from "@/lib/i18n";
import "./pages/stages.css";
import "./pages/daily.css";

const kyivDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(new Date());

/** Сьогоднішня гра: спроби, чи закінчено й скільки днів поспіль. */
export function useDailyToday() {
  useEffect(hydrateDaily, []);
  const { ready, all: games } = useDaily();
  const number = dailyNumber(kyivDay());
  const game = ready ? games.find((g) => g.number === number) : undefined;
  return { game, done: isDone(game), streak: dailyStats(games, number).streak };
}

export function DailyTeaser() {
  const t = useT();
  const { game, done, streak } = useDailyToday();
  return (
    <Link
      href="/daily"
      className="daily daily-band group relative isolate flex items-center gap-4 overflow-hidden rounded-[22px] px-4 py-4 text-white sm:gap-6 sm:px-7 sm:py-5"
    >
      <span className="daily-disc relative flex size-[76px] shrink-0 items-center justify-center rounded-full sm:size-[96px]">
        <span className="daily-play flex size-9 items-center justify-center rounded-full sm:size-11">
          <Play className="size-4 translate-x-px sm:size-5" fill="currentColor" strokeWidth={0} />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="arena-title block text-[27px] sm:text-[38px]">{t("nav.daily")}</span>
        <span className="block text-[14.5px] text-white/75 sm:text-[16px]">
          {done ? t("daily.doneToday") : t("daily.teaser")}
        </span>
        <span className="mt-2.5 flex gap-1.5" aria-hidden>
          {DAILY_SECONDS.map((s, i) => (
            <span
              key={s}
              className={cn(
                "daily-mark h-2 w-6 rounded-full",
                `daily-mark-${game?.tries[i]?.mark ?? "none"}`,
              )}
            />
          ))}
        </span>
      </span>
      {streak > 1 ? (
        <span className="hidden text-right sm:block">
          <span className="block font-[family-name:var(--font-cond)] text-[38px] leading-none font-semibold">
            {streak}
          </span>
          <span className="text-[14px] text-white/70">{t("daily.streak")}</span>
        </span>
      ) : null}
      {done ? null : (
        <span className="hidden h-12 items-center rounded-full bg-white px-7 text-[16px] font-bold text-black sm:inline-flex">
          {t("daily.playNow")}
        </span>
      )}
    </Link>
  );
}
