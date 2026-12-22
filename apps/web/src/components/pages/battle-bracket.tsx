"use client";
/**
 * Сітка турніру: учасники з двох боків, раунди сходяться до переможця в центрі. На сторінці батлу вона
 * показує, хто грає, у самому турнірі — хто вже пройшов далі. Малюємо щонайбільше 32 учасників.
 */
import type { Track } from "@musicdb/contracts/client";
import type { TournamentState } from "@musicdb/player";
import { type CSSProperties, type ReactNode, useMemo } from "react";
import { Cover } from "@/components/ui/cover";
import { cn } from "@/lib/cn";

export const BRACKET_MAX = 32;

type Cell = { key: string; x: number; y: number; track: Track | null; out: boolean; first: boolean };

export function Bracket({
  tracks,
  size,
  state,
  children,
}: {
  tracks: Track[] | null;
  size: number;
  state?: TournamentState<Track>;
  /** Центр сітки: кнопка «Почати» або переможець. */
  children?: ReactNode;
}) {
  const shown = Math.min(size, BRACKET_MAX);
  const half = shown / 2;
  const cols = Math.log2(half) + 1;

  const { cells, lines } = useMemo(() => {
    // Хто грає в кожному раунді: перший — усі, далі — переможці попереднього (поки відомі).
    const rounds: (Track | null)[][] = [Array.from({ length: shown }, (_, i) => tracks?.[i] ?? null)];
    const lost = new Set<string>();
    for (let n = shown; n > 2; n /= 2) {
      const played = state?.steps.filter((m) => m.size === n) ?? [];
      rounds.push(Array.from({ length: n / 2 }, (_, i) => played[i]?.winner ?? null));
      for (const m of played) lost.add(`${n}:${m.loser.id}`);
    }
    const cells: Cell[] = [];
    const lines: string[] = [];
    // Колонки займають по третині ширини з кожного боку, центр лишається вільним.
    const x = (col: number, right: boolean) => {
      const v = 4 + (col / Math.max(1, cols - 1)) * 27;
      return right ? 100 - v : v;
    };
    for (const [c, list] of rounds.entries()) {
      const side = list.length / 2;
      for (const [i, track] of list.entries()) {
        const right = i >= side;
        const y = (((right ? i - side : i) + 0.5) / side) * 100;
        cells.push({
          key: `${c}-${i}`,
          x: x(c, right),
          y,
          track,
          out: !!track && lost.has(`${shown / 2 ** c}:${track.id}`),
          first: c === 0,
        });
        if (c < rounds.length - 1) {
          const next = (Math.floor((right ? i - side : i) / 2) + 0.5) / (side / 2);
          const mid = (x(c, right) + x(c + 1, right)) / 2;
          lines.push(`M${x(c, right)} ${y} H${mid} V${next * 100} H${x(c + 1, right)}`);
        } else lines.push(`M${x(c, right)} ${y} H50`);
      }
    }
    return { cells, lines };
  }, [tracks, shown, cols, state]);

  return (
    <div className="bracket relative w-full" style={{ "--n": half } as CSSProperties}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible"
        aria-hidden
      >
        {lines.map((d) => (
          <path
            key={d}
            d={d}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.32"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {cells.map((c) => (
        <span
          key={c.key}
          className={cn(
            "absolute aspect-square -translate-x-1/2 -translate-y-1/2",
            c.first ? "bracket-cover" : "bracket-slot",
          )}
          style={{ left: `${c.x}%`, top: `${c.y}%` }}
          title={c.track ? `${c.track.title} — ${c.track.artists[0]?.name ?? ""}` : undefined}
        >
          {c.track ? (
            <Cover
              key={c.track.id}
              src={c.track.release?.coverUrl}
              alt=""
              size={120}
              seed={c.track.id}
              rounded="sm"
              className={cn("w-full animate-fade-in", c.out && "opacity-30 grayscale")}
            />
          ) : (
            <span
              className={cn(
                "block size-full rounded-sm border-[1.5px] border-white/35 bg-[#0b0b10]",
                c.first && "animate-pulse bg-white/10",
              )}
            />
          )}
        </span>
      ))}
      <div className="absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2">{children}</div>
    </div>
  );
}
