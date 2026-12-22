"use client";
/**
 * Програвач ґрувів: планує кроки наперед (браузерні таймери неточні, а годинник Web Audio — точний), тож
 * зміни сітки, темпу чи свінгу чути вже з наступного кроку, без розриву. Одночасно звучить лише щось одне:
 * біт, уривок пісні або плеєр сайту (audio.ts).
 */
import { barSeconds, type GenreId, type Groove, presetById, stepTime } from "@musicdb/groove";
import { create } from "zustand";
import { output, takeOver } from "./audio";
import { loadGenre, Mixer, presetGain, scheduleStep, sharedBuffers } from "./synth";

const LOOKAHEAD = 0.12;

type Voice = {
  key: string;
  groove: Groove;
  /** Жанр, чиї інструменти, гармонія й мелодія звучать. */
  base: GenreId;
  melody: boolean;
  /** Жанр, на який перемикаємося, поки вантажаться його інструменти. */
  wanted?: GenreId;
  mixer: Mixer;
  bar: number;
  step: number;
  barStart: number;
  /** Скільки тактів грати (0 — без кінця) і що далі. */
  bars: number;
  onEnd: (() => void) | undefined;
};

/** key — що саме звучить (id жанру, «lab», …); step — крок, який чути зараз; loading — вантажаться інструменти. */
export const useBeat = create<{ key: string | null; step: number; bar: number; loading: boolean }>(() => ({
  key: null,
  step: -1,
  bar: 0,
  loading: false,
}));

let ctx: AudioContext | null = null;
let shared: ReturnType<typeof sharedBuffers> | null = null;
let voice: Voice | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let raf = 0;
let queue: { at: number; step: number; bar: number }[] = [];
let turn = 0;

function audio() {
  const o = output();
  ctx = o.ctx;
  shared ??= sharedBuffers(o.ctx);
  return { ...o, shared };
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
    scheduleStep(v.mixer, v.groove, v.base, v.bar, v.step, Math.max(at, ctx.currentTime), {
      melody: v.melody,
    });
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
  base: GenreId;
  melody?: boolean;
  bars?: number;
  onEnd?: () => void;
};

const self = { stop: () => stopBeat() };

export function playBeat(key: string, opts: PlayOptions) {
  const a = audio();
  takeOver(self);
  stopBeat();
  const mine = turn;
  useBeat.setState({ key, step: -1, bar: 0, loading: true });
  const start = () => {
    if (mine !== turn) return;
    const mixer = new Mixer(a.ctx, a.master, a.shared);
    mixer.out.gain.value = presetGain(opts.base);
    mixer.tune(opts.base, a.ctx.currentTime);
    mixer.set(opts.groove, a.ctx.currentTime);
    voice = {
      key,
      groove: opts.groove,
      base: opts.base,
      melody: opts.melody ?? true,
      mixer,
      bar: 0,
      step: 0,
      barStart: a.ctx.currentTime + 0.07,
      bars: opts.bars ?? 0,
      onEnd: opts.onEnd,
      ...pending,
    };
    pending = {};
    useBeat.setState({ loading: false });
    tick();
    timer = setInterval(tick, 25);
    raf = requestAnimationFrame(draw);
  };
  // Без семплів (немає мережі) ґрув усе одно зіграє те, що синтезується.
  loadGenre(a.ctx, a.shared.bank, opts.base).then(start, start);
}

/** Зміни, зроблені, поки вантажилися інструменти. */
let pending: Partial<Pick<Voice, "groove" | "melody">> = {};

/** Еталон жанру за його id. */
export function playPreset(id: GenreId, opts: { key?: string; bars?: number; onEnd?: () => void } = {}) {
  const p = presetById(id);
  if (!p) return;
  playBeat(opts.key ?? id, { groove: p.groove, base: id, ...opts });
}

/** Змінює ґрув, що вже звучить: наступний крок звучатиме вчасно, навіть якщо змінився темп чи свінг. */
export function updateBeat(key: string, groove: Groove, base: GenreId, melody: boolean) {
  if (useBeat.getState().key !== key) return;
  if (!voice || !ctx || !shared) {
    pending = { groove, melody };
    return;
  }
  const next = stepAt(voice, voice.step);
  voice.groove = groove;
  voice.melody = melody;
  voice.barStart = next - stepTime(voice.step, groove) * barSeconds(groove.bpm);
  voice.mixer.set(groove, ctx.currentTime);
  if ((voice.wanted ?? voice.base) === base) return;
  voice.wanted = base;
  // Інструменти нового жанру вступають, щойно завантажаться; доти грають попередні.
  const v = voice;
  const swap = () => {
    if (voice !== v || v.wanted !== base || !ctx) return;
    v.base = base;
    v.mixer.tune(base, ctx.currentTime);
    v.mixer.out.gain.setTargetAtTime(presetGain(base), ctx.currentTime, 0.05);
  };
  loadGenre(ctx, shared.bank, base).then(swap, swap);
}

export function stopBeat() {
  turn++;
  pending = {};
  clearInterval(timer);
  cancelAnimationFrame(raf);
  release();
  useBeat.setState({ key: null, step: -1, bar: 0, loading: false });
}
