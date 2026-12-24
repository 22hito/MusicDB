"use client";
/**
 * «Машина часу»: сцена перевдягається в обране десятиліття — кольори, шрифт року й носій, на якому тоді
 * слухали музику (платівка, приймач, касета, диск, плеєр, телефон) з головною піснею року на ньому.
 * Під сценою — шкала всіх років каталогу; нижче — пісні, жанри, альбоми й виконавці цього часу.
 * Рік і десятиліття — в адресі сторінки.
 */
import { type Era, endpoints, type Timeline, type Track } from "@musicdb/contracts/client";
import { useEndpoint } from "@musicdb/sdk/react";
import { ChevronLeft, ChevronRight, Pause, Play, Radio } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type CSSProperties, Suspense, useMemo, useState } from "react";
import { ArtistCard, ReleaseCard } from "@/components/music/cards";
import { TrackList } from "@/components/music/track-list";
import { Device } from "@/components/time-machine/device";
import { eraText, lookOf } from "@/components/time-machine/eras";
import { Ruler } from "@/components/time-machine/ruler";
import Link from "@/components/ui/link";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { GenreName } from "@/lib/genre-name";
import { useI18n, useT } from "@/lib/i18n";
import { sized } from "@/lib/image";
import { rem } from "@/lib/rem";
import { playerStore, usePlayer } from "@/player/store";

export function TimeMachineView() {
  return (
    <Suspense>
      <TimeMachine />
    </Suspense>
  );
}

type Selection = { decade: number; year: number | null };

function TimeMachine() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { data } = useEndpoint(endpoints.discover.timeline);
  const timeline = data as Timeline | undefined;

  // Початковий вибір: з адреси, інакше — рік, у якому найбільше пісень.
  const selection = useMemo<Selection | null>(() => {
    if (!timeline?.decades.length) return null;
    const year = Number(params.get("year"));
    if (year > 1900) return { decade: Math.floor(year / 10) * 10, year };
    const decade = Number(params.get("decade"));
    if (decade >= 1900 && decade % 10 === 0) return { decade, year: null };
    const best = timeline.decades
      .flatMap((d) => d.years)
      .reduce((a, b) => (b.tracks > a.tracks ? b : a), { year: 0, tracks: -1 });
    return { decade: Math.floor(best.year / 10) * 10, year: best.year };
  }, [timeline, params]);

  const select = (s: Selection) =>
    router.replace(`${pathname}?${s.year ? `year=${s.year}` : `decade=${s.decade}`}`, { scroll: false });

  const allYears = useMemo(
    () => timeline?.decades.flatMap((d) => d.years.map((y) => y.year)) ?? [],
    [timeline],
  );
  const step = (dir: 1 | -1) => {
    if (!selection?.year) return;
    const i = allYears.indexOf(selection.year);
    const next = allYears[i + dir];
    if (next) select({ decade: Math.floor(next / 10) * 10, year: next });
  };

  const from = selection ? (selection.year ?? selection.decade) : null;
  const to = selection ? (selection.year ?? selection.decade + 9) : null;
  const era = useEndpoint(
    endpoints.discover.era,
    { params: { from: from ?? 2000, to: to ?? 2000 } },
    { enabled: from !== null },
  );
  const info = era.data as Era | undefined;
  const label = selection?.year
    ? String(selection.year)
    : t("timeMachine.decade", { decade: String(selection?.decade ?? "") });

  const context = { type: "era" as const, id: `${from}-${to}`, name: label };
  const active = usePlayer((s) => s.context?.type === "era" && s.context.id === context.id);
  const playing = usePlayer((s) => s.status === "playing" || s.status === "loading") && active;
  const current = usePlayer((s) => s.current?.track);
  const look = lookOf(selection?.decade ?? 2010);
  // На носії — пісня, що грає з цієї епохи, а доки тихо — головна пісня року (бажано з обкладинкою).
  const star =
    active && current ? current : (info?.tracks.find((x) => x.release?.coverUrl) ?? info?.tracks[0]);
  const song = {
    title: star?.title ?? "",
    artist: star?.artists[0]?.name ?? "",
    cover: sized(star?.release?.coverUrl, 480) ?? null,
    year: label,
  };
  const listen = () => {
    if (active) playerStore.getState().togglePlay();
    else if (info?.tracks.length) playerStore.getState().playContext(info.tracks, 0, context);
  };
  const genreTotal = info?.genres.reduce((n, g) => n + g.tracks, 0) ?? 0;

  return (
    <div className="pb-10">
      <section
        className="era-stage px-4 pt-5 pb-3 sm:px-6"
        style={{ "--tb": look.bg, "--ti": look.ink, "--ta": look.accent } as CSSProperties}
      >
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h1 className="text-[17px] font-semibold">{t("nav.timeMachine")}</h1>
          {selection?.year ? (
            <span className="flex gap-2">
              <StepButton label={t("timeMachine.prev")} onClick={() => step(-1)}>
                <ChevronLeft className="size-5" />
              </StepButton>
              <StepButton label={t("timeMachine.next")} onClick={() => step(1)}>
                <ChevronRight className="size-5" />
              </StepButton>
            </span>
          ) : null}
        </div>
        <div className="grid items-center gap-x-8 gap-y-4 lg:min-h-[400px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0 max-lg:order-2">
            <div className="flex items-center gap-2 sm:gap-3">
              <span className={cn("era-year", `era-${look.font}`, !selection?.year && "is-decade")}>
                {selection ? label : " "}
              </span>
            </div>
            <p className="mt-3 max-w-[48ch] text-[15px] leading-relaxed text-pretty sm:text-[17px] lg:min-h-[5.2em]">
              {selection ? eraText(selection.decade, locale) : ""}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={listen}
                disabled={!info?.tracks.length}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--ti)] px-6 text-[15px] font-semibold text-[var(--tb)] transition-transform active:scale-[0.97] disabled:opacity-50"
              >
                {playing ? (
                  <Pause className="size-4" fill="currentColor" />
                ) : (
                  <Play className="size-4" fill="currentColor" />
                )}
                {playing ? t("common.pause") : t("timeMachine.playYear", { period: label })}
              </button>
              {selection ? <RadioButton decade={selection.decade} /> : null}
            </div>
          </div>
          <div className="mx-auto w-full max-w-[250px] sm:max-w-[380px] lg:max-w-[480px]">
            <div key={look.device} className="era-in aspect-[480/400]">
              {selection ? <Device kind={look.device} song={song} playing={playing} /> : null}
            </div>
            <p className="mt-2 truncate text-center text-[14px]">
              {star ? (
                <>
                  <Link href={`/track/${star.id}`} className="font-semibold hover:underline">
                    {star.title}
                  </Link>
                  {" — "}
                  {star.artists.map((a) => a.name).join(", ")}
                </>
              ) : (
                " "
              )}
            </p>
          </div>
        </div>
        <div className="mt-6">
          {timeline?.decades.length && selection ? (
            <Ruler
              timeline={timeline}
              year={selection.year}
              decade={selection.decade}
              onYear={(year) => select({ decade: Math.floor(year / 10) * 10, year })}
              onDecade={(decade) => select({ decade, year: null })}
            />
          ) : (
            <div className="h-[128px]" />
          )}
        </div>
      </section>

      {info && info.trackCount === 0 ? (
        <p className="px-6 py-14 text-center text-muted">{t("timeMachine.empty")}</p>
      ) : null}

      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:px-0 wide:gap-x-16 wide:grid-cols-[minmax(0,1500px)_minmax(320px,440px)]">
        {info?.tracks.length ? (
          <section className="mt-8 min-w-0 px-2 sm:px-4">
            <h2 className="serif-title mb-2 flex flex-wrap items-baseline gap-x-3 px-2 text-[24px]">
              {t("timeMachine.top", { period: label })}
              <span className="font-sans text-[15px] font-normal text-muted">
                {t("timeMachine.outOf", { count: info.trackCount })}
              </span>
            </h2>
            <TrackList items={info.tracks.slice(0, 15).map((track) => ({ track }))} context={context} />
          </section>
        ) : null}

        {info?.genres.length ? (
          <section className="mt-8 px-4 sm:px-6 lg:pl-0">
            <h2 className="serif-title mb-3 text-[24px]">{t("timeMachine.sounded")}</h2>
            <ul>
              {info.genres.map((g, i) => (
                <li key={g.id}>
                  <Link
                    href={`/catalog?genre=${g.slug}&decade=${selection?.decade ?? ""}`}
                    className="group flex items-baseline justify-between gap-3 border-b border-line/60 py-1.5"
                    title={t("release.songs", { count: g.tracks })}
                  >
                    {/* Кегль — частка жанру: перший видно здалеку, десятий — дрібний. */}
                    <span
                      className="serif-title min-w-0 truncate leading-tight group-hover:text-accent"
                      style={{
                        fontSize: rem(15 + Math.sqrt(g.tracks / Math.max(1, info.genres[0]!.tracks)) * 17),
                      }}
                    >
                      <GenreName name={g.name} />
                    </span>
                    <span className="shrink-0 text-[14px] text-muted tabular-nums">
                      {Math.max(1, Math.round((g.tracks / Math.max(1, genreTotal)) * 100))}%
                    </span>
                    <span className="sr-only">{i + 1}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {info?.releases.length ? (
        <section className="mt-10">
          <h2 className="serif-title mb-1 px-4 text-[24px] sm:px-6">{t("timeMachine.albums")}</h2>
          <div className="grid grid-cols-2 px-2.5 sm:grid-cols-3 sm:px-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 wide:grid-cols-8 ultra:grid-cols-10">
            {info.releases.map((r) => (
              <ReleaseCard key={r.id} release={r} />
            ))}
          </div>
        </section>
      ) : null}

      {info?.artists.length ? (
        <section className="mt-8">
          <h2 className="serif-title mb-1 px-4 text-[24px] sm:px-6">{t("timeMachine.artists")}</h2>
          <div className="grid grid-cols-2 px-2.5 sm:grid-cols-3 sm:px-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 wide:grid-cols-8 ultra:grid-cols-10">
            {info.artists.slice(0, 6).map((a) => (
              <ArtistCard key={a.id} artist={a} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function StepButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-full border-2 border-current transition-transform active:scale-[0.94]"
    >
      {children}
    </button>
  );
}

function RadioButton({ decade }: { decade: number }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className="inline-flex h-12 items-center gap-2 rounded-full border-2 border-current px-5 text-[15px] font-semibold transition-transform active:scale-[0.97] disabled:opacity-60"
      onClick={async () => {
        setBusy(true);
        try {
          const seed = Math.random().toString(36).slice(2, 10);
          const res = await api.tracks.browse({ query: { decade, sort: "random", seed, limit: 100 } });
          if (res.items.length)
            playerStore.getState().playContext(res.items as Track[], 0, {
              type: "era",
              id: `radio-${decade}`,
              name: t("timeMachine.radioDecade", { decade: String(decade) }),
            });
        } finally {
          setBusy(false);
        }
      }}
    >
      <Radio className="size-4" /> {t("timeMachine.radioDecade", { decade: String(decade) })}
    </button>
  );
}
