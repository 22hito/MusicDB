"use client";
/**
 * Уривки справжніх пісень. Сайт їх не зберігає: сервер дає свіже посилання на офіційний 30-секундний уривок
 * Deezer, браузер вирізає з нього найнасиченіший фрагмент і вирівнює гучність — інакше люди обирали б просто
 * гучнішу пісню.
 */
import type { Excerpt } from "@musicdb/contracts/client";
import { create } from "zustand";
import { api } from "@/lib/api";
import { output, takeOver } from "./audio";

/** Скільки секунд фрагмента лишаємо в пам'яті. */
const WINDOW_S = 14;
const TARGET_RMS = 0.13;
const KEEP = 8;

type Clip = { buffer: AudioBuffer; gain: number; info: Excerpt };

export const useExcerpt = create<{
  /** Що саме звучить (ключ від сторінки). */
  key: string | null;
  loading: boolean;
}>(() => ({ key: null, loading: false }));

const clips = new Map<number, Promise<Clip>>();

/** Найгучніше вікно уривка: приспів каже про жанр більше, ніж тихий вступ. */
function crop(ctx: AudioContext, full: AudioBuffer): { buffer: AudioBuffer; gain: number } {
  const rate = full.sampleRate;
  const size = Math.min(full.length, Math.round(WINDOW_S * rate));
  const hop = Math.round(rate / 2);
  const data = full.getChannelData(0);
  const energy: number[] = [];
  for (let i = 0; i + hop <= full.length; i += hop) {
    let e = 0;
    for (let k = i; k < i + hop; k += 8) e += data[k]! ** 2;
    energy.push(e / (hop / 8));
  }
  const span = Math.floor(size / hop);
  let best = 0;
  let bestSum = -1;
  for (let i = 0; i + span <= energy.length; i++) {
    let sum = 0;
    for (let k = i; k < i + span; k++) sum += energy[k]!;
    if (sum > bestSum * 1.02) {
      bestSum = sum;
      best = i;
    }
  }
  const from = Math.min(best * hop, full.length - size);
  const buffer = ctx.createBuffer(full.numberOfChannels, size, rate);
  for (let ch = 0; ch < full.numberOfChannels; ch++)
    buffer.copyToChannel(full.getChannelData(ch).subarray(from, from + size), ch);
  const rms = Math.sqrt(Math.max(1e-6, bestSum / Math.max(1, span)));
  return { buffer, gain: Math.min(3, TARGET_RMS / rms) };
}

async function fetchClip(ctx: AudioContext, id: number): Promise<Clip> {
  const { items } = await api.lab.excerpts({ query: { ids: String(id) } as never });
  const info = items[0];
  if (!info) throw new Error("excerpt unavailable");
  const res = await fetch(info.url);
  if (!res.ok) throw new Error(`excerpt ${res.status}`);
  return { ...crop(ctx, await ctx.decodeAudioData(await res.arrayBuffer())), info };
}

export function loadClip(id: number): Promise<Clip> {
  const { ctx } = output();
  let clip = clips.get(id);
  if (clip) clips.delete(id);
  else {
    clip = fetchClip(ctx, id);
    clip.catch(() => clips.delete(id));
  }
  clips.set(id, clip);
  // Розпакований звук важкий (≈5 МБ на уривок) — тримаємо лише кілька останніх.
  for (const old of clips.keys()) {
    if (clips.size <= KEEP) break;
    clips.delete(old);
  }
  return clip;
}

let analyser: AnalyserNode | null = null;
let live: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let turn = 0;

const self = { stop: () => stopExcerpt() };

export function stopExcerpt() {
  turn++;
  if (live) {
    const { source, gain } = live;
    const now = source.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.04);
    source.onended = null;
    source.stop(now + 0.3);
    live = null;
  }
  useExcerpt.setState({ key: null, loading: false });
}

/**
 * Грає першу доступну пісню зі списку. Повертає її id або null, якщо жодна не завантажилась чи людина вже
 * увімкнула щось інше.
 */
export async function playExcerpt(
  key: string,
  songs: readonly number[],
  opts: { seconds?: number; onEnd?: () => void } = {},
): Promise<number | null> {
  const { ctx, master } = output();
  takeOver(self);
  stopExcerpt();
  const mine = turn;
  useExcerpt.setState({ key, loading: true });
  for (const id of songs) {
    let clip: Clip;
    try {
      clip = await loadClip(id);
    } catch {
      if (mine !== turn) return null;
      continue;
    }
    if (mine !== turn) return null;
    analyser ??= new AnalyserNode(ctx, { fftSize: 1024, smoothingTimeConstant: 0.72 });
    analyser.connect(master);
    const seconds = Math.min(opts.seconds ?? WINDOW_S, clip.buffer.duration);
    const source = ctx.createBufferSource();
    source.buffer = clip.buffer;
    const gain = ctx.createGain();
    const at = ctx.currentTime + 0.02;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(clip.gain, at + 0.12);
    gain.gain.setValueAtTime(clip.gain, at + seconds - 0.5);
    gain.gain.linearRampToValueAtTime(0, at + seconds);
    source.connect(gain).connect(analyser);
    source.start(at);
    source.stop(at + seconds);
    source.onended = () => {
      if (mine !== turn) return;
      live = null;
      useExcerpt.setState({ key: null, loading: false });
      opts.onEnd?.();
    };
    live = { source, gain };
    useExcerpt.setState({ key, loading: false });
    return id;
  }
  useExcerpt.setState({ key: null, loading: false });
  return null;
}

/** Спектр того, що звучить: n смуг 0–1 від баса до верхів. */
export function readSpectrum(out: Float32Array): boolean {
  if (!analyser || !live) return false;
  const bins = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(bins);
  const lowest = 2;
  const ratio = (bins.length * 0.7) / lowest;
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(lowest * ratio ** (i / out.length));
    const b = Math.max(a + 1, Math.floor(lowest * ratio ** ((i + 1) / out.length)));
    let peak = 0;
    for (let k = a; k < b; k++) peak = Math.max(peak, bins[k]!);
    out[i] = Math.max(0, (peak / 255 - 0.25) / 0.75);
  }
  return true;
}
