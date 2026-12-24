"use client";
/** Платівка з кільцем на шість відрізків: скільки секунд уже відкрито й чим скінчилася кожна спроба. */
import { DAILY_SECONDS } from "@musicdb/groove/clock";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import type { Mark } from "@/lib/daily";
import type { Clip } from "./clip";

const R = 150;
const LENGTH = 2 * Math.PI * R;
const GAP = 17;
/** Коротким відрізкам — помітний мінімум: чесна пропорція зробила б першу секунду крапкою. */
const SEGMENTS = (() => {
  const w = DAILY_SECONDS.map((s, i) => Math.sqrt(s - (DAILY_SECONDS[i - 1] ?? 0)));
  const sum = w.reduce((a, b) => a + b, 0);
  let from = 0;
  return w.map((x, i) => {
    const len = (x / sum) * LENGTH;
    const seg = {
      from: from + GAP / 2,
      len: len - GAP,
      t0: DAILY_SECONDS[i - 1] ?? 0,
      t1: DAILY_SECONDS[i]!,
    };
    from += len;
    return seg;
  });
})();

export function Record({
  clip,
  open,
  tries,
  coverUrl,
  loading,
  label,
}: {
  clip: Clip;
  open: number;
  tries: Mark[];
  coverUrl: string | null | undefined;
  loading: boolean;
  label: string;
}) {
  const heads = useRef<(SVGCircleElement | null)[]>([]);
  // Рух кільця — повз React: 60 оновлень стану на секунду тут ні до чого.
  useEffect(() => {
    const paint = (now: number) =>
      SEGMENTS.forEach((s, i) => {
        const part = Math.max(0, Math.min(1, (now - s.t0) / (s.t1 - s.t0)));
        const head = heads.current[i];
        head?.setAttribute("stroke-dasharray", `${part * s.len} ${LENGTH}`);
        // Заокруглений кінець малює крапку навіть за нульової довжини.
        head?.setAttribute("visibility", part > 0 ? "visible" : "hidden");
      });
    const fade = (opacity: string, transition: string) => {
      for (const head of heads.current) if (head) Object.assign(head.style, { opacity, transition });
    };
    // Уривок скінчився — лінія лишається там, куди дійшла, і м'яко гасне.
    if (!clip.playing) {
      paint(clip.at());
      return fade("0", "opacity 500ms ease 250ms");
    }
    fade("1", "none");
    let frame = requestAnimationFrame(function tick() {
      paint(clip.at());
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [clip.playing, clip.at]);

  return (
    <div className="relative mt-5 aspect-square w-[min(78vw,clamp(220px,38dvh,440px))]">
      <svg viewBox="0 0 320 320" className="absolute inset-0 -rotate-90" aria-hidden>
        {SEGMENTS.map((s, i) => (
          <g key={s.t1} fill="none" strokeWidth={9} strokeLinecap="round">
            <circle
              cx={160}
              cy={160}
              r={R}
              strokeDasharray={`${s.len} ${LENGTH}`}
              strokeDashoffset={-s.from}
              className={cn("daily-seg", i < open && "daily-seg-open", tries[i] && `daily-seg-${tries[i]}`)}
            />
            <circle
              ref={(el) => {
                heads.current[i] = el;
              }}
              cx={160}
              cy={160}
              r={R}
              strokeDasharray={`0 ${LENGTH}`}
              strokeDashoffset={-s.from}
              visibility="hidden"
              className="stroke-white"
            />
          </g>
        ))}
      </svg>
      <div className="daily-disc absolute inset-[8.5%] rounded-full" data-playing={clip.playing || undefined}>
        {coverUrl ? (
          <img
            src={coverUrl}
            alt=""
            className="daily-cover absolute inset-0 size-full rounded-full object-cover"
          />
        ) : null}
      </div>
      <button
        type="button"
        onClick={clip.toggle}
        disabled={loading}
        aria-label={label}
        className="daily-play absolute top-1/2 left-1/2 flex size-[96px] -translate-1/2 items-center justify-center rounded-full disabled:opacity-50"
      >
        {clip.playing ? (
          <Pause className="size-10" fill="currentColor" strokeWidth={0} />
        ) : (
          <Play className="size-10 translate-x-[3px]" fill="currentColor" strokeWidth={0} />
        )}
      </button>
    </div>
  );
}
