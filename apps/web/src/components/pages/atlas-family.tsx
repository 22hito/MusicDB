"use client";
import { endpoints } from "@musicdb/contracts/client";
import { useEndpoint } from "@musicdb/sdk/react";
import { ArrowLeft, ArrowRight, Loader2, Play, Search, Shuffle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { Example, Family } from "@/atlas/data";
import { useAtlas, useCalm, useInView, useLevel } from "@/atlas/hooks";
import { familyGenres, findExample, playFamily } from "@/atlas/play";
import { KineticTitle } from "@/components/atlas/kinetic-title";
import { LevelSwitch, LevelText } from "@/components/atlas/levels";
import { Owl } from "@/components/atlas/owl";
import { FamilyBeats } from "@/components/lab/family-beats";
import { Button } from "@/components/ui/button";
import { ViewTransition } from "@/components/ui/view-transition";
import { LabOnly } from "@/lab/access";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { playerStore, usePlayer } from "@/player/store";

const SCALE: [number, number] = [40, 260];
const pct = (bpm: number) => ((bpm - SCALE[0]) / (SCALE[1] - SCALE[0])) * 100;

function Metronome({ family }: { family: Family }) {
  const [ref, live] = useInView<HTMLDivElement>();
  const calm = useCalm();
  const t = useT();
  return (
    <div
      ref={ref}
      data-live={live && !calm && family.pulse > 0}
      className="inline-flex items-center gap-2.5 font-mono text-[12px] tracking-wider text-white/80 uppercase"
    >
      <span className="metronome-dot inline-block size-2.5 rounded-full" />
      {family.pulse ? `♩ = ${family.pulse}` : t("atlas.noMetre")}
      {family.bpm ? (
        <span className="text-white/55">
          · {family.bpm[0]}–{family.bpm[1]} BPM
        </span>
      ) : null}
    </div>
  );
}

function SoundCard({ family }: { family: Family }) {
  const t = useT();
  return (
    <aside className="sd-rise space-y-5 rounded-2xl border border-line/70 bg-surface-1/70 p-5">
      <div>
        <div className="mb-2 text-[11px] font-bold tracking-[0.14em] text-subtle uppercase">
          {t("atlas.sound")}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {family.instruments.map((x) => (
            <span key={x} className="rounded-full bg-[var(--c-soft)] px-2.5 py-1 text-[12.5px] text-fg">
              {x}
            </span>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[11px] font-bold tracking-[0.14em] text-subtle uppercase">
          {t("atlas.rhythm")}
        </div>
        <div className="text-[14px]">{family.rhythm}</div>
      </div>
      <div>
        <div className="mb-1 text-[11px] font-bold tracking-[0.14em] text-subtle uppercase">
          {t("atlas.mood")}
        </div>
        <div className="text-[14px]">{family.mood.join(" · ")}</div>
      </div>
      <div>
        <div className="mb-2 flex items-baseline justify-between text-[11px] font-bold tracking-[0.14em] text-subtle uppercase">
          <span>{t("atlas.tempo")}</span>
          <span className="font-mono tracking-normal normal-case">
            {family.bpm ? t("atlas.bpm", { from: family.bpm[0], to: family.bpm[1] }) : t("atlas.free")}
          </span>
        </div>
        <div className="relative h-2.5 rounded-full bg-surface-3">
          {family.bpm ? (
            <div
              className="tempo-range sd-peak peak-line absolute inset-y-0 rounded-full"
              style={{ left: `${pct(family.bpm[0])}%`, width: `${pct(family.bpm[1]) - pct(family.bpm[0])}%` }}
            />
          ) : (
            <div className="absolute inset-0 rounded-full bg-[repeating-linear-gradient(90deg,var(--c)_0_6px,transparent_6px_14px)] opacity-60" />
          )}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[10px] text-subtle">
          <span>40</span>
          <span>{t("atlas.slowFast")}</span>
          <span>260</span>
        </div>
      </div>
    </aside>
  );
}

function ExampleRow({ ex, family, index }: { ex: Example; family: Family; index: number }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const currentId = usePlayer((s) => s.current?.track.id ?? null);
  const [foundId, setFoundId] = useState<string | null>(null);
  const playing = !!foundId && foundId === currentId;
  const sub = family.subgenres.find((s) => s.slug === ex.sub);

  const play = async () => {
    setBusy(true);
    try {
      const track = await findExample(ex);
      if (!track) {
        setMissing(true);
        toast(t("atlas.notInCatalog", { title: ex.title }), {
          action: {
            label: t("atlas.search"),
            onClick: () =>
              window.open(`/search?q=${encodeURIComponent(`${ex.artist} ${ex.title}`)}`, "_self"),
          },
        });
        return;
      }
      setFoundId(track.id);
      playerStore.getState().playTrack(track, { type: "genre", name: family.name });
    } catch {
      toast(t("atlas.playFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="sd-rise group relative">
      <div className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 py-3.5 sm:grid-cols-[3rem_1fr_12rem_auto]">
        <button
          type="button"
          onClick={play}
          aria-label={t("atlas.playExample", { song: `${ex.artist} — ${ex.title}` })}
          className={cn(
            "flex size-10 items-center justify-center rounded-full border transition-[transform,background-color,border-color] duration-200 hover:scale-110 sm:size-11",
            playing
              ? "border-transparent bg-[var(--c)] text-black"
              : "border-line-strong text-fg hover:border-[var(--c)]",
          )}
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : missing ? (
            <Search className="size-4" />
          ) : playing ? (
            <span className="eq" aria-hidden>
              <span style={{ background: "currentColor" }} />
              <span style={{ background: "currentColor" }} />
              <span style={{ background: "currentColor" }} />
            </span>
          ) : (
            <Play className="ml-0.5 size-4" fill="currentColor" />
          )}
        </button>
        <div className="min-w-0">
          <div className="truncate font-semibold">
            <span className="mr-2 font-mono text-[11px] text-subtle">
              {String(index + 1).padStart(2, "0")}
            </span>
            {ex.title}
          </div>
          <div className="truncate text-[13px] text-muted">
            {ex.artist}
            {ex.year ? ` · ${ex.year}` : ""}
          </div>
        </div>
        <div className="hidden text-[12.5px] text-muted sm:block">{ex.why}</div>
        {sub ? (
          <a
            href={`#${sub.slug}`}
            className="hidden rounded-full border border-line/70 px-2.5 py-1 text-[11.5px] whitespace-nowrap text-muted hover:text-fg md:inline-block"
          >
            {sub.name}
          </a>
        ) : (
          <span className="hidden md:block" />
        )}
      </div>
      <p className="-mt-2 pb-3 pl-[3.25rem] text-[12.5px] text-muted sm:hidden">{ex.why}</p>
      <div className="sd-peak peak-line absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-[var(--c)] via-line to-transparent" />
    </li>
  );
}

export function AtlasFamilyView({ slug }: { slug: string }) {
  const t = useT();
  const { families, familyBySlug, levelInfo, relations, photos } = useAtlas();
  const family = familyBySlug(slug);
  const level = useLevel();
  const genres = useEndpoint(endpoints.genres.list, undefined, { staleTime: 300_000 }).data?.items;
  const inCatalog = useMemo(() => (family && genres ? familyGenres(family, genres) : []), [family, genres]);
  const [starting, setStarting] = useState(false);

  // Перехід за якорем (#піджанр): оболонка після навігації прокручує нагору — повертаємо до цілі.
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    const t = setTimeout(
      () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }),
      450,
    );
    return () => clearTimeout(t);
  }, []);

  if (!family) return null;
  const idx = families.indexOf(family);
  const prev = families[(idx - 1 + families.length) % families.length];
  const next = families[(idx + 1) % families.length];
  const hero = photos[family.photos[0]];
  const second = photos[family.photos[1]];
  const from = relations.filter((r) => r.to === family.slug);
  const to = relations.filter((r) => r.from === family.slug);
  const subs = [...family.subgenres].sort((a, b) => a.year - b.year);
  const trackTotal = inCatalog.reduce((n, g) => n + g.trackCount, 0);

  const listen = async () => {
    if (!genres) return;
    setStarting(true);
    try {
      const ok = await playFamily(family, genres);
      if (!ok) toast(t("atlas.familyEmpty"));
    } finally {
      setStarting(false);
    }
  };

  return (
    <article
      className="atlas-hue pb-10"
      style={{ "--h": family.hue, "--bpm": family.pulse || 60 } as CSSProperties}
    >
      {/* ── Герой: фото родини «переїжджає» сюди з плитки атласу ───────────────── */}
      <header className="relative px-3 sm:px-4">
        <div className="atlas-grain relative h-[56vh] min-h-[380px] overflow-hidden rounded-[26px] bg-surface-2">
          <div className="sd-parallax absolute inset-0">
            <ViewTransition name={`atlas-photo-${family.slug}`} share="atlas-morph" default="none">
              <Image src={hero.src} alt={hero.alt} fill priority sizes="100vw" className="object-cover" />
            </ViewTransition>
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/10" />
          <div
            className="absolute inset-0 opacity-60 mix-blend-soft-light"
            style={{ background: "radial-gradient(80% 60% at 10% 100%, var(--c), transparent 70%)" }}
          />
          <div className="absolute top-4 left-4">
            <Link
              href="/atlas"
              transitionTypes={["nav-back"]}
              className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1.5 text-[13px] font-semibold text-white/90 backdrop-blur transition-colors hover:bg-black/60"
            >
              <ArrowLeft className="size-4" /> {t("atlas.back")}
            </Link>
          </div>
          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
            <Metronome family={family} />
            <ViewTransition name={`atlas-title-${family.slug}`} share="atlas-text" default="none">
              <h1 className="serif-title mt-3 text-[44px] leading-[0.98] text-white sm:text-[76px]">
                {family.name}
              </h1>
            </ViewTransition>
            <p className="mt-3 max-w-2xl text-[15px] text-white/80 sm:text-lg">{family.tagline}</p>
            <div className="mt-3 font-mono text-[12px] text-white/60">
              {family.born} · {family.origin} · {family.nameEn}
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto mt-10 max-w-6xl space-y-20 px-4 sm:mt-14 sm:px-6">
        {/* ── Пояснення на обраному рівні ───────────────────────────────────── */}
        <section className="grid gap-8 lg:grid-cols-[1fr_20rem]">
          <div>
            <div className="mb-5 flex flex-wrap items-center gap-4">
              <Owl level={level} size={84} />
              <div>
                <div className="serif-title text-xl">
                  {t("atlas.explains", { owl: levelInfo[level].owl })}
                </div>
                <div className="text-[13px] text-muted">{levelInfo[level].how}</div>
              </div>
            </div>
            <LevelSwitch className="mb-6" />
            <LevelText texts={family.levels} className="text-[18px] leading-[1.65] sm:text-[21px]" />

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button variant="accent" size="lg" onClick={listen} loading={starting} disabled={!genres}>
                <Shuffle className="size-4" /> {t("atlas.listenFamily")}
              </Button>
              {inCatalog.length > 0 ? (
                <span className="text-[13px] text-muted">
                  {t("atlas.inCatalog", { tracks: trackTotal.toLocaleString(), genres: inCatalog.length })}
                </span>
              ) : null}
            </div>
            {inCatalog.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {inCatalog.slice(0, 12).map((g) => (
                  <Link
                    key={g.id}
                    href={`/genre/${g.slug}`}
                    className="rounded-full border border-line/70 px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-[var(--c)] hover:text-fg"
                  >
                    #{g.name}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
          <SoundCard family={family} />
        </section>

        <LabOnly>
          <FamilyBeats family={family.slug} />
        </LabOnly>

        {/* ── Піджанри як нотний запис ──────────────────────────────────────── */}
        <section>
          <header className="sd-rise mb-6">
            <div className="mb-2 font-mono text-[11px] tracking-[0.18em] text-subtle uppercase">
              {t("atlas.subgenres")}
            </div>
            <KineticTitle
              as="h2"
              text={t("atlas.branching", { family: family.name })}
              className="serif-title text-[28px] leading-tight sm:text-[38px]"
              glow="var(--c)"
            />
          </header>
          <ol className="relative border-l border-line/70 pl-6 sm:pl-10">
            {subs.map((s) => {
              const exs = family.examples.filter((e) => e.sub === s.slug);
              return (
                <li key={s.slug} id={s.slug} className="sd-rise relative scroll-mt-24 pb-9 last:pb-0">
                  <span className="absolute top-1.5 -left-[31px] size-3 rounded-full bg-[var(--c)] shadow-[0_0_0_5px_var(--n-bg),0_0_18px_var(--c)] sm:-left-[47px]" />
                  <div className="font-mono text-[12px] text-[var(--c)]">
                    {s.era} · {s.origin}
                  </div>
                  <h3 className="serif-title mt-1 text-2xl">{s.name}</h3>
                  <p className="mt-1.5 max-w-2xl text-[15px] text-muted">{s.text}</p>
                  {exs.length ? (
                    <div className="mt-2 text-[13px] text-subtle">
                      {t("atlas.listenTo", { songs: exs.map((e) => `${e.artist} — ${e.title}`).join("; ") })}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>

        {/* ── Приклади ───────────────────────────────────────────────────────── */}
        <section className="grid gap-8 lg:grid-cols-[1fr_22rem]">
          <div>
            <header className="sd-rise mb-4">
              <div className="mb-2 font-mono text-[11px] tracking-[0.18em] text-subtle uppercase">
                {t("atlas.examples")}
              </div>
              <h2 className="serif-title text-[28px] leading-tight sm:text-[38px]">
                {t("atlas.examplesTitle")}
              </h2>
              <p className="mt-2 text-[14px] text-muted">{t("atlas.examplesText")}</p>
            </header>
            <ul>
              {family.examples.map((ex, i) => (
                <ExampleRow key={`${ex.artist}-${ex.title}`} ex={ex} family={family} index={i} />
              ))}
            </ul>
          </div>
          <figure className="develop sd-develop atlas-grain relative self-start overflow-hidden rounded-[22px] bg-surface-2">
            <Image
              src={second.src}
              alt={second.alt}
              width={second.w}
              height={second.h}
              sizes="(min-width: 1024px) 22rem, 100vw"
              className="w-full object-cover"
            />
            <div className="develop-edge pointer-events-none absolute inset-x-0 top-0 h-[2px]" />
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-10 pb-2 text-[11px] text-white/75">
              {second.alt}
            </figcaption>
          </figure>
        </section>

        {/* ── Зв'язки з іншими родинами ─────────────────────────────────────── */}
        {from.length + to.length > 0 ? (
          <section className="sd-rise grid gap-6 sm:grid-cols-2">
            {[
              { title: t("atlas.grewFrom"), list: from.map((r) => ({ slug: r.from, label: r.label })) },
              { title: t("atlas.influenced"), list: to.map((r) => ({ slug: r.to, label: r.label })) },
            ].map((col) =>
              col.list.length ? (
                <div key={col.title}>
                  <div className="mb-3 text-[11px] font-bold tracking-[0.14em] text-subtle uppercase">
                    {col.title}
                  </div>
                  <div className="space-y-2">
                    {col.list.map((x) => {
                      const f = familyBySlug(x.slug);
                      if (!f) return null;
                      return (
                        <Link
                          key={x.slug}
                          href={`/atlas/${f.slug}`}
                          transitionTypes={["nav-forward"]}
                          className="atlas-hue group flex items-center gap-3 rounded-xl border border-line/60 p-3 transition-colors hover:border-[var(--c)]"
                          style={{ "--h": f.hue } as CSSProperties}
                        >
                          <span className="size-3 shrink-0 rounded-full bg-[var(--c)]" />
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold">{f.name}</span>
                            <span className="block truncate text-[12.5px] text-muted">{x.label}</span>
                          </span>
                          <ArrowRight className="size-4 text-subtle transition-transform group-hover:translate-x-1" />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ) : null,
            )}
          </section>
        ) : null}

        {/* ── Сусідні родини ─────────────────────────────────────────────────── */}
        <nav className="grid grid-cols-2 gap-3" aria-label={t("atlas.others")}>
          {[
            { f: prev, dir: "nav-back", label: t("atlas.previous") },
            { f: next, dir: "nav-forward", label: t("atlas.next") },
          ].map(({ f, dir, label }) =>
            f ? (
              <Link
                key={label}
                href={`/atlas/${f.slug}`}
                transitionTypes={[dir]}
                className={cn(
                  "atlas-hue group relative overflow-hidden rounded-2xl border border-line/60 p-4 transition-colors hover:border-[var(--c)] sm:p-5",
                  dir === "nav-forward" && "text-right",
                )}
                style={{ "--h": f.hue } as CSSProperties}
              >
                <div className="text-[12px] text-subtle">{label}</div>
                <div className="serif-title mt-0.5 text-xl sm:text-2xl">{f.name}</div>
                <div
                  className="absolute -bottom-10 size-24 rounded-full opacity-25 transition-transform duration-500 group-hover:scale-150"
                  style={{ background: "var(--c)", [dir === "nav-forward" ? "right" : "left"]: "-2rem" }}
                />
              </Link>
            ) : null,
          )}
        </nav>

        <p className="text-[12px] text-subtle">
          {t("atlas.photo", {
            first: `${hero.author || t("atlas.authorOnPage")} (${hero.license})`,
            second: `${second.author || t("atlas.authorOnPage")} (${second.license})`,
          })}{" "}
          <Link href="/atlas/credits" className="underline underline-offset-2 hover:text-fg">
            {t("atlas.allAuthors")}
          </Link>
        </p>
      </div>
    </article>
  );
}
