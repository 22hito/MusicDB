"use client";
import { ArrowDown } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { allSubgenres, families, familyBySlug, type Level, levelInfo } from "@/atlas/data";
import { useCalm, useInView, useLevel } from "@/atlas/hooks";
import { photos } from "@/atlas/photos";
import { Constellation } from "@/components/atlas/constellation";
import { FamilyGrid } from "@/components/atlas/family-grid";
import { KineticTitle } from "@/components/atlas/kinetic-title";
import { LevelSwitch, LevelText } from "@/components/atlas/levels";
import { GenreMarquee } from "@/components/atlas/marquee";
import { Owl } from "@/components/atlas/owl";
import { Sequencer } from "@/components/atlas/sequencer";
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
      <header className="mb-6 max-w-3xl">
        <div className="mb-2 font-mono text-[11px] tracking-[0.18em] text-subtle uppercase">
          {n} — {eyebrow}
        </div>
        <KineticTitle
          as="h2"
          onView
          text={title}
          className="serif-title text-[30px] leading-[1.08] sm:text-[42px]"
        />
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
            <Link
              href="/lab/beat"
              className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-accent-soft px-4 py-2.5 text-[14px] font-semibold text-accent transition-colors hover:bg-accent hover:text-on-accent"
            >
              Почути й покрутити ритм самому <span aria-hidden>→</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Демо рівнів: свій, незалежний від глобального рівень. Поки людина не торкнулася, рука-курсор
 * сама «натискає» наступний рівень кожні 5 секунд (як інтерфейс, що демонструє себе сам).
 */
function LevelsDemo() {
  const global = useLevel();
  const calm = useCalm();
  const [level, setDemo] = useState<Level>(global);
  const [touched, setTouched] = useState(false);
  const [wrap, live] = useInView<HTMLDivElement>("-20% 0px");
  const box = useRef<HTMLDivElement | null>(null);
  const [hand, setHand] = useState<{ x: number; y: number; tap: boolean } | null>(null);
  const auto = live && !touched && !calm;
  const levelRef = useRef(level);
  levelRef.current = level;

  useEffect(() => {
    if (!auto) {
      setHand(null);
      return;
    }
    let next = levelRef.current;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const tick = () => {
      next = ((next + 1) % 4) as Level;
      const root = box.current;
      const btn = root?.querySelector<HTMLElement>(`[data-level="${next}"]`);
      if (root && btn) {
        const r = root.getBoundingClientRect();
        const b = btn.getBoundingClientRect();
        setHand({ x: b.left - r.left + b.width * 0.55, y: b.top - r.top + b.height * 0.6, tap: false });
        timers.push(
          setTimeout(() => {
            setHand((h) => (h ? { ...h, tap: true } : h));
            setDemo(next);
          }, 750),
        );
        timers.push(setTimeout(() => setHand((h) => (h ? { ...h, tap: false } : h)), 1150));
      }
    };
    const id = setInterval(tick, 5000);
    timers.push(setTimeout(tick, 1600));
    return () => {
      clearInterval(id);
      for (const t of timers) clearTimeout(t);
    };
  }, [auto]);

  const techno = familyBySlug("electronic");
  if (!techno) return null;
  const pick = (l: Level) => {
    setTouched(true);
    setDemo(l);
  };
  return (
    <div ref={wrap} className="grid gap-6 lg:grid-cols-[auto_1fr]">
      <div className="sd-rise flex justify-center lg:block">
        <Owl level={level} size={170} />
      </div>
      <div className="sd-rise">
        <div ref={box} className="relative mb-5 inline-block">
          <LevelSwitch name="atlas-level-pill-demo" value={level} onChange={pick} />
          {hand ? (
            <div
              className="demo-hand pointer-events-none absolute top-0 left-0 z-10"
              data-tap={hand.tap}
              style={{ transform: `translate(${hand.x}px, ${hand.y}px)` }}
              aria-hidden
            >
              <svg
                width="30"
                height="34"
                viewBox="0 0 30 34"
                aria-hidden="true"
                className="drop-shadow-[0_6px_10px_rgba(0,0,0,0.5)]"
              >
                <path
                  d="M9 2.5a2.5 2.5 0 0 1 5 0V14l1-.2V9.8a2.4 2.4 0 0 1 4.8 0v4.4l.9-.1v-2.6a2.3 2.3 0 0 1 4.6 0v9.4C25.3 27.7 21.4 32 15.6 32h-1.3c-3.3 0-5.6-1.4-7.4-4L2 20.6a2.4 2.4 0 0 1 3.6-3.1L9 20.6V2.5Z"
                  fill="#fff"
                  stroke="#111"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          ) : null}
        </div>
        <div className="rounded-2xl border border-line/70 bg-surface-1/70 p-5 sm:p-7">
          <div className="mb-2 font-mono text-[11px] tracking-wider text-subtle uppercase">
            Електронна музика · рівень {level} «{levelInfo[level].title}»
          </div>
          <LevelText
            texts={techno.levels}
            level={level}
            className="text-[17px] leading-relaxed sm:text-[19px]"
          />
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-4">
          {([0, 1, 2, 3] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => pick(l)}
              className={`rounded-xl border p-3 text-left text-[12.5px] transition-colors ${
                l === level ? "border-accent/60 bg-accent-soft" : "border-line/60 hover:border-line-strong"
              }`}
            >
              <div className="font-semibold text-fg">
                {l} · {levelInfo[l].title}
              </div>
              <div className="mt-0.5 text-muted">{levelInfo[l].how}</div>
            </button>
          ))}
        </div>
        {!touched && !calm ? (
          <p className="mt-3 text-[12px] text-subtle">
            Сова гортає рівні сама — натисніть будь-який, щоб зупинити.
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function AtlasView() {
  return (
    <div className="space-y-24 pb-10 sm:space-y-32">
      <div>
        <Hero />
        <GenreMarquee />
      </div>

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
