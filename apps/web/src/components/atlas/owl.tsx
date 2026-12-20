"use client";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect, useId, useRef } from "react";
import type { Level } from "@/atlas/data";
import { useCalm } from "@/atlas/hooks";
import { cn } from "@/lib/cn";

const spring = { type: "spring", stiffness: 380, damping: 22 } as const;
const enter = {
  initial: { opacity: 0, y: -26, rotate: -14, scale: 0.6 },
  animate: { opacity: 1, y: 0, rotate: 0, scale: 1 },
  exit: { opacity: 0, y: -18, rotate: 10, scale: 0.7 },
  transition: spring,
};

/**
 * Сова-провідниця атласу. Та сама сова, що в логотипі, але велика: стежить очима за курсором, кліпає,
 * на кожному рівні пояснень має свій аксесуар (совеня — пір'їнка, любитель — навушники, музикантка —
 * берет і ноти, професорка — окуляри й шапочка). Нахил голови й зіниці — пружини motion.
 */
export function Owl({ level, className, size = 200 }: { level: Level; className?: string; size?: number }) {
  const id = useId().replace(/:/g, "");
  const calm = useCalm();
  const ref = useRef<SVGSVGElement>(null);
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 220, damping: 18 });
  const sy = useSpring(py, { stiffness: 220, damping: 18 });
  const tilt = useTransform(sx, [-6, 6], [-5, 5]);

  useEffect(() => {
    if (calm) {
      px.set(0);
      py.set(0);
      return;
    }
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height * 0.45);
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, d / 260);
        px.set((dx / d) * 6 * k);
        py.set((dy / d) * 5 * k);
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, [calm, px, py]);

  const body = `owl-body-${id}`;
  const iris = `owl-iris-${id}`;

  return (
    <motion.svg
      ref={ref}
      viewBox="0 0 200 210"
      width={size}
      height={size * 1.05}
      className={cn("owl-big overflow-visible", className)}
      role="img"
      aria-label={["Совеня", "Сова в навушниках", "Сова-музикантка", "Сова-професорка"][level]}
      style={{ rotate: tilt, originX: "50%", originY: "80%" }}
    >
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--n-accent-strong, #FFCB5C)" />
          <stop offset="1" stopColor="var(--n-accent, #F5B83D)" />
        </linearGradient>
        <radialGradient id={iris} cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#fff3cf" />
          <stop offset="0.45" stopColor="var(--n-accent, #F5B83D)" />
          <stop offset="1" stopColor="var(--n-accent-lo, #b9781d)" />
        </radialGradient>
      </defs>

      {/* тінь під совою */}
      <ellipse cx="100" cy="196" rx="52" ry="7" fill="black" opacity="0.28" />

      {/* крила — злегка помахують при зміні рівня */}
      <motion.path
        key={`wl-${level}`}
        d="M44 110 C20 124 22 160 46 176 C44 150 46 132 54 118 Z"
        fill="var(--n-accent-lo, #b9781d)"
        initial={calm ? false : { rotate: 0 }}
        animate={calm ? undefined : { rotate: [0, -16, 0, -8, 0] }}
        transition={{ duration: 0.7 }}
        style={{ originX: "54px", originY: "118px" }}
      />
      <motion.path
        key={`wr-${level}`}
        d="M156 110 C180 124 178 160 154 176 C156 150 154 132 146 118 Z"
        fill="var(--n-accent-lo, #b9781d)"
        initial={calm ? false : { rotate: 0 }}
        animate={calm ? undefined : { rotate: [0, 16, 0, 8, 0] }}
        transition={{ duration: 0.7 }}
        style={{ originX: "146px", originY: "118px" }}
      />

      {/* тіло: та сама форма, що в логотипі, у масштабі */}
      <path d="M40 34 67 49a57 57 0 0 1 66 0L160 34v72a60 60 0 0 1-120 0V34Z" fill={`url(#${body})`} />
      {/* пір'я на грудях */}
      <g fill="none" stroke="var(--n-bg, #09090d)" strokeOpacity="0.22" strokeWidth="3" strokeLinecap="round">
        <path d="M82 140q6 6 12 0M106 140q6 6 12 0M94 152q6 6 12 0M70 152q6 6 12 0M118 152q6 6 12 0M82 164q6 6 12 0M106 164q6 6 12 0" />
      </g>

      {/* очі */}
      {[72, 128].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="92" r="25" fill="var(--n-bg, #09090d)" />
          <motion.g style={{ x: sx, y: sy }}>
            <circle cx={cx} cy="92" r="13" fill={`url(#${iris})`} />
            <circle cx={cx} cy="92" r="6" fill="var(--n-bg, #09090d)" />
            <circle cx={cx - 4} cy="87" r="2.6" fill="#fff" opacity="0.9" />
          </motion.g>
          {/* повіка для кліпання */}
          <rect
            className="owl-lid"
            x={cx - 26}
            y="66"
            width="52"
            height="52"
            fill={`url(#${body})`}
            style={{ transformBox: "fill-box", transformOrigin: "top" }}
          />
        </g>
      ))}
      {/* дзьоб */}
      <path d="M100 112 92 126h16l-8-14Z" fill="var(--n-bg, #09090d)" />

      <AnimatePresence mode="popLayout">
        {level === 0 ? (
          <motion.g key="a0" {...(calm ? {} : enter)}>
            {/* пір'їнка-чубчик і рум'янці */}
            <path
              d="M100 48c-8-14 4-24 14-18-9 0-12 8-6 14"
              fill="none"
              stroke="var(--n-accent-lo)"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <ellipse cx="56" cy="118" rx="9" ry="5" fill="#ff7a8a" opacity="0.45" />
            <ellipse cx="144" cy="118" rx="9" ry="5" fill="#ff7a8a" opacity="0.45" />
          </motion.g>
        ) : null}
        {level === 1 ? (
          <motion.g key="a1" {...(calm ? {} : enter)}>
            {/* навушники */}
            <path
              d="M34 98C34 40 166 40 166 98"
              fill="none"
              stroke="var(--n-text, #ece7dd)"
              strokeWidth="8"
              strokeLinecap="round"
              opacity="0.92"
            />
            <rect
              x="22"
              y="84"
              width="22"
              height="38"
              rx="10"
              fill="#2a2d3a"
              stroke="var(--n-text, #ece7dd)"
              strokeWidth="3"
            />
            <rect
              x="156"
              y="84"
              width="22"
              height="38"
              rx="10"
              fill="#2a2d3a"
              stroke="var(--n-text, #ece7dd)"
              strokeWidth="3"
            />
            <circle cx="33" cy="103" r="4" fill="var(--n-accent)" />
            <circle cx="167" cy="103" r="4" fill="var(--n-accent)" />
          </motion.g>
        ) : null}
        {level === 2 ? (
          <motion.g key="a2" {...(calm ? {} : enter)}>
            {/* берет і ноти, що злітають */}
            <ellipse cx="104" cy="40" rx="46" ry="14" fill="#7a2c3a" transform="rotate(-10 104 40)" />
            <circle cx="104" cy="26" r="5" fill="#7a2c3a" />
            <g className={calm ? undefined : "owl-notes"} fill="var(--n-accent-2, #b79cff)">
              <path d="M168 60v-22l12-3v20" stroke="var(--n-accent-2, #b79cff)" strokeWidth="3" fill="none" />
              <circle cx="165" cy="61" r="5" />
              <circle cx="177" cy="57" r="5" />
              <path d="M24 52V34" stroke="var(--n-accent-2, #b79cff)" strokeWidth="3" />
              <circle cx="20" cy="53" r="5" />
            </g>
          </motion.g>
        ) : null}
        {level === 3 ? (
          <motion.g key="a3" {...(calm ? {} : enter)}>
            {/* окуляри */}
            <g fill="none" stroke="var(--n-text, #ece7dd)" strokeWidth="4">
              <circle cx="72" cy="92" r="28" />
              <circle cx="128" cy="92" r="28" />
              <path d="M100 90q0-6 0 0" />
              <path d="M98 88q2-4 4 0" strokeWidth="4" />
            </g>
            {/* шапочка магістра */}
            <path
              d="M100 6 156 26 100 46 44 26Z"
              fill="#1d2030"
              stroke="var(--n-text, #ece7dd)"
              strokeWidth="2"
            />
            <path d="M70 36v14c18 10 42 10 60 0V36" fill="#1d2030" />
            <path d="M100 26 146 34v26" fill="none" stroke="var(--n-accent)" strokeWidth="3" />
            <circle cx="146" cy="62" r="5" fill="var(--n-accent)" />
          </motion.g>
        ) : null}
      </AnimatePresence>
    </motion.svg>
  );
}
