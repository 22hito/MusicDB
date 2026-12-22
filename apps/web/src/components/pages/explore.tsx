"use client";
/**
 * «Цікаве»: не перелік розділів (він є в меню), а живі входи в них — тут одразу видно, хто зараз перший у
 * чарті, що виходить завтра, і можна стрибнути в десятиліття чи почати батл.
 */
import { type Announcement, type Artist, type ChartEntry, endpoints } from "@musicdb/contracts/client";
import { useEndpoint, useMe } from "@musicdb/sdk/react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { useAtlas } from "@/atlas/hooks";
import type { PhotoId } from "@/atlas/photos";
import { OwlCountdown } from "@/components/releases/owl-countdown";
import { ReleaseMoment } from "@/components/releases/release-moment";
import { Cover } from "@/components/ui/cover";
import { PageTitle } from "@/components/ui/heading";
import { useLabAccess } from "@/lab/access";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";
import { exploreTiles } from "@/lib/nav";

const DECADES = [1960, 1970, 1980, 1990, 2000, 2010, 2020];
const PERSONAL = ["/recommendations", "/taste", "/stats", "/community", "/catalog", "/lab"];

function Tile({
  title,
  sub,
  href,
  photo,
  className,
  children,
}: {
  title: string;
  sub: string;
  href: string;
  photo?: PhotoId;
  className?: string;
  children?: ReactNode;
}) {
  const { photos } = useAtlas();
  return (
    <section
      className={cn(
        "group relative isolate flex flex-col overflow-hidden rounded-3xl bg-surface-1 p-5 sm:p-6",
        photo && "text-white",
        className,
      )}
    >
      {photo ? (
        <>
          <Image
            src={photos[photo].src}
            alt=""
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="-z-20 object-cover"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/80 via-black/40 to-black/75" />
        </>
      ) : null}
      <h2 className="serif-title text-[24px] leading-tight sm:text-[28px]">
        {/* Посилання на всю плитку; кнопки всередині лежать вище. */}
        <Link href={href} className="after:absolute after:inset-0 after:z-0 group-hover:underline">
          {title}
        </Link>
      </h2>
      <p className={cn("mt-1 max-w-md text-[14.5px]", photo ? "text-white/80" : "text-muted")}>{sub}</p>
      {children}
    </section>
  );
}

export function ExploreView() {
  const { t } = useI18n();
  const lab = useLabAccess();
  const me = useMe().data;
  const chart = useEndpoint(
    endpoints.discover.charts,
    { query: { period: "month", limit: 5 } },
    { staleTime: 60_000 },
  );
  const artists = useEndpoint(
    endpoints.artists.list,
    { query: { sort: "popular", limit: 8 } },
    { staleTime: 60_000 },
  );
  const soon = useEndpoint(endpoints.announcements.list, { query: { limit: 6 } }, { staleTime: 60_000 });
  const top = (chart.data?.items ?? []) as ChartEntry[];
  const people = (artists.data?.items ?? []) as Artist[];
  const next = ((soon.data?.items ?? []) as Announcement[]).find((a) => a.datePrecision === "day");
  const rest = exploreTiles(t, lab).filter((x) => PERSONAL.includes(x.href));
  const [a, b] = top;

  return (
    <div className="pb-10">
      <PageTitle pre={t("explore.headingPre")} accent={t("explore.headingAccent")} />
      <div className="grid gap-3 px-4 sm:gap-4 sm:px-6 lg:grid-cols-12">
        <Tile
          title={t("nav.timeMachine")}
          sub={t("explore.timeSub")}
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
        </Tile>

        <Tile title={t("nav.top")} sub={t("explore.topSub")} href="/top" className="lg:col-span-5">
          <ol className="relative z-10 mt-4 space-y-1">
            {top.slice(0, 4).map((x, i) => (
              <li key={x.id}>
                <Link
                  href={`/track/${x.id}`}
                  className="flex items-center gap-3 rounded-xl p-1.5 transition-colors duration-150 hover:bg-surface-2"
                >
                  <span className="cond w-6 text-center text-[20px] text-muted">{i + 1}</span>
                  <Cover src={x.release?.coverUrl} alt="" size={48} seed={x.id} className="w-11 shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold">{x.title}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {x.artists.map((p) => p.name).join(", ")}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Tile>

        <Tile
          title={t("nav.wheel")}
          sub={t("explore.wheelSub")}
          href="/wheel"
          photo="soul-2"
          className="min-h-[230px] lg:col-span-4"
        />

        <Tile title={t("nav.battle")} sub={t("explore.battleSub")} href="/battle" className="lg:col-span-4">
          {a && b ? (
            <div className="mt-auto flex items-center justify-center gap-3 pt-5" aria-hidden>
              <Cover
                src={a.release?.coverUrl}
                alt=""
                size={160}
                seed={a.id}
                className="w-28 -rotate-6 transition-transform duration-200 group-hover:-translate-x-1"
              />
              <span className="serif-title text-[22px] text-muted">{t("explore.or")}</span>
              <Cover
                src={b.release?.coverUrl}
                alt=""
                size={160}
                seed={b.id}
                className="w-28 rotate-6 transition-transform duration-200 group-hover:translate-x-1"
              />
            </div>
          ) : null}
        </Tile>

        <Tile
          title={t("nav.releases")}
          sub={next ? `${next.title}, ${next.artistCredit}` : t("explore.releasesSub")}
          href="/releases/upcoming"
          className="bg-[color-mix(in_srgb,var(--color-moon-deep)_30%,var(--n-surface-1))] lg:col-span-4"
        >
          {next ? (
            <div className="mt-auto pt-4">
              <OwlCountdown date={next.releaseDate} className="mx-auto w-44" />
              <ReleaseMoment a={next} className="mt-2 text-center text-[13px]" />
            </div>
          ) : null}
        </Tile>

        <Tile
          title={t("nav.artists")}
          sub={t("explore.artistsSub")}
          href="/artists"
          className="lg:col-span-12"
        >
          <ul className="no-scrollbar relative z-10 -mx-1 mt-4 flex gap-4 overflow-x-auto px-1 pb-1">
            {people.map((p) => (
              <li key={p.id} className="w-24 shrink-0 sm:w-28">
                <Link href={`/artist/${p.slug}`} className="block text-center">
                  <Cover src={p.imageUrl} alt="" size={160} seed={p.id} rounded="full" className="w-full" />
                  <span className="mt-2 block truncate text-[13.5px] font-medium">{p.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Tile>
      </div>

      <h2 className="serif-title px-4 pt-10 pb-2 text-[24px] sm:px-6">
        {me ? t("explore.forYou") : t("explore.more")}
      </h2>
      <ul className="grid gap-x-8 px-4 sm:grid-cols-2 sm:px-6">
        {rest.map((x) => (
          <li key={x.href} className="border-b border-line/60">
            <Link href={x.href} className="group flex items-center gap-4 py-4">
              <x.icon className="size-6 shrink-0 text-accent" strokeWidth={1.7} aria-hidden />
              <span className="min-w-0">
                <span className="block text-[16px] font-semibold group-hover:underline">{x.title}</span>
                <span className="block text-[14px] text-muted">{x.sub}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
