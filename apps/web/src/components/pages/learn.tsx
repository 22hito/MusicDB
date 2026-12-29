"use client";
/** Зона «Дізнатися»: жанр дня, машина часу й атлас. */
import { ArrowRight } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import type { CSSProperties } from "react";
import type { GenreOfDay } from "@/atlas/today";
import { SongButton } from "@/components/atlas/song-button";
import { ZoneChips } from "@/components/shell/zones";
import Link from "@/components/ui/link";
import { PhotoTile } from "@/components/ui/photo-tile";
import { WhenNear } from "@/components/ui/when-near";
import { useGenreOfDay } from "@/components/zones/today";
import { useT } from "@/lib/i18n";
import { zoneItems } from "@/lib/nav";
import "@/atlas/atlas.css";

/** Тягне за собою весь атлас, тож вантажиться, коли до нього догортали. */
const AtlasTeaser = dynamic(() => import("@/components/atlas/teaser").then((m) => m.AtlasTeaser), {
  ssr: false,
});

const DECADES = [1960, 1970, 1980, 1990, 2000, 2010, 2020];

function GenreToday({ genre }: { genre: GenreOfDay }) {
  const t = useT();
  return (
    <section
      style={{ "--h": genre.hue } as CSSProperties}
      className="atlas-hue atlas-grain relative isolate flex min-h-[440px] flex-col justify-end overflow-hidden rounded-[26px] bg-surface-2 p-5 text-white sm:min-h-[500px] sm:p-9 low:min-h-[300px]"
    >
      <Image
        src={genre.photo.src}
        alt={genre.photo.alt}
        fill
        priority
        sizes="100vw"
        className="-z-20 object-cover"
      />
      <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/92 via-black/60 via-60% to-black/15" />
      <div className="relative z-10 max-w-3xl">
        <p className="text-[15px] font-bold">{t("zones.genreToday")}</p>
        <h2 className="serif-title mt-1 text-[clamp(38px,11vw,54px)] leading-[1.02] text-balance break-words sm:text-[clamp(60px,6vw,96px)]">
          {genre.name}
        </h2>
        <p className="mt-2 text-[14.5px] font-semibold text-white/80">
          {genre.origin}, {genre.era}
        </p>
        <p className="mt-3 max-w-xl text-[17px] leading-snug text-pretty sm:text-[19px]">{genre.text}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
          {genre.song ? (
            <div className="flex min-w-0 items-center gap-3.5">
              <SongButton
                song={genre.song}
                context={genre.name}
                className="size-14 border-transparent bg-white text-black hover:bg-white/85"
              />
              <span className="min-w-0">
                <span className="block truncate text-[16px] font-bold">{genre.song.title}</span>
                <span className="block truncate text-[14px] text-white/75">{genre.song.artist}</span>
              </span>
            </div>
          ) : null}
          <Link
            href={genre.href}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-white/15 px-6 text-[15px] font-bold backdrop-blur transition-colors hover:bg-white hover:text-black"
          >
            {t("zones.inAtlas")} <ArrowRight className="size-4.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function LearnView({ genre: given }: { genre?: GenreOfDay }) {
  const t = useT();
  const genre = useGenreOfDay(given);
  const more = zoneItems(t, "learn");
  const SUB = {
    "/taste": t("explore.tasteSub"),
    "/stats": t("explore.statsSub"),
    "/community": t("explore.communitySub"),
  };
  return (
    <div className="pb-10">
      <h1 className="serif-title px-4 pt-4 pb-4 text-[40px] leading-[1.05] sm:px-6 sm:text-[64px]">
        {t("zones.learn")}
      </h1>
      <ZoneChips zone="learn" className="pb-5" />
      <div className="space-y-4 px-4 sm:px-6">
        {genre ? (
          <GenreToday genre={genre} />
        ) : (
          <div className="skeleton min-h-[440px] rounded-[26px] sm:min-h-[500px]" />
        )}
        <div className="grid gap-4 lg:grid-cols-12">
          <PhotoTile
            title={t("nav.timeMachine")}
            href="/time-machine"
            photo="hero-2"
            className="min-h-[280px] lg:col-span-7"
          >
            <div className="relative z-10 mt-auto flex flex-wrap gap-2 pt-10">
              {DECADES.map((d) => (
                <Link
                  key={d}
                  href={`/time-machine?decade=${d}`}
                  className="cond inline-flex h-11 items-center rounded-full bg-white/15 px-4 text-[17px] font-medium backdrop-blur transition-colors duration-150 hover:bg-white hover:text-black"
                >
                  {t("timeMachine.decade", { decade: String(d) })}
                </Link>
              ))}
            </div>
          </PhotoTile>
          <ul className="flex flex-col rounded-3xl bg-surface-1 px-5 py-2 sm:px-6 lg:col-span-5">
            {(Object.keys(SUB) as (keyof typeof SUB)[]).map((href) => {
              const item = more.find((x) => x.href === href)!;
              return (
                <li key={href} className="flex flex-1 border-line/60 not-last:border-b">
                  <Link href={href} className="group flex flex-1 items-center gap-4 py-4">
                    <item.icon className="size-6 shrink-0 text-accent" strokeWidth={1.8} aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-[17px] font-semibold group-hover:underline">
                        {item.label}
                      </span>
                      <span className="block text-[14px] text-muted">{SUB[href]}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        <WhenNear className="min-h-[300px]">
          <AtlasTeaser />
        </WhenNear>
      </div>
    </div>
  );
}
