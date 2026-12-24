"use client";
import { useCallback, useRef } from "react";
import { playerStore } from "@/player/store";

/** Звук язичка й перемоги — короткі синтезовані клацання (WebAudio, без файлів). */
export function useWheelSound(enabled: boolean) {
  const ctx = useRef<AudioContext | null>(null);
  const lastTick = useRef(0);
  const blip = useCallback(
    (freq: number, at: number, dur: number, vol: number, type: OscillatorType = "triangle") => {
      const ac = ctx.current;
      // Гучність у колеса та сама, що в усього сайту.
      const { volume, muted } = playerStore.getState();
      if (!ac || muted || volume === 0) return;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol * volume, ac.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + at + dur);
      osc.connect(gain).connect(ac.destination);
      osc.start(ac.currentTime + at);
      osc.stop(ac.currentTime + at + dur + 0.02);
    },
    [],
  );
  return {
    unlock: () => {
      if (!enabled) return;
      try {
        ctx.current ??= new AudioContext();
        if (ctx.current.state === "suspended") void ctx.current.resume();
      } catch {
        // без звуку
      }
    },
    tick: () => {
      if (!enabled || !ctx.current) return;
      const now = performance.now();
      if (now - lastTick.current < 28) return;
      lastTick.current = now;
      blip(1700, 0, 0.025, 0.05, "square");
    },
    out: () => {
      if (!enabled || !ctx.current) return;
      blip(330, 0, 0.18, 0.06);
      blip(247, 0.12, 0.22, 0.06);
    },
    win: () => {
      if (!enabled || !ctx.current) return;
      for (const [i, f] of [523, 659, 784, 1047].entries()) blip(f, i * 0.09, 0.28, 0.08);
    },
  };
}
