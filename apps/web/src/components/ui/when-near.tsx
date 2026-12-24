"use client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useScrollElement } from "@/lib/scroll";

/** Малює вміст, коли до нього догортали (із запасом в екран). Висоту місця задає className, щоб сторінка не стрибала. */
export function WhenNear({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  // Запас рахується від прокрутки сторінки: від вікна він не діє, бо вміст обрізає сама прокрутка.
  const root = useScrollElement();
  useEffect(() => {
    const el = ref.current;
    if (!el || near || !root) return;
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), {
      root,
      rootMargin: "600px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [near, root]);
  return (
    <div ref={ref} className={className}>
      {near ? children : null}
    </div>
  );
}
