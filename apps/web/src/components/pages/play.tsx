"use client";
/** Зона «Грати»: сьогоднішня гра, усі ігри плитками й батл тижня. */
import type { CSSProperties, ReactNode } from "react";
import { DailyTeaser } from "@/components/daily-teaser";
import { WeeklyBand } from "@/components/games/weekly";
import { ZoneChips } from "@/components/shell/zones";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import "./stages.css";
import "./daily.css";
import "./quiz.css";
import "../zones/zones.css";

const STEPS = "100100001000101010";

const dots = (n: number, on?: string) =>
  Array.from({ length: n }, (_, i) => <i key={i} data-on={on?.[i] === "1" ? "" : undefined} />);

const SIGN = {
  quiz: "?",
  battle: "VS",
  wheel: <span className="game-wheel" />,
  lab: <span className="game-eyes">{dots(2)}</span>,
  beat: <span className="game-steps">{dots(18, STEPS)}</span>,
} satisfies Record<string, ReactNode>;

function GameTile({
  id,
  hue,
  href,
  title,
  sub,
  className,
}: {
  id: keyof typeof SIGN;
  hue: number;
  href: string;
  title: string;
  sub: string;
  className?: string;
}) {
  return (
    <li className={className}>
      <Link href={href} style={{ "--quiz": hue } as CSSProperties} className="quiz-tile group">
        <span className="quiz-sign" data-id={id} aria-hidden>
          {SIGN[id]}
        </span>
        <span className="relative mt-auto block">
          <span className="arena-title block text-[min(23px,14.5cqw)] sm:text-[min(32px,14.5cqw)] wide:text-[min(40px,14.5cqw)]">
            {title}
          </span>
          <span className="mt-0.5 block min-h-5 text-[14.5px] font-medium">{sub}</span>
        </span>
      </Link>
    </li>
  );
}

export function PlayView() {
  const t = useT();
  const third = "lg:col-span-2";
  const half = "lg:col-span-3";
  return (
    <div className="pb-10">
      <h1 className="arena-title px-4 pt-3 text-[54px] sm:px-6 sm:text-[84px] low:text-[48px]">
        {t("zones.play")}
      </h1>
      <ZoneChips zone="play" className="pt-1 pb-1" />
      <div className="mt-3 space-y-3 px-4 sm:space-y-4 sm:px-6">
        <DailyTeaser />
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-6">
          <GameTile
            id="quiz"
            hue={195}
            href="/quiz"
            title={t("nav.quiz")}
            sub={t("explore.quizSub")}
            className={cn("col-span-2", third)}
          />
          <GameTile
            id="battle"
            hue={18}
            href="/battle"
            title={t("nav.battle")}
            sub={t("zones.battleSub")}
            className={third}
          />
          <GameTile
            id="wheel"
            hue={75}
            href="/wheel"
            title={t("nav.wheel")}
            sub={t("zones.wheelSub")}
            className={third}
          />
          <GameTile
            id="lab"
            hue={295}
            href="/lab"
            title={t("nav.lab")}
            sub={t("zones.labSub")}
            className={half}
          />
          <GameTile
            id="beat"
            hue={145}
            href="/lab/beat"
            title={t("lab.beatTitle")}
            sub={t("zones.beatSub")}
            className={half}
          />
        </ul>
        <WeeklyBand />
      </div>
    </div>
  );
}
