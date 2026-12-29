"use client";
/** Живе з кожної зони: сьогоднішня гра, найближчий концерт і жанр дня. */
import { type Announcement, type Concert, endpoints } from "@musicdb/contracts/client";
import { useEndpoint, useMe } from "@musicdb/sdk/react";
import { Play } from "lucide-react";
import Image from "next/image";
import { type ReactNode, useEffect, useState } from "react";
import type { GenreOfDay } from "@/atlas/today";
import { cityOf } from "@/components/concerts/ticket";
import { useDailyToday } from "@/components/daily-teaser";
import { dayParts, formatLongDate } from "@/components/releases/dates";
import { Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { countryName, useConcertCountry } from "@/lib/concert-country";
import { useI18n } from "@/lib/i18n";
import type { SiteZone } from "@/lib/site-zones";
import { DEFAULT_ZONE, dayIn } from "@/lib/zone";
import { NEAREST } from "@/lib/zone-sizes";
import "./zones.css";

/** Жанр дня: на сайті його рахує сервер, у застосунку — він сам. */
export function useGenreOfDay(given?: GenreOfDay): GenreOfDay | undefined {
  const { locale } = useI18n();
  const [own, setOwn] = useState<GenreOfDay>();
  useEffect(() => {
    if (given) return;
    let live = true;
    void import("@/atlas/today").then((m) => live && setOwn(m.genreOfDay(dayIn(DEFAULT_ZONE), locale)));
    return () => {
      live = false;
    };
  }, [given, locale]);
  return given ?? own;
}

/** Найближчі концерти в країні людини, спершу — тих, за ким вона стежить. */
export function useNearestConcerts() {
  const country = useConcertCountry();
  const me = useMe().data;
  const place = country ? { country } : {};
  const mine = useEndpoint(endpoints.concerts.mine, { query: place }, { enabled: !!me });
  const all = useEndpoint(endpoints.concerts.list, { query: { limit: NEAREST, ...place } });
  return {
    country,
    mine: (mine.data?.items ?? []) as Concert[],
    all: (all.data?.items ?? []) as Concert[],
    loading: all.isLoading,
  };
}

function Door({
  zone,
  href,
  label,
  title,
  sub,
  children,
}: {
  zone: SiteZone;
  href: string;
  label: string;
  title: string;
  sub?: string;
  /** Картинка ліворуч, від краю до краю. */
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      data-zone={zone}
      className="zone-door group flex min-w-0 items-stretch overflow-hidden rounded-[22px]"
    >
      <span
        className="relative block w-[96px] shrink-0 overflow-hidden sm:w-[116px] lg:w-[88px] xl:w-[116px]"
        aria-hidden
      >
        {children}
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3.5">
        <span className="text-[13px] font-bold text-accent">{label}</span>
        <span className="serif-title mt-0.5 line-clamp-3 text-[20px] leading-[1.15] text-balance sm:text-[22px] lg:text-[19px] xl:text-[22px]">
          {title}
        </span>
        {sub ? <span className="mt-1 line-clamp-2 text-[13.5px] leading-snug text-muted">{sub}</span> : null}
      </span>
    </Link>
  );
}

function GameDoor() {
  const { t } = useI18n();
  const { done, streak } = useDailyToday();
  return (
    <Door
      zone="play"
      href="/daily"
      label={t("nav.daily")}
      title={done ? t("daily.doneToday") : t("explore.dailySub")}
      {...(streak > 1 ? { sub: `${t("daily.streak")}: ${streak}` } : {})}
    >
      <span className="zone-disc absolute top-1/2 -left-6 flex size-[128px] -translate-y-1/2 items-center justify-center rounded-full">
        <span className="flex size-11 items-center justify-center rounded-full bg-accent text-on-accent">
          <Play className="size-5 translate-x-px" fill="currentColor" strokeWidth={0} />
        </span>
      </span>
    </Door>
  );
}

function ConcertDoor({ c, abroad }: { c: Concert; abroad: boolean }) {
  const { t, locale } = useI18n();
  const artist = c.artists[0];
  const d = dayParts(c.day, locale);
  const place = [cityOf(c, locale), abroad && c.country ? countryName(c.country, locale) : null, c.venue];
  return (
    <Door
      zone="events"
      href="/afisha"
      label={t("zones.nextConcert")}
      title={c.festival || !artist ? c.title : artist.name}
      sub={place.filter(Boolean).join(", ")}
    >
      <Cover
        src={artist?.imageUrl}
        alt=""
        size={240}
        seed={artist?.id ?? c.id}
        rounded="none"
        className="absolute inset-0 size-full [&_img]:size-full [&_img]:object-cover"
      />
      <span className="zone-date absolute bottom-2 left-2 rounded-lg px-2 pt-1 pb-1.5 text-center leading-none">
        <span className="cond block text-[24px] font-semibold">{d.day}</span>
        <span className="block text-[11px] font-semibold">{d.month}</span>
      </span>
    </Door>
  );
}

function ReleaseDoor({ a }: { a: Announcement }) {
  const { t, locale } = useI18n();
  return (
    <Door
      zone="events"
      href="/afisha"
      label={t("releases.upcomingTitle")}
      title={a.title}
      sub={`${a.artistCredit}, ${formatLongDate(a.releaseDate, locale, a.datePrecision)}`}
    >
      <Cover
        src={a.coverUrl}
        alt=""
        size={240}
        seed={a.id}
        rounded="none"
        className="absolute inset-0 size-full [&_img]:size-full [&_img]:object-cover"
      />
    </Door>
  );
}

/** Рядок на головній: по одній речі з трьох інших зон. */
export function TodayRow({ genre: given, upcoming }: { genre?: GenreOfDay; upcoming: Announcement[] }) {
  const { t } = useI18n();
  const genre = useGenreOfDay(given);
  const { mine, all, country, loading } = useNearestConcerts();
  // На афішах бувають і вечірки без виконавця: сюди кращий той, кого можна послухати на сайті.
  const concert = mine[0] ?? all.find((c) => c.artists[0]?.imageUrl) ?? all[0];
  const next = upcoming[0];
  return (
    <div className="grid gap-3 lg:grid-cols-3 lg:gap-4">
      <GameDoor />
      {concert ? (
        <ConcertDoor c={concert} abroad={!country} />
      ) : loading ? (
        <div className="skeleton min-h-[112px] rounded-[22px]" />
      ) : next ? (
        <ReleaseDoor a={next} />
      ) : null}
      {genre ? (
        <Door
          zone="learn"
          href="/learn"
          label={t("zones.genreToday")}
          title={genre.name}
          sub={`${genre.origin}, ${genre.era}`}
        >
          <Image src={genre.photo.src} alt="" fill sizes="240px" className="object-cover" />
        </Door>
      ) : (
        <div className="skeleton min-h-[112px] rounded-[22px]" />
      )}
    </div>
  );
}
