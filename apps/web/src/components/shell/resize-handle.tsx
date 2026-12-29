"use client";
import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { clampPanel, PANELS, PANELS_COOKIE, type Panel, readPanels } from "@/lib/panels";
import { uiScale } from "@/lib/rem";
import { writeCookie } from "@/lib/settings";
import { useUi } from "@/lib/ui-store";

/** Вужче за це бічна панель згортається до іконок. */
const COLLAPSE_AT = 150;

/** Куди тягнути, щоб панель побільшала: сторінка ліворуч від межі, праворуч чи над нею. */
const GROWS = { sidebar: 1, right: -1, library: -1 } as const;

/**
 * Рухома межа панелі: лежить у самій панелі на її краю. Тягнеться мишкою, пальцем або стрілками; подвійне
 * натискання чи Enter повертає звичайний розмір. Під час руху міняється лише CSS-змінна — React не перемальовує нічого.
 */
export function ResizeHandle({ panel }: { panel: Panel }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  /** before — розмір, виставлений раніше: до нього панель повернеться, якщо її згорнути й розгорнути. */
  const drag = useRef<{ from: number; size: number; before: string } | null>(null);
  const vertical = panel !== "library";
  const root = () => document.documentElement;

  const size = () => {
    const box = ref.current!.parentElement!.getBoundingClientRect();
    return (vertical ? box.width : box.height) / uiScale();
  };
  const tell = () => ref.current?.setAttribute("aria-valuenow", String(Math.round(size())));
  const css = PANELS[panel].css;
  const apply = (px: number, before = root().style.getPropertyValue(css)) => {
    const collapse = panel === "sidebar" && px < COLLAPSE_AT;
    if (panel === "sidebar" && useUi.getState().sidebarCollapsed !== collapse)
      useUi.getState().toggleSidebar();
    root().style.setProperty(css, collapse ? before : `${clampPanel(panel, px) / 16}rem`);
  };
  const save = () => {
    tell();
    writeCookie(PANELS_COOKIE, readPanels(root().style));
  };
  const reset = () => {
    root().style.removeProperty(css);
    save();
  };

  const at = (e: PointerEvent) => (vertical ? e.clientX : e.clientY);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { from: at(e), size: size(), before: root().style.getPropertyValue(css) };
    root().dataset.resizing = vertical ? "x" : "y";
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (d) apply(d.size + ((at(e) - d.from) / uiScale()) * GROWS[panel], d.before);
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    // Просте натискання розміру не міняє. Після руху запам'ятовуємо те, що вийшло насправді: екран міг не пустити далі.
    if (Math.abs(at(e) - d.from) > 2) {
      if (!(panel === "sidebar" && useUi.getState().sidebarCollapsed)) apply(size());
      save();
    }
    delete root().dataset.resizing;
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Enter") return reset();
    const [less, more] = vertical ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    const dir = e.key === more ? 1 : e.key === less ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    // Стрілки на сторінці перемотують пісню — тут вони рухають межу.
    e.stopPropagation();
    // Без анімації, інакше наступне натискання виміряло б панель посеред руху.
    root().dataset.resizing = "key";
    apply(size() + dir * GROWS[panel] * (e.shiftKey ? 64 : 16));
    save();
    requestAnimationFrame(() => delete root().dataset.resizing);
  };

  return (
    <div
      ref={ref}
      role="separator"
      tabIndex={0}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-label={t("nav.resize")}
      aria-valuemin={PANELS[panel].min}
      aria-valuemax={PANELS[panel].max}
      aria-valuenow={PANELS[panel].min}
      title={t("nav.resize")}
      onFocus={tell}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={reset}
      onKeyDown={key}
      className={cn(
        "resize-handle",
        panel === "sidebar" && "-right-[5px] max-[1099px]:hidden",
        panel === "right" && "-left-[5px]",
      )}
    />
  );
}
