"use client";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/**
 * Фільтр-ярлик (жанр, джерело, тип). Обраний — «інверсія» (світлий фон, темний текст), як вибраний
 * розділювач у ящику з платівками; бурштин лишаємо для того, що грає.
 */
export function Chip({
  active,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
        active ? "border-fg bg-fg text-bg" : "border-line-strong text-fg-2 hover:border-fg/60 hover:text-fg",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
