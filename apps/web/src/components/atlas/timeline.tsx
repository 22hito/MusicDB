"use client";
/**
 * Хронологія-партитура: уся історія на одному екрані, без прокрутки вбік. Рядок — родина, стовпчик —
 * десятиліття, нота — піджанр. Стовпчик можна натиснути, протягнути пальцем чи гортати стрілками; під
 * партитурою — картки цього часу з прикладами. Назва родини ліворуч лишає в партитурі тільки її ноти.
 */
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ERAS, eraOf } from "@/atlas/eras";
import { useAtlas } from "@/atlas/hooks";
import { findExample } from "@/atlas/play";
import { Button, IconButton } from "@/components/ui/button";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";
import { rem } from "@/lib/rem";
import { playerStore } from "@/player/store";
import { SongButton } from "./song-button";

export function Timeline() {
  const { t, locale } = useI18n();
  const { allSubgenres, families } = useAtlas();
  const [era, setEra] = useState<number>(1970);
  const [family, setFamily] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cols = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const byEra = useMemo(() => {
    const map = new Map<number, typeof allSubgenres>(ERAS.map((e) => [e.start, []]));
    for (const s of allSubgenres) map.get(eraOf(s.year))!.push(s);
    return map;
  }, [allSubgenres]);

  const index = ERAS.findIndex((e) => e.start === era);
  const info = ERAS[index]!;
  const shown = (byEra.get(era) ?? []).filter((s) => !family || s.family.slug === family);
  const songs = shown.flatMap((s) => {
    const ex = s.family.examples.find((e) => e.sub === s.slug);
    return ex ? [ex] : [];
  });
  const label = (start: number) =>
    start < 1900 ? t("atlas.before1900") : t("atlas.decade", { n: String(start) });
  const step = (by: number) => {
    const next = ERAS[Math.max(0, Math.min(ERAS.length - 1, index + by))];
    if (next) setEra(next.start);
  };

  const at = (e: PointerEvent) => {
    const r = cols.current?.getBoundingClientRect();
    if (!r) return;
    const i = Math.floor(((e.clientX - r.left) / r.width) * ERAS.length);
    const hit = ERAS[Math.max(0, Math.min(ERAS.length - 1, i))];
    if (hit) setEra(hit.start);
  };
  const onKey = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1, End: 99, Home: -99 }[e.key];
    if (!by) return;
    e.preventDefault();
    step(by);
  };

  const listen = async () => {
    setBusy(true);
    try {
      const found = (await Promise.all(songs.map((s) => findExample(s)))).filter((x) => x !== null);
      if (found.length) playerStore.getState().playContext(found, 0, { type: "genre", name: label(era) });
      else toast(t("atlas.playFailed"));
    } catch {
      toast(t("atlas.playFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="grid gap-x-4 lg:grid-cols-[180px_minmax(0,1fr)]">
        {/* Назви родин: на телефоні для них немає місця, там родину видно на картці. */}
        <ul className="hidden lg:block" aria-label={t("atlas.filterFamily")}>
          {families.map((f) => (
            <li key={f.slug}>
              <button
                type="button"
                aria-pressed={family === f.slug}
                onClick={() => setFamily((v) => (v === f.slug ? null : f.slug))}
                className={cn(
                  "atlas-hue flex h-[26px] w-full items-center justify-end gap-2 truncate rounded text-[13.5px] transition-colors",
                  family === f.slug
                    ? "font-semibold text-fg"
                    : family
                      ? "text-subtle hover:text-fg"
                      : "text-muted hover:text-fg",
                )}
                style={{ "--h": f.hue } as CSSProperties}
              >
                <span className="truncate">{f.name}</span>
                <span className="size-2 shrink-0 rounded-full bg-[var(--c)]" aria-hidden />
              </button>
            </li>
          ))}
        </ul>

        <div
          ref={cols}
          role="slider"
          tabIndex={0}
          aria-label={t("atlas.pickDecade")}
          aria-valuemin={0}
          aria-valuemax={ERAS.length - 1}
          aria-valuenow={index}
          aria-valuetext={label(era)}
          onKeyDown={onKey}
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            at(e);
          }}
          onPointerMove={(e) => dragging.current && at(e)}
          onPointerUp={() => {
            dragging.current = false;
          }}
          onPointerCancel={() => {
            dragging.current = false;
          }}
          className="relative grid cursor-pointer touch-pan-y rounded-xl outline-offset-4 select-none"
          style={{ gridTemplateColumns: `repeat(${ERAS.length}, minmax(0, 1fr))` }}
        >
          {/* Лінійки нотного стану: по одній на родину. */}
          <div className="pointer-events-none absolute inset-x-0 top-0" aria-hidden>
            {families.map((f) => (
              <div key={f.slug} className="flex h-[26px] items-center">
                <span className={cn("h-px w-full", family === f.slug ? "bg-fg/50" : "bg-fg/12")} />
              </div>
            ))}
          </div>
          {ERAS.map((e) => {
            const on = e.start === era;
            const list = byEra.get(e.start) ?? [];
            return (
              <div
                key={e.start}
                className={cn(
                  "relative rounded-xl transition-colors duration-150",
                  on ? "bg-accent/14 ring-1 ring-accent/60" : "hover:bg-surface-2/50",
                )}
              >
                <div className="relative" style={{ height: rem(families.length * 26) }}>
                  {families.map((f, row) => {
                    const here = list.filter((s) => s.family.slug === f.slug);
                    if (!here.length) return null;
                    return (
                      <div
                        key={f.slug}
                        className={cn(
                          "atlas-hue absolute inset-x-0 flex h-[26px] items-center justify-center gap-[2px] transition-opacity duration-200 sm:gap-1",
                          family && family !== f.slug && "opacity-15",
                        )}
                        style={{ "--h": f.hue, top: rem(row * 26) } as CSSProperties}
                      >
                        {here.map((s) => (
                          <span
                            key={s.slug}
                            title={s.name}
                            className={cn(
                              "h-[9px] w-[11px] -rotate-[20deg] rounded-[50%] bg-[var(--c)] transition-transform duration-200 sm:h-3 sm:w-4",
                              here.length > 1 && "max-sm:w-[7px]",
                              on && "scale-125",
                            )}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
                <div
                  className={cn(
                    "cond pt-1 pb-1.5 text-center text-[12px] sm:text-[15px]",
                    on ? "font-semibold text-fg" : "text-muted",
                  )}
                >
                  {e.start < 1900 ? (
                    "<1900"
                  ) : (
                    <>
                      <span className="sm:hidden">’{String(e.start).slice(2)}</span>
                      <span className="max-sm:hidden">{e.start}</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl" aria-live="polite">
          <h3 className="serif-title text-[34px] leading-none sm:text-[46px]">{label(era)}</h3>
          <p className="mt-3 text-[15.5px] leading-relaxed text-pretty text-muted">{info.text[locale]}</p>
        </div>
        <div className="flex items-center gap-2">
          <IconButton
            label={t("atlas.earlier")}
            onClick={() => step(-1)}
            disabled={index === 0}
            className="border border-line"
          >
            <ChevronLeft className="size-5" />
          </IconButton>
          <IconButton
            label={t("atlas.later")}
            onClick={() => step(1)}
            disabled={index === ERAS.length - 1}
            className="border border-line"
          >
            <ChevronRight className="size-5" />
          </IconButton>
          <Button variant="accent" onClick={listen} loading={busy} disabled={!songs.length}>
            <Play className="size-4" fill="currentColor" /> {t("atlas.listenEra")}
          </Button>
        </div>
      </div>

      {shown.length ? (
        <ul
          key={`${era}-${family}`}
          className="mt-6 grid animate-fade-in grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3 wide:grid-cols-4"
        >
          {shown.map((s) => {
            const ex = s.family.examples.find((e) => e.sub === s.slug);
            return (
              <li
                key={`${s.family.slug}-${s.slug}`}
                className="atlas-hue flex flex-col rounded-2xl bg-surface-1 p-4 sm:p-5"
                style={{ "--h": s.family.hue } as CSSProperties}
              >
                <Link href={`/atlas/${s.family.slug}#${s.slug}`} className="group">
                  <span className="text-[13px] font-medium text-[var(--c)]">{s.family.name}</span>
                  <span className="serif-title block text-[21px] leading-tight group-hover:underline">
                    {s.name}
                  </span>
                </Link>
                <p className="mt-1 text-[13px] text-subtle">
                  {s.origin}, {s.era}
                </p>
                <p className="mt-2 text-[14px] leading-snug text-fg-2">{s.text}</p>
                {ex ? (
                  <div className="mt-auto flex items-center gap-3 pt-4">
                    <SongButton song={ex} context={s.name} />
                    <span className="min-w-0 text-[13.5px]">
                      <span className="block truncate font-semibold">{ex.title}</span>
                      <span className="block truncate text-muted">{ex.artist}</span>
                    </span>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-6 text-[15px] text-muted">{t("atlas.eraEmpty")}</p>
      )}
    </div>
  );
}
