"use client";
import { AnimatePresence, motion } from "motion/react";
import { LEVELS, type Level } from "@/atlas/data";
import { setLevel, useAtlas, useCalm, useLevel } from "@/atlas/hooks";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

/**
 * Перемикач рівнів пояснень. Активна «капсула» ковзає між кнопками (спільний layoutId motion),
 * а вибір запам'ятовується для всього атласу.
 */
export function LevelSwitch({
  className,
  name = "atlas-level-pill",
  value,
  onChange,
}: {
  className?: string;
  name?: string;
  /** Керований режим (демо): свій рівень, не глобальний. */
  value?: Level;
  onChange?: (l: Level) => void;
}) {
  const global = useLevel();
  const level = value ?? global;
  const t = useT();
  const { levelInfo } = useAtlas();
  return (
    <div
      role="radiogroup"
      aria-label={t("atlas.levelAria")}
      className={cn("inline-flex flex-wrap gap-1 rounded-full bg-surface-2/80 p-1 backdrop-blur", className)}
    >
      {LEVELS.map((l) => {
        const on = l === level;
        return (
          <button
            key={l}
            data-level={l}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => (onChange ? onChange(l) : setLevel(l))}
            className={cn(
              "relative isolate rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors sm:px-4",
              on ? "text-on-accent" : "text-muted hover:text-fg",
            )}
          >
            {on ? (
              <motion.span
                layoutId={name}
                className="accent-grad absolute inset-0 -z-10 rounded-full"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
                aria-hidden
              />
            ) : null}
            <span className="mr-1.5 font-mono text-[11px] opacity-70">{l}</span>
            {levelInfo[l].title}
          </button>
        );
      })}
    </div>
  );
}

/** Текст рівня: при зміні слова проявляються з розмиття хвилею зліва направо. */
export function LevelText({
  texts,
  className,
  level: fixed,
}: {
  texts: readonly string[];
  className?: string;
  level?: Level;
}) {
  const global = useLevel();
  const level = fixed ?? global;
  const calm = useCalm();
  const text = texts[level] ?? texts[1] ?? "";
  const words = text.split(" ");
  return (
    <div className={cn("relative", className)} aria-live="polite">
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={level}
          className="text-pretty"
          exit={calm ? undefined : { opacity: 0, filter: "blur(6px)", y: -6 }}
          transition={{ duration: 0.18 }}
        >
          {words.map((w, i) => (
            <motion.span
              key={i}
              className="lv-word"
              initial={calm ? false : { opacity: 0, filter: "blur(8px)", y: 8 }}
              animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
              transition={{ delay: Math.min(i * 0.018, 0.9), duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            >
              {w}
              {i < words.length - 1 ? " " : ""}
            </motion.span>
          ))}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

export function LevelCaption({ level }: { level: Level }) {
  const info = useAtlas().levelInfo[level];
  return (
    <div className="text-[13px] text-muted">
      <span className="font-semibold text-fg">{info.owl}</span> · {info.how}
    </div>
  );
}
