"use client";
import { endpoints, type HomeFeed } from "@musicdb/contracts/client";
import { useEndpoint, useLibrary, useMe } from "@musicdb/sdk/react";
import { Heart } from "lucide-react";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { QuickTile, ShelfView } from "@/components/music/cards";
import { Button } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import { HlText } from "@/components/ui/heading";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { playerStore } from "@/player/store";

function greetingKey() {
  const h = new Date().getHours();
  if (h < 5) return "home.goodNight" as const;
  if (h < 12) return "home.goodMorning" as const;
  if (h < 18) return "home.goodAfternoon" as const;
  return "home.goodEvening" as const;
}

const noSubscribe = () => () => {};

/** Рік, підсумки якого варто показати на головній: у грудні — поточний, у січні — щойно завершений. */
function currentRecapYear(now = new Date()): number | null {
  if (now.getMonth() === 11) return now.getFullYear();
  if (now.getMonth() === 0) return now.getFullYear() - 1;
  return null;
}

export function HomeView({ initial }: { initial?: HomeFeed }) {
  const t = useT();
  const greeting = useSyncExternalStore(noSubscribe, greetingKey, () => null);
  const recapYear = useSyncExternalStore(noSubscribe, currentRecapYear, () => null);
  const me = useMe();
  const library = useLibrary().data;
  const { data, isLoading, error, refetch } = useEndpoint(endpoints.discover.home, undefined, {
    staleTime: 60_000,
    // Полиці приходять уже в HTML (SSR): головна відкривається без скелетонів і видима пошуковикам.
    ...(initial ? { initialData: initial } : {}),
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

  return (
    <div className="relative">
      <div className="relative space-y-10 px-4 pt-6 sm:px-6 sm:pt-8">
        {!me.isLoading && !me.data ? (
          <Welcome />
        ) : (
          <h1 className="title-display text-[34px] sm:text-[52px]">
            {/* Привітання залежить від годинника пристрою — на сервері його не знаємо, тож до гідрації порожньо. */}
            {greeting ? <HlText text={t(greeting)} /> : "\u00a0"}
          </h1>
        )}

        {me.data && recapYear ? (
          <Link
            href={`/recap/${recapYear}`}
            className="group flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-line py-4"
          >
            <span className="min-w-0 flex-1">
              <span className="title-display block text-[22px] sm:text-[26px]">
                {t("recap.banner", { year: String(recapYear) })}
              </span>
              <span className="block text-[14px] text-muted">{t("explore.recapSub")}</span>
            </span>
            <span className="text-[14.5px] font-semibold text-accent underline-offset-4 group-hover:underline">
              {t("recap.bannerCta")}
            </span>
          </Link>
        ) : null}

        {me.data ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            <QuickTile
              href="/collection/tracks"
              title={t("nav.likedSongs")}
              cover={
                <div className="flex size-full items-center justify-center bg-surface-3 text-accent">
                  <Heart className="size-5" fill="currentColor" strokeWidth={0} />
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
      </div>
    </div>
  );
}

function Welcome() {
  const t = useT();
  return (
    <section className="max-w-3xl py-2">
      <div>
        <h1 className="title-display text-[40px] text-balance sm:text-[64px]">
          <HlText text={t("home.welcomeTitle")} />
        </h1>
        <p className="mt-4 max-w-[52ch] text-[16px] text-fg-2 sm:text-lg">{t("home.welcomeText")}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="accent" size="lg" asChild>
            <Link href="/signup">{t("common.signUp")}</Link>
          </Button>
          <Button variant="outline" size="lg" asChild>
            <Link href="/login">{t("common.signIn")}</Link>
          </Button>
        </div>
      </div>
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
