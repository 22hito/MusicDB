"use client";
/**
 * Сітка турніру: учасники з двох боків, раунди сходяться до переможця в центрі. На сторінці батлу вона
 * показує, хто грає, у самому турнірі — хто вже пройшов далі. Малюємо щонайбільше 32 учасників.
 * Якщо пісень не степінь двійки, крайня колонка — відбір: у ній лише ті, хто його грає.
 */
import type { Track } from "@musicdb/contracts/client";
import { qualifierPairs, type TournamentState } from "@musicdb/player";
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
  const qualifiers = qualifierPairs(shown);
  // Повна сітка: з відбором крайня колонка вдвічі більша за основну, але місця тих, хто без відбору, порожні.
  const slots = qualifiers ? (shown - qualifiers) * 2 : shown;
  const half = slots / 2;
  const cols = Math.log2(half) + 1;

  const { cells, lines } = useMemo(() => {
    // Хто грає в кожному раунді: перший — усі, далі — переможці попереднього (поки відомі).
    const rounds: (Track | null)[][] = [
      Array.from({ length: slots }, (_, i) =>
        qualifiers && i >= qualifiers * 2 ? null : (tracks?.[i] ?? null),
      ),
    ];
    const lost = new Set<string>();
    for (let n = slots; n > 2; n /= 2) {
      const first = n === slots && qualifiers > 0;
      const played = state?.steps.filter((m) => m.size === (first ? shown : n)) ?? [];
      rounds.push(
        Array.from({ length: n / 2 }, (_, i) =>
          first && i >= qualifiers ? (tracks?.[i + qualifiers] ?? null) : (played[i]?.winner ?? null),
        ),
      );
      for (const m of played) lost.add(`${n}:${m.loser.id}`);
    }
    const cells: Cell[] = [];
    const lines: { d: string; side: "red" | "blue"; done: boolean }[] = [];
    // Колонки займають по третині ширини з кожного боку, центр лишається вільним.
    const x = (col: number, right: boolean) => {
      const v = 4 + (col / Math.max(1, cols - 1)) * 27;
      return right ? 100 - v : v;
    };
    for (const [c, list] of rounds.entries()) {
      const side = list.length / 2;
      for (const [i, track] of list.entries()) {
        if (c === 0 && qualifiers && i >= qualifiers * 2) continue;
        const right = i >= side;
        const y = (((right ? i - side : i) + 0.5) / side) * 100;
        cells.push({
          key: `${c}-${i}`,
          x: x(c, right),
          y,
          track,
          out: !!track && lost.has(`${slots / 2 ** c}:${track.id}`),
          first: c === 0 || (c === 1 && qualifiers > 0 && i >= qualifiers),
        });
        if (c < rounds.length - 1) {
          const next = (Math.floor((right ? i - side : i) / 2) + 0.5) / (side / 2);
          const mid = (x(c, right) + x(c + 1, right)) / 2;
          lines.push({
            d: `M${x(c, right)} ${y} H${mid} V${next * 100} H${x(c + 1, right)}`,
            side: right ? "blue" : "red",
            // Золотом — шлях того, хто пройшов далі.
            done: !!track && rounds[c + 1]?.[Math.floor(i / 2)]?.id === track.id,
          });
        } else lines.push({ d: `M${x(c, right)} ${y} H50`, side: right ? "blue" : "red", done: false });
      }
    }
    return { cells, lines };
  }, [tracks, shown, slots, qualifiers, cols, state]);

  return (
    <div className="bracket relative w-full" style={{ "--n": half } as CSSProperties}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible"
        aria-hidden
      >
        {lines.map((l) => (
          <path
            key={l.d}
            d={l.d}
            fill="none"
            stroke={l.done ? "var(--n-accent)" : `var(--${l.side})`}
            strokeOpacity={l.done ? 1 : 0.75}
            strokeWidth={l.done ? 3 : 2}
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
            c.first && !c.out && "rounded-sm shadow-[0_0_0_2px_var(--side),0_8px_24px_-6px_var(--side)]",
          )}
          style={
            {
              left: `${c.x}%`,
              top: `${c.y}%`,
              "--side": `var(--${c.x > 50 ? "blue" : "red"})`,
            } as CSSProperties
          }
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
