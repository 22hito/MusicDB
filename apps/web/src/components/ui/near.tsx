"use client";
import { type ReactNode, startTransition, useEffect, useRef, useState } from "react";
import { useScrollElement } from "@/lib/scroll";

type Watch = (near: boolean) => void;
const observers = new WeakMap<Element, { io: IntersectionObserver; watches: Map<Element, Watch> }>();

/** Один спостерігач на прокрутку, а не на кожну з сотень плиток. */
function watch(root: Element, el: Element, cb: Watch) {
  let entry = observers.get(root);
  if (!entry) {
    const watches = new Map<Element, Watch>();
    const io = new IntersectionObserver(
      (list) => {
        // Перехід, а не звичайне оновлення: десяток плиток з'являється частинами й не збиває прокрутку.
        startTransition(() => {
          for (const e of list) watches.get(e.target)?.(e.isIntersecting);
        });
      },
      { root, rootMargin: "150% 0px" },
    );
    entry = { io, watches };
    observers.set(root, entry);
  }
  const { io, watches } = entry;
  watches.set(el, cb);
  io.observe(el);
  return () => {
    watches.delete(el);
    io.unobserve(el);
  };
}

/**
 * Плитка чи частина довгого списку, яка існує, лише поки до неї не далі ніж півтора екрана; далі лишається порожнє
 * місце того самого розміру. Без цього кожна догорнута пісня назавжди лишалася в пам'яті: ~50 КБ і картинка.
 *
 * div — плитка сітки: квадратна обкладинка й підпис; місце тримає пропорцію, тож не стрибає, коли вікно змінює
 * ширину. tbody — група рядків таблиці.
 */
export function Near({
  as: Tag = "div",
  initially = false,
  children,
}: {
  as?: "div" | "tbody";
  /** Перші плитки малює ще сервер. */
  initially?: boolean;
  children: ReactNode;
}) {
  const root = useScrollElement();
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(initially);
  const rest = useRef<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!root || !el) return;
    return watch(root, el, (now) => {
      // Фокус клавіатури тримаємо: інакше він злетів би на початок сторінки.
      if (!now && el.contains(document.activeElement)) return;
      if (!now && el.childElementCount && !el.querySelector("[data-far]"))
        rest.current = Tag === "div" ? Math.max(0, el.offsetHeight - el.offsetWidth) : el.offsetHeight;
      setNear(now);
    });
  }, [root, Tag]);
  const box = rest.current;
  if (Tag === "tbody")
    return (
      <tbody ref={ref as React.RefObject<HTMLTableSectionElement>}>
        {near ? (
          children
        ) : (
          <tr data-far aria-hidden>
            <td colSpan={20} style={{ height: box ?? 1400 }} />
          </tr>
        )}
      </tbody>
    );
  return (
    <div ref={ref as React.RefObject<HTMLDivElement>} className="min-w-0">
      {near ? children : <div data-far aria-hidden style={{ paddingTop: "100%", height: box ?? 60 }} />}
    </div>
  );
}
