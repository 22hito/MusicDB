"use client";
/**
 * Релізи: «Нові» (що щойно вийшло, по днях), «Скоро» (анонси афішними рядками по місяцях),
 * «Календар» (нічне небо місяця: вийшле — тепле, анонсоване — місячне) і сторінка анонсу з відліком.
 */
import {
  type Announcement,
  type CalendarDay,
  endpoints,
  type Release,
  type ReleaseType,
} from "@musicdb/contracts/client";
import { useEndpoint, useInfiniteEndpoint, useMe } from "@musicdb/sdk/react";
import { ChevronLeft, ChevronRight, ExternalLink, Headphones } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ReleaseCard } from "@/components/music/cards";
import { ArtistLinks } from "@/components/music/common";
import {
  AnnouncementCard,
  AnnouncementCover,
  announcementHref,
  DateRow,
  RemindButton,
} from "@/components/releases/announcement";
import {
  dayParts,
  daysUntil,
  formatLongDate,
  localDate,
  monthIso,
  todayIso,
} from "@/components/releases/dates";
import { OwlCountdown } from "@/components/releases/owl-countdown";
import { Button, Spinner } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import { Segmented } from "@/components/ui/heading";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";
import { sized } from "@/lib/image";

// ─── Шапка розділу з вкладками ─────────────────────────────────────────────

export function ReleasesHeader() {
  const { t } = useI18n();
  const pathname = usePathname();
  const tabs = [
    { href: "/releases", label: t("releases.tabNew"), active: pathname === "/releases", tone: "signal" },
    {
      href: "/releases/upcoming",
      label: t("releases.tabUpcoming"),
      active: pathname.startsWith("/releases/upcoming"),
      tone: "moon",
    },
    {
      href: "/releases/calendar",
      label: t("releases.tabCalendar"),
      active: pathname.startsWith("/releases/calendar"),
      tone: "moon",
    },
  ];
  return (
    <div className="px-4 pt-3 sm:px-6">
      <div className="flex items-center gap-3">
        <span className="onair-dot" aria-hidden />
        <span className="kicker text-muted">{t("releases.onAir")}</span>
        <span className="h-px flex-1 bg-line" />
      </div>
      <nav className="mt-3 flex gap-1 overflow-x-auto no-scrollbar" aria-label={t("releases.title")}>
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={cn(
              "cond relative px-3 pb-2 text-[22px] font-medium tracking-wide uppercase transition-colors sm:text-[28px]",
              tab.active ? "text-fg" : "text-subtle hover:text-fg-2",
            )}
          >
            {tab.label}
            <span
              className={cn(
                "absolute inset-x-3 bottom-0 h-[3px] rounded-full transition-transform duration-500 ease-[var(--ease-out-expo)]",
                tab.tone === "signal" ? "signal-grad" : "moon-grad",
                tab.active ? "scale-x-100" : "scale-x-0",
              )}
            />
          </Link>
        ))}
      </nav>
    </div>
  );
}

function Intro({ title, sub, aside }: { title: string; sub: string; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 px-4 pt-6 pb-4 sm:px-6">
      <div className="max-w-2xl">
        <h1 className="serif-title text-[34px] leading-[1.05] text-balance sm:text-[48px]">{title}</h1>
        <p className="mt-2 text-[15px] text-muted">{sub}</p>
      </div>
      {aside}
    </div>
  );
}

function LoadMore({ onMore, loading }: { onMore: () => void; loading: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && onMore(), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [onMore]);
  return (
    <div ref={ref} className="flex h-16 items-center justify-center">
      {loading ? <Spinner /> : null}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="mx-4 my-10 flex flex-col items-center gap-4 rounded-2xl border border-dashed border-line px-6 py-12 text-center sm:mx-6">
      <OwlCountdown date={todayIso()} precision="month" className="w-36 opacity-80" />
      <p className="max-w-md text-muted">{text}</p>
    </div>
  );
}

// ─── Нові ──────────────────────────────────────────────────────────────────

const TYPES: (ReleaseType | "all")[] = ["all", "album", "ep", "single"];

export function NewReleasesView() {
  const { t, locale } = useI18n();
  const [type, setType] = useState<ReleaseType | "all">("all");
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const list = useInfiniteEndpoint(endpoints.releases.newReleases, {
    query: { limit: 36, days: Number(days), ...(type === "all" ? {} : { type }) },
  });
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items as Release[]) ?? [], [list.data]);
  const groups = useMemo(() => {
    const map = new Map<string, Release[]>();
    for (const r of items) {
      const key = r.releaseDate ?? "";
      map.set(key, [...(map.get(key) ?? []), r]);
    }
    return [...map.entries()];
  }, [items]);

  const dayTitle = (iso: string) => {
    const d = daysUntil(iso);
    if (d === 0) return t("releases.today");
    if (d === -1) return t("releases.yesterday");
    return t("releases.daysAgo", { count: -d });
  };

  return (
    <div>
      <ReleasesHeader />
      <Intro
        title={t("releases.newTitle")}
        sub={t("releases.newSub")}
        aside={
          <div className="flex flex-wrap gap-2">
            <Segmented
              value={type}
              onChange={setType}
              options={TYPES.map((v) => ({
                value: v,
                label: v === "all" ? t("releases.typeAll") : t(`release.${v}`),
              }))}
            />
            <Segmented
              value={days}
              onChange={setDays}
              options={[
                { value: "7", label: t("releases.period7") },
                { value: "30", label: t("releases.period30") },
                { value: "90", label: t("releases.period90") },
              ]}
            />
          </div>
        }
      />
      {list.isLoading ? (
        <div className="flex h-40 items-center justify-center">
          <Spinner />
        </div>
      ) : null}
      {!list.isLoading && items.length === 0 ? <Empty text={t("releases.emptyNew")} /> : null}
      <div className="space-y-8 px-4 sm:px-6">
        {groups.map(([day, rels]) => {
          const p = day ? dayParts(day, locale) : null;
          return (
            <section key={day} className="grid gap-3 md:grid-cols-[120px_1fr] md:gap-6">
              <header className="md:sticky md:top-20 md:self-start">
                <div className="flex items-baseline gap-2 md:flex-col md:gap-0">
                  <span className="cond text-[40px] leading-none font-semibold md:text-[64px]">{p?.day}</span>
                  <span className="kicker text-muted">
                    {p?.month} · {p?.weekday}
                  </span>
                </div>
                <div className="mt-1 text-[12.5px] text-subtle">{day ? dayTitle(day) : ""}</div>
                <div className="rule-grow mt-3 hidden h-[3px] w-16 rounded-full signal-grad md:block" />
              </header>
              <div className="-mx-2.5 grid grid-cols-2 sm:-mx-3 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-7">
                {rels.map((r) => (
                  <ReleaseCard key={r.id} release={r} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
      {list.hasNextPage ? (
        <LoadMore onMore={() => void list.fetchNextPage()} loading={list.isFetchingNextPage} />
      ) : null}
    </div>
  );
}

// ─── Скоро ─────────────────────────────────────────────────────────────────

export function UpcomingView() {
  const { t, locale } = useI18n();
  const me = useMe().data;
  const [scope, setScope] = useState<"all" | "following" | "reminded">("all");
  const [type, setType] = useState<ReleaseType | "all">("all");
  const list = useInfiniteEndpoint(endpoints.announcements.list, {
    query: { limit: 40, scope, ...(type === "all" ? {} : { type }) },
  });
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items as Announcement[]) ?? [], [list.data]);
  const months = useMemo(() => {
    const map = new Map<string, Announcement[]>();
    for (const a of items) {
      const key = a.releaseDate.slice(0, 7);
      map.set(key, [...(map.get(key) ?? []), a]);
    }
    return [...map.entries()];
  }, [items]);
  const next = items.find((a) => a.datePrecision === "day");

  return (
    <div>
      <ReleasesHeader />
      <div className="grid gap-6 px-4 pt-6 pb-2 sm:px-6 lg:grid-cols-[1fr_minmax(280px,380px)]">
        <div>
          <h1 className="serif-title text-[34px] leading-[1.05] text-balance sm:text-[48px]">
            {t("releases.upcomingTitle")}
          </h1>
          <p className="mt-2 max-w-xl text-[15px] text-muted">{t("releases.upcomingSub")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {me ? (
              <Segmented
                value={scope}
                onChange={setScope}
                options={[
                  { value: "all", label: t("releases.scopeAll") },
                  { value: "following", label: t("releases.scopeFollowing") },
                  { value: "reminded", label: t("releases.scopeReminded") },
                ]}
              />
            ) : null}
            <Segmented
              value={type}
              onChange={setType}
              options={TYPES.map((v) => ({
                value: v,
                label: v === "all" ? t("releases.typeAll") : t(`release.${v}`),
              }))}
            />
          </div>
        </div>
        {next ? (
          <Link
            href={announcementHref(next)}
            className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-moon/25 bg-[color-mix(in_srgb,var(--color-moon-deep)_22%,var(--n-surface-1))] p-4"
          >
            <OwlCountdown date={next.releaseDate} className="w-32 shrink-0 sm:w-36" />
            <div className="min-w-0">
              <div className="kicker text-[11px] text-moon">{t("releases.nextUp")}</div>
              <div className="serif-title mt-1 line-clamp-2 text-[20px] leading-tight">{next.title}</div>
              <div className="truncate text-[13px] text-muted">{next.artistCredit}</div>
              <div className="cond mt-1 text-[13px] text-fg-2">
                {formatLongDate(next.releaseDate, locale)}
              </div>
            </div>
          </Link>
        ) : null}
      </div>

      {list.isLoading ? (
        <div className="flex h-40 items-center justify-center">
          <Spinner />
        </div>
      ) : null}
      {!list.isLoading && items.length === 0 ? (
        <Empty
          text={
            scope === "following"
              ? t("releases.emptyFollowing")
              : scope === "reminded"
                ? t("releases.emptyReminded")
                : t("releases.emptyUpcoming")
          }
        />
      ) : null}

      <div className="space-y-10 px-2 pt-4 sm:px-4">
        {months.map(([month, anns]) => (
          <section key={month}>
            <header className="sticky top-14 z-10 flex items-center gap-4 bg-bg/80 px-2 py-2 backdrop-blur sm:px-4">
              <h2 className="serif-title text-[26px] capitalize sm:text-[32px]">
                {new Intl.DateTimeFormat(locale, { month: "long" }).format(localDate(`${month}-01`))}
              </h2>
              <span className="cond text-[22px] text-subtle sm:text-[28px]">{month.slice(0, 4)}</span>
              <span className="rule-grow h-px flex-1 moon-grad" />
              <span className="kicker text-subtle">{anns.length}</span>
            </header>
            <div>
              {anns.map((a, i) => (
                <DateRow key={a.id} a={a} index={i} />
              ))}
            </div>
          </section>
        ))}
      </div>
      {list.hasNextPage ? (
        <LoadMore onMore={() => void list.fetchNextPage()} loading={list.isFetchingNextPage} />
      ) : null}
      <p className="px-4 pt-8 text-center text-[12.5px] text-subtle sm:px-6">{t("releases.autoNote")}</p>
    </div>
  );
}

// ─── Календар ──────────────────────────────────────────────────────────────

function shiftMonth(month: string, by: number) {
  const d = localDate(`${month}-01`);
  d.setMonth(d.getMonth() + by);
  return monthIso(d);
}

export function CalendarView() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const search = useSearchParams();
  const month = /^\d{4}-\d{2}$/.test(search.get("m") ?? "") ? search.get("m")! : todayIso().slice(0, 7);
  const today = todayIso();
  const [selected, setSelected] = useState<string | null>(null);
  const { data, isLoading } = useEndpoint(endpoints.releases.calendar, { query: { month } });

  const byDay = useMemo(() => new Map((data?.days ?? []).map((d) => [d.date, d])), [data]);
  const first = localDate(`${month}-01`);
  const lead = (first.getDay() + 6) % 7; // тиждень з понеділка
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => i + 1)];
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: "short" }).format(new Date(2024, 0, 1 + i)),
  );

  useEffect(() => {
    // Новий місяць — виділяємо сьогодні (якщо воно тут) або перший день з подіями.
    const inMonth = today.startsWith(month);
    setSelected(inMonth ? today : (data?.days[0]?.date ?? null));
  }, [month, today, data]);

  const go = (by: number) =>
    router.replace(`/releases/calendar?m=${shiftMonth(month, by)}`, { scroll: false });
  const day = selected ? byDay.get(selected) : undefined;

  return (
    <div>
      <ReleasesHeader />
      <Intro title={t("releases.calendarTitle")} sub={t("releases.calendarSub")} />
      <div className="grid gap-6 px-4 sm:px-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="grain relative overflow-hidden rounded-2xl border border-line bg-[radial-gradient(120%_80%_at_80%_-10%,color-mix(in_srgb,var(--color-moon-deep)_45%,transparent),transparent_60%),var(--n-surface-1)] p-3 sm:p-5">
          <div className="flex items-center justify-between gap-3 pb-3">
            <button
              type="button"
              onClick={() => go(-1)}
              className="flex size-10 items-center justify-center rounded-full border border-line hover:border-moon hover:text-moon"
              aria-label={t("releases.prevMonth")}
            >
              <ChevronLeft className="size-5" />
            </button>
            <h2 className="serif-title flex items-baseline gap-3 text-center text-[24px] capitalize sm:text-[32px]">
              {new Intl.DateTimeFormat(locale, { month: "long" }).format(first)}
              <span className="cond text-subtle">{first.getFullYear()}</span>
            </h2>
            <button
              type="button"
              onClick={() => go(1)}
              className="flex size-10 items-center justify-center rounded-full border border-line hover:border-moon hover:text-moon"
              aria-label={t("releases.nextMonth")}
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {weekdays.map((w) => (
              <div key={w} className="kicker pb-1 text-center text-[10.5px] text-subtle">
                {w}
              </div>
            ))}
            {cells.map((n, i) => {
              if (n === null) return <div key={`x${i}`} />;
              const iso = `${month}-${String(n).padStart(2, "0")}`;
              return (
                <CalendarCell
                  key={iso}
                  n={n}
                  day={byDay.get(iso)}
                  today={iso === today}
                  past={iso < today}
                  selected={iso === selected}
                  onSelect={() => setSelected(iso)}
                />
              );
            })}
          </div>
          {isLoading ? (
            <div className="absolute inset-0 flex items-center justify-center bg-bg/30">
              <Spinner />
            </div>
          ) : null}
        </section>

        <aside className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          {selected ? (
            <>
              <div className="flex items-baseline gap-3 pb-2">
                <span className="cond text-[56px] leading-none font-semibold">
                  {dayParts(selected, locale).day}
                </span>
                <div>
                  <div className="kicker text-muted">
                    {dayParts(selected, locale).monthLong} · {dayParts(selected, locale).weekday}
                  </div>
                  <div className="text-[13px] text-subtle">
                    {selected === today ? t("releases.today") : formatLongDate(selected, locale)}
                  </div>
                </div>
              </div>
              {!day || (day.releases.length === 0 && day.announcements.length === 0) ? (
                <p className="py-8 text-muted">{t("releases.nothingThisDay")}</p>
              ) : (
                <div className="space-y-1">
                  {day.announcements.map((a) => (
                    <DateRow key={a.id} a={a} compact />
                  ))}
                  {day.releases.map((r) => (
                    <Link
                      key={r.id}
                      href={`/album/${r.id}`}
                      className="group flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-1"
                    >
                      <Cover
                        src={r.coverUrl}
                        alt={r.title}
                        size={96}
                        seed={r.id}
                        className="size-14 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="kicker text-[10.5px] text-accent">
                          {t("releases.out")} · {t(`release.${r.type}`)}
                        </div>
                        <div className="truncate font-semibold group-hover:text-accent">{r.title}</div>
                        <div className="truncate text-[13px] text-muted">
                          {r.artists.map((x) => x.name).join(", ")}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="py-8 text-muted">{t("releases.pickDay")}</p>
          )}
          {data?.monthOnly.length ? (
            <div className="mt-6">
              <div className="kicker pb-2 text-[11px] text-moon">{t("releases.monthOnly")}</div>
              {data.monthOnly.map((a) => (
                <DateRow key={a.id} a={a} compact />
              ))}
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function CalendarCell({
  n,
  day,
  today,
  past,
  selected,
  onSelect,
}: {
  n: number;
  day: CalendarDay | undefined;
  today: boolean;
  past: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const covers = [
    ...(day?.announcements.map((a) => ({
      id: a.id,
      src: a.coverUrl ?? a.artistImage,
      tone: "moon" as const,
    })) ?? []),
    ...(day?.releases.map((r) => ({ id: r.id, src: r.coverUrl, tone: "warm" as const })) ?? []),
  ];
  const count = covers.length;
  const hasUpcoming = (day?.announcements.length ?? 0) > 0;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "group relative flex aspect-square min-w-0 flex-col items-start overflow-hidden rounded-lg border p-1 text-left transition-all duration-300 sm:aspect-[1/1.05] sm:p-1.5",
        selected
          ? "border-moon bg-surface-2 shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-moon)_25%,transparent)]"
          : "border-line/50 hover:border-line-strong hover:bg-surface-2/60",
        past && !count && "opacity-50",
      )}
    >
      <span
        className={cn(
          "cond relative z-10 flex size-6 items-center justify-center rounded-full text-[13px] font-medium sm:text-[15px]",
          today && "bg-moon text-bg",
        )}
      >
        {n}
      </span>
      {count ? (
        <div className="absolute inset-x-1 bottom-1 flex justify-center sm:inset-x-2 sm:bottom-2">
          {covers.slice(0, 3).map((c, i) => {
            const url = sized(c.src, 96);
            return (
              <span
                key={c.id}
                className={cn(
                  "relative block aspect-square w-[52%] overflow-hidden rounded-[4px] shadow-[0_6px_14px_-6px_rgba(0,0,0,0.9)] ring-1 transition-transform duration-300 group-hover:-translate-y-0.5",
                  c.tone === "moon" ? "ring-moon/60" : "ring-accent/50",
                  i > 0 && "-ml-[22%]",
                )}
                style={{ transform: `rotate(${(i - 1) * 7}deg)`, zIndex: 3 - i }}
              >
                {url ? (
                  <img src={url} alt="" className="size-full object-cover" loading="lazy" />
                ) : (
                  <span className={cn("block size-full", c.tone === "moon" ? "moon-grad" : "signal-grad")} />
                )}
              </span>
            );
          })}
        </div>
      ) : null}
      {count > 3 ? (
        <span className="cond absolute top-1 right-1 z-10 text-[10.5px] text-muted sm:top-1.5 sm:right-1.5">
          +{count - 3}
        </span>
      ) : null}
      {hasUpcoming ? (
        <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-moon sm:hidden" aria-hidden />
      ) : null}
    </button>
  );
}

// ─── Сторінка анонсу ───────────────────────────────────────────────────────

export function AnnouncementView({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const { data, isLoading, error } = useEndpoint(endpoints.announcements.get, { params: { id } });
  if (isLoading)
    return (
      <div className="flex h-80 items-center justify-center">
        <Spinner />
      </div>
    );
  if (error || !data) return <p className="p-10 text-center text-muted">{t("common.error")}</p>;
  const a = data;
  const released = a.status === "released";
  const backdrop = sized(a.coverUrl ?? a.artistImage, 600);
  return (
    <div>
      <ReleasesHeader />
      <section className="relative mx-4 mt-4 overflow-hidden rounded-3xl border border-line sm:mx-6">
        {backdrop ? (
          <div className="duotone absolute inset-0" data-tone="moon" aria-hidden>
            <img src={backdrop} alt="" className="size-full scale-110 object-cover blur-[2px]" />
          </div>
        ) : (
          <div className="moon-grad absolute inset-0" aria-hidden />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/70 to-bg/20" aria-hidden />
        <div className="grain relative grid gap-6 p-5 sm:p-8 md:grid-cols-[minmax(200px,320px)_1fr] md:items-end md:gap-10">
          <div className="[container-type:inline-size] mx-auto w-full max-w-[300px] md:mx-0">
            <AnnouncementCover
              a={a}
              size={600}
              rounded="lg"
              className="w-full shadow-[0_30px_60px_-20px_rgba(0,0,0,0.9)]"
            />
          </div>
          <div className="min-w-0">
            <div className="kicker text-moon">
              {t(`release.${a.type}`)} · {released ? t("releases.released") : t("releases.announced")}
            </div>
            <h1 className="serif-title mt-2 text-[34px] leading-[1.05] text-balance sm:text-[56px]">
              {a.title}
            </h1>
            <div className="mt-2 text-[17px] font-semibold">
              {a.artists.length ? <ArtistLinks artists={a.artists} /> : a.artistCredit}
            </div>
            <div className="cond mt-1 text-[18px] text-fg-2">
              {formatLongDate(a.releaseDate, locale, a.datePrecision)}
              {a.datePrecision !== "day" ? (
                <span className="ml-2 text-[13px] text-subtle">{t("releases.monthOnly")}</span>
              ) : null}
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-5">
              <OwlCountdown
                date={a.releaseDate}
                precision={a.datePrecision}
                released={released}
                className="w-48 sm:w-56"
                title={t("releases.countdownTitle")}
              />
              <div className="flex flex-col gap-2">
                {released && a.release ? (
                  <Button variant="accent" size="lg" asChild>
                    <Link href={`/album/${a.release.id}`}>
                      <Headphones className="size-4" />
                      {t("releases.listen")}
                    </Link>
                  </Button>
                ) : (
                  <RemindButton a={a} size="lg" />
                )}
                {a.reminderCount > 0 ? (
                  <span className="text-[13px] text-muted">
                    {t("releases.waiting", { count: a.reminderCount })}
                  </span>
                ) : null}
              </div>
            </div>
            {a.sourceUrl ? (
              <a
                href={a.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] text-subtle hover:text-fg"
              >
                {t("releases.source")}:{" "}
                {a.source === "listenbrainz"
                  ? "MusicBrainz"
                  : a.source === "itunes"
                    ? "Apple Music"
                    : "Deezer"}
                <ExternalLink className="size-3" />
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {a.moreUpcoming.length ? (
        <section className="px-4 pt-10 sm:px-6">
          <div className="mb-3 flex items-center gap-4">
            <h2 className="serif-title text-[24px]">{t("releases.moreFromArtist")}</h2>
            <span className="rule-grow h-px flex-1 moon-grad" />
          </div>
          <div className="-mx-2.5 grid grid-cols-2 sm:-mx-3 sm:grid-cols-3 lg:grid-cols-5">
            {a.moreUpcoming.map((m) => (
              <AnnouncementCard key={m.id} a={m} />
            ))}
          </div>
        </section>
      ) : null}
      <p className="px-4 pt-10 text-center text-[12.5px] text-subtle sm:px-6">{t("releases.autoNote")}</p>
    </div>
  );
}
