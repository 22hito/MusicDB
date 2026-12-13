"use client";
import type { ReactNode } from "react";
import { Cover } from "@/components/ui/cover";
import { cn } from "@/lib/cn";
import { useDominantColor } from "@/lib/color";

/**
 * Шапка сторінки-контексту (альбом, плейлист, пісня, жанр, виконавець): велика обкладинка й велика назва.
 * Тло — суцільна смуга, приглушений колір самої обкладинки (як фон сторінки релізу в магазині платівок),
 * без сяйва й градієнтів. Тип (альбом, сингл…) — першим словом у рядку метаданих, а не написом над назвою.
 */
export function PageHeader({
  image,
  imageMosaic,
  seed,
  kind,
  title,
  meta,
  round,
  art,
  glow,
  children,
}: {
  image: string | null | undefined;
  imageMosaic?: string[];
  seed: string;
  kind: string;
  title: string;
  meta?: ReactNode;
  round?: boolean;
  /** Застаріле: платівку за обкладинкою більше не показуємо. */
  disc?: { playing: boolean };
  /** Власна «обкладинка» замість зображення (жанр, вподобані). */
  art?: ReactNode;
  /** Колір тла, якщо немає зображення. */
  glow?: string;
  children?: ReactNode;
}) {
  const dominant = useDominantColor(image ?? imageMosaic?.[0], seed);
  const color = glow ?? dominant;
  const long = title.length > 28;
  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute inset-x-0 -top-16 bottom-0 transition-[background-color] duration-500"
        style={{ backgroundColor: `color-mix(in srgb, ${color} 26%, var(--n-bg))` }}
        aria-hidden
      />
      <header className="relative flex flex-col items-center gap-6 px-4 pt-8 pb-8 sm:flex-row sm:items-end sm:gap-8 sm:px-6 sm:pt-10">
        <div className="relative shrink-0">
          {art ?? (
            <Cover
              src={image}
              {...(imageMosaic ? { mosaic: imageMosaic } : {})}
              alt={title}
              size={256}
              seed={seed}
              priority
              rounded={round ? "full" : "md"}
              className="relative w-48 shadow-[0_8px_24px_rgba(0,0,0,0.35)] sm:w-52 xl:w-60"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col items-center text-center sm:items-start sm:text-left">
          <h1
            className={cn(
              "title-display text-balance text-fg",
              long
                ? "text-[30px] sm:text-[40px] xl:text-[48px]"
                : "text-[40px] sm:text-[60px] xl:text-[76px]",
            )}
            style={{ lineHeight: 1 }}
          >
            {title}
          </h1>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[14px] text-fg-2 sm:justify-start">
            <span className="text-muted">{kind}</span>
            {meta ? (
              <>
                <Dot />
                {meta}
              </>
            ) : null}
          </div>
        </div>
      </header>
      {children ? <div className="relative">{children}</div> : null}
    </div>
  );
}

/** «Обкладинка» без зображення: суцільний колір і символ (жанр, вподобані). */
export function HeaderArt({ from, to, children }: { from: string; to: string; children: ReactNode }) {
  return (
    <div
      className="relative flex aspect-square w-48 items-center justify-center rounded-[3px] sm:w-52 xl:w-60"
      style={{ background: `color-mix(in srgb, ${from} 55%, ${to})` }}
    >
      {children}
    </div>
  );
}

/** Рядок дій під шапкою: головна кнопка «Відтворити», решта — квадратні кнопки-іконки з рамкою. */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex flex-wrap items-center gap-2 px-4 py-5 sm:px-6 [&>button:not(.accent-grad)]:size-11 [&>button:not(.accent-grad)]:rounded-md [&>button:not(.accent-grad)]:border [&>button:not(.accent-grad)]:border-line [&>button:not(.accent-grad)]:hover:bg-surface-2 [&>button:not(.accent-grad)>svg]:size-5">
      {children}
    </div>
  );
}

/** Роздільник у рядку метаданих — тонка вертикальна риска замість крапки по центру. */
export function Dot() {
  return <span className="inline-block h-3.5 w-px bg-line-strong" aria-hidden />;
}
