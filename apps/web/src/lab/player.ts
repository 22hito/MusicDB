"use client";
/**
 * Програвач ґрувів: планує кроки наперед (браузерні таймери неточні, а годинник Web Audio — точний), тож
 * зміни сітки, темпу чи свінгу чути вже з наступного кроку, без розриву. Одночасно звучить лише щось одне:
 * лабораторія зупиняє плеєр сайту, а плеєр — лабораторію.
 */
import { barSeconds, type GenreId, type Groove, presetById, type Sound, stepTime } from "@musicdb/groove";
import { create } from "zustand";
import { playerStore } from "@/player/store";
import { Mixer, presetGain, scheduleStep, sharedBuffers } from "./synth";

const LOOKAHEAD = 0.12;

type Voice = {
  key: string;
  groove: Groove;
  sound: Sound;
  mixer: Mixer;
  bar: number;
  step: number;
  barStart: number;
  /** Скільки тактів грати (0 — без кінця) і що далі. */
  bars: number;
  onEnd: (() => void) | undefined;
};

/** key — що саме звучить (id жанру, «lab», …); step — крок, який чути зараз. */
export const useBeat = create<{ key: string | null; step: number; bar: number }>(() => ({
  key: null,
  step: -1,
  bar: 0,
}));

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let shared: ReturnType<typeof sharedBuffers> | null = null;
let voice: Voice | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let raf = 0;
let queue: { at: number; step: number; bar: number }[] = [];

function audio() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: "interactive" });
    shared = sharedBuffers(ctx);
    master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 4;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    master.connect(limiter).connect(ctx.destination);
  }
  void ctx.resume();
  return { ctx, master: master!, shared: shared! };
}

function applyVolume() {
  const { volume, muted } = playerStore.getState();
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : volume ** 1.5 * 1.3, ctx.currentTime, 0.02);
}

const stepAt = (v: Voice, step: number) => v.barStart + stepTime(step, v.groove) * barSeconds(v.groove.bpm);

function tick() {
  if (!ctx || !voice) return;
  const v = voice;
  while (stepAt(v, v.step) < ctx.currentTime + LOOKAHEAD) {
    // Вкладка була у фоні й таймер відстав — не наздоганяємо чергою звуків, а починаємо звідси.
    const late = ctx.currentTime - stepAt(v, v.step);
    if (late > 0.25) v.barStart += late + 0.03;
    const at = stepAt(v, v.step);
    scheduleStep(v.mixer, v.groove, v.sound, v.bar, v.step, Math.max(at, ctx.currentTime));
    queue.push({ at, step: v.step, bar: v.bar });
    v.step++;
    if (v.step === 16) {
      v.step = 0;
      v.bar++;
      v.barStart += barSeconds(v.groove.bpm);
      if (v.bars && v.bar >= v.bars) {
        const wait = Math.max(0, (v.barStart - ctx.currentTime) * 1000);
        clearInterval(timer);
        setTimeout(() => {
          if (voice !== v) return;
          stopBeat();
          v.onEnd?.();
        }, wait);
        return;
      }
    }
  }
}

function draw() {
  if (!ctx || !voice) return;
  let current: (typeof queue)[number] | undefined;
  while (queue[0] && queue[0].at <= ctx.currentTime) current = queue.shift();
  if (current) useBeat.setState({ step: current.step, bar: current.bar });
  raf = requestAnimationFrame(draw);
}

function release() {
  if (!voice || !ctx) return;
  const { out } = voice.mixer;
  const now = ctx.currentTime;
  out.gain.cancelScheduledValues(now);
  out.gain.setTargetAtTime(0, now, 0.025);
  setTimeout(() => out.disconnect(), 250);
  voice = null;
  queue = [];
}

export type PlayOptions = {
  groove: Groove;
  sound: Sound;
  /** Еталон, за яким вирівняно гучність. */
  gainFrom: GenreId;
  bars?: number;
  onEnd?: () => void;
};

export function playBeat(key: string, opts: PlayOptions) {
  const a = audio();
  playerStore.getState().pause();
  release();
  clearInterval(timer);
  cancelAnimationFrame(raf);
  applyVolume();
  const mixer = new Mixer(a.ctx, a.master, a.shared);
  mixer.out.gain.value = presetGain(opts.gainFrom);
  mixer.set(opts.groove, a.ctx.currentTime);
  voice = {
    key,
    groove: opts.groove,
    sound: opts.sound,
    mixer,
    bar: 0,
    step: 0,
    barStart: a.ctx.currentTime + 0.07,
    bars: opts.bars ?? 0,
    onEnd: opts.onEnd,
  };
  queue = [];
  useBeat.setState({ key, step: -1, bar: 0 });
  tick();
  timer = setInterval(tick, 25);
  raf = requestAnimationFrame(draw);
}

/** Еталон жанру за його id. */
export function playPreset(id: GenreId, opts: { key?: string; bars?: number; onEnd?: () => void } = {}) {
  const p = presetById(id);
  if (!p) return;
  playBeat(opts.key ?? id, { groove: p.groove, sound: p.sound, gainFrom: id, ...opts });
}

/** Змінює ґрув, що вже звучить: наступний крок звучатиме вчасно, навіть якщо змінився темп чи свінг. */
export function updateBeat(key: string, groove: Groove, sound: Sound, gainFrom: GenreId) {
  if (!voice || voice.key !== key || !ctx) return;
  const next = stepAt(voice, voice.step);
  voice.groove = groove;
  voice.barStart = next - stepTime(voice.step, groove) * barSeconds(groove.bpm);
  if (voice.sound !== sound) {
    voice.sound = sound;
    voice.mixer.out.gain.setTargetAtTime(presetGain(gainFrom), ctx.currentTime, 0.05);
  }
  voice.mixer.set(groove, ctx.currentTime);
}

export function stopBeat() {
  clearInterval(timer);
  cancelAnimationFrame(raf);
  release();
  useBeat.setState({ key: null, step: -1, bar: 0 });
}

if (typeof window !== "undefined") {
  let status = playerStore.getState().status;
  playerStore.subscribe((s) => {
    // Людина увімкнула пісню — біт замовкає.
    if (s.status !== status && (s.status === "loading" || s.status === "playing") && voice) stopBeat();
    status = s.status;
    applyVolume();
  });
}
