"use client";
import { ArrowDown } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { allSubgenres, families, familyBySlug, levelInfo } from "@/atlas/data";
import { useLevel } from "@/atlas/hooks";
import { photos } from "@/atlas/photos";
import { Constellation } from "@/components/atlas/constellation";
import { FamilyGrid } from "@/components/atlas/family-grid";
import { KineticTitle } from "@/components/atlas/kinetic-title";
import { LevelSwitch, LevelText } from "@/components/atlas/levels";
import { Owl } from "@/components/atlas/owl";
import { Spectrum } from "@/components/atlas/spectrum";
import { Stave } from "@/components/atlas/stave";

const examplesCount = families.reduce((n, f) => n + f.examples.length, 0);

function Section({
  n,
  eyebrow,
  title,
  sub,
  children,
  id,
}: {
  n: string;
  eyebrow: string;
  title: string;
  sub?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="scroll-mt-20 px-4 sm:px-6">
      <header className="sd-rise mb-6 max-w-3xl">
        <div className="mb-2 font-mono text-[11px] tracking-[0.18em] text-subtle uppercase">
          {n} — {eyebrow}
        </div>
        <h2 className="serif-title text-[30px] leading-[1.08] sm:text-[42px]">{title}</h2>
        {sub ? <p className="mt-3 text-[15px] text-muted sm:text-base">{sub}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Hero() {
  const level = useLevel();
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
          <div className="mb-4 font-mono text-[11px] tracking-[0.2em] text-subtle uppercase">
            N&apos;Owl · база знань про музику
          </div>
          <KineticTitle
            text="Атлас музичних жанрів"
            className="serif-title text-[46px] leading-[0.98] text-balance sm:text-[72px] lg:text-[88px]"
          />
          <p className="mt-5 max-w-xl text-[16px] text-muted sm:text-lg">
            {families.length} родин, {allSubgenres.length} піджанрів і {examplesCount} прикладів, які можна
            одразу послухати. Кожен жанр пояснено чотирма мовами — від «я не знаю жодного терміна» до
            музикознавчого.
          </p>
          <div className="mt-6">
            <div className="mb-2 text-[12px] font-semibold text-subtle">Оберіть, як вам пояснювати:</div>
            <LevelSwitch />
          </div>
          <a
            href="#pulse"
            className="mt-8 inline-flex items-center gap-2 text-[13px] font-semibold text-muted transition-colors hover:text-fg"
          >
            <ArrowDown className="size-4 animate-bounce" /> Гортайте — атлас оживає
          </a>
        </div>

        <div className="relative flex flex-col items-center">
          <div className="relative">
            <Owl level={level} size={250} className="drop-shadow-[0_30px_40px_rgba(0,0,0,0.45)]" />
          </div>
          <div className="mt-2 max-w-xs rounded-2xl border border-line/70 bg-surface-1/80 px-4 py-3 text-center backdrop-blur">
            <div className="serif-title text-lg">{levelInfo[level].owl}</div>
            <div className="text-[13px] text-muted">{levelInfo[level].who}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function LevelsDemo() {
  const level = useLevel();
  const techno = familyBySlug("electronic");
  if (!techno) return null;
  return (
    <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
      <div className="sd-rise flex justify-center lg:block">
        <Owl level={level} size={170} />
      </div>
      <div className="sd-rise">
        <LevelSwitch name="atlas-level-pill-demo" className="mb-5" />
        <div className="rounded-2xl border border-line/70 bg-surface-1/70 p-5 sm:p-7">
          <div className="mb-2 font-mono text-[11px] tracking-wider text-subtle uppercase">
            Електронна музика · рівень {level} «{levelInfo[level].title}»
          </div>
          <LevelText texts={techno.levels} className="text-[17px] leading-relaxed sm:text-[19px]" />
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-4">
          {([0, 1, 2, 3] as const).map((l) => (
            <div
              key={l}
              className={`rounded-xl border p-3 text-[12.5px] transition-colors ${
                l === level ? "border-accent/60 bg-accent-soft" : "border-line/60"
              }`}
            >
              <div className="font-semibold text-fg">
                {l} · {levelInfo[l].title}
              </div>
              <div className="mt-0.5 text-muted">{levelInfo[l].how}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AtlasView() {
  return (
    <div className="space-y-24 pb-10 sm:space-y-32">
      <Hero />

      <Section
        id="pulse"
        n="01"
        eyebrow="Пульс"
        title="Кожен жанр б'ється у своєму темпі"
        sub="Смуги — родини жанрів. Кожна пульсує з типовою швидкістю своєї музики: реггі неквапливо, метал — удвічі швидше, а експериментальна взагалі без метра. Наведіть, щоб побачити, натисніть, щоб зайти."
      >
        <Spectrum />
      </Section>

      <Section
        n="02"
        eyebrow="Родини"
        title="Чотирнадцять родин — одна мапа"
        sub="Фото проявляються, як плівка у проявнику. Усередині кожної родини — піджанри, приклади й пояснення на вашому рівні."
      >
        <FamilyGrid />
      </Section>

      <Section
        n="03"
        eyebrow="Рівні"
        title="Один жанр — чотири способи пояснити"
        sub="Сова підлаштовується під вас. Перемкніть рівень — і той самий текст про електронну музику перепишеться простіше або глибше."
      >
        <LevelsDemo />
      </Section>

      <Section
        n="04"
        eyebrow="Зв'язки"
        title="Жанри — це граф, а не дерево"
        sub="Музика рідко має одного «батька». Блюз дав і джаз, і рок; диско стало хаусом; ямайські саунд-системи — прообразом репу. Іскри біжать від джерела до спадкоємця."
      >
        <div className="sd-rise mx-auto max-w-5xl">
          <Constellation />
        </div>
      </Section>

      <Section
        n="05"
        eyebrow="Хронологія"
        title="Вся історія на одному нотному стані"
        sub={`${allSubgenres.length} піджанрів від бароко до гіперпопу. Тягніть стан або гортайте вбік — нота в центрі «звучить».`}
      >
        <div className="-mx-4 sm:-mx-6">
          <Stave />
        </div>
      </Section>

      <footer className="px-4 text-[12.5px] text-subtle sm:px-6">
        Фото — Wikimedia Commons за вільними ліцензіями.{" "}
        <Link href="/atlas/credits" className="underline underline-offset-2 hover:text-fg">
          Автори та ліцензії
        </Link>
        . Атлас — частина дипломного проєкту N&apos;Owl; тексти рівнів перевіряються й доповнюються.
      </footer>
    </div>
  );
}
