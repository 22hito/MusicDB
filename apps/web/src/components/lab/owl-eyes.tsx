"use client";
import type { Groove, Hit } from "@musicdb/groove";
import { useId } from "react";
import { useI18n } from "@/lib/i18n";
import "@/lab/lab.css";

const RINGS = [
  { row: "hat", r: 104, w: 9, color: "var(--color-moon)" },
  { row: "snare", r: 90, w: 12, color: "var(--color-signal)" },
  { row: "kick", r: 73, w: 15, color: "var(--n-accent)" },
] as const;

/** Дуга одного кроку: 16 кроків по колу, перший — угорі, далі за годинниковою стрілкою. */
function arc(cx: number, cy: number, r: number, step: number) {
  const gap = 0.05;
  const a0 = (step / 16) * 2 * Math.PI - Math.PI / 2 + gap - Math.PI / 16;
  const a1 = ((step + 1) / 16) * 2 * Math.PI - Math.PI / 2 - gap - Math.PI / 16;
  const at = (a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M${at(a0)} A${r} ${r} 0 0 1 ${at(a1)}`;
}

const width = (hit: Hit, w: number) => (hit === 1 ? w * 0.45 : hit === 3 ? w * 1.15 : w);

/** Око-секвенсор: зовнішнє кільце — тарілка, середнє — малий, внутрішнє — бочка; зіниця — пульс бочки. */
export function BeatEye({
  cx = 120,
  cy = 120,
  groove,
  step,
  open,
}: {
  cx?: number;
  cy?: number;
  groove: Groove | null;
  /** Крок, що звучить (−1 — мовчить). */
  step: number;
  /** Чи око розплющене (звучить або головне). */
  open: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const kick = step >= 0 && !!groove && groove.rows.kick[step]! > 0;
  const accent = step >= 0 && !!groove && groove.rows.snare[step]! > 1;
  return (
    <g className={step >= 0 ? "eye-live" : undefined}>
      <defs>
        <radialGradient id={`iris-${id}`} cx="0.42" cy="0.36" r="0.75">
          <stop offset="0" stopColor="var(--n-accent-strong)" />
          <stop offset="0.6" stopColor="var(--n-accent)" />
          <stop offset="1" stopColor="var(--n-accent-lo)" />
        </radialGradient>
        <clipPath id={`clip-${id}`}>
          <circle cx={cx} cy={cy} r={60} />
        </clipPath>
      </defs>
      <circle cx={cx} cy={cy} r={114} fill="var(--n-bg)" stroke="var(--n-accent-lo)" strokeWidth={3} />
      {RINGS.map((ring) => (
        <g key={ring.row}>
          {groove
            ? groove.rows[ring.row].map((hit, i) => (
                <path
                  key={i}
                  d={arc(cx, cy, ring.r, i)}
                  fill="none"
                  strokeLinecap="round"
                  className="eye-hit"
                  data-now={i === step && hit > 0}
                  stroke={hit ? ring.color : i === step ? "var(--n-text-muted)" : "var(--n-border)"}
                  strokeWidth={hit ? width(hit, ring.w) : 2}
                />
              ))
            : null}
        </g>
      ))}
      <circle cx={cx} cy={cy} r={60} fill={`url(#iris-${id})`} />
      <g className="eye-pupil" data-beat={kick}>
        <circle cx={cx} cy={cy} r={accent ? 27 : 32} fill="#0a0c14" />
        <circle cx={cx - 11} cy={cy - 13} r={9} fill="#fff" opacity={0.92} />
        <circle cx={cx + 11} cy={cy + 11} r={4} fill="#fff" opacity={0.5} />
      </g>
      {/* Повіка: око, що мовчить, напівзаплющене. */}
      <g clipPath={`url(#clip-${id})`}>
        <rect
          x={cx - 62}
          y={cy - 62}
          width={124}
          height={124}
          fill="var(--n-accent-lo)"
          className="eye-lid"
          style={{ transform: `translateY(${open ? -124 : -66}px)` }}
        />
      </g>
    </g>
  );
}

/** Обличчя сови з двома очима-секвенсорами; натиснути на око — послухати його ритм. */
export function OwlFace({
  left,
  right,
  playing,
  step,
  onListen,
}: {
  left: Groove | null;
  right: Groove | null;
  playing: "left" | "right" | null;
  step: number;
  onListen: (side: "left" | "right") => void;
}) {
  const { t } = useI18n();
  const id = useId().replace(/:/g, "");
  return (
    <div className="relative mx-auto w-full max-w-[600px]">
      <svg viewBox="0 0 540 330" className="block h-auto w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={`fur-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--n-accent-strong)" />
            <stop offset="1" stopColor="var(--n-accent)" />
          </linearGradient>
        </defs>
        <g className="lab-head" data-lean={playing ?? undefined}>
          <path
            d="M62 12 C104 40 150 50 196 46 C244 38 296 38 344 46 C390 50 436 40 478 12 C486 58 508 96 516 146 C530 246 446 322 270 322 C94 322 10 246 24 146 C32 96 54 58 62 12 Z"
            fill={`url(#fur-${id})`}
          />
          <BeatEye
            cx={150}
            cy={172}
            groove={left}
            step={playing === "left" ? step : -1}
            open={playing !== "right"}
          />
          <BeatEye
            cx={390}
            cy={172}
            groove={right}
            step={playing === "right" ? step : -1}
            open={playing !== "left"}
          />
          <path d="M270 214 L292 244 L270 286 L248 244 Z" fill="#d97324" />
          <path d="M270 214 L292 244 L270 252 L248 244 Z" fill="#f0943f" />
        </g>
      </svg>
      {(["left", "right"] as const).map((side) => (
        <button
          key={side}
          type="button"
          onClick={() => onListen(side)}
          aria-pressed={playing === side}
          aria-label={t(side === "left" ? "lab.listenLeft" : "lab.listenRight")}
          className="absolute top-[18%] aspect-square w-[42%] rounded-full focus-visible:outline-4 focus-visible:outline-offset-4"
          style={{ left: side === "left" ? "6.7%" : "51.2%" }}
        />
      ))}
    </div>
  );
}
