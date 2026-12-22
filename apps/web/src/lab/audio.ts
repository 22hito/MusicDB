"use client";
/** Спільний звуковий вихід лабораторії: біт і уривки пісень грають через один обмежувач і гучність плеєра. */
import { playerStore } from "@/player/store";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function applyVolume() {
  const { volume, muted } = playerStore.getState();
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : volume ** 1.5 * 1.3, ctx.currentTime, 0.02);
}

/** Викликати з обробника натискання: до першої дії людини браузер тримає звук вимкненим. */
export function output() {
  if (!ctx || !master) {
    ctx = new AudioContext({ latencyHint: "interactive" });
    master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 4;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    master.connect(limiter).connect(ctx.destination);
  }
  void ctx.resume();
  applyVolume();
  return { ctx, master };
}

type Source = { stop: () => void };
let current: Source | null = null;

/** Одночасно звучить лише щось одне: нове джерело зупиняє попереднє й плеєр сайту. */
export function takeOver(source: Source) {
  if (current && current !== source) current.stop();
  current = source;
  playerStore.getState().pause();
}

if (typeof window !== "undefined") {
  let status = playerStore.getState().status;
  playerStore.subscribe((s) => {
    // Людина увімкнула пісню — лабораторія замовкає.
    if (s.status !== status && (s.status === "loading" || s.status === "playing")) current?.stop();
    status = s.status;
    applyVolume();
  });
}
