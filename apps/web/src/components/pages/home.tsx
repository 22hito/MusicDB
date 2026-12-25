"use client";
import { endpoints } from "@musicdb/contracts/client";
import { useEndpoint, useLibrary, useMe } from "@musicdb/sdk/react";
import { Heart } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo } from "react";
import { ConcertTicket, nearestPerArtist } from "@/components/concerts/ticket";
import { DailyTeaser } from "@/components/daily-teaser";
import { WeeklyBand } from "@/components/games/weekly";
import { QuickTile, ShelfView } from "@/components/music/cards";
import { SectionHeader } from "@/components/music/common";
import {
  FreshHero,
  JoinBand,
  OnAirTicker,
  UpcomingStrip,
  useReleaseFeed,
} from "@/components/releases/home-blocks";
import { SiteFooter } from "@/components/shell/site-footer";
import { Button } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import { HlText } from "@/components/ui/heading";
import { WhenNear } from "@/components/ui/when-near";
import { api } from "@/lib/api";
import { useConcertCountry } from "@/lib/concert-country";
import { useT } from "@/lib/i18n";
import { playerStore } from "@/player/store";

const EarShelf = dynamic(() => import("@/components/lab/ear-shelf").then((m) => m.EarShelf), { ssr: false });
/** Стоїть унизу сторінки й тягне за собою весь атлас, тож вантажиться, коли до нього догортали. */
const AtlasTeaser = dynamic(() => import("@/components/atlas/teaser").then((m) => m.AtlasTeaser), {
  ssr: false,
});

function greetingKey() {
  const h = new Date().getHours();
  if (h < 5) return "home.goodNight" as const;
  if (h < 12) return "home.goodMorning" as const;
  if (h < 18) return "home.goodAfternoon" as const;
  return "home.goodEvening" as const;
}

export function HomeView() {
  const t = useT();
  const me = useMe();
  const library = useLibrary().data;
  const { data, isLoading, error, refetch } = useEndpoint(endpoints.discover.home, undefined, {
    staleTime: 60_000,
  });

  const quick = useMemo(() => {
    const tiles: {
      key: string;
      href: string;
      title: string;
      image: string | null;
      mosaic?: string[];
      seed: string;
      play?: () => void;
    }[] = [];
    if (library) {
      for (const p of library.playlists.slice(0, 5)) {
        tiles.push({
          key: p.id,
          href: `/playlist/${p.id}`,
          title: p.title,
          image: p.coverUrl,
          mosaic: p.mosaic,
          seed: p.id,
          play: async () => {
            const d = await api.playlists.get({ params: { id: p.id } });
            playerStore.getState().playContext(
              d.items.map((i) => i.track),
              0,
              { type: "playlist", id: p.id, name: p.title },
            );
          },
        });
      }
      for (const r of library.releases.slice(0, 2)) {
        tiles.push({ key: r.id, href: `/album/${r.id}`, title: r.title, image: r.coverUrl, seed: r.id });
      }
    }
    return tiles.slice(0, 7);
  }, [library]);

  const feed = useReleaseFeed();

  return (
    <div className="relative">
      <OnAirTicker fresh={feed.fresh} upcoming={feed.upcoming} />
      <div className="relative space-y-10 px-4 pt-5 sm:px-6">
        {me.data ? (
          <h1 className="serif-title text-2xl sm:text-[32px]">
            <HlText text={t(greetingKey())} />
          </h1>
        ) : null}

        {feed.loading ? <div className="skeleton h-[340px] rounded-[26px]" /> : null}
        <FreshHero fresh={feed.fresh} upcoming={feed.upcoming} />
        <DailyTeaser />
        <WeeklyBand />
        <EarShelf />

        {me.data ? (
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <QuickTile
              href="/collection/tracks"
              title={t("nav.likedSongs")}
              cover={
                <div className="accent-grad flex size-full items-center justify-center">
                  <Heart className="size-4" fill="currentColor" />
                </div>
              }
            />
            {quick.map((q) => (
              <QuickTile
                key={q.key}
                href={q.href}
                title={q.title}
                {...(q.play ? { onPlay: q.play } : {})}
                cover={
                  <Cover
                    src={q.image}
                    {...(q.mosaic ? { mosaic: q.mosaic } : {})}
                    alt=""
                    size={64}
                    seed={q.seed}
                    rounded="none"
                    className="size-full"
                  />
                }
              />
            ))}
          </div>
        ) : null}

        <UpcomingStrip upcoming={feed.upcoming} />
        {me.data ? <MyConcerts /> : null}

        {isLoading ? <HomeSkeleton /> : null}
        {error ? (
          <div className="py-16 text-center">
            <p className="mb-4 text-muted">{t("common.error")}</p>
            <Button variant="outline" onClick={() => refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : null}
        {data?.shelves.map((shelf) => (
          <ShelfView key={shelf.id} shelf={shelf} />
        ))}

        <WhenNear className="min-h-[300px]">
          <AtlasTeaser />
        </WhenNear>
        {!me.isLoading && !me.data ? <JoinBand /> : null}
        <SiteFooter />
      </div>
    </div>
  );
}

/** Концерти тих, за ким людина стежить, у її країні. Немає — немає й блоку. */
function MyConcerts() {
  const t = useT();
  const country = useConcertCountry();
  const { data } = useEndpoint(endpoints.concerts.mine, { query: country ? { country } : {} });
  if (!data?.items.length) return null;
  return (
    <section>
      <SectionHeader title={t("concerts.mine")} href="/concerts" action={t("common.showAll")} />
      <ul className="grid gap-2.5 wide:grid-cols-2">
        {nearestPerArtist(data.items)
          .slice(0, 4)
          .map((c) => (
            <ConcertTicket key={c.id} c={c} abroad={!country} />
          ))}
      </ul>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className="space-y-10">
      {[0, 1, 2].map((i) => (
        <div key={i}>
          <div className="skeleton mb-4 h-7 w-56 rounded-md" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((j) => (
              <div key={j} className={j > 1 ? "hidden sm:block" : ""}>
                <div className="skeleton aspect-square rounded-md" />
                <div className="skeleton mt-3 h-4 w-3/4 rounded" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
