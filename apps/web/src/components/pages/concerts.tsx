"use client";
/**
 * Концерти: заголовок-речення з країною й містом, афіші турів і квитки за датою. Країна запам'ятовується; усе, що
 * обрано, є в адресі сторінки.
 */
import { type Concert, type ConcertTour, endpoints } from "@musicdb/contracts/client";
import { useEndpoint, useInfiniteEndpoint, useMe } from "@musicdb/sdk/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type CSSProperties, useMemo } from "react";
import { ConcertTicket, cityOf, nearestPerArtist } from "@/components/concerts/ticket";
import { SectionHeader } from "@/components/music/common";
import { localDate } from "@/components/releases/dates";
import { Button } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { Picker } from "@/components/ui/picker";
import { countryName, rememberCountry, useConcertCountry } from "@/lib/concert-country";
import { useI18n } from "@/lib/i18n";

const PAGE = 40;

export function ConcertsView() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const usual = useConcertCountry();
  const country = params.get("country") ?? usual;
  const city = params.get("city") ?? "";
  const me = useMe().data;

  const places = useEndpoint(endpoints.concerts.places);
  const tours = useEndpoint(endpoints.concerts.tours, {
    query: { limit: 24, ...(country ? { country } : {}) },
  });
  const list = useInfiniteEndpoint(endpoints.concerts.list, {
    query: { limit: PAGE, ...(country ? { country } : {}), ...(city ? { city } : {}) },
  });
  const mine = useEndpoint(
    endpoints.concerts.mine,
    { query: country ? { country } : {} },
    { enabled: !!me && !city },
  );
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items as Concert[]) ?? [], [list.data]);
  const months = useMemo(() => {
    const map = new Map<string, Concert[]>();
    for (const c of items) {
      const key = c.day.slice(0, 7);
      map.set(key, [...(map.get(key) ?? []), c]);
    }
    return [...map];
  }, [items]);

  const go = (next: { country: string; city: string }) => {
    const qs = new URLSearchParams({ country: next.country, ...(next.city ? { city: next.city } : {}) });
    router.replace(`${pathname}?${qs}`, { scroll: false });
  };
  const byName = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, locale);
  const codes = new Set([
    ...(country ? [country] : []),
    ...(places.data?.countries.map((c) => c.code) ?? []),
  ]);
  const countries = [...codes]
    .map((code) => ({ value: code, label: countryName(code, locale) }))
    .sort((a, b) => Number(b.value === "UA") - Number(a.value === "UA") || byName(a, b));
  const cities = [
    ...new Map(
      (places.data?.cities ?? [])
        .filter((c) => !country || c.country === country)
        .map(
          (c) => [c.cityEn, { value: c.cityEn, label: cityOf(c, locale), hint: String(c.count) }] as const,
        ),
    ).values(),
  ].sort(byName);
  if (city && !cities.some((c) => c.value === city)) cities.push({ value: city, label: city, hint: "0" });

  return (
    <div className="pb-10">
      <header className="px-4 pt-6 pb-7 sm:px-6 sm:pt-9 sm:pb-9">
        <h1 className="sr-only">{t("concerts.title")}</h1>
        <div className="serif-title flex flex-wrap items-baseline gap-x-[0.3em] text-[clamp(27px,8.6vw,33px)] leading-[1.22] sm:text-[clamp(44px,5vw,76px)] sm:leading-[1.1]">
          <span aria-hidden>{t("concerts.title")},</span>
          <Picker
            tone="headline"
            label={t("concerts.country")}
            value={country}
            onChange={(v) => {
              rememberCountry(v);
              go({ country: v, city: "" });
            }}
            options={[{ value: "", label: t("concerts.world") }, ...countries]}
          />
          <Picker
            tone="headline"
            label={t("concerts.city")}
            value={city}
            onChange={(v) => go({ country, city: v })}
            options={[{ value: "", label: t("concerts.allCities") }, ...cities]}
          />
        </div>
      </header>

      <div className="space-y-12 px-4 sm:px-6">
        {!city && mine.data?.items.length ? (
          <section>
            <SectionHeader title={t("concerts.mine")} />
            <ul className="grid gap-2.5 wide:grid-cols-2">
              {nearestPerArtist(mine.data.items)
                .slice(0, 6)
                .map((c) => (
                  <ConcertTicket key={c.id} c={c} abroad={!country} />
                ))}
            </ul>
          </section>
        ) : null}

        {!city && tours.data?.items.length ? (
          <section aria-label={t("concerts.who")}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 xxl:grid-cols-6 wide:grid-cols-8">
              {tours.data.items.map((tour, i) => (
                <TourPoster key={tour.artist.id} tour={tour} eager={i < 6} />
              ))}
            </div>
          </section>
        ) : null}

        {months.map(([month, concerts]) => (
          <section key={month}>
            <h2 className="serif-title mb-3 text-[24px] first-letter:uppercase sm:text-[28px]">
              {new Intl.DateTimeFormat(locale, { month: "long" }).format(localDate(`${month}-01`))}{" "}
              <span className="text-subtle">{month.slice(0, 4)}</span>
            </h2>
            <ul className="grid gap-2.5 wide:grid-cols-2">
              {concerts.map((c) => (
                <ConcertTicket key={c.id} c={c} abroad={!country} />
              ))}
            </ul>
          </section>
        ))}

        {list.isLoading ? (
          <div className="space-y-2.5" aria-hidden>
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="skeleton h-[84px] rounded-xl" />
            ))}
          </div>
        ) : null}
        {!list.isLoading && !items.length ? (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-line px-6 py-14 text-center">
            <p className="max-w-md text-muted">{t("concerts.empty")}</p>
            {country || city ? (
              <Button variant="outline" onClick={() => go({ country: city ? country : "", city: "" })}>
                {city ? t("concerts.allCities") : t("concerts.world")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {list.hasNextPage ? (
          <div className="flex justify-center">
            <Button
              variant="outline"
              loading={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {t("common.more")}
            </Button>
          </div>
        ) : null}
        {items.length ? <p className="text-[12.5px] text-subtle">{t("concerts.note")}</p> : null}
      </div>
    </div>
  );
}

/** Ширина найдовшого слова в кеглях: великі літери цього шрифту помітно ширші за малі. */
const longestWord = (name: string) =>
  Math.max(
    1,
    ...name.split(/[\s-]+/).map((w) => [...w].reduce((n, ch) => n + (/\p{Lu}/u.test(ch) ? 0.8 : 0.58), 0)),
  );

/** Афіша туру: фото артиста, ім'я, скільки міст і коли. Веде на сторінку артиста, де всі його дати. */
function TourPoster({ tour, eager }: { tour: ConcertTour; eager: boolean }) {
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
        <span className="mt-2 block text-[13px] font-semibold text-accent">{when}</span>
        <span className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-white/80">{where}</span>
      </span>
    </Link>
  );
}
