"use client";
import { type CSSProperties, type ElementType, useEffect, useRef, useState } from "react";
import { useCalm, useInView } from "@/atlas/hooks";
import { cn } from "@/lib/cn";

/**
 * Заголовок, що «вмикається» літера за літерою (кожна піднімається з-під маски), а під курсором
 * літери підскакують і світяться кольором родини — як клавіші, що звучать під пальцями.
 * Для екранних читачів — звичайний текст (aria-label), розбиття сховане.
 */
export function KineticTitle({
  text,
  as: Tag = "h1",
  className,
  glow,
  delay = 0,
  onView = false,
}: {
  text: string;
  as?: ElementType;
  className?: string;
  glow?: string;
  delay?: number;
  /** Літери «вмикаються», лише коли заголовок заходить в екран (для заголовків секцій). */
  onView?: boolean;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [setView, visible] = useInView<HTMLElement>("-12% 0px");
  const [played, setPlayed] = useState(!onView);
  useEffect(() => {
    if (visible) setPlayed(true);
  }, [visible]);
  const calm = useCalm();
  const raf = useRef(0);

  const onMove = (e: React.PointerEvent) => {
    if (calm || e.pointerType === "touch") return;
    const x = e.clientX;
    const y = e.clientY;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const chars = ref.current?.querySelectorAll<HTMLElement>(".kt-char");
      if (!chars) return;
      for (const c of chars) {
        const r = c.getBoundingClientRect();
        const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
        const k = Math.max(0, 1 - d / 140);
        c.style.setProperty("--lift", (k * k * 14).toFixed(1));
        c.style.setProperty("--glow", (k * 0.9).toFixed(2));
      }
    });
  };
  const onLeave = () => {
    const chars = ref.current?.querySelectorAll<HTMLElement>(".kt-char");
    for (const c of chars ?? []) {
      c.style.setProperty("--lift", "0");
      c.style.setProperty("--glow", "0");
    }
  };

  let i = 0;
  const words = text.split(" ");
  return (
    <Tag
      ref={(el: HTMLElement | null) => {
        ref.current = el;
        if (onView) setView(el);
      }}
      aria-label={text}
      data-wait={!played}
      className={cn("kt select-none", className)}
      style={glow ? ({ "--kt-glow": glow } as CSSProperties) : undefined}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      {words.map((w, wi) => (
        <span key={wi} aria-hidden className="inline-block whitespace-nowrap">
          {Array.from(w).map((ch) => {
            const idx = i++;
            return (
              <span key={idx} className="kt-mask">
                <span className="kt-in" style={{ "--i": idx + delay } as CSSProperties}>
                  <span className="kt-char">{ch}</span>
                </span>
              </span>
            );
          })}
          {wi < words.length - 1 ? <span className="inline-block w-[0.28em]" /> : null}
        </span>
      ))}
    </Tag>
  );
}
