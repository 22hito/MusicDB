"use client";
/** Зона «Афіша»: що попереду — концерти, свіжі релізи й те, що скоро вийде. */
import { type ConcertTour, endpoints } from "@musicdb/contracts/client";
import { useEndpoint } from "@musicdb/sdk/react";
import { ConcertTicket, nearestPerArtist } from "@/components/concerts/ticket";
import { TourPoster } from "@/components/concerts/tour-poster";
import { ReleaseCard, Shelf } from "@/components/music/cards";
import { SectionHeader } from "@/components/music/common";
import { UpcomingStrip, useReleaseFeed } from "@/components/releases/home-blocks";
import { ZoneChips } from "@/components/shell/zones";
import { useNearestConcerts } from "@/components/zones/today";
import { useT } from "@/lib/i18n";
import { POSTERS } from "@/lib/zone-sizes";

export function AfishaView() {
  const t = useT();
  const { mine, all, country, loading } = useNearestConcerts();
  const tours = useEndpoint(endpoints.concerts.tours, {
    query: { limit: POSTERS, ...(country ? { country } : {}) },
  });
  const posters = (tours.data?.items ?? []) as ConcertTour[];
  const feed = useReleaseFeed();
  return (
    <div className="pb-10">
      <h1 className="serif-title px-4 pt-4 pb-4 text-[40px] leading-[1.05] sm:px-6 sm:text-[64px]">
        {t("zones.events")}
      </h1>
      <ZoneChips zone="events" className="pb-6" />
      <div className="space-y-11 px-4 sm:px-6">
        {mine.length ? (
          <section>
            <SectionHeader title={t("concerts.mine")} />
            <Tickets items={mine} abroad={!country} />
          </section>
        ) : null}

        {posters.length || all.length || loading ? (
          <section>
            <SectionHeader title={t("concerts.title")} href="/concerts" action={t("zones.allConcerts")} />
            {posters.length ? (
              <ul className="no-scrollbar -mx-4 mb-3 flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 sm:-mx-6 sm:scroll-px-6 sm:gap-4 sm:px-6">
                {posters.map((tour, i) => (
                  <li
                    key={tour.artist.id}
                    className="w-[150px] shrink-0 snap-start sm:w-[190px] wide:w-[230px]"
                  >
                    <TourPoster tour={tour} eager={i < 6} />
                  </li>
                ))}
              </ul>
            ) : null}
            {loading ? (
              <div className="skeleton h-[270px] rounded-xl" />
            ) : (
              <Tickets items={all} abroad={!country} />
            )}
          </section>
        ) : null}

        {feed.fresh.length ? (
          <Shelf title={t("releases.newTitle")} href="/releases">
            {feed.fresh.map((r) => (
              <div key={r.id} className="snap-start">
                <ReleaseCard release={r} />
              </div>
            ))}
          </Shelf>
        ) : null}

        <UpcomingStrip upcoming={feed.upcoming} />
      </div>
    </div>
  );
}

function Tickets({ items, abroad }: { items: Parameters<typeof nearestPerArtist>[0]; abroad: boolean }) {
  return (
    <ul className="grid gap-2.5 wide:grid-cols-2">
      {nearestPerArtist(items)
        .slice(0, 4)
        .map((c) => (
          <ConcertTicket key={c.id} c={c} abroad={abroad} />
        ))}
    </ul>
  );
}
