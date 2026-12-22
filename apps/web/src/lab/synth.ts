/**
 * Звук ґруву у Web Audio. Живі інструменти — семпли (public/lab, зібрані scripts/lab-samples.py з вільного
 * набору FluidR3), електронні — синтез: 808, 909, саби й пади й у житті народжуються з осциляторів. Хто що
 * грає в кожному жанрі — arrange.ts. Працює і наживо, і в OfflineAudioContext (так перевіряється звук).
 */
import { barSeconds, type GenreId, type Groove, type Hit, presetById, stepTime } from "@musicdb/groove";
import {
  ARRANGEMENTS,
  type Arrangement,
  type Inst,
  type Note,
  type Piece,
  parseBar,
  parseChord,
  type SynthBass,
  type SynthTone,
  voicing,
} from "./arrange";
import { LOUDNESS } from "./loudness";
import samples from "./samples.json";
import toneTable from "./tone.json";

type Ctx = BaseAudioContext;

const VELOCITY = [0, 0.4, 0.8, 1] as const;
const db = (x: number) => 10 ** (x / 20);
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

// ─── Семпли ───────────────────────────────────────────────────────────────

type Loaded = { buffer: AudioBuffer; skip: number };
export type Bank = Map<string, Loaded>;
type Kit = Record<string, number[]>;
const KITS = samples.kit as unknown as Record<string, Kit>;
const INST = samples.inst as Record<string, { notes: number[]; slot: number; gain: number }>;

const files = new Map<string, Promise<ArrayBuffer>>();
function file(name: string) {
  let f = files.get(name);
  if (!f) {
    f = fetch(`/lab/${name}.mp3`).then((r) => {
      if (!r.ok) throw new Error(`lab/${name}: ${r.status}`);
      return r.arrayBuffer();
    });
    // Невдале завантаження не запам'ятовуємо — наступна спроба піде в мережу знову.
    f.catch(() => files.delete(name));
    files.set(name, f);
  }
  return f;
}

/** Файли, потрібні жанру. */
function filesOf(a: Arrangement): string[] {
  const set = new Set<string>();
  const inst = (v: string) => v.startsWith("~") || set.add(v);
  inst(a.bass);
  inst(a.chord.voice);
  for (const p of a.parts ?? []) inst(p.voice);
  if (a.kit !== "808" && a.kit !== "909") set.add(`kit-${a.kit}`);
  if ([a.hat, a.perc, a.snare].some((p) => p && p in KITS.perc!)) set.add("kit-perc");
  if ([a.hat, a.perc, a.snare].some((p) => p && p in KITS.standard!) && !set.has(`kit-${a.kit}`))
    set.add("kit-standard");
  return [...set];
}

/** Довантажує в bank усе, що потрібно жанру. */
export async function loadGenre(ctx: Ctx, bank: Bank, id: GenreId) {
  await Promise.all(
    filesOf(ARRANGEMENTS[id])
      .filter((name) => !bank.has(name))
      .map(async (name) => {
        const buffer = await ctx.decodeAudioData((await file(name)).slice(0));
        const spec = INST[name];
        const length = spec
          ? spec.notes.length * spec.slot
          : Math.max(...Object.values(KITS[name.slice(4)]!).map(([at, len]) => at! + len!));
        // Одні браузери відрізають затримку кодека mp3, інші лишають її тишею на початку.
        bank.set(name, { buffer, skip: buffer.duration - length > 0.02 ? 1105 / 44_100 : 0 });
      }),
  );
}

/** Лампа й динамік гітарного підсилювача: перегруз, а тоді «кабінет», що зрізає пісок. */
class Amp {
  readonly input: GainNode;
  readonly out: GainNode;
  private shaper: WaveShaperNode;
  constructor(ctx: Ctx, pan: number) {
    this.input = ctx.createGain();
    this.out = ctx.createGain();
    this.shaper = ctx.createWaveShaper();
    this.shaper.oversample = "4x";
    const low = filter(ctx, "highpass", 85);
    const bite = filter(ctx, "peaking", 2300, 0.9);
    bite.gain.value = 5;
    const cab = filter(ctx, "lowpass", 5200, 0.8);
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    this.input.connect(low).connect(this.shaper).connect(bite).connect(cab).connect(side).connect(this.out);
  }
  set(drive: number, at: number) {
    this.shaper.curve = driveCurve(drive);
    this.out.gain.setTargetAtTime(1 / (1 + drive * 1.6), at, 0.03);
  }
}

/** Смуги тембрального вирівнювання, Гц: крайні — полиці, решта — дзвони. */
const TONE_HZ = [45, 90, 180, 350, 700, 1400, 2800, 5600, 11_000];
/** Поправки смуг у дБ, виміряні відносно справжніх пісень жанру (scripts/lab-tone.py). */
const TONES = toneTable as Partial<Record<GenreId, number[]>>;

/** Мікшер одного ґруву: ударні, бас, чисті інструменти й підсилювачі, спільна реверберація. */
export class Mixer {
  readonly out: GainNode;
  readonly drums: GainNode;
  readonly bass: GainNode;
  readonly tones: GainNode;
  readonly noise: AudioBuffer;
  readonly bank: Bank;
  readonly amps: Record<"left" | "right" | "center", Amp>;
  private shapers: { node: WaveShaperNode; trim: GainNode; share: number }[] = [];
  private send: GainNode;
  private eq: BiquadFilterNode[];
  private drive = -1;

  constructor(
    readonly ctx: Ctx,
    destination: AudioNode,
    shared: { noise: AudioBuffer; impulse: AudioBuffer; bank: Bank },
  ) {
    this.noise = shared.noise;
    this.bank = shared.bank;
    this.out = ctx.createGain();
    const bus = ctx.createGain();
    this.eq = TONE_HZ.map((f, i) => {
      const band = filter(
        ctx,
        i === 0 ? "lowshelf" : i === TONE_HZ.length - 1 ? "highshelf" : "peaking",
        f,
        1.1,
      );
      band.gain.value = 0;
      return band;
    });
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -22;
    glue.knee.value = 12;
    glue.ratio.value = 3;
    glue.attack.value = 0.012;
    glue.release.value = 0.16;
    let last: AudioNode = bus;
    for (const node of [...this.eq, glue, this.out]) last = last.connect(node);
    this.drums = ctx.createGain();
    this.send = ctx.createGain();
    const reverb = ctx.createConvolver();
    reverb.buffer = shared.impulse;
    this.send
      .connect(filter(ctx, "highpass", 260))
      .connect(reverb)
      .connect(bus);

    const colour = (share: number) => {
      const input = ctx.createGain();
      const node = ctx.createWaveShaper();
      node.oversample = "2x";
      const trim = ctx.createGain();
      input.connect(node).connect(trim).connect(bus);
      this.shapers.push({ node, trim, share });
      return { input, trim };
    };
    const bass = colour(0.35);
    const tones = colour(0.5);
    this.bass = bass.input;
    this.tones = tones.input;
    this.amps = { left: new Amp(ctx, -0.75), right: new Amp(ctx, 0.75), center: new Amp(ctx, 0) };

    this.drums.connect(bus);
    this.drums.connect(this.send);
    tones.trim.connect(this.send);
    for (const a of Object.values(this.amps)) {
      a.out.connect(bus);
      a.out.connect(this.send);
    }
    this.out.connect(destination);
  }

  /** Тембр міксу під жанр. */
  tune(id: GenreId, at: number) {
    for (const [i, band] of this.eq.entries()) band.gain.setTargetAtTime(TONES[id]?.[i] ?? 0, at, 0.08);
  }

  set(g: Pick<Groove, "drive" | "space">, at: number) {
    const drive = Math.round(g.drive * 20) / 20;
    if (drive !== this.drive) {
      this.drive = drive;
      // Перегруз стискає динаміку й робить звук гучнішим — вирівнюємо, щоб змінювався тембр, а не гучність.
      for (const s of this.shapers) {
        s.node.curve = driveCurve(drive * s.share);
        s.trim.gain.setTargetAtTime(1 / (1 + drive * s.share * 1.7), at, 0.03);
      }
      for (const a of Object.values(this.amps)) a.set(drive, at);
    }
    this.send.gain.setTargetAtTime(g.space ** 1.4 * 0.6, at, 0.03);
  }
}

export const sharedBuffers = (ctx: Ctx) => ({
  noise: noiseBuffer(ctx, 1.2, 12345),
  impulse: impulse(ctx, 2.6),
  bank: new Map() as Bank,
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

/** Нота семплованого інструмента: найближчий записаний тон, підтягнутий до потрібного. */
function playInst(
  m: Mixer,
  name: Inst,
  midi: number,
  at: number,
  gain: number,
  hold: number,
  to: AudioNode,
  opts: { cents?: number; cut?: number } = {},
) {
  const spec = INST[name]!;
  const file = m.bank.get(name);
  if (!file) return;
  let k = 0;
  for (const [i, n] of spec.notes.entries()) if (Math.abs(n - midi) < Math.abs(spec.notes[k]! - midi)) k = i;
  const rate = 2 ** ((midi - spec.notes[k]! + (opts.cents ?? 0) / 100) / 12);
  const longest = spec.slot / rate - 0.02;
  const len = Math.min(hold, longest);
  const src = m.ctx.createBufferSource();
  src.buffer = file.buffer;
  src.playbackRate.value = rate;
  const g = m.ctx.createGain();
  const level = gain * spec.gain;
  g.gain.setValueAtTime(level, at);
  g.gain.setValueAtTime(level, at + Math.max(0.01, len - 0.04));
  g.gain.exponentialRampToValueAtTime(0.0001, at + len + 0.05);
  src.start(at, file.skip + k * spec.slot, (len + 0.06) * rate);
  if (opts.cut)
    src
      .connect(filter(m.ctx, "lowpass", opts.cut))
      .connect(g)
      .connect(to);
  else src.connect(g).connect(to);
}

function playPiece(m: Mixer, kit: string, piece: Piece, at: number, gain: number) {
  const name = piece in KITS.perc! ? "perc" : kit in KITS ? kit : "standard";
  const slot = KITS[name]![piece];
  const file = m.bank.get(`kit-${name}`);
  if (!slot || !file) return;
  const src = m.ctx.createBufferSource();
  src.buffer = file.buffer;
  const g = m.ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(m.drums);
  src.start(at, file.skip + slot[0]!, slot[1]);
}

// ─── Ударні ───────────────────────────────────────────────────────────────

const KICK = {
  "808": { from: 120, to: 45, sweep: 0.07, decay: 0.5, click: 0.1, gain: 1 },
  "909": { from: 190, to: 48, sweep: 0.045, decay: 0.3, click: 0.3, gain: 1 },
} as const;
type Machine = keyof typeof KICK;

function kick(m: Mixer, kit: Machine, at: number, v: number) {
  const k = KICK[kit];
  const o = tone(m.ctx, "sine", k.from, at, at + k.decay + 0.08);
  o.frequency.exponentialRampToValueAtTime(k.to, at + k.sweep);
  o.connect(env(m.ctx, at, k.gain * v, 0.002, k.decay)).connect(m.drums);
  const click = hiss(m, at, 0.02, 0.1);
  click
    .connect(filter(m.ctx, "bandpass", 3200, 0.8))
    .connect(env(m.ctx, at, k.click * v * 0.7, 0.001, 0.015))
    .connect(m.drums);
}

function snare(m: Mixer, at: number, v: number, step: number) {
  const { ctx } = m;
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
  hiss(m, at, 0.25, step / 33)
    .connect(filter(ctx, "highpass", 1300))
    .connect(env(ctx, at, v * 0.35, 0.001, 0.14))
    .connect(m.drums);
}

function hat(m: Mixer, kit: Machine, at: number, open: boolean, v: number, step: number) {
  const { ctx } = m;
  const decay = open ? 0.24 : kit === "808" ? 0.035 : 0.05;
  hiss(m, at, decay + 0.05, step / 29)
    .connect(filter(ctx, "highpass", 7600))
    .connect(env(ctx, at, v * (open ? 0.3 : 0.24), 0.001, decay))
    .connect(m.drums);
  // Металевий відтінок тарілки — негармонійні прямокутні хвилі.
  const bell = filter(ctx, "highpass", 7000);
  bell.connect(env(ctx, at, v * 0.035, 0.001, decay * 0.8)).connect(m.drums);
  for (const f of [3170, 4210, 5630]) tone(ctx, "square", f, at, at + decay + 0.05).connect(bell);
}

// ─── Синтезовані бас і акорди ─────────────────────────────────────────────────────────

function synthBass(
  m: Mixer,
  voice: SynthBass,
  at: number,
  v: number,
  midi: number,
  len: number,
  bpm: number,
) {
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
  amp.connect(m.bass);
  switch (voice) {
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
      const lp = filter(ctx, "lowpass", voice === "wobble" ? 500 : 700, voice === "wobble" ? 6 : 1.5);
      if (voice === "wobble") {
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
    default: {
      shape(0.4, 0.004, 0.45, 0.05);
      const lp = filter(ctx, "lowpass", 900, 4);
      lp.frequency.setValueAtTime(1500, at);
      lp.frequency.exponentialRampToValueAtTime(320, at + Math.min(0.2, hold));
      tone(ctx, "sawtooth", f, at, end).connect(lp).connect(amp);
      tone(ctx, "sine", f, at, end).connect(amp);
    }
  }
}

type Tone = {
  wave: OscillatorType;
  peak: number;
  attack: number;
  decay: number;
  cut: number;
  detune: number[];
};
const TONE: Record<SynthTone, Tone> = {
  organ: { wave: "square", peak: 0.11, attack: 0.006, decay: 0.16, cut: 1900, detune: [0] },
  stab: { wave: "sawtooth", peak: 0.16, attack: 0.003, decay: 0.24, cut: 2300, detune: [-9, 9] },
  pad: { wave: "sawtooth", peak: 0.075, attack: 0.25, decay: 1, cut: 1500, detune: [-12, 0, 11] },
  pluck: { wave: "sawtooth", peak: 0.17, attack: 0.002, decay: 0.22, cut: 3200, detune: [-7, 7] },
  lead: { wave: "sawtooth", peak: 0.13, attack: 0.008, decay: 0.2, cut: 4200, detune: [-10, 0, 10] },
};

function synthTone(
  m: Mixer,
  voice: SynthTone,
  notes: number[],
  at: number,
  v: number,
  hold: number,
  to: AudioNode,
) {
  const { ctx } = m;
  const c = TONE[voice];
  const lasting = voice === "pad" || voice === "lead";
  const end = at + (lasting ? hold + (voice === "pad" ? 0.5 : 0.08) : c.attack + c.decay);
  const lp = filter(ctx, "lowpass", c.cut, 0.8);
  if (!lasting) {
    lp.frequency.setValueAtTime(c.cut * 1.8, at);
    lp.frequency.exponentialRampToValueAtTime(c.cut * 0.4, end);
  }
  lp.connect(to);
  const peak = (c.peak * v) / Math.sqrt(notes.length * c.detune.length);
  for (const midi of notes) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak * 2, at + Math.min(c.attack, hold * 0.5));
    if (lasting) g.gain.setValueAtTime(peak * 2, at + Math.max(hold * 0.9, c.attack));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    g.connect(lp);
    for (const d of c.detune) tone(ctx, c.wave, hz(midi), at, end + 0.05, d).connect(g);
  }
}

// ─── Крок ─────────────────────────────────────────────────────────────────

/** Відстань до наступного удару доріжки в кроках — довжина ноти. */
function gap(row: Hit[], step: number): number {
  for (let k = 1; k <= 16; k++) if (row[(step + k) % 16]) return k;
  return 16;
}

type Score = {
  arr: Arrangement;
  parts: { spec: NonNullable<Arrangement["parts"]>[number]; bars: Note[][] }[];
};
const scores = new Map<GenreId, Score>();
function scoreOf(id: GenreId): Score {
  let s = scores.get(id);
  if (!s) {
    const arr = ARRANGEMENTS[id];
    s = { arr, parts: (arr.parts ?? []).map((spec) => ({ spec, bars: spec.bars.map(parseBar) })) };
    scores.set(id, s);
  }
  return s;
}

/** Вага ударних у міксі: семпли нормовано за піком, тож баланс задається тут. */
const DRUM_LEVEL = {
  kick: 0.66,
  snare: 0.6,
  hat: 0.24,
  ride: 0.26,
  bell: 0.3,
  crash: 0.32,
  tom: 0.5,
  perc: 0.26,
};
/** Живий барабанщик не б'є двічі однаково: дрібні сталі відхилення за номером кроку. */
const human = (bar: number, step: number) => ((((bar * 16 + step) * 7919) % 97) / 97 - 0.5) * 2;

export type StepOptions = { melody: boolean };

/** Планує всі звуки одного кроку на момент at. */
export function scheduleStep(
  m: Mixer,
  g: Groove,
  id: GenreId,
  bar: number,
  step: number,
  at: number,
  opts: StepOptions = { melody: true },
) {
  const { arr, parts } = scoreOf(id);
  const { kick: k, snare: sn, hat: h, perc: p, bass: b, chord: c } = g.rows;
  const unit = barSeconds(g.bpm) / 16;
  const machine = arr.kit === "808" || arr.kit === "909" ? arr.kit : null;
  const j = machine ? 0 : human(bar, step);
  const t = at + (machine ? 0 : (j + 1) * 0.0025);
  const feel = 1 + j * 0.07;
  const piece = (name: Piece, gain: number) => playPiece(m, arr.kit, name, t, gain * feel);

  // Збивка й креш позначають фразу з чотирьох тактів — без них живі барабани звучать як петля.
  const filling = !!arr.live && bar % 4 === 3 && step >= 12 && sn.some(Boolean);
  if (arr.live && bar % 4 === 0 && step === 0 && k[0]) piece("crash", DRUM_LEVEL.crash);
  if (filling) piece((["tomhi", "tomhi", "tommid", "tomlo"] as const)[step - 12]!, DRUM_LEVEL.tom);
  if (k[step]) {
    if (machine) kick(m, machine, at, 0.5 * VELOCITY[k[step]]!);
    else piece("kick", DRUM_LEVEL.kick * VELOCITY[k[step]]!);
  }
  if (sn[step] && !filling) {
    const v = VELOCITY[sn[step]]! * (sn[step] === 1 ? 0.6 : 1);
    if (machine && !arr.snare) snare(m, at, 1.3 * v, step);
    else piece(arr.snare ?? "snare", DRUM_LEVEL.snare * v);
  }
  if (h[step] && !filling) {
    const v = VELOCITY[h[step]]!;
    const open = h[step] === 3;
    if (machine && !arr.hat) hat(m, machine, at, open, 1.9 * v, step);
    else if (arr.hat) piece(arr.hat, (arr.hat === "ride" ? DRUM_LEVEL.ride : DRUM_LEVEL.hat) * v);
    else piece(open && !arr.live ? "openhat" : "hat", DRUM_LEVEL.hat * v);
  }
  if (p[step]) piece(arr.perc ?? "shaker", DRUM_LEVEL.perc * VELOCITY[p[step]]!);

  const names = arr.chords[bar % arr.chords.length]!.split(" ");
  const chord = parseChord(names[step >= 8 ? names.length - 1 : 0]!);

  if (b[step]) {
    const len = Math.min(gap(b, step) * unit * 0.95, arr.bass === "~sub" ? 1.1 : 1);
    const midi = 28 + ((chord.root - 4 + 12) % 12) + (presetById(id)!.bassNotes[step] ?? 0);
    const v = VELOCITY[b[step]]!;
    if (arr.bass.startsWith("~"))
      synthBass(m, arr.bass.slice(1) as SynthBass, at, 0.34 * v, midi, len, g.bpm);
    else playInst(m, arr.bass as Inst, midi, t, 1.15 * v * feel, len, m.bass);
  }

  if (c[step]) {
    const s = arr.chord;
    const v = VELOCITY[c[step]]! * db(s.db ?? 0);
    let notes = voicing(chord, s.low);
    if (s.arp) {
      const climb = [...notes, notes[0]! + 12, ...notes.slice(1).reverse()];
      const n = c.slice(0, step).filter(Boolean).length + (bar % 2) * c.filter(Boolean).length;
      const note = climb[n % climb.length]!;
      // Фортепіанне монтуно грають октавами.
      notes = s.voice === "piano" ? [note, note + 12] : [note];
    }
    const muted = s.style === "mute" && c[step] !== 3;
    const len =
      s.style === "hold" || s.style === "strum"
        ? gap(c, step) * unit * 0.97
        : muted
          ? Math.min(0.085, unit * 0.9)
          : Math.min(0.2, unit * 1.6);
    if (s.voice.startsWith("~"))
      synthTone(m, s.voice.slice(1) as SynthTone, notes, at, v * 1.3, len, m.tones);
    else {
      const each = (0.8 * v) / Math.sqrt(notes.length);
      const sides = s.wide ? (["left", "right"] as const) : (["center"] as const);
      for (const side of sides)
        for (const [i, midi] of notes.entries())
          playInst(
            m,
            s.voice as Inst,
            midi,
            t + (s.style === "strum" ? i * 0.014 : 0) + (side === "right" ? 0.011 : 0),
            each * feel,
            len,
            s.amp ? m.amps[side].input : panTo(m, side === "left" ? -0.55 : side === "right" ? 0.55 : 0),
            {
              cents: side === "left" ? -5 : side === "right" ? 6 : 0,
              ...(muted && s.amp ? { cut: 3200 } : {}),
            },
          );
    }
  }

  if (!opts.melody) return;
  for (const part of parts) {
    const { spec } = part;
    for (const n of part.bars[bar % part.bars.length]!) {
      if (n.step !== step) continue;
      const v = db(spec.db);
      const hold = n.len * unit * 0.95;
      const to = spec.amp ? m.amps.center.input : panTo(m, spec.pan ?? 0);
      if (spec.voice.startsWith("~"))
        synthTone(m, spec.voice.slice(1) as SynthTone, n.midi, at, v * 1.9, hold, to);
      else
        for (const midi of n.midi)
          playInst(m, spec.voice as Inst, midi, t, (0.78 * v) / Math.sqrt(n.midi.length), hold, to);
    }
  }
}

/** Вузол панорами на вході чистих інструментів (по одному на положення). */
const panners = new WeakMap<Mixer, Map<number, AudioNode>>();
function panTo(m: Mixer, pan: number): AudioNode {
  if (!pan) return m.tones;
  let map = panners.get(m);
  if (!map) {
    map = new Map();
    panners.set(m, map);
  }
  let node = map.get(pan);
  if (!node) {
    const p = m.ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(m.tones);
    map.set(pan, p);
    node = p;
  }
  return node;
}

/** Гучність еталона, вирівняна за вимірами (loudness.ts): інакше люди обирали б просто гучніший біт. */
export const presetGain = (id: GenreId) => db(LOUDNESS[id]);

/** Рендер ґруву у файл (перевірка звуку): bars тактів, стерео AudioBuffer. */
export async function renderGroove(id: GenreId, bars = 4, sampleRate = 44_100, calibrated = true) {
  const p = presetById(id)!;
  const length = barSeconds(p.groove.bpm) * bars;
  const ctx = new OfflineAudioContext(2, Math.ceil((length + 0.5) * sampleRate), sampleRate);
  const shared = sharedBuffers(ctx);
  await loadGenre(ctx, shared.bank, id);
  const m = new Mixer(ctx, ctx.destination, shared);
  m.out.gain.value = calibrated ? presetGain(id) : 0.4;
  m.tune(id, 0);
  m.set(p.groove, 0);
  for (let bar = 0; bar < bars; bar++)
    for (let step = 0; step < 16; step++)
      scheduleStep(
        m,
        p.groove,
        id,
        bar,
        step,
        0.02 + (bar + stepTime(step, p.groove)) * barSeconds(p.groove.bpm),
      );
  return ctx.startRendering();
}
