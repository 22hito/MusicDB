"use client";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { LEVELS } from "@/atlas/data";
import { setLevel, useAtlas, useLevel } from "@/atlas/hooks";
import { FamilyGrid } from "@/components/atlas/family-grid";
import { KineticTitle } from "@/components/atlas/kinetic-title";
import { LevelText } from "@/components/atlas/levels";
import { Lineage } from "@/components/atlas/lineage";
import { GenreMarquee } from "@/components/atlas/marquee";
import { Owl } from "@/components/atlas/owl";
import { Sequencer } from "@/components/atlas/sequencer";
import { Spectrum } from "@/components/atlas/spectrum";
import { Timeline } from "@/components/atlas/timeline";
import { Button } from "@/components/ui/button";
import { LabOnly } from "@/lab/access";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

function Section({
  title,
  sub,
  children,
  id,
}: {
  title: string;
  sub?: ReactNode;
  children: ReactNode;
  id: string;
}) {
  return (
    <section id={id} className="scroll-mt-20 px-4 sm:px-6">
      <header className="mb-7 max-w-3xl">
        <h2 className="serif-title text-[30px] leading-[1.1] text-balance sm:text-[42px]">{title}</h2>
        {sub ? <p className="mt-3 text-[15px] text-pretty text-muted sm:text-base">{sub}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Hero() {
  const level = useLevel();
  const t = useT();
  const { families, allSubgenres, levelInfo, photos } = useAtlas();
  const hero = photos["hero-1"];
  return (
    <section className="relative isolate overflow-hidden px-4 pt-6 pb-10 sm:px-6 sm:pt-10">
      {/* Платівка за совою: повільно «відпливає» при прокрутці. */}
      <div className="sd-parallax pointer-events-none absolute -top-10 right-[-12%] -z-10 hidden w-[62%] max-w-[760px] md:block">
        <div className="atlas-grain relative aspect-square overflow-hidden rounded-full opacity-45 [mask-image:radial-gradient(closest-side,#000_55%,transparent)]">
          <Image src={hero.src} alt="" fill sizes="60vw" priority className="object-cover" />
        </div>
      </div>
      <div className="pointer-events-none absolute -top-40 -left-40 -z-10 size-[520px] rounded-full bg-accent/15 blur-3xl" />

      <div className="grid items-center gap-8 md:grid-cols-[1.25fr_1fr]">
        <div className="sd-fade-out">
          <KineticTitle
            text={t("atlas.title")}
            className="serif-title text-[46px] leading-[0.98] text-balance sm:text-[72px] lg:text-[88px]"
          />
          <p className="mt-5 max-w-xl text-[16px] text-muted sm:text-lg">
            {t("atlas.intro", {
              families: families.length,
              subgenres: allSubgenres.length,
              examples: families.reduce((n, f) => n + f.examples.length, 0),
            })}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button variant="accent" size="lg" asChild>
              <a href="#families">{t("atlas.pickGenre")}</a>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <a href="#lineage">{t("atlas.whoTaught")}</a>
            </Button>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          {/* Сова сидить на краю «пульта», а репліка — як чат-бульбашка */}
          <div className="relative z-10 flex items-end justify-center gap-3">
            <Owl level={level} size={190} className="-mb-6 drop-shadow-[0_24px_34px_rgba(0,0,0,0.5)]" />
            <div className="mb-14 max-w-[13rem] rounded-2xl rounded-bl-sm bg-accent px-3.5 py-2.5 text-[13px] leading-snug font-semibold text-on-accent shadow-lg">
              {levelInfo[level].who}
              <div className="mt-1 text-[11px] font-bold opacity-75">— {levelInfo[level].owl}</div>
            </div>
          </div>
          <div className="relative rounded-2xl border border-line/70 bg-surface-1/80 p-4 pt-9 backdrop-blur sm:p-5 sm:pt-10">
            <Sequencer />
            <LabOnly>
              <Link
                href="/lab/beat"
                className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-accent-soft px-4 py-2.5 text-[14px] font-semibold text-accent transition-colors hover:bg-accent hover:text-on-accent"
              >
                {t("atlas.tryBeat")} <span aria-hidden>→</span>
              </Link>
            </LabOnly>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Вибір рівня пояснень — один на весь атлас. Під картками той самий текст одразу переписується. */
function Levels() {
  const t = useT();
  const { familyBySlug, levelInfo } = useAtlas();
  const level = useLevel();
  const sample = familyBySlug("electronic");
  if (!sample) return null;
  return (
    <div>
      <div
        role="radiogroup"
        aria-label={t("atlas.levelAria")}
        className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
      >
        {LEVELS.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={l === level}
            onClick={() => setLevel(l)}
            className={cn(
              "flex items-center gap-4 rounded-2xl border p-4 text-left transition-colors duration-150 active:scale-[0.99]",
              l === level
                ? "border-accent bg-accent-soft"
                : "border-line/70 hover:border-line-strong hover:bg-surface-1",
            )}
          >
            <Owl level={l} size={56} />
            <span className="min-w-0">
              <span className="block text-[17px] font-semibold text-fg">{levelInfo[l].title}</span>
              <span className="mt-0.5 block text-[13.5px] leading-snug text-muted">{levelInfo[l].how}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="mt-6 max-w-[68ch]">
        <h3 className="text-[14px] font-semibold text-muted">{sample.name}</h3>
        <LevelText
          texts={sample.levels}
          level={level}
          className="mt-2 text-[18px] leading-relaxed sm:text-[21px]"
        />
      </div>
    </div>
  );
}

export function AtlasView() {
  const t = useT();
  const { allSubgenres } = useAtlas();
  return (
    <div className="space-y-20 pb-10 sm:space-y-28">
      <div>
        <Hero />
        <GenreMarquee />
      </div>

      <Section id="families" title={t("atlas.familiesTitle")} sub={t("atlas.familiesText")}>
        <FamilyGrid />
      </Section>

      <Section id="lineage" title={t("atlas.linksTitle")} sub={t("atlas.linksText")}>
        <Lineage />
      </Section>

      <Section
        id="timeline"
        title={t("atlas.timelineTitle")}
        sub={t("atlas.timelineText", { count: allSubgenres.length })}
      >
        <Timeline />
      </Section>

      <Section id="levels" title={t("atlas.levelsTitle")} sub={t("atlas.levelsText")}>
        <Levels />
      </Section>

      <Section id="pulse" title={t("atlas.pulseTitle")} sub={t("atlas.pulseText")}>
        <Spectrum />
      </Section>

      <footer className="px-4 text-[13px] text-subtle sm:px-6">
        {t("atlas.photosFrom")}{" "}
        <Link href="/atlas/credits" className="underline underline-offset-2 hover:text-fg">
          {t("atlas.credits")}
        </Link>
        . {t("atlas.footer")}
      </footer>
    </div>
  );
}
