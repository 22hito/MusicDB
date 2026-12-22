/**
 * Синтез ґруву у Web Audio: жодного семпла — бочка, малий, хети, бас і акорди народжуються з осциляторів і
 * шуму. Тому демонстрації жанрів не потребують ані файлів, ані ліцензій. Працює і наживо, і в
 * OfflineAudioContext (так перевіряється звук).
 */
import {
  barSeconds,
  type GenreId,
  type Groove,
  type Hit,
  presetById,
  type Sound,
  stepTime,
} from "@musicdb/groove";
import { LOUDNESS } from "./loudness";

type Ctx = BaseAudioContext;

const VELOCITY = [0, 0.38, 0.8, 1] as const;
/** Баланс міксу: підібраний за вимірами спектра, щоб середина й верхи не тонули під басом. */
const LEVEL = { kick: 0.52, snare: 1.5, hat: 2.1, perc: 1.7, bass: 0.3, chord: 2.3 } as const;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Відтворюваний шум: той самий біт щоразу звучить однаково. */
function noiseBuffer(ctx: Ctx, seconds: number, seed: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let s = seed;
  for (let i = 0; i < data.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    data[i] = s / 2 ** 31 - 1;
  }
  return buffer;
}

/** Імпульс реверберації — затухаючий стерео-шум. */
function impulse(ctx: Ctx, seconds: number) {
  const buffer = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    data.set(noiseBuffer(ctx, seconds, 77 + ch * 991).getChannelData(0));
    for (let i = 0; i < data.length; i++) data[i]! *= (1 - i / data.length) ** 3.2;
  }
  return buffer;
}

function driveCurve(amount: number) {
  const curve = new Float32Array(1025);
  const k = 1 + amount * 14;
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * k) / Math.tanh(k);
  }
  return curve;
}

/** Мікшер одного ґруву: ударні сухі й чисті, бас і акорди — через перегруз, усе — з часткою реверберації. */
export class Mixer {
  readonly out: GainNode;
  readonly drums: GainNode;
  readonly tones: GainNode;
  readonly noise: AudioBuffer;
  private shaper: WaveShaperNode;
  private toneTrim: GainNode;
  private send: GainNode;
  private drive = -1;

  constructor(
    readonly ctx: Ctx,
    destination: AudioNode,
    shared: { noise: AudioBuffer; impulse: AudioBuffer },
  ) {
    this.noise = shared.noise;
    this.out = ctx.createGain();
    this.drums = ctx.createGain();
    this.tones = ctx.createGain();
    this.shaper = ctx.createWaveShaper();
    this.shaper.oversample = "2x";
    this.toneTrim = ctx.createGain();
    const cab = ctx.createBiquadFilter();
    cab.type = "lowpass";
    cab.frequency.value = 5200;
    this.send = ctx.createGain();
    const reverb = ctx.createConvolver();
    reverb.buffer = shared.impulse;
    const wet = ctx.createBiquadFilter();
    wet.type = "highpass";
    wet.frequency.value = 260;

    this.tones.connect(this.shaper).connect(cab).connect(this.toneTrim).connect(this.out);
    this.drums.connect(this.out);
    this.drums.connect(this.send);
    this.toneTrim.connect(this.send);
    this.send.connect(wet).connect(reverb).connect(this.out);
    this.out.connect(destination);
  }

  set(g: Pick<Groove, "drive" | "space">, at: number) {
    const drive = Math.round(g.drive * 20) / 20;
    if (drive !== this.drive) {
      this.drive = drive;
      this.shaper.curve = driveCurve(drive);
      // Перегруз стискає динаміку й робить звук гучнішим — вирівнюємо, щоб змінювався тембр, а не гучність.
      this.toneTrim.gain.setTargetAtTime(1 / (1 + drive * 1.7), at, 0.03);
    }
    this.send.gain.setTargetAtTime(g.space ** 1.4 * 0.75, at, 0.03);
  }
}

export const sharedBuffers = (ctx: Ctx) => ({
  noise: noiseBuffer(ctx, 1.2, 12345),
  impulse: impulse(ctx, 2.6),
});

// ─── Цеглинки ─────────────────────────────────────────────────────────────

function env(ctx: Ctx, at: number, peak: number, attack: number, decay: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return g;
}

function tone(ctx: Ctx, type: OscillatorType, freq: number, at: number, stop: number, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  o.detune.value = detune;
  o.start(at);
  o.stop(stop);
  return o;
}

function filter(ctx: Ctx, type: BiquadFilterType, freq: number, q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function hiss(m: Mixer, at: number, dur: number, offset = 0) {
  const s = m.ctx.createBufferSource();
  s.buffer = m.noise;
  s.start(at, offset % 0.5, dur + 0.05);
  return s;
}

// ─── Ударні ───────────────────────────────────────────────────────────────

const KICK = {
  acoustic: { from: 130, to: 52, sweep: 0.05, decay: 0.22, click: 0.35, gain: 0.95 },
  brush: { from: 95, to: 55, sweep: 0.04, decay: 0.2, click: 0.08, gain: 0.7 },
  "808": { from: 120, to: 45, sweep: 0.07, decay: 0.5, click: 0.1, gain: 1 },
  "909": { from: 190, to: 48, sweep: 0.045, decay: 0.3, click: 0.3, gain: 1 },
  break: { from: 150, to: 58, sweep: 0.035, decay: 0.2, click: 0.4, gain: 0.95 },
  metal: { from: 160, to: 62, sweep: 0.02, decay: 0.12, click: 0.75, gain: 0.85 },
  latin: { from: 110, to: 60, sweep: 0.04, decay: 0.22, click: 0.12, gain: 0.8 },
} as const;

function kick(m: Mixer, s: Sound, at: number, v: number) {
  const k = KICK[s.kit];
  const o = tone(m.ctx, "sine", k.from, at, at + k.decay + 0.08);
  o.frequency.exponentialRampToValueAtTime(k.to, at + k.sweep);
  o.connect(env(m.ctx, at, k.gain * v, 0.002, k.decay)).connect(m.drums);
  const click = hiss(m, at, 0.02, 0.1);
  click
    .connect(filter(m.ctx, "bandpass", 3200, 0.8))
    .connect(env(m.ctx, at, k.click * v * 0.7, 0.001, 0.015))
    .connect(m.drums);
}

function snare(m: Mixer, s: Sound, at: number, v: number, step: number) {
  const { ctx } = m;
  const clap = s.kit === "909" || s.kit === "808";
  const brush = s.kit === "brush";
  if (clap) {
    // Плескіт — три дуже близькі сплески шуму.
    for (const [d, g] of [
      [0, 0.5],
      [0.011, 0.6],
      [0.023, 0.95],
    ] as const)
      hiss(m, at + d, 0.2, d * 7 + step / 40)
        .connect(filter(ctx, "bandpass", 1500, 0.9))
        .connect(env(ctx, at + d, g * v * 1.1, 0.001, d > 0.02 ? 0.16 : 0.012))
        .connect(m.drums);
  }
  hiss(m, at, 0.25, step / 33)
    .connect(filter(ctx, "highpass", brush ? 2600 : 1300))
    .connect(env(ctx, at, v * (brush ? 0.3 : clap ? 0.22 : 0.5), brush ? 0.012 : 0.001, brush ? 0.12 : 0.14))
    .connect(m.drums);
  if (!clap) {
    const body = tone(ctx, "triangle", s.kit === "metal" ? 220 : 195, at, at + 0.16);
    body.frequency.exponentialRampToValueAtTime(150, at + 0.06);
    body.connect(env(ctx, at, v * (brush ? 0.12 : 0.45), 0.001, 0.1)).connect(m.drums);
  }
}

function hat(m: Mixer, s: Sound, at: number, hit: Hit, v: number, step: number) {
  const { ctx } = m;
  const jazz = s.kit === "brush";
  const open = hit === 3;
  const decay = jazz ? 0.28 : open ? 0.24 : s.kit === "808" ? 0.035 : 0.05;
  hiss(m, at, decay + 0.05, step / 29)
    .connect(filter(ctx, "highpass", jazz ? 6200 : 7600))
    .connect(env(ctx, at, v * (jazz ? 0.13 : open ? 0.3 : 0.24), 0.001, decay))
    .connect(m.drums);
  // Металевий відтінок тарілки — негармонійні прямокутні хвилі.
  const bell = filter(ctx, "highpass", 7000);
  bell.connect(env(ctx, at, v * (jazz ? 0.05 : 0.035), 0.001, decay * 0.8)).connect(m.drums);
  for (const f of [3170, 4210, 5630]) tone(ctx, "square", f, at, at + decay + 0.05).connect(bell);
}

function perc(m: Mixer, s: Sound, at: number, v: number, step: number) {
  const { ctx } = m;
  if (s.kit === "latin" || (s.kit === "brush" && step % 4 !== 0) || s.kit === "808") {
    // Клаве / римшот: коротка дзвінка нота.
    const f = s.kit === "808" ? 860 : 2350;
    tone(ctx, s.kit === "808" ? "square" : "sine", f, at, at + 0.12)
      .connect(env(ctx, at, v * (s.kit === "808" ? 0.1 : 0.3), 0.001, s.kit === "808" ? 0.11 : 0.05))
      .connect(m.drums);
    return;
  }
  hiss(m, at, 0.08, step / 21)
    .connect(filter(ctx, "bandpass", 5200, 1.1))
    .connect(env(ctx, at, v * 0.22, 0.004, 0.05))
    .connect(m.drums);
}

// ─── Бас і акорди ─────────────────────────────────────────────────────────

function bass(m: Mixer, s: Sound, at: number, v: number, midi: number, len: number, bpm: number) {
  const { ctx } = m;
  const f = hz(midi);
  const hold = Math.max(0.08, len);
  const end = at + hold + 0.12;
  const amp = ctx.createGain();
  const shape = (peak: number, attack: number, sustain: number, release: number) => {
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(peak * v, at + attack);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * sustain * v), at + hold * 0.9);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + hold * 0.9 + release);
  };
  amp.connect(m.tones);
  switch (s.bass) {
    case "sub": {
      shape(0.62, 0.006, 0.6, 0.08);
      tone(ctx, "sine", f, at, end).connect(amp);
      // Тиха гармоніка, щоб бас було чути й у динаміку телефона.
      const h = ctx.createGain();
      h.gain.value = 0.3;
      tone(ctx, "triangle", f * 2, at, end)
        .connect(h)
        .connect(amp);
      break;
    }
    case "wobble":
    case "reese": {
      shape(0.42, 0.01, 0.8, 0.06);
      const lp = filter(ctx, "lowpass", s.bass === "wobble" ? 500 : 700, s.bass === "wobble" ? 6 : 1.5);
      if (s.bass === "wobble") {
        const lfo = tone(ctx, "sine", bpm / 60 / 0.6667, at, end);
        const depth = ctx.createGain();
        depth.gain.value = 420;
        lfo.connect(depth).connect(lp.frequency);
      }
      for (const d of [-16, 14]) tone(ctx, "sawtooth", f, at, end, d).connect(lp);
      lp.connect(amp);
      tone(ctx, "sine", f, at, end).connect(amp);
      break;
    }
    case "synth": {
      shape(0.4, 0.004, 0.45, 0.05);
      const lp = filter(ctx, "lowpass", 900, 4);
      lp.frequency.setValueAtTime(1500, at);
      lp.frequency.exponentialRampToValueAtTime(320, at + Math.min(0.2, hold));
      tone(ctx, "sawtooth", f, at, end).connect(lp).connect(amp);
      tone(ctx, "sine", f, at, end).connect(amp);
      break;
    }
    default: {
      // Струнні баси: щипок із швидким затуханням верхів.
      const bright = s.bass === "pick" ? 1800 : s.bass === "finger" ? 900 : 620;
      shape(s.bass === "upright" ? 0.68 : 0.55, 0.005, s.bass === "upright" ? 0.25 : 0.4, 0.06);
      const lp = filter(ctx, "lowpass", bright, 1);
      lp.frequency.setValueAtTime(bright * 1.6, at);
      lp.frequency.exponentialRampToValueAtTime(bright * 0.5, at + 0.18);
      tone(ctx, s.bass === "pick" ? "sawtooth" : "triangle", f, at, end).connect(lp);
      tone(ctx, "sawtooth", f, at, end, 4)
        .connect(filter(ctx, "lowpass", bright * 0.5))
        .connect(lp);
      lp.connect(amp);
    }
  }
}

type Tone = {
  wave: OscillatorType;
  peak: number;
  attack: number;
  decay: number;
  cut: number;
  detune?: number[];
};
const CHORD: Record<Sound["chord"], Tone> = {
  piano: { wave: "triangle", peak: 0.24, attack: 0.003, decay: 0.7, cut: 3600 },
  epiano: { wave: "triangle", peak: 0.24, attack: 0.004, decay: 1.1, cut: 2600 },
  organ: { wave: "square", peak: 0.11, attack: 0.006, decay: 0.16, cut: 1900 },
  stab: { wave: "sawtooth", peak: 0.13, attack: 0.003, decay: 0.24, cut: 2100, detune: [-9, 9] },
  pad: { wave: "sawtooth", peak: 0.075, attack: 0.5, decay: 3.2, cut: 1300, detune: [-11, 10] },
  pluck: { wave: "sawtooth", peak: 0.15, attack: 0.002, decay: 0.22, cut: 2600, detune: [-6, 6] },
  power: { wave: "sawtooth", peak: 0.2, attack: 0.003, decay: 0.3, cut: 3000, detune: [-7, 7] },
  chop: { wave: "sawtooth", peak: 0.17, attack: 0.002, decay: 0.09, cut: 4200 },
  accordion: { wave: "sawtooth", peak: 0.1, attack: 0.02, decay: 0.17, cut: 2800, detune: [-12, 0, 12] },
  nylon: { wave: "triangle", peak: 0.26, attack: 0.002, decay: 0.42, cut: 2300 },
};

function chord(m: Mixer, s: Sound, at: number, v: number, notes: number[], len: number) {
  const { ctx } = m;
  const c = CHORD[s.chord];
  const long = s.chord === "pad" || s.chord === "epiano" || s.chord === "piano" || s.chord === "power";
  const decay = long ? Math.max(c.decay * 0.35, Math.min(c.decay, len * 1.1)) : c.decay;
  const lp = filter(ctx, "lowpass", c.cut, 0.8);
  lp.connect(m.tones);
  const peak = (c.peak * v) / Math.sqrt(notes.length);
  for (const [i, midi] of notes.entries()) {
    const start = at + (s.chord === "nylon" || s.chord === "chop" ? i * 0.006 : 0);
    const e = env(ctx, start, peak, c.attack, decay);
    e.connect(lp);
    for (const d of c.detune ?? [0])
      tone(ctx, c.wave, hz(midi), start, start + c.attack + decay + 0.05, d).connect(e);
    // Електропіано й фортепіано: верхня гармоніка дає «молоточок».
    if (s.chord === "epiano" || s.chord === "piano") {
      const bell = env(ctx, start, peak * 0.35, 0.002, 0.16);
      bell.connect(lp);
      tone(ctx, "sine", hz(midi) * (s.chord === "epiano" ? 4 : 2), start, start + 0.25).connect(bell);
    }
  }
}

// ─── Крок ─────────────────────────────────────────────────────────────────

/** Відстань до наступного удару доріжки в кроках — довжина ноти. */
function gap(row: Hit[], step: number): number {
  for (let k = 1; k <= 16; k++) if (row[(step + k) % 16]) return k;
  return 16;
}

/** Планує всі звуки одного кроку на момент at. */
export function scheduleStep(m: Mixer, g: Groove, s: Sound, bar: number, step: number, at: number) {
  const { kick: k, snare: sn, hat: h, perc: p, bass: b, chord: c } = g.rows;
  const unit = barSeconds(g.bpm) / 16;
  const shift = s.prog[bar % s.prog.length] ?? 0;
  if (k[step]) kick(m, s, at, LEVEL.kick * VELOCITY[k[step]]!);
  if (sn[step]) snare(m, s, at, LEVEL.snare * VELOCITY[sn[step]]! * (sn[step] === 1 ? 0.7 : 1), step);
  if (h[step]) hat(m, s, at, h[step], LEVEL.hat * VELOCITY[h[step]]!, step);
  if (p[step]) perc(m, s, at, LEVEL.perc * VELOCITY[p[step]]!, step);
  if (b[step]) {
    const len = Math.min(gap(b, step) * unit * 0.92, s.bass === "sub" ? 1.1 : 0.7);
    // Бас — на октаву-дві нижче акордів, у межах, які відтворює більшість динаміків.
    let midi = s.root - 12 + shift + (s.bassNotes[step] ?? 0);
    while (midi < 28) midi += 12;
    bass(m, s, at, LEVEL.bass * VELOCITY[b[step]]!, midi, len, g.bpm);
  }
  if (c[step]) {
    const base = s.root + 12 + (shift > 5 ? shift - 12 : shift);
    const notes = s.arp
      ? [base + 12 + s.notes[(c.slice(0, step).filter(Boolean).length + bar * 5) % s.notes.length]!]
      : s.notes.map((n) => base + n);
    chord(m, s, at, LEVEL.chord * VELOCITY[c[step]]!, notes, gap(c, step) * unit);
  }
}

/** Гучність еталона, вирівняна за вимірами (loudness.ts): інакше люди обирали б просто гучніший біт. */
export const presetGain = (id: GenreId) => 10 ** (LOUDNESS[id] / 20);

/** Рендер ґруву у файл (перевірка звуку): bars тактів, моно/стерео AudioBuffer. */
export async function renderGroove(id: GenreId, bars = 2, sampleRate = 44_100, calibrated = true) {
  const p = presetById(id)!;
  const length = barSeconds(p.groove.bpm) * bars;
  const ctx = new OfflineAudioContext(2, Math.ceil((length + 0.5) * sampleRate), sampleRate);
  const m = new Mixer(ctx, ctx.destination, sharedBuffers(ctx));
  m.out.gain.value = calibrated ? presetGain(id) : 1;
  m.set(p.groove, 0);
  for (let bar = 0; bar < bars; bar++)
    for (let step = 0; step < 16; step++)
      scheduleStep(
        m,
        p.groove,
        p.sound,
        bar,
        step,
        0.02 + (bar + stepTime(step, p.groove)) * barSeconds(p.groove.bpm),
      );
  return ctx.startRendering();
}
