"use client";
/** Головна: полиця «За твоїм слухом» — або запрошення пройти тест, якщо сайт ще нічого не знає про людину. */
import { presetById } from "@musicdb/groove";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Shelf, TrackCard } from "@/components/music/cards";
import { useEar } from "@/lab/ear";
import { useGenreName } from "@/lab/hooks";
import { useEarTracks } from "@/lab/tracks";
import { useT } from "@/lib/i18n";
import { BeatEye } from "./owl-eyes";

export function EarShelf() {
  const t = useT();
  const name = useGenreName();
  const ear = useEar();
  const { tracks } = useEarTracks(ear?.taste);
  if (ear === undefined) return <div className="h-[168px]" />;
  if (!ear || !tracks.length) {
    if (ear) return null;
    return (
      <Link
        href="/lab"
        className="group grain relative flex items-center gap-5 overflow-hidden rounded-[26px] border border-accent/25 bg-[linear-gradient(110deg,var(--n-accent-soft),transparent_70%)] p-5 transition-colors hover:border-accent/60 sm:gap-8 sm:p-7"
      >
        <svg viewBox="0 0 460 240" className="w-[104px] shrink-0 sm:w-[240px]" aria-hidden>
          <BeatEye cx={118} groove={presetById("house")!.groove} step={-1} open />
          <BeatEye cx={342} groove={presetById("roots-reggae")!.groove} step={-1} open />
        </svg>
        <span className="min-w-0 flex-1">
          <span className="kicker block text-[11px] text-accent">{t("lab.kicker")}</span>
          <span className="serif-title mt-1 block text-[22px] leading-tight text-balance sm:text-[34px]">
            {t("lab.teaserTitle")}
          </span>
          <span className="mt-2 hidden max-w-xl text-muted sm:block">{t("lab.teaserText")}</span>
          <span className="mt-3 inline-flex items-center gap-2 font-bold text-accent">
            {t("lab.cta")}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
        </span>
      </Link>
    );
  }
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <p className="kicker text-[11px] text-accent">{t("lab.homeKicker")}</p>
        <Link href="/lab" className="py-1.5 text-sm font-semibold text-muted hover:text-fg">
          {t("lab.homeAgain")}
        </Link>
      </div>
      <Shelf title={t("lab.homeTitle", { genre: name(ear.taste.genres[0]!.id) })}>
        {tracks.map((x) => (
          <div key={x.id} className="snap-start">
            <TrackCard track={x} />
          </div>
        ))}
      </Shelf>
    </div>
  );
}
