"use client";
import { endpoints, type HomeFeed, type Shelf } from "@musicdb/contracts/client";
import { useEndpoint, useLibrary, useMe } from "@musicdb/sdk/react";
import { CalendarHeart, Heart } from "lucide-react";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { QuickTile, ShelfView } from "@/components/music/cards";
import { Button } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import { HlText } from "@/components/ui/heading";
import { api } from "@/lib/api";
import { useDominantColor } from "@/lib/color";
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

  const firstCover = useMemo(() => {
    const shelf = data?.shelves.find((s): s is Extract<Shelf, { kind: "tracks" }> => s.kind === "tracks");
    return shelf?.items[0]?.release?.coverUrl ?? null;
  }, [data]);
  const color = useDominantColor(firstCover, "home");

  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute inset-x-0 -top-16 h-80 opacity-60 transition-[background] duration-1000"
        style={{
          background: `linear-gradient(180deg, color-mix(in srgb, ${color} 70%, transparent), transparent)`,
        }}
        aria-hidden
      />
      <div className="relative space-y-8 px-4 pt-4 sm:px-6">
        {!me.isLoading && !me.data ? (
          <Welcome />
        ) : (
          <h1 className="serif-title text-2xl sm:text-[32px]">
            {/* Привітання залежить від годинника пристрою — на сервері його не знаємо, тож до гідрації порожньо. */}
            {greeting ? <HlText text={t(greeting)} /> : "\u00a0"}
          </h1>
        )}

        {me.data && recapYear ? (
          <Link
            href={`/recap/${recapYear}`}
            className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-accent/40 bg-accent-soft px-5 py-4 transition-colors hover:border-accent"
          >
            <CalendarHeart className="size-8 shrink-0 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="serif-title block text-lg sm:text-xl">
                {t("recap.banner", { year: String(recapYear) })}
              </span>
              <span className="block text-sm text-muted">{t("explore.recapSub")}</span>
            </span>
            <span className="hidden rounded-full bg-accent px-4 py-1.5 text-sm font-bold text-on-accent transition-transform group-hover:scale-105 sm:block">
              {t("recap.bannerCta")}
            </span>
          </Link>
        ) : null}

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
    <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-accent/30 via-surface-2 to-surface-1 p-6 sm:p-10">
      <div className="max-w-xl">
        <h1 className="serif-title text-3xl text-balance sm:text-5xl">
          <HlText text={t("home.welcomeTitle")} />
        </h1>
        <p className="mt-3 text-[15px] text-muted sm:text-lg">{t("home.welcomeText")}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="accent" size="lg" asChild>
            <Link href="/signup">{t("common.signUp")}</Link>
          </Button>
          <Button variant="outline" size="lg" asChild>
            <Link href="/login">{t("common.signIn")}</Link>
          </Button>
        </div>
      </div>
      <div className="pointer-events-none absolute -right-10 -bottom-16 hidden size-72 rounded-full bg-accent/20 blur-3xl sm:block" />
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
