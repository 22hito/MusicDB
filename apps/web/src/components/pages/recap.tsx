"use client";
/**
 * «Мій рік у N'Owl» — підсумки календарного року: хвилини, перша пісня року, виконавець року, топ пісень,
 * жанри, рік за місяцями, відкриття й характер слухача. Наприкінці — картинка для сторіс.
 */
import { endpoints, type YearRecap } from "@musicdb/contracts/client";
import { useEndpoint, useMe } from "@musicdb/sdk/react";
import { Download, Play, Share2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useMemo } from "react";
import { toast } from "sonner";
import { ArtistLinks } from "@/components/music/common";
import { Button } from "@/components/ui/button";
import { Avatar, Cover } from "@/components/ui/cover";
import { CountUp, Segmented } from "@/components/ui/heading";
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
    <header className="relative px-4 pt-8 pb-6 sm:px-6 sm:pt-10">
      <h1 className="title-display text-[44px] sm:text-[76px]">{t("recap.title", { year: String(year) })}</h1>
      <p className="mt-3 max-w-[60ch] text-[16px] text-fg-2">{t("recap.sub")}</p>
      {years.length > 1 ? <div className="mt-4">{switcher}</div> : null}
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
          <div className="skeleton h-56 rounded-md" />
          <div className="skeleton h-56 rounded-md" />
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
      <div className="max-w-5xl px-4 sm:px-6">
        <Frame title={t("recap.minutesTitle")}>
          <div className="stat-num text-[72px] leading-[0.9] sm:text-[128px]">
            <CountUp value={r.totals.minutes} />
          </div>
          <p className="mt-4 text-[17px]">
            {t("recap.minutesHours", { hours })}
            {hours >= 24 ? <>. {t("recap.minutesDays", { count: Math.floor(hours / 24) })}</> : null}
          </p>
          <p className="mt-1 text-muted">{t("recap.activeDays", { count: r.totals.activeDays })}</p>
        </Frame>

        {r.firstTrack ? (
          <Frame title={t("recap.firstTitle")}>
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() =>
                  playerStore.getState().playContext([r.firstTrack!.track], 0, {
                    type: "profile",
                    name: t("recap.firstTitle"),
                  })
                }
                className="group relative w-28 shrink-0"
                aria-label={`${t("common.play")} ${r.firstTrack.track.title}`}
              >
                <Cover
                  src={r.firstTrack.track.release?.coverUrl}
                  alt=""
                  size={128}
                  seed={r.firstTrack.track.id}
                  className="w-full"
                />
                <PlayBadge />
              </button>
              <div className="min-w-0">
                <Link
                  href={`/track/${r.firstTrack.track.id}`}
                  className="title-display block truncate text-[28px] underline-offset-4 hover:underline sm:text-[36px]"
                >
                  {r.firstTrack.track.title}
                </Link>
                <ArtistLinks artists={r.firstTrack.track.artists} className="block truncate text-fg-2" />
                <p className="mt-2 text-sm text-muted">{dayFmt.format(new Date(r.firstTrack.playedAt))}</p>
              </div>
            </div>
          </Frame>
        ) : null}

        {top ? (
          <Frame title={t("recap.topArtistTitle")}>
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
              <Link href={`/artist/${top.artist.slug}`} className="shrink-0">
                <Avatar src={top.artist.imageUrl} name={top.artist.name} size={176} />
              </Link>
              <div className="min-w-0">
                <Link
                  href={`/artist/${top.artist.slug}`}
                  className="title-display block text-[44px] underline-offset-4 hover:underline sm:text-[64px]"
                >
                  {top.artist.name}
                </Link>
                <p className="mt-2 text-fg-2">
                  {t("recap.topArtistShare", { share: r.topArtistShare, minutes: top.minutes })}
                </p>
              </div>
            </div>
            {r.topArtists.length > 1 ? (
              <>
                <p className="mt-8 mb-2 text-sm text-muted">{t("recap.topArtistsMore")}</p>
                <ol className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
                  {r.topArtists.slice(1).map(({ artist, plays }, i) => (
                    <li key={artist.id}>
                      <Link
                        href={`/artist/${artist.slug}`}
                        className="group flex items-center gap-2.5 py-1.5"
                      >
                        <span className="w-4 font-display text-[15px] font-bold text-subtle">{i + 2}</span>
                        <Avatar src={artist.imageUrl} name={artist.name} size={36} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium group-hover:underline">
                            {artist.name}
                          </span>
                          <span className="block text-xs text-muted">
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

        {r.topTracks.length ? (
          <Frame title={t("recap.topTracksTitle")}>
            <ol>
              {r.topTracks.map(({ track, plays }, i) => (
                <li
                  key={track.id}
                  className="group grid grid-cols-[2rem_3rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-line/60 py-2"
                >
                  <span className="text-right font-display text-[24px] font-bold text-fg-2">{i + 1}</span>
                  <button
                    type="button"
                    className="relative"
                    onClick={() => playTop(i)}
                    aria-label={`${t("common.play")} ${track.title}`}
                  >
                    <Cover src={track.release?.coverUrl} alt="" size={56} seed={track.id} className="w-12" />
                    <PlayBadge small />
                  </button>
                  <span className="min-w-0">
                    <Link href={`/track/${track.id}`} className="block truncate font-medium hover:underline">
                      {track.title}
                    </Link>
                    <ArtistLinks artists={track.artists} className="block truncate text-sm text-muted" />
                  </span>
                  <span className="text-[13px] text-muted tabular-nums">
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

        {r.topGenres.length ? (
          <Frame title={t("recap.genresTitle")}>
            <p className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
              {r.topGenres.map(({ genre, plays }, i) => (
                <Link
                  key={genre.id}
                  href={`/genre/${genre.slug}`}
                  className={cn(
                    "title-display underline-offset-4 hover:underline",
                    i === 0 ? "text-fg" : "text-fg-2",
                  )}
                  style={{ fontSize: `${20 + (plays / r.topGenres[0]!.plays) * 36}px` }}
                >
                  {genre.name}
                </Link>
              ))}
            </p>
            <p className="mt-4 text-muted">{t("recap.genresCount", { count: r.totals.genres })}</p>
          </Frame>
        ) : null}

        <Frame title={t("recap.monthsTitle")}>
          <div
            className="flex h-40 items-end gap-1.5 sm:gap-2"
            role="img"
            aria-label={t("recap.monthsTitle")}
          >
            {r.byMonth.map((min, m) => (
              <div
                key={monthName(m)}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              >
                <div
                  className={cn("w-full", m === peakMonth ? "bg-fg" : "bg-surface-3")}
                  style={{ height: `${Math.max(2, (min / maxMonth) * 100)}%` }}
                  title={`${monthName(m)}: ${min}`}
                />
                <span className="text-[11px] text-subtle">{monthName(m).slice(0, 3)}</span>
              </div>
            ))}
          </div>
          <p className="mt-5 text-[17px]">{t("recap.peakMonth", { month: monthName(peakMonth) })}</p>
          {r.peakDay ? (
            <p className="mt-1 text-muted">
              {t("recap.peakDay", {
                date: dayFmt.format(new Date(`${r.peakDay.date}T12:00:00Z`)),
                count: r.peakDay.plays,
              })}
            </p>
          ) : null}
        </Frame>

        <Frame title={t("recap.discoverTitle")}>
          <dl className="grid gap-6 sm:grid-cols-3">
            <Stat value={r.newArtists} label={t("recap.newArtistsLabel")} />
            <Stat value={r.totals.tracks} label={t("recap.tracksLabel")} />
            <Stat value={r.totals.ratings} label={t("recap.ratingsLabel")} />
          </dl>
        </Frame>

        <Frame title={t("recap.personaTitle")}>
          <p className="title-display text-[48px] sm:text-[80px]">{t(`recap.personas.${r.persona}`)}</p>
          <p className="mt-4 max-w-[52ch] text-[17px] text-fg-2">
            {t(`recap.personaText.${r.persona}`, { value: r.personaValue })}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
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

/**
 * Розділ підсумків — як розворот річного номера журналу: питання ліворуч, відповідь праворуч,
 * розділи відділені тонкою лінією. Без карток, сяйва й анімацій появи.
 */
function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line py-8 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:gap-10 sm:py-10">
      <h2 className="title-display text-[20px] text-fg-2 sm:text-[22px]">{title}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function PlayBadge({ small }: { small?: boolean }) {
  return (
    <span className="absolute inset-0 hidden items-center justify-center rounded-[3px] bg-black/45 group-hover:flex">
      <Play
        className={small ? "size-4 text-white" : "size-6 text-white"}
        fill="currentColor"
        strokeWidth={0}
      />
    </span>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <dd className="stat-num text-[56px] leading-none">
        <CountUp value={value} />
      </dd>
      <dt className="mt-2 text-sm text-muted">{label}</dt>
    </div>
  );
}
