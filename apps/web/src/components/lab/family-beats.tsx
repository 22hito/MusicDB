"use client";
/** Атлас: типові ритми родини, які можна почути тут же (синтез, без записів). */
import { encodeGroove, PRESETS } from "@musicdb/groove";
import { Pause, Play, SlidersHorizontal } from "lucide-react";
import Link from "@/components/ui/link";
import { useGenreName, useStopOnLeave } from "@/lab/hooks";
import { playPreset, stopBeat, useBeat } from "@/lab/player";
import { useT } from "@/lib/i18n";
import { BeatEye } from "./owl-eyes";

export function FamilyBeats({ family }: { family: string }) {
  useStopOnLeave();
  const t = useT();
  const name = useGenreName();
  const key = useBeat((s) => s.key);
  const step = useBeat((s) => s.step);
  const list = PRESETS.filter((p) => p.family === family);
  if (!list.length) return null;
  return (
    <section className="px-1">
      <h2 className="serif-title text-[28px]">{t("lab.familyTitle")}</h2>
      <p className="mt-1 text-muted">{t("lab.familyText")}</p>
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {list.map((p) => {
          const on = key === p.id;
          return (
            <li
              key={p.id}
              className="relative rounded-2xl border border-line bg-surface-1/70 p-4 text-center"
            >
              <button
                type="button"
                aria-pressed={on}
                onClick={() => (on ? stopBeat() : playPreset(p.id))}
                className="group block w-full"
              >
                <span className="relative block">
                  <svg viewBox="0 0 240 240" className="mx-auto block w-full max-w-[150px]" aria-hidden>
                    <BeatEye groove={p.groove} step={on ? step : -1} open={on} />
                  </svg>
                </span>
                <span className="mt-3 flex items-center justify-center gap-2 font-semibold">
                  {on ? (
                    <Pause className="size-4 shrink-0" fill="currentColor" />
                  ) : (
                    <Play className="size-4 shrink-0" fill="currentColor" />
                  )}
                  {name(p.id)}
                </span>
              </button>
              <Link
                href={`/lab/beat?b=${encodeGroove(p.groove)}&s=${p.id}`}
                className="mt-1 inline-flex items-center gap-1.5 py-1.5 text-[13px] text-muted hover:text-fg"
              >
                <SlidersHorizontal className="size-3.5" /> {t("lab.openBeat")}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
