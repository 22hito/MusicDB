"use client";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Текст заголовка (двоскладові заголовки v1 — «Колесо» + «фортуни» — тепер звичайним рядком, без ефектів). */
export function HlText({ text, accent }: { text: string; accent?: string }) {
  return <>{accent !== undefined ? `${text} ${accent}` : text}</>;
}

/** Шапка розділу: «Топ 100 найпрослуханіших», «Колесо фортуни» тощо. */
export function PageTitle({
  pre,
  accent,
  sub,
  actions,
  className,
}: {
  pre: string;
  accent: string;
  sub?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-end justify-between gap-4 px-4 pt-6 pb-6 sm:px-6 sm:pt-8",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="title-display text-[34px] sm:text-[52px]">
          <HlText text={pre} accent={accent} />
        </h1>
        {sub ? <p className="mt-2 max-w-[60ch] text-[15px] text-muted">{sub}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Перемикач-вкладки: текстові кнопки, обрана — колір тексту й підкреслення (як закладки в каталозі). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  disabled,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div className={cn("inline-flex flex-wrap items-center gap-x-4 gap-y-1", className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          disabled={disabled}
          onClick={() => !disabled && onChange(o.value)}
          className={cn(
            "relative inline-flex h-9 items-center gap-1.5 text-sm font-semibold whitespace-nowrap transition-colors duration-150",
            "after:absolute after:inset-x-0 after:bottom-1 after:h-[2px] after:rounded-full after:transition-colors",
            value === o.value ? "text-fg after:bg-accent" : "text-muted after:bg-transparent hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Число з розрядами. Колись «набігало» від нуля — тепер одразу показує значення: цифри мають читатися, а не грати. */
export function CountUp({ value }: { value: number; duration?: number }) {
  return <>{value.toLocaleString("uk-UA")}</>;
}
