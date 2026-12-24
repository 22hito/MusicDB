"use client";
import { AnimatePresence, motion, useMotionValue, useSpring } from "motion/react";
import Image from "next/image";
import { type ComponentProps, type CSSProperties, useState } from "react";
import { useAtlas, useCalm, useInView } from "@/atlas/hooks";
import { MotionScope } from "@/components/motion-scope";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

/**
 * Темп жанрів: 14 смуг, по одній на родину; висота — швидкість. Кожна б'є у типовому темпі свого жанру
 * (реггі — 76 ударів за хвилину, метал — 168), експериментальна — без метра, хаотично.
 * Наведення: смуга розширюється, а біля курсора спливає фото родини.
 */
/**
 * Тип переходу для View Transitions. Через розгортання, бо настільний застосунок перевіряє цей файл зі
 * старішими типами Next, де пропа ще немає (у вебі вона працює).
 */
const forwardNav = { transitionTypes: ["nav-forward"] } as Record<string, unknown>;

function SpectrumView({ compact = false }: { compact?: boolean }) {
  const [ref, live] = useInView<HTMLDivElement>();
  const calm = useCalm();
  const t = useT();
  const { families, photos } = useAtlas();
  const [hover, setHover] = useState<string | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 300, damping: 30 });
  const sy = useSpring(y, { stiffness: 300, damping: 30 });
  const hovered = families.find((f) => f.slug === hover);

  return (
    <div
      ref={ref}
      data-live={live && !calm}
      className="relative"
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        x.set(e.clientX - r.left);
        y.set(e.clientY - r.top);
      }}
      onPointerLeave={() => setHover(null)}
    >
      <div className={cn("flex items-end gap-1.5 sm:gap-2", compact ? "h-28" : "h-48 sm:h-64")}>
        {families.map((f, i) => {
          // Висота — темп: 60 ударів — третина висоти, 180 — повна.
          const rest = f.pulse ? Math.min(0.96, 0.32 + ((f.pulse - 60) / 120) * 0.66) : 0.5;
          const active = hover === f.slug;
          return (
            <Link
              key={f.slug}
              href={`/atlas/${f.slug}`}
              {...forwardNav}
              onPointerEnter={() => setHover(f.slug)}
              onFocus={() => setHover(f.slug)}
              aria-label={`${f.name} — ${f.pulse ? `${f.pulse} BPM` : t("atlas.freeTempo")}`}
              className="spectrum-col atlas-hue group relative flex h-full min-w-0 flex-1 flex-col justify-end transition-[flex-grow] duration-500 ease-[var(--ease-out-expo)]"
              style={
                {
                  "--h": f.hue,
                  "--bpm": f.pulse || 60,
                  "--rest": rest.toFixed(2),
                  "--phase": `${-(i * 0.137) % 1}s`,
                  flexGrow: active ? 2.6 : 1,
                } as CSSProperties
              }
            >
              <span
                data-free={f.pulse === 0}
                className="spectrum-bar block h-full w-full rounded-t-[10px] rounded-b-[3px]"
                style={{
                  background: "linear-gradient(180deg, var(--c), var(--c-deep))",
                  boxShadow: active ? "0 0 32px -4px var(--c)" : undefined,
                }}
              />
              {!compact ? (
                <span
                  className={cn(
                    "mt-2 block text-center transition-colors",
                    active ? "text-fg" : "text-muted",
                  )}
                >
                  <span className="cond block text-[14px] sm:text-[18px]">{f.pulse || "—"}</span>
                  <span className="hidden truncate text-[12.5px] sm:block">{f.name}</span>
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>

      {/* Фото родини біля курсора — лише на пристроях з наведенням. */}
      <AnimatePresence>
        {hovered && !compact ? (
          <motion.div
            key={hovered.slug}
            className="pointer-events-none absolute top-0 left-0 z-10 hidden w-56 [@media(hover:hover)]:block"
            style={{ x: sx, y: sy, translateX: "-50%", translateY: "-112%" }}
            initial={{ opacity: 0, scale: 0.85, rotate: -4 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 420, damping: 28 }}
          >
            <div className="atlas-grain relative overflow-hidden rounded-xl shadow-2xl shadow-black/60">
              <Image
                src={photos[hovered.photos[0]].src}
                alt=""
                width={448}
                height={300}
                className="aspect-[3/2] w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-8 pb-2">
                <div className="serif-title text-lg text-white">{hovered.name}</div>
                <div className="text-[12.5px] text-white/75">
                  {hovered.origin}, {hovered.born}
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function Spectrum(props: ComponentProps<typeof SpectrumView>) {
  return (
    <MotionScope>
      <SpectrumView {...props} />
    </MotionScope>
  );
}
