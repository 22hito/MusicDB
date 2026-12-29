"use client";
import type { ConcertTour } from "@musicdb/contracts/client";
import type { CSSProperties } from "react";
import { localDate } from "@/components/releases/dates";
import { Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { useI18n } from "@/lib/i18n";
import { cityOf } from "./ticket";
import "./concerts.css";

/** Ширина найдовшого слова в кеглях: великі літери цього шрифту помітно ширші за малі. */
const longestWord = (name: string) =>
  Math.max(
    1,
    ...name.split(/[\s-]+/).map((w) => [...w].reduce((n, ch) => n + (/\p{Lu}/u.test(ch) ? 0.8 : 0.58), 0)),
  );

/** Афіша туру: фото артиста, ім'я, скільки міст і коли. Веде на сторінку артиста, де всі його дати. */
export function TourPoster({ tour, eager = false }: { tour: ConcertTour; eager?: boolean }) {
  const { t, locale } = useI18n();
  const short = (iso: string) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" })
      .format(localDate(iso))
      .replace(".", "");
  const when = tour.first === tour.last ? short(tour.first) : `${short(tour.first)} – ${short(tour.last)}`;
  const names = tour.cities.map((c) => cityOf(c, locale));
  const where =
    tour.cityCount > names.length
      ? `${names.slice(0, 2).join(", ")} ${t("concerts.moreCities", { count: tour.cityCount - 2 })}`
      : names.join(", ");
  return (
    <Link
      href={`/artist/${tour.artist.slug}`}
      className="tour-poster group relative isolate flex aspect-[3/4] flex-col justify-end overflow-hidden rounded-xl bg-surface-2 text-white"
    >
      <Cover
        src={tour.artist.imageUrl}
        alt=""
        size={500}
        seed={tour.artist.id}
        rounded="none"
        {...(eager ? { priority: true } : {})}
        className="absolute inset-0 -z-20 size-full [&_img]:size-full [&_img]:object-cover"
      />
      <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/45 via-40% to-transparent to-75%" />
      <span className="p-3 sm:p-4">
        <span
          className="serif-title tour-name line-clamp-3 leading-[1.1] text-balance break-words"
          style={{ "--word": longestWord(tour.artist.name) } as CSSProperties}
        >
          {tour.artist.name}
        </span>
        {/* Афіша темна в кожній темі, тож акцент світлої теми тут не прочитати. */}
        <span className="mt-2 block text-[13px] font-semibold text-[#8fdcff]">{when}</span>
        <span className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-white/80">{where}</span>
      </span>
    </Link>
  );
}
