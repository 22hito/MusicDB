"use client";
/**
 * Головна в мові «Нічного ефіру»: бігучий рядок ефіру, свіжий реліз на афіші (дуотон обкладинки, як
 * світло сцени крізь дим, і платівка, що виїжджає з конверта), найближчий анонс очима сови, афіша
 * «Скоро» й смуга-заклик для гостей.
 */
import { type Announcement, endpoints, type Release } from "@musicdb/contracts/client";
import { useEndpoint } from "@musicdb/sdk/react";
import { ArrowRight, CalendarDays } from "lucide-react";
import Link from "next/link";
import { Fragment, useMemo } from "react";
import { PlayContextButton } from "@/components/music/common";
import { Button } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import { Vinyl } from "@/components/ui/vinyl";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";
import { sized } from "@/lib/image";
import { usePlayer } from "@/player/store";
import { AnnouncementCover, announcementHref, DateRow, RemindButton } from "./announcement";
import { dayParts, daysUntil, formatLongDate } from "./dates";
import { OwlCountdown, useCountdownLabel } from "./owl-countdown";

export function useReleaseFeed() {
  const fresh = useEndpoint(
    endpoints.releases.newReleases,
    { query: { limit: 16, days: 21 } },
    { staleTime: 60_000 },
  );
  const upcoming = useEndpoint(endpoints.announcements.list, { query: { limit: 12 } }, { staleTime: 60_000 });
  return {
    fresh: (fresh.data?.items ?? []) as Release[],
    upcoming: (upcoming.data?.items ?? []) as Announcement[],
    loading: fresh.isLoading || upcoming.isLoading,
  };
}

/** Заголовок секції головної: номер, назва, лінія, посилання — як рубрики нічного ефіру. */
export function OnAirHeader({
  index,
  title,
  href,
  action,
  tone = "signal",
}: {
  index: string;
  title: string;
  href?: string;
  action?: string;
  tone?: "signal" | "moon";
}) {
  return (
    <div className="mb-4 flex items-center gap-3 sm:gap-4">
      <span className={cn("cond text-[15px] font-medium", tone === "moon" ? "text-moon" : "signal-text")}>
        {index}
      </span>
      <h2 className="serif-title text-[24px] leading-tight sm:text-[30px]">{title}</h2>
      <span className={cn("rule-grow h-px flex-1", tone === "moon" ? "moon-grad" : "signal-grad")} />
      {href && action ? (
        <Link
          href={href}
          className="group inline-flex shrink-0 items-center gap-1 text-[13px] font-bold text-muted hover:text-fg"
        >
          {action}
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      ) : null}
    </div>
  );
}

// ─── Ефір ──────────────────────────────────────────────────────────────────

export function OnAirTicker({ fresh, upcoming }: { fresh: Release[]; upcoming: Announcement[] }) {
  const { t } = useI18n();
  const label = useCountdownLabel();
  const items = useMemo(() => {
    const out: { key: string; href: string; tag: string; tone: "signal" | "moon"; text: string }[] = [];
    const n = Math.max(fresh.length, upcoming.length);
    for (let i = 0; i < n && out.length < 18; i++) {
      const r = fresh[i];
      if (r)
        out.push({
          key: `r${r.id}`,
          href: `/album/${r.id}`,
          tag: t("releases.outNow"),
          tone: "signal",
          text: `${r.artists.map((a) => a.name).join(", ")} — ${r.title}`,
        });
      const a = upcoming[i];
      if (a)
        out.push({
          key: `a${a.id}`,
          href: announcementHref(a),
          tag: label(a.releaseDate, a.datePrecision, daysUntil(a.releaseDate)),
          tone: "moon",
          text: `${a.artistCredit} — ${a.title}`,
        });
    }
    return out;
  }, [fresh, upcoming, t, label]);
  if (items.length < 3) return null;
  const run = (copy: number) =>
    items.map((it) => (
      <Link
        key={`${copy}${it.key}`}
        href={it.href}
        tabIndex={copy ? -1 : 0}
        aria-hidden={copy ? true : undefined}
        className="group inline-flex items-center gap-2.5 px-5 whitespace-nowrap"
      >
        <span
          className={cn(
            "kicker rounded-sm px-1.5 py-0.5 text-[10.5px] text-bg",
            it.tone === "moon" ? "bg-moon" : "signal-grad",
          )}
        >
          {it.tag}
        </span>
        <span className="text-[13.5px] font-medium text-fg-2 group-hover:text-fg">{it.text}</span>
        <span className="text-subtle">✦</span>
      </Link>
    ));
  return (
    <div className="flex items-center gap-3 border-y border-line/70 bg-surface-1/50 py-2.5 backdrop-blur">
      <div className="flex shrink-0 items-center gap-2 pl-4 sm:pl-6">
        <span className="onair-dot" aria-hidden />
        <span className="kicker text-[11px] text-fg">{t("releases.onAir")}</span>
      </div>
      <div
        className="ticker min-w-0 flex-1"
        style={{ "--ticker-dur": `${items.length * 5}s` } as React.CSSProperties}
      >
        <div className="ticker-track">
          {run(0)}
          {run(1)}
        </div>
      </div>
    </div>
  );
}

// ─── Свіжий реліз на афіші + найближчий анонс ─────────────────────────────

function pickHero(fresh: Release[]) {
  return (
    fresh.find((r) => r.coverUrl && (r.type === "album" || r.type === "ep") && r.trackCount >= 4) ??
    fresh.find((r) => r.coverUrl) ??
    fresh[0]
  );
}

export function FreshHero({ fresh, upcoming }: { fresh: Release[]; upcoming: Announcement[] }) {
  const { t, locale } = useI18n();
  const hero = pickHero(fresh);
  const playing = usePlayer((s) => s.status === "playing" && s.context?.id === hero?.id);
  const next =
    upcoming.find((a) => a.datePrecision === "day" && (a.coverUrl || a.artistImage)) ?? upcoming[0];
  if (!hero) return null;
  const backdrop = sized(hero.coverUrl, 600);
  const date = hero.releaseDate ? dayParts(hero.releaseDate, locale) : null;
  const context = { type: "album" as const, id: hero.id, name: hero.title };
  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="group relative isolate overflow-hidden rounded-[26px] border border-line/70">
        {backdrop ? (
          <div className="duotone absolute inset-0 -z-10" aria-hidden>
            <img src={backdrop} alt="" className="size-full scale-125 object-cover blur-[1px]" />
          </div>
        ) : (
          <div className="signal-grad absolute inset-0 -z-10" aria-hidden />
        )}
        {/* Дим сцени: м'які плями сигнального світла, що повільно пливуть. */}
        <div
          className="absolute inset-0 -z-10 bg-[radial-gradient(60%_80%_at_85%_20%,color-mix(in_srgb,var(--color-signal)_45%,transparent),transparent_70%),radial-gradient(50%_60%_at_10%_110%,color-mix(in_srgb,var(--color-signal-2)_40%,transparent),transparent_70%)]"
          aria-hidden
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-bg/95 via-bg/70 to-bg/10" aria-hidden />
        <div className="grain grid items-center gap-6 p-5 sm:p-8 md:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="onair-dot" aria-hidden />
              <span className="kicker text-fg">
                {t("releases.releaseOfWeek")} · {t(`release.${hero.type}`)}
              </span>
            </div>
            <h1 className="serif-title mt-3 line-clamp-3 text-[36px] leading-[1.02] text-balance sm:text-[58px]">
              {hero.title}
            </h1>
            <div className="mt-3 text-[17px] font-semibold text-fg-2">
              {hero.artists.map((a, i) => (
                <Fragment key={a.id}>
                  {i ? ", " : ""}
                  <Link href={`/artist/${a.slug}`} className="hover:text-fg hover:underline">
                    {a.name}
                  </Link>
                </Fragment>
              ))}
            </div>
            {date ? (
              <div className="cond mt-1 text-[15px] tracking-wide text-muted uppercase">
                {date.day} {date.month} {date.year} · {t("releases.tracks", { count: hero.trackCount })}
              </div>
            ) : null}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <PlayContextButton
                context={context}
                tracks={async () => (await api.releases.get({ params: { id: hero.id } })).tracks}
              />
              <Button variant="outline" asChild>
                <Link href={`/album/${hero.id}`}>{t("common.open")}</Link>
              </Button>
              <Link
                href="/releases"
                className="group inline-flex items-center gap-1 text-[13.5px] font-bold text-muted hover:text-fg"
              >
                {t("releases.allNew")}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
          <Link
            href={`/album/${hero.id}`}
            className="relative mx-auto hidden w-[260px] md:block"
            aria-label={hero.title}
          >
            <Vinyl
              src={hero.coverUrl}
              seed={hero.id}
              imageSize={300}
              playing={playing}
              className="absolute top-[6%] right-0 h-[88%] w-[88%] translate-x-[22%] transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:translate-x-[34%]"
            />
            <Cover
              src={hero.coverUrl}
              alt={hero.title}
              size={300}
              seed={hero.id}
              className="relative w-[230px] rotate-[-3deg] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.95)] transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:rotate-0"
            />
          </Link>
        </div>
      </div>

      {next ? <NextUpCard a={next} /> : null}
    </section>
  );
}

function NextUpCard({ a }: { a: Announcement }) {
  const { t, locale } = useI18n();
  return (
    <Link
      href={announcementHref(a)}
      className="group relative isolate flex flex-col overflow-hidden rounded-[26px] border border-moon/25 bg-[color-mix(in_srgb,var(--color-moon-deep)_26%,var(--n-surface-1))] p-5"
    >
      <div
        className="absolute inset-0 -z-10 bg-[radial-gradient(70%_50%_at_50%_0%,color-mix(in_srgb,var(--color-moon)_22%,transparent),transparent_70%)]"
        aria-hidden
      />
      <div className="flex items-center justify-between gap-2">
        <span className="kicker text-[11px] text-moon">{t("releases.nextUp")}</span>
        <span className="cond text-[13px] text-muted">
          {formatLongDate(a.releaseDate, locale, a.datePrecision)}
        </span>
      </div>
      <OwlCountdown date={a.releaseDate} precision={a.datePrecision} className="mx-auto mt-3 w-52" />
      <div className="mt-4 flex items-center gap-3">
        <div className="w-16 shrink-0 [container-type:inline-size]">
          <AnnouncementCover a={a} size={128} className="w-full" />
        </div>
        <div className="min-w-0">
          <div className="serif-title line-clamp-2 text-[19px] leading-tight group-hover:text-moon">
            {a.title}
          </div>
          <div className="truncate text-[13px] text-muted">{a.artistCredit}</div>
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
        <RemindButton a={a} size="sm" />
        <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-muted group-hover:text-fg">
          {t("releases.allUpcoming")}
          <ArrowRight className="size-3.5" />
        </span>
      </div>
    </Link>
  );
}

// ─── Афіша «Скоро» ─────────────────────────────────────────────────────────

export function UpcomingStrip({ upcoming, index }: { upcoming: Announcement[]; index: string }) {
  const { t } = useI18n();
  if (upcoming.length === 0) return null;
  return (
    <section>
      <OnAirHeader
        index={index}
        title={t("releases.upcomingTitle")}
        href="/releases/upcoming"
        action={t("releases.allUpcoming")}
        tone="moon"
      />
      <div className="-mx-2 sm:-mx-4">
        {upcoming.slice(0, 5).map((a, i) => (
          <DateRow key={a.id} a={a} index={i} />
        ))}
      </div>
      <div className="mt-3 flex justify-end">
        <Link
          href="/releases/calendar"
          className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-muted hover:border-moon hover:text-moon"
        >
          <CalendarDays className="size-4" />
          {t("releases.openCalendar")}
        </Link>
      </div>
    </section>
  );
}

// ─── Смуга-заклик для гостей ───────────────────────────────────────────────

export function JoinBand() {
  const { t } = useI18n();
  return (
    <section className="signal-grad grain relative isolate overflow-hidden rounded-[26px] px-6 py-8 text-bg sm:px-10">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="max-w-xl">
          <h2 className="serif-title text-[28px] leading-tight sm:text-[36px]">{t("home.welcomeTitle")}</h2>
          <p className="mt-1.5 text-[15px] opacity-80">{t("home.welcomeText")}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/signup"
            className="inline-flex h-12 items-center rounded-full bg-bg px-7 text-[15px] font-bold text-fg transition-transform hover:scale-[1.03]"
          >
            {t("common.signUp")}
          </Link>
          <Link
            href="/login"
            className="inline-flex h-12 items-center rounded-full border-2 border-bg/70 px-7 text-[15px] font-bold transition-colors hover:bg-bg/10"
          >
            {t("common.signIn")}
          </Link>
        </div>
      </div>
      <span
        className="pointer-events-none absolute -right-10 -bottom-24 size-72 rounded-full border-[28px] border-bg/10"
        aria-hidden
      />
    </section>
  );
}
