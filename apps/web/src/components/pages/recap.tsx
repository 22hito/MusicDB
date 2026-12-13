"use client";
/**
 * «Мій рік у N'Owl» — підсумки календарного року як історія з «кадрів»: хвилини, перша пісня року, виконавець
 * року, топ пісень, жанри, рік за місяцями, відкриття й характер слухача. Наприкінці — картинка для сторіс.
 */
import { endpoints, type YearRecap } from "@musicdb/contracts/client";
import { useEndpoint, useMe } from "@musicdb/sdk/react";
import { ChevronDown, Download, Moon, Play, Share2, Sparkles, Sun } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useMemo } from "react";
import { toast } from "sonner";
import { ArtistLinks } from "@/components/music/common";
import { Button } from "@/components/ui/button";
import { Avatar, Cover } from "@/components/ui/cover";
import { CountUp, Segmented } from "@/components/ui/heading";
import { Vinyl } from "@/components/ui/vinyl";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";
import { recapYears } from "@/lib/recap";
import { playerStore } from "@/player/store";

function useTz() {
  return useMemo(
    () => (typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC"),
    [],
  );
}

/** Один «кадр» історії: з'являється при прокручуванні. */
function Frame({
  kicker,
  children,
  className,
  glow = "accent",
}: {
  kicker?: string;
  children: ReactNode;
  className?: string;
  glow?: "accent" | "lilac";
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.35 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "relative isolate overflow-hidden rounded-3xl border border-line bg-surface-1/80 px-6 py-10 sm:px-10 sm:py-14",
        className,
      )}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute -top-32 -left-24 -z-10 size-[420px] rounded-full blur-[90px]",
          glow === "accent" ? "bg-accent/20" : "bg-accent-2/20",
        )}
      />
      {kicker ? (
        <div className="mb-5 flex items-center gap-3 text-xs font-bold tracking-[0.2em] text-accent uppercase">
          <span className="h-[3px] w-8 rounded-full bg-accent" />
          {kicker}
        </div>
      ) : null}
      {children}
    </motion.section>
  );
}

export function RecapView({ year }: { year: number }) {
  const { t, locale } = useI18n();
  const me = useMe();
  const router = useRouter();
  const tz = useTz();
  const { data, isLoading } = useEndpoint(
    endpoints.me.recap,
    { params: { year }, query: { tz } },
    { enabled: !!me.data, staleTime: 5 * 60_000 },
  );
  const r = data as YearRecap | undefined;
  const years = recapYears();

  const switcher = (
    <Segmented
      value={String(year)}
      onChange={(v) => router.push(`/recap/${v}`)}
      options={years.map((y) => ({ value: String(y), label: String(y) }))}
    />
  );

  const header = (
    <header className="relative px-4 pt-6 pb-8 sm:px-6">
      <div className="mb-4 flex items-center gap-3 text-xs font-bold tracking-[0.2em] text-accent uppercase">
        <span className="h-[3px] w-8 rounded-full bg-accent" />
        {t("recap.kicker")}
      </div>
      <h1 className="serif-title text-[40px] leading-[1.05] sm:text-[56px]">
        {t("recap.title", { year: String(year) })}
      </h1>
      <p className="mt-3 max-w-xl text-[15px] text-muted">{t("recap.sub")}</p>
      {years.length > 1 ? <div className="mt-5">{switcher}</div> : null}
    </header>
  );

  if (!me.isLoading && !me.data) {
    return (
      <div className="pb-10">
        {header}
        <div className="px-6 py-10 text-center">
          <p className="mb-4 text-muted">{t("recap.loginHint")}</p>
          <Button asChild variant="accent">
            <Link href={`/login?next=/recap/${year}`}>{t("common.signIn")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (isLoading || !r) {
    return (
      <div className="pb-10">
        {header}
        <div className="space-y-4 px-4 sm:px-6">
          <div className="skeleton h-72 rounded-3xl" />
          <div className="skeleton h-72 rounded-3xl" />
        </div>
      </div>
    );
  }

  if (r.totals.plays === 0) {
    return (
      <div className="pb-10">
        {header}
        <p className="px-6 py-14 text-center text-muted">{t("recap.empty", { year: String(year) })}</p>
      </div>
    );
  }

  const top = r.topArtists[0];
  const hours = Math.round(r.totals.minutes / 60);
  const monthFmt = new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-US", { month: "long" });
  const dayFmt = new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-US", {
    day: "numeric",
    month: "long",
  });
  const monthName = (m: number) => monthFmt.format(new Date(Date.UTC(year, m, 15)));
  const peakMonth = r.byMonth.indexOf(Math.max(...r.byMonth));
  const maxMonth = Math.max(1, ...r.byMonth);
  const personaShare =
    r.persona === "nightOwl"
      ? r.nightShare
      : r.persona === "earlyBird"
        ? r.morningShare
        : r.persona === "loyal"
          ? r.topArtistShare
          : 0;

  const playTop = (i = 0) =>
    playerStore.getState().playContext(
      r.topTracks.map((x) => x.track),
      i,
      { type: "profile", name: t("recap.title", { year: String(year) }) },
    );

  const share = async () => {
    const url = `${location.origin}/recap/${year}`;
    const text = t("recap.shareText", {
      year: String(year),
      minutes: r.totals.minutes.toLocaleString(locale),
      artist: top?.artist.name ?? "—",
    });
    if (navigator.share) {
      try {
        await navigator.share({ title: t("recap.title", { year: String(year) }), text, url });
        return;
      } catch {
        // Користувач закрив вікно — нічого не робимо.
        return;
      }
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast.success(t("recap.copied"));
  };
  const cardUrl = `/recap/${year}/card?tz=${encodeURIComponent(tz)}`;

  return (
    <div className="pb-16">
      {header}
      <div className="mx-auto max-w-3xl space-y-5 px-4 sm:px-6">
        {/* Хвилини */}
        <Frame kicker={t("recap.minutesTitle")}>
          <div className="stat-num text-[64px] leading-none text-accent sm:text-[96px]">
            <CountUp value={r.totals.minutes} duration={1400} />
          </div>
          <p className="mt-4 text-lg text-fg">{t("recap.minutesHours", { hours })}</p>
          {hours >= 24 ? (
            <p className="text-lg text-fg">{t("recap.minutesDays", { count: Math.floor(hours / 24) })}</p>
          ) : null}
          <p className="mt-1 text-muted">{t("recap.activeDays", { count: r.totals.activeDays })}</p>
          <div className="mt-8 flex items-center gap-1.5 text-xs text-subtle">
            <ChevronDown className="size-4 animate-bounce" /> {t("recap.scroll")}
          </div>
        </Frame>

        {/* Перша пісня року */}
        {r.firstTrack ? (
          <Frame kicker={t("recap.firstTitle")} glow="lilac">
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() =>
                  playerStore.getState().playContext([r.firstTrack!.track], 0, {
                    type: "profile",
                    name: t("recap.firstTitle"),
                  })
                }
                className="group relative shrink-0"
                aria-label={`${t("common.play")} ${r.firstTrack.track.title}`}
              >
                <Vinyl
                  src={r.firstTrack.track.release?.coverUrl}
                  seed={r.firstTrack.track.id}
                  playing={false}
                  size={112}
                />
                <span className="absolute inset-0 hidden items-center justify-center rounded-full bg-black/40 group-hover:flex">
                  <Play className="size-6 text-white" fill="currentColor" strokeWidth={0} />
                </span>
              </button>
              <div className="min-w-0">
                <Link
                  href={`/track/${r.firstTrack.track.id}`}
                  className="serif-title block truncate text-2xl hover:underline sm:text-3xl"
                >
                  {r.firstTrack.track.title}
                </Link>
                <ArtistLinks artists={r.firstTrack.track.artists} className="block truncate text-muted" />
                <p className="mt-2 text-sm text-subtle">{dayFmt.format(new Date(r.firstTrack.playedAt))}</p>
              </div>
            </div>
          </Frame>
        ) : null}

        {/* Виконавець року */}
        {top ? (
          <Frame kicker={t("recap.topArtistTitle")}>
            <div className="flex flex-col items-center text-center">
              <Link href={`/artist/${top.artist.slug}`} className="rounded-full p-1.5 ring-2 ring-accent">
                <Avatar src={top.artist.imageUrl} name={top.artist.name} size={168} />
              </Link>
              <Link href={`/artist/${top.artist.slug}`} className="serif-title mt-5 text-4xl hover:underline">
                {top.artist.name}
              </Link>
              <p className="mt-2 text-muted">
                {t("recap.topArtistShare", { share: r.topArtistShare, minutes: top.minutes })}
              </p>
            </div>
            {r.topArtists.length > 1 ? (
              <>
                <p className="mt-8 mb-3 text-sm font-bold text-muted">{t("recap.topArtistsMore")}</p>
                <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {r.topArtists.slice(1).map(({ artist, plays }, i) => (
                    <li key={artist.id}>
                      <Link
                        href={`/artist/${artist.slug}`}
                        className="flex items-center gap-2 rounded-xl p-2 transition-colors hover:bg-surface-2"
                      >
                        <span className="w-4 font-serif text-sm text-muted">{i + 2}</span>
                        <Avatar src={artist.imageUrl} name={artist.name} size={36} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{artist.name}</span>
                          <span className="block text-xs text-subtle">
                            {t("recap.playsCount", { count: plays })}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </>
            ) : null}
          </Frame>
        ) : null}

        {/* Топ пісень */}
        {r.topTracks.length ? (
          <Frame kicker={t("recap.topTracksTitle")} glow="lilac">
            <ol className="space-y-1">
              {r.topTracks.map(({ track, plays }, i) => (
                <li
                  key={track.id}
                  className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2"
                >
                  <span className="w-6 text-right font-serif text-2xl text-accent">{i + 1}</span>
                  <button
                    type="button"
                    className="relative shrink-0"
                    onClick={() => playTop(i)}
                    aria-label={`${t("common.play")} ${track.title}`}
                  >
                    <Cover src={track.release?.coverUrl} alt="" size={56} seed={track.id} className="w-12" />
                    <span className="absolute inset-0 hidden items-center justify-center rounded-md bg-black/50 group-hover:flex">
                      <Play className="size-4 text-white" fill="currentColor" strokeWidth={0} />
                    </span>
                  </button>
                  <span className="min-w-0 flex-1">
                    <Link href={`/track/${track.id}`} className="block truncate font-medium hover:underline">
                      {track.title}
                    </Link>
                    <ArtistLinks artists={track.artists} className="block truncate text-sm text-muted" />
                  </span>
                  <span className="text-xs text-subtle tabular-nums">
                    {t("recap.playsCount", { count: plays })}
                  </span>
                </li>
              ))}
            </ol>
            <Button variant="accent" className="mt-6" onClick={() => playTop(0)}>
              <Play className="size-4" fill="currentColor" strokeWidth={0} /> {t("recap.playAll")}
            </Button>
          </Frame>
        ) : null}

        {/* Жанри */}
        {r.topGenres.length ? (
          <Frame kicker={t("recap.genresTitle")}>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
              {r.topGenres.map(({ genre, plays }, i) => (
                <Link
                  key={genre.id}
                  href={`/genre/${genre.slug}`}
                  className={cn("serif-title hover:text-accent", i === 0 ? "text-accent" : "text-fg")}
                  style={{ fontSize: `${18 + (plays / r.topGenres[0]!.plays) * 30}px` }}
                >
                  {genre.name}
                </Link>
              ))}
            </div>
            <p className="mt-5 text-muted">{t("recap.genresCount", { count: r.totals.genres })}</p>
          </Frame>
        ) : null}

        {/* Рік за місяцями */}
        <Frame kicker={t("recap.monthsTitle")} glow="lilac">
          <div
            className="flex h-44 items-end gap-1.5 sm:gap-2"
            role="img"
            aria-label={t("recap.monthsTitle")}
          >
            {r.byMonth.map((min, m) => (
              <div
                key={monthName(m)}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              >
                <motion.div
                  initial={{ height: 0 }}
                  whileInView={{ height: `${Math.max(2, (min / maxMonth) * 100)}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: m * 0.04, ease: [0.22, 1, 0.36, 1] }}
                  className={cn("w-full rounded-t-md", m === peakMonth ? "bg-accent" : "bg-surface-3")}
                  title={`${monthName(m)}: ${min}`}
                />
                <span className="text-[10px] text-subtle uppercase">{monthName(m).slice(0, 3)}</span>
              </div>
            ))}
          </div>
          <p className="mt-5 text-lg">{t("recap.peakMonth", { month: monthName(peakMonth) })}</p>
          {r.peakDay ? (
            <p className="mt-1 text-muted">
              {t("recap.peakDay", {
                date: dayFmt.format(new Date(`${r.peakDay.date}T12:00:00Z`)),
                count: r.peakDay.plays,
              })}
            </p>
          ) : null}
        </Frame>

        {/* Відкриття */}
        <Frame kicker={t("recap.discoverTitle")}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat
              value={r.newArtists}
              label={t("recap.newArtists", { count: r.newArtists }).replace(/^\S+\s/, "")}
            />
            <Stat
              value={r.totals.tracks}
              label={t("recap.tracksTotal", { count: r.totals.tracks }).replace(/^\S+\s/, "")}
            />
            <Stat
              value={r.totals.ratings}
              label={t("recap.ratings", { count: r.totals.ratings }).replace(/^\S+\s/, "")}
            />
          </div>
        </Frame>

        {/* Характер слухача */}
        <Frame kicker={t("recap.personaTitle")} glow="lilac" className="border-accent/40 text-center">
          <div className="mx-auto mb-5 flex size-20 items-center justify-center rounded-full bg-accent-soft text-accent">
            {r.persona === "nightOwl" ? (
              <Moon className="size-9" />
            ) : r.persona === "earlyBird" ? (
              <Sun className="size-9" />
            ) : (
              <Sparkles className="size-9" />
            )}
          </div>
          <h2 className="serif-title text-4xl sm:text-5xl">{t(`recap.personas.${r.persona}`)}</h2>
          <p className="mx-auto mt-4 max-w-md text-muted">
            {t(`recap.personaText.${r.persona}`, { share: personaShare, count: r.totals.genres })}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button variant="accent" onClick={share}>
              <Share2 className="size-4" /> {t("recap.share")}
            </Button>
            <Button asChild variant="outline">
              <a href={cardUrl} download={`nowl-${year}.png`}>
                <Download className="size-4" /> {t("recap.download")}
              </a>
            </Button>
          </div>
        </Frame>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-2/50 px-5 py-4">
      <div className="stat-num text-5xl text-accent">
        <CountUp value={value} />
      </div>
      <div className="mt-1 text-sm text-muted">{label}</div>
    </div>
  );
}
