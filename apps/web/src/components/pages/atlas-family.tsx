"use client";
import { endpoints } from "@musicdb/contracts/client";
import { useEndpoint } from "@musicdb/sdk/react";
import { ArrowLeft, Shuffle } from "lucide-react";
import Image from "next/image";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { Example, Family } from "@/atlas/data";
import { useAtlas, useLevel } from "@/atlas/hooks";
import { familyGenres, playFamily } from "@/atlas/play";
import { LevelSwitch, LevelText } from "@/components/atlas/levels";
import { Lineage } from "@/components/atlas/lineage";
import { Owl } from "@/components/atlas/owl";
import { SongButton } from "@/components/atlas/song-button";
import { FamilyBeats } from "@/components/lab/family-beats";
import { Button } from "@/components/ui/button";
import Link from "@/components/ui/link";
import { ViewTransition } from "@/components/ui/view-transition";
import { LabOnly } from "@/lab/access";
import { cn } from "@/lib/cn";
import { GenreName } from "@/lib/genre-name";
import { useI18n, useT } from "@/lib/i18n";

const SCALE: [number, number] = [40, 260];
const pct = (bpm: number) => ((bpm - SCALE[0]) / (SCALE[1] - SCALE[0])) * 100;

function SoundCard({ family }: { family: Family }) {
  const t = useT();
  return (
    <aside className="space-y-5 self-start rounded-2xl border border-line/70 bg-surface-1/70 p-5">
      <div>
        <div className="mb-2 text-[13px] font-semibold text-subtle">{t("atlas.sound")}</div>
        <div className="flex flex-wrap gap-1.5">
          {family.instruments.map((x) => (
            <span key={x} className="rounded-full bg-[var(--c-soft)] px-2.5 py-1 text-[12.5px] text-fg">
              {x}
            </span>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[13px] font-semibold text-subtle">{t("atlas.rhythm")}</div>
        <div className="text-[14px]">{family.rhythm}</div>
      </div>
      <div>
        <div className="mb-1 text-[13px] font-semibold text-subtle">{t("atlas.mood")}</div>
        <div className="text-[14px]">{family.mood.join(", ")}</div>
      </div>
      <div>
        <div className="mb-2 flex items-baseline justify-between text-[13px] font-semibold text-subtle">
          <span>{t("atlas.tempo")}</span>
          <span className="font-normal">
            {family.bpm ? t("atlas.bpm", { from: family.bpm[0], to: family.bpm[1] }) : t("atlas.free")}
          </span>
        </div>
        <div className="relative h-2.5 rounded-full bg-surface-3">
          {family.bpm ? (
            <div
              className="tempo-range peak-line absolute inset-y-0 rounded-full"
              style={{ left: `${pct(family.bpm[0])}%`, width: `${pct(family.bpm[1]) - pct(family.bpm[0])}%` }}
            />
          ) : (
            <div className="absolute inset-0 rounded-full bg-[repeating-linear-gradient(90deg,var(--c)_0_6px,transparent_6px_14px)] opacity-60" />
          )}
        </div>
        <div className="mt-1.5 flex justify-between text-[12px] text-subtle">
          <span>40</span>
          <span>260</span>
        </div>
      </div>
    </aside>
  );
}

function ExampleRow({ ex, family }: { ex: Example; family: Family }) {
  const sub = family.subgenres.find((s) => s.slug === ex.sub);
  return (
    <li className="flex items-center gap-4 border-b border-line/60 py-4 last:border-0">
      <SongButton song={ex} context={family.name} />
      <div className="min-w-0 flex-1">
        <div className="text-[16px] font-semibold">{ex.title}</div>
        <div className="text-[14px] text-muted">
          {ex.artist}
          {ex.year ? `, ${ex.year}` : ""}
        </div>
        <p className="mt-1 text-[14px] text-fg-2">{ex.why}</p>
      </div>
      {sub ? (
        <a
          href={`#${sub.slug}`}
          className="hidden shrink-0 text-[13.5px] text-muted hover:text-fg hover:underline sm:block"
        >
          {sub.name}
        </a>
      ) : null}
    </li>
  );
}

export function AtlasFamilyView({ slug }: { slug: string }) {
  const { t, locale } = useI18n();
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
            <ViewTransition name={`atlas-title-${family.slug}`} share="atlas-text" default="none">
              <h1 className="serif-title text-[44px] leading-[0.98] text-white sm:text-[76px]">
                {family.name}
              </h1>
            </ViewTransition>
            <p className="mt-3 max-w-2xl text-[15px] text-white/80 sm:text-lg">{family.tagline}</p>
            <p className="mt-2 text-[14px] text-white/70">
              {family.origin}, {family.born}
            </p>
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
                  {t("atlas.inCatalog", {
                    tracks: trackTotal.toLocaleString(locale),
                    genres: inCatalog.length,
                  })}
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
                    <GenreName name={g.name} />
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
          <header className="mb-6">
            <h2 className="serif-title text-[28px] leading-tight sm:text-[38px]">
              {t("atlas.branching", { family: family.name })}
            </h2>
          </header>
          <ol className="relative border-l border-line/70 pl-6 sm:pl-10">
            {subs.map((s) => {
              const exs = family.examples.filter((e) => e.sub === s.slug);
              return (
                <li key={s.slug} id={s.slug} className="relative scroll-mt-24 pb-9 last:pb-0">
                  <span className="absolute top-1.5 -left-[31px] size-3 rounded-full bg-[var(--c)] shadow-[0_0_0_5px_var(--n-bg),0_0_18px_var(--c)] sm:-left-[47px]" />
                  <div className="text-[13.5px] font-medium text-[var(--c)]">
                    {s.era}, {s.origin}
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
            <header className="mb-4">
              <h2 className="serif-title text-[28px] leading-tight sm:text-[38px]">
                {t("atlas.examplesTitle")}
              </h2>
              <p className="mt-2 text-[14px] text-muted">{t("atlas.examplesText")}</p>
            </header>
            <ul>
              {family.examples.map((ex) => (
                <ExampleRow key={`${ex.artist}-${ex.title}`} ex={ex} family={family} />
              ))}
            </ul>
          </div>
          <figure className="atlas-grain relative self-start overflow-hidden rounded-[22px] bg-surface-2">
            <Image
              src={second.src}
              alt={second.alt}
              width={second.w}
              height={second.h}
              sizes="(min-width: 1024px) 22rem, 100vw"
              className="w-full object-cover"
            />
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-10 pb-2 text-[11px] text-white/75">
              {second.alt}
            </figcaption>
          </figure>
        </section>

        {/* ── Зв'язки з іншими родинами ─────────────────────────────────────── */}
        {relations.some((r) => r.from === family.slug || r.to === family.slug) ? (
          <section>
            <h2 className="serif-title mb-6 text-[28px] leading-tight sm:text-[38px]">
              {t("atlas.linksTitle")}
            </h2>
            <Lineage key={family.slug} initial={family.slug} fixed />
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
