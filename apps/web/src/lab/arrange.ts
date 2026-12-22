/**
 * Аранжування жанрів: чим і що грають поверх сітки. Сітка (packages/groove) каже, КОЛИ звучать бочка, малий,
 * бас і акорди; тут — ЯКИМИ інструментами, яка гармонія йде по тактах і яка мелодія типова для стилю. Без
 * цього будь-який жанр звучав би як драм-машина. Фрази написані для N'Owl і не цитують відомих пісень.
 *
 * Нотація партій: «A4@0/3» — нота ля четвертої октави з кроку 0 тривалістю 3 шістнадцятих; «+» — разом.
 */
import type { GenreId } from "@musicdb/groove";
import type samples from "./samples.json";

export type Inst = keyof typeof samples.inst;
export type Piece = keyof typeof samples.kit.standard | keyof typeof samples.kit.perc;
export type SampleKit = Exclude<keyof typeof samples.kit, "perc">;
export type SynthTone = "stab" | "pad" | "pluck" | "lead" | "organ";
export type SynthBass = "sub" | "synth" | "reese" | "wobble";

export type Part = {
  voice: Inst | `~${SynthTone}`;
  /** Гучність відносно акордів, дБ. */
  db: number;
  pan?: number;
  /** Через перегруз «підсилювача» (гітари). */
  amp?: boolean;
  bars: string[];
};

export type Arrangement = {
  kit: SampleKit | "808" | "909";
  /** Чим грає рядок «Тарілка» (типово — хет). */
  hat?: Piece;
  /** Чим грає рядок «Перкусія». */
  perc?: Piece;
  /** Малий рукою на обід (rim) чи плескіт. */
  snare?: Piece;
  /** Креш на початку й збивка наприкінці фрази. */
  live?: boolean;
  bass: Inst | `~${SynthBass}`;
  /** Гармонія по тактах; два акорди через пробіл — по пів такту. */
  chords: string[];
  chord: {
    voice: Inst | `~${SynthTone}`;
    /** Найнижча нота голосоведення, MIDI. */
    low: number;
    /** hold — тягнеться до наступного; short — уривчасто; mute — глушене; strum — перебором. */
    style: "hold" | "short" | "mute" | "strum";
    /** Дві партії по краях панорами (гітари року). */
    wide?: boolean;
    amp?: boolean;
    /** По одній ноті замість акорду. */
    arp?: boolean;
    db?: number;
  };
  parts?: Part[];
};

export const ARRANGEMENTS: Record<GenreId, Arrangement> = {
  "boom-bap": {
    kit: "standard",
    bass: "upright",
    chords: ["Am9", "Am9", "Dm9", "Em7"],
    chord: { voice: "epiano", low: 57, style: "hold", db: -2 },
    parts: [
      {
        voice: "piano",
        db: -3,
        pan: 0.25,
        bars: [
          "E5@0/3 D5@3/2 C5@6/5",
          "A4@4/2 C5@6/2 D5@8/4",
          "F5@0/3 E5@3/2 D5@6/5",
          "B4@4/2 D5@6/2 E5@8/6",
        ],
      },
    ],
  },
  "old-school": {
    kit: "808",
    perc: "cowbell",
    bass: "~synth",
    chords: ["Em7", "Em7", "Em7", "D"],
    chord: { voice: "~stab", low: 59, style: "short" },
    parts: [
      {
        voice: "~lead",
        db: -5,
        pan: -0.2,
        bars: ["E5@0/1 E5@3/1 G5@6/2 E5@10/2", "", "E5@0/1 E5@3/1 B5@6/2 A5@10/2", "G5@0/1 F#5@3/1 D5@6/4"],
      },
    ],
  },
  trap: {
    kit: "808",
    bass: "~sub",
    chords: ["Dm", "Dm", "Bb", "C"],
    chord: { voice: "~pluck", low: 74, style: "short", arp: true, db: -4 },
    parts: [
      {
        voice: "piano",
        db: -1,
        bars: [
          "D4+A4@0/6 F5@0/4 E5@6/2 D5@8/6",
          "A4@4/4 C#5@8/3 D5@12/4",
          "Bb3+F4@0/6 F5@0/4 E5@6/2 D5@8/6",
          "C4+G4@0/6 E5@0/4 D5@6/2 C5@8/6",
        ],
      },
      { voice: "choir", db: -9, bars: ["D4+F4+A4@0/16", "D4+F4+A4@0/16", "D4+F4+Bb4@0/16", "C4+E4+G4@0/16"] },
    ],
  },
  drill: {
    kit: "808",
    bass: "~sub",
    chords: ["C#m", "C#m", "D", "B"],
    chord: { voice: "piano", low: 61, style: "hold", db: -3 },
    parts: [
      {
        voice: "strings",
        db: -4,
        bars: [
          "G#4@0/3 E5@3/3 D#5@6/2 C#5@8/6",
          "G#4@0/3 C#5@3/3 E5@6/8",
          "A4@0/3 F#5@3/3 E5@6/2 D5@8/6",
          "F#4@0/3 D#5@3/3 C#5@6/2 B4@8/6",
        ],
      },
      { voice: "choir", db: -8, bars: ["C#4+G#4@0/16", "C#4+G#4@0/16", "D4+A4@0/16", "B3+F#4@0/16"] },
    ],
  },
  house: {
    kit: "909",
    snare: "clap",
    perc: "shaker",
    bass: "~synth",
    chords: ["Am9", "Am9", "Fmaj9", "Em7"],
    chord: { voice: "piano", low: 60, style: "short", db: 1 },
    parts: [
      {
        voice: "~pad",
        db: -7,
        bars: ["A3+C4+E4+G4@0/16", "A3+C4+E4+G4@0/16", "A3+C4+E4+F4@0/16", "G3+B3+D4+E4@0/16"],
      },
      {
        voice: "organ",
        db: -7,
        pan: 0.3,
        bars: ["", "E5@10/1 G5@12/1 A5@14/1", "", "E5@10/1 D5@12/1 B4@14/1"],
      },
    ],
  },
  techno: {
    kit: "909",
    perc: "rim",
    bass: "~sub",
    chords: ["Fm", "Fm", "Fm", "Fm"],
    chord: { voice: "~stab", low: 53, style: "short", db: -1 },
    parts: [
      {
        voice: "~lead",
        db: -9,
        pan: 0.25,
        bars: [
          "F4@0/1 F4@3/1 Ab4@6/1 F4@8/1 C5@11/1 Ab4@14/1",
          "F4@0/1 F4@3/1 Ab4@6/1 F4@8/1 Eb5@11/1 C5@14/1",
        ],
      },
    ],
  },
  trance: {
    kit: "909",
    snare: "clap",
    bass: "~synth",
    chords: ["Am", "F", "C", "G"],
    chord: { voice: "~pluck", low: 69, style: "short", arp: true, db: 0 },
    parts: [
      {
        voice: "~pad",
        db: -3,
        bars: ["A3+E4+A4+C5@0/16", "A3+F4+A4+C5@0/16", "G3+E4+G4+C5@0/16", "G3+D4+G4+B4@0/16"],
      },
      {
        voice: "~lead",
        db: -4,
        bars: ["E5@0/6 A5@6/6 G5@12/4", "F5@0/10 E5@12/4", "G5@0/6 E5@6/6 C5@12/4", "D5@0/12 B4@12/4"],
      },
    ],
  },
  "drum-and-bass": {
    kit: "standard",
    bass: "~reese",
    chords: ["Fm9", "Fm9", "Dbmaj7", "Eb"],
    chord: { voice: "~pad", low: 60, style: "hold", db: 1 },
    parts: [
      {
        voice: "epiano",
        db: -3,
        pan: 0.2,
        bars: ["C5@0/3 Eb5@3/3 G5@6/8", "", "Ab4@0/3 C5@3/3 F5@6/8", "G5@4/2 F5@6/2 Eb5@8/8"],
      },
    ],
  },
  dubstep: {
    kit: "808",
    perc: "rim",
    bass: "~wobble",
    chords: ["Em", "Em", "F", "Em"],
    chord: { voice: "~pad", low: 59, style: "hold", db: -3 },
    parts: [
      { voice: "~pad", db: -7, bars: ["E4+G4+B4@0/16", "E4+G4+B4@0/16", "F4+A4+C5@0/16", "E4+G4+B4@0/16"] },
      { voice: "~stab", db: -6, pan: 0.3, bars: ["B4+E5@6/1", "", "C5+F5@6/1", "B4+E5@14/1"] },
    ],
  },
  "uk-garage": {
    kit: "909",
    snare: "clap",
    perc: "shaker",
    bass: "~synth",
    chords: ["Gm9", "Gm9", "Cm9", "D7"],
    chord: { voice: "organ", low: 58, style: "short", db: 1 },
    parts: [
      {
        voice: "epiano",
        db: -4,
        pan: -0.25,
        bars: ["", "D5@6/1 F5@9/1 G5@11/3", "", "C5@6/1 Bb4@9/1 A4@11/3"],
      },
    ],
  },
  ambient: {
    kit: "808",
    bass: "~sub",
    chords: ["Fmaj9", "Dm9", "Bbmaj7", "Fmaj9"],
    chord: { voice: "~pad", low: 53, style: "hold", db: 0 },
    parts: [
      { voice: "strings", db: -5, bars: ["C4+A4@0/16", "D4+A4@0/16", "D4+Bb4@0/16", "C4+G4@0/16"] },
      { voice: "epiano", db: -7, pan: 0.3, bars: ["E5@6/8", "A5@10/6", "F5@6/8", "C6@10/6"] },
    ],
  },
  "synth-pop": {
    kit: "909",
    snare: "clap",
    bass: "~synth",
    chords: ["F", "C", "Dm", "Bb"],
    chord: { voice: "~stab", low: 60, style: "short", db: 0 },
    parts: [
      {
        voice: "~pad",
        db: 1,
        bars: ["A3+C4+F4+C5@0/16", "G3+C4+E4+C5@0/16", "A3+D4+F4+D5@0/16", "Bb3+D4+F4+D5@0/16"],
      },
      {
        voice: "~pluck",
        db: -2,
        pan: 0.3,
        bars: [
          "F5@0/1 A5@2/1 C6@4/1 A5@6/1 F5@8/1 A5@10/1 C6@12/1 A5@14/1",
          "E5@0/1 G5@2/1 C6@4/1 G5@6/1 E5@8/1 G5@10/1 C6@12/1 G5@14/1",
          "F5@0/1 A5@2/1 D6@4/1 A5@6/1 F5@8/1 A5@10/1 D6@12/1 A5@14/1",
          "F5@0/1 Bb5@2/1 D6@4/1 Bb5@6/1 F5@8/1 Bb5@10/1 D6@12/1 Bb5@14/1",
        ],
      },
      {
        voice: "~lead",
        db: 0,
        bars: [
          "C5@0/2 F5@2/2 A5@4/3 G5@8/2 F5@10/4",
          "E5@0/4 G5@4/3 E5@8/4",
          "D5@0/2 F5@2/2 A5@4/3 G5@8/2 F5@10/4",
          "D5@0/4 F5@4/3 Bb5@8/6",
        ],
      },
    ],
  },
  disco: {
    kit: "standard",
    perc: "tamb",
    live: true,
    bass: "finger",
    chords: ["Em7", "A7", "Dmaj7", "Bm7"],
    chord: { voice: "clean", low: 62, style: "mute", db: 0 },
    parts: [
      {
        voice: "strings",
        db: -1,
        bars: [
          "G5@0/6 F#5@6/2 E5@8/8",
          "E5@0/4 G5@4/4 A5@8/8",
          "A5@0/6 F#5@6/2 D5@8/8",
          "D5@0/2 E5@2/2 F#5@4/2 A5@6/2 B5@8/6",
        ],
      },
      {
        voice: "brass",
        db: -4,
        pan: -0.2,
        bars: ["", "C#5+E5+G5@12/1 C#5+E5+G5@14/1", "", "B4+D5+F#5@11/1 B4+D5+F#5@14/1"],
      },
    ],
  },
  funk: {
    kit: "standard",
    live: true,
    bass: "slap",
    chords: ["E9", "E9", "E9", "A9"],
    chord: { voice: "clean", low: 62, style: "mute", db: 1, wide: true },
    parts: [
      {
        voice: "brass",
        db: -1,
        bars: ["", "D5+G#5+B5@8/1 D5+G#5+B5@11/3", "", "C#5+G5+B5@4/1 C#5+G5+B5@7/1 C#5+G5+B5@10/3"],
      },
      {
        voice: "organ",
        db: -10,
        pan: 0.3,
        bars: ["D5+G#4@0/16", "D5+G#4@0/16", "D5+G#4@0/16", "C#5+G4@0/16"],
      },
    ],
  },
  soul: {
    kit: "room",
    perc: "tamb",
    live: true,
    bass: "finger",
    chords: ["F", "Dm7", "Bb", "C7"],
    chord: { voice: "piano", low: 57, style: "short", db: -1 },
    parts: [
      {
        voice: "brass",
        db: -2,
        bars: ["", "F4+A4+D5@10/2 F4+A4+C5@13/3", "", "E4+Bb4+C5@6/2 E4+G4+C5@10/4"],
      },
      {
        voice: "tenor",
        db: -2,
        pan: 0.2,
        bars: ["C5@0/3 A4@3/1 C5@4/6", "D5@0/4 C5@4/4", "D5@0/3 F5@3/1 D5@4/6", "C5@0/6"],
      },
      {
        voice: "organ",
        db: -11,
        bars: ["A4+C5+F5@0/16", "A4+C5+F5@0/16", "Bb4+D5+F5@0/16", "Bb4+C5+E5@0/16"],
      },
    ],
  },
  "neo-soul": {
    kit: "brush",
    snare: "rim",
    bass: "finger",
    chords: ["Fm9", "Bbm9", "Eb13", "Abmaj9"],
    chord: { voice: "epiano", low: 56, style: "hold", db: 1 },
    parts: [
      {
        voice: "jazzgtr",
        db: -3,
        pan: 0.3,
        bars: ["G5@6/1 Ab5@7/2 Eb5@10/4", "", "C5@5/1 Db5@6/2 G4@9/5", "C5@6/1 Eb5@7/2 G5@10/5"],
      },
    ],
  },
  "roots-reggae": {
    kit: "room",
    live: true,
    snare: "rim",
    bass: "finger",
    chords: ["Am", "Am", "Dm", "Em"],
    chord: { voice: "organ", low: 57, style: "short", db: 0 },
    parts: [
      {
        voice: "clean",
        db: -1,
        pan: 0.35,
        bars: [
          "A4+C5+E5@4/1 A4+C5+E5@12/1",
          "A4+C5+E5@4/1 A4+C5+E5@12/1",
          "A4+D5+F5@4/1 A4+D5+F5@12/1",
          "G4+B4+E5@4/1 G4+B4+E5@12/1",
        ],
      },
      {
        voice: "trombone",
        db: -5,
        pan: -0.2,
        bars: ["", "E4@4/3 G4@8/2 A4@10/6", "", "E4@4/3 D4@8/2 B3@10/6"],
      },
    ],
  },
  ska: {
    kit: "room",
    live: true,
    bass: "upright",
    chords: ["G", "C", "D", "G"],
    chord: { voice: "clean", low: 62, style: "mute", db: 0 },
    parts: [
      {
        voice: "trumpet",
        db: -2,
        pan: -0.15,
        bars: [
          "D5@0/2 G5@2/2 B5@4/3 A5@8/2 G5@10/4",
          "E5@0/2 G5@2/2 C6@4/3 B5@8/2 A5@10/4",
          "A5@0/2 F#5@2/2 D5@4/4 F#5@8/2 A5@10/4",
          "G5@0/6",
        ],
      },
      {
        voice: "tenor",
        db: -4,
        pan: 0.2,
        bars: [
          "B4@0/2 D5@2/2 G5@4/3 F#5@8/2 D5@10/4",
          "C5@0/2 E5@2/2 G5@4/3 G5@8/2 F5@10/4",
          "F#5@0/2 D5@2/2 A4@4/4 D5@8/2 F#5@10/4",
          "D5@0/6",
        ],
      },
      {
        voice: "piano",
        db: -6,
        bars: [
          "G4+B4+D5@2/1 G4+B4+D5@6/1 G4+B4+D5@10/1 G4+B4+D5@14/1",
          "G4+C5+E5@2/1 G4+C5+E5@6/1 G4+C5+E5@10/1 G4+C5+E5@14/1",
          "F#4+A4+D5@2/1 F#4+A4+D5@6/1 F#4+A4+D5@10/1 F#4+A4+D5@14/1",
          "G4+B4+D5@2/1 G4+B4+D5@6/1 G4+B4+D5@10/1 G4+B4+D5@14/1",
        ],
      },
    ],
  },
  dancehall: {
    kit: "808",
    snare: "rim",
    bass: "~sub",
    chords: ["Fm", "Fm", "Eb", "Fm"],
    chord: { voice: "~stab", low: 60, style: "short", db: 0 },
    parts: [
      {
        voice: "marimba",
        db: -3,
        bars: [
          "C5@0/1 C5@3/1 Eb5@6/2 C5@10/1 Ab4@12/2",
          "",
          "Bb4@0/1 Bb4@3/1 Eb5@6/2 Bb4@10/1 G4@12/2",
          "C5@0/1 F5@3/1 Eb5@6/2 C5@10/3",
        ],
      },
    ],
  },
  reggaeton: {
    kit: "808",
    bass: "~sub",
    chords: ["Am", "F", "C", "G"],
    chord: { voice: "~pluck", low: 69, style: "short", arp: true, db: 0 },
    parts: [
      {
        voice: "nylon",
        db: 0,
        bars: [
          "E5@0/3 C5@3/3 A4@6/4 C5@11/3",
          "C5@0/3 A4@3/3 F4@6/4 A4@11/3",
          "E5@0/3 G5@3/3 E5@6/4 D5@11/3",
          "D5@0/3 B4@3/3 G4@6/6",
        ],
      },
      { voice: "~pad", db: -8, bars: ["A3+C4+E4@0/16", "A3+C4+F4@0/16", "G3+C4+E4@0/16", "G3+B3+D4@0/16"] },
    ],
  },
  salsa: {
    kit: "jazz",
    hat: "cowbell",
    perc: "claves",
    bass: "upright",
    chords: ["Fm7", "Bbm7", "C7", "Fm7"],
    chord: { voice: "piano", low: 65, style: "short", arp: true, db: 2 },
    parts: [
      {
        voice: "trumpet",
        db: 0,
        pan: -0.2,
        bars: ["C6@0/2 Ab5@2/1 C6@3/3 F5@8/4", "", "Bb5@0/2 G5@2/1 Bb5@3/3 E5@8/4", "F5@0/1 F5@3/1 Ab5@6/4"],
      },
      {
        voice: "trombone",
        db: -3,
        pan: 0.2,
        bars: ["Ab4@0/2 F4@2/1 Ab4@3/3 C4@8/4", "", "G4@0/2 E4@2/1 G4@3/3 C4@8/4", "C4@0/1 C4@3/1 F4@6/4"],
      },
    ],
  },
  "bossa-nova": {
    kit: "brush",
    perc: "rim",
    bass: "upright",
    chords: ["Fmaj9", "G13", "Gm9", "C9"],
    chord: { voice: "nylon", low: 53, style: "strum", db: 2 },
    parts: [
      {
        voice: "tenor",
        db: -2,
        pan: 0.15,
        bars: [
          "C5@0/5 A4@6/2 G4@8/7",
          "A4@0/5 B4@6/2 E5@8/7",
          "D5@0/5 Bb4@6/2 A4@8/7",
          "G4@0/5 Bb4@6/3 A4@10/6",
        ],
      },
    ],
  },
  afrobeat: {
    kit: "jazz",
    perc: "shaker",
    bass: "finger",
    chords: ["Gm7", "Gm7", "Cm7", "Gm7"],
    chord: { voice: "clean", low: 62, style: "mute", db: 1, wide: true },
    parts: [
      {
        voice: "brass",
        db: 0,
        bars: ["", "D5+G5@0/1 D5+G5@3/1 F5+Bb5@6/2 D5+G5@10/4", "", "C5+F5@0/1 C5+F5@3/1 D5+G5@6/6"],
      },
      {
        voice: "tenor",
        db: -3,
        pan: 0.2,
        bars: ["G4@2/1 Bb4@3/1 C5@4/2 D5@7/4", "", "C5@2/1 Eb5@3/1 F5@4/2 D5@7/4", ""],
      },
      {
        voice: "organ",
        db: -9,
        bars: [
          "Bb4+D5+F5@3/1 Bb4+D5+F5@6/2",
          "Bb4+D5+F5@3/1 Bb4+D5+F5@6/2",
          "Bb4+C5+Eb5@3/1 Bb4+C5+Eb5@6/2",
          "Bb4+D5+F5@3/1 Bb4+D5+F5@6/2",
        ],
      },
    ],
  },
  swing: {
    kit: "jazz",
    hat: "ride",
    perc: "rim",
    bass: "upright",
    chords: ["F6 D7", "Gm7 C7", "F6 F7", "Bb6 C7"],
    chord: { voice: "piano", low: 57, style: "short", db: -3 },
    parts: [
      {
        voice: "clarinet",
        db: 1,
        pan: 0.15,
        bars: [
          "C5@0/2 D5@2/2 F5@4/2 A5@6/6",
          "Bb5@0/2 A5@2/2 G5@4/2 E5@6/6",
          "F5@0/2 A5@2/2 C6@4/2 Eb6@6/6",
          "D6@0/2 Bb5@2/2 G5@4/2 E5@6/4 F5@12/3",
        ],
      },
      {
        voice: "brass",
        db: 0,
        bars: [
          "A4+C5+F5@10/2 A4+C5+F5@14/2",
          "Bb4+D5+E5@10/2 Bb4+D5+E5@14/2",
          "A4+C5+Eb5@10/2 A4+C5+Eb5@14/2",
          "G4+Bb4+D5@2/2 G4+Bb4+D5@6/3 G4+Bb4+E5@10/4",
        ],
      },
    ],
  },
  bebop: {
    kit: "jazz",
    hat: "ride",
    perc: "rim",
    bass: "upright",
    chords: ["Fm7", "Bb7", "Ebmaj7", "Cm7"],
    chord: { voice: "piano", low: 56, style: "short", db: -3 },
    parts: [
      {
        voice: "alto",
        db: 2,
        bars: [
          "C5@0/2 Eb5@2/2 G5@4/2 F5@6/2 Eb5@8/2 D5@10/2 C5@12/2 Ab4@14/2",
          "Bb4@0/2 D5@2/2 F5@4/2 Ab5@6/2 G5@8/2 F#5@10/2 F5@12/2 D5@14/2",
          "Eb5@0/2 G5@2/2 Bb5@4/2 D6@6/2 C6@8/2 Bb5@10/2 G5@12/2 F5@14/2",
          "Eb5@0/2 D5@2/2 C5@4/2 G4@6/2 Bb4@8/4",
        ],
      },
    ],
  },
  "chicago-blues": {
    kit: "room",
    live: true,
    bass: "finger",
    chords: ["E7", "A7", "E7", "B7"],
    chord: { voice: "overdrive", low: 52, style: "short", db: -1 },
    parts: [
      {
        voice: "harmonica",
        db: 2,
        pan: 0.1,
        bars: [
          "B4@0/2 D5@2/2 E5@4/8",
          "G5@0/2 E5@2/2 D5@4/4 C#5@10/4",
          "E5@0/2 G5@2/2 E5@4/2 D5@6/2 B4@8/6",
          "A4@0/2 B4@2/2 D5@4/4 B4@10/6",
        ],
      },
      {
        voice: "piano",
        db: -4,
        pan: -0.3,
        bars: [
          "G#4+D5@2/2 G#4+D5@6/2 G#4+D5@10/2 G#4+D5@14/2",
          "G4+C#5@2/2 G4+C#5@6/2 G4+C#5@10/2 G4+C#5@14/2",
          "G#4+D5@2/2 G#4+D5@6/2 G#4+D5@10/2 G#4+D5@14/2",
          "A4+D#5@2/2 A4+D#5@6/2 A4+D#5@10/2 A4+D#5@14/2",
        ],
      },
    ],
  },
  "rock-and-roll": {
    kit: "room",
    live: true,
    bass: "upright",
    chords: ["A", "D", "E", "A"],
    chord: { voice: "overdrive", low: 45, style: "mute", db: 0 },
    parts: [
      {
        voice: "piano",
        db: 0,
        pan: 0.3,
        bars: [
          "A4+C#5+E5@0/2 A4+C#5+E5@4/2 A4+C#5+E5@8/2 A4+C#5+E5@12/2",
          "A4+D5+F#5@0/2 A4+D5+F#5@4/2 A4+D5+F#5@8/2 A4+D5+F#5@12/2",
          "G#4+D5+E5@0/2 G#4+D5+E5@4/2 G#4+D5+E5@8/2 G#4+D5+E5@12/2",
          "A4+C#5+E5@0/2 A4+C#5+E5@4/2 A4+C#5+E5@8/2 A4+C#5+E5@12/2",
        ],
      },
      {
        voice: "overdrive",
        db: 0,
        pan: -0.2,
        bars: [
          "A4+E5@0/2 C5@4/1 C#5@6/2 E5@8/2 F#5@10/2 E5@12/4",
          "D5+F#5@0/2 A5@4/2 F#5@8/2 E5@10/2 D5@12/4",
          "E5+G#5@0/2 E5+G#5@2/2 E5+G#5@4/2 D5@8/2 C#5@10/2 B4@12/4",
          "A4+E5@0/6",
        ],
      },
      { voice: "tenor", db: -4, pan: 0.15, bars: ["", "", "B4@0/4 D5@4/4 E5@8/6", "C#5@0/6"] },
    ],
  },
  "hard-rock": {
    kit: "power",
    hat: "openhat",
    live: true,
    bass: "pick",
    chords: ["E5", "E5 G5", "A5", "D5 E5"],
    chord: { voice: "distortion", low: 40, style: "hold", wide: true, amp: true, db: 3 },
    parts: [
      {
        voice: "distortion",
        db: 0,
        amp: true,
        bars: ["", "E4@10/1 G4@11/1 A4@12/1 Bb4@13/1 B4@14/2", "", "D5@0/2 B4@2/2 A4@4/2 G4@6/2 E4@8/7"],
      },
    ],
  },
  punk: {
    kit: "power",
    hat: "openhat",
    live: true,
    bass: "pick",
    chords: ["A5", "D5", "E5", "D5"],
    chord: { voice: "distortion", low: 45, style: "hold", wide: true, amp: true, db: 4 },
    parts: [
      {
        voice: "overdrive",
        db: 0,
        amp: true,
        bars: ["A3+E4@0/8 A3+E4@8/8", "D4+A4@0/8 D4+A4@8/8", "E4+B4@0/8 E4+B4@8/8", "D4+A4@0/8 D4+A4@8/8"],
      },
    ],
  },
  thrash: {
    kit: "power",
    hat: "crash",
    live: true,
    bass: "pick",
    chords: ["E5", "E5 G5", "F5 E5", "A5 G5"],
    chord: { voice: "distortion", low: 40, style: "hold", wide: true, amp: true, db: 7 },
    parts: [
      {
        voice: "distortion",
        db: 5,
        amp: true,
        bars: ["E3+B3@0/8 E3+B3@8/8", "E3+B3@0/8 G3+D4@8/8", "F3+C4@0/8 E3+B3@8/8", "A3+E4@0/8 G3+D4@8/8"],
      },
      {
        voice: "distortion",
        db: 0,
        amp: true,
        bars: [
          "",
          "E5@0/2 G5@2/2 Bb5@4/2 A5@6/2 G5@8/2 E5@10/2 D5@12/2 E5@14/2",
          "",
          "B5@0/2 G5@2/2 E5@4/2 D5@6/2 E5@8/8",
        ],
      },
    ],
  },
  doom: {
    kit: "power",
    hat: "ride",
    live: true,
    bass: "pick",
    chords: ["D5", "D5", "G#5", "D#5"],
    chord: { voice: "distortion", low: 38, style: "hold", wide: true, amp: true, db: 4 },
    parts: [{ voice: "distortion", db: -4, amp: true, bars: ["", "D4@8/3 F4@11/3 G4@14/2", "G#4@0/8", ""] }],
  },
  "honky-tonk": {
    kit: "brush",
    bass: "upright",
    chords: ["G", "C", "D7", "G"],
    chord: { voice: "steel", low: 55, style: "strum", db: 1 },
    parts: [
      {
        voice: "fiddle",
        db: -1,
        pan: 0.2,
        bars: [
          "B4@0/2 D5@2/2 G5@4/6 E5@12/2 D5@14/2",
          "C5@0/2 E5@2/2 G5@4/6 A5@12/4",
          "F#5@0/4 E5@4/2 D5@6/2 C5@8/6",
          "B4@0/2 A4@2/2 G4@4/8",
        ],
      },
      {
        voice: "honky",
        db: -4,
        pan: -0.25,
        bars: [
          "G4+B4@4/2 D5@6/2 G4+B4@12/2 D5@14/2",
          "G4+C5@4/2 E5@6/2 G4+C5@12/2 E5@14/2",
          "F#4+C5@4/2 D5@6/2 F#4+C5@12/2 D5@14/2",
          "G4+B4@4/2 D5@6/2 G4+B4@12/4",
        ],
      },
    ],
  },
  hopak: {
    kit: "standard",
    perc: "tamb",
    bass: "upright",
    chords: ["Am", "Am", "E7", "Am"],
    chord: { voice: "accordion", low: 60, style: "short", db: 3 },
    parts: [
      {
        voice: "fiddle",
        db: 1,
        pan: 0.15,
        bars: [
          "A5@0/1 A5@2/1 E5@4/1 E5@6/1 A5@8/1 B5@9/1 C6@10/2 B5@12/1 A5@14/1",
          "C6@0/1 B5@1/1 A5@2/2 B5@4/1 G#5@6/1 A5@8/4",
          "B5@0/1 B5@2/1 E5@4/1 E5@6/1 G#5@8/1 A5@9/1 B5@10/2 D6@12/1 B5@14/1",
          "C6@0/1 B5@1/1 A5@2/1 G#5@3/1 A5@4/2 E5@6/2 A5@8/4",
        ],
      },
      {
        voice: "dulcimer",
        db: -2,
        pan: -0.25,
        bars: [
          "A4@0/1 C5@2/1 E5@4/1 C5@6/1 A4@8/1 C5@10/1 E5@12/1 C5@14/1",
          "A4@0/1 C5@2/1 E5@4/1 C5@6/1 A4@8/1 C5@10/1 E5@12/1 C5@14/1",
          "G#4@0/1 B4@2/1 E5@4/1 D5@6/1 G#4@8/1 B4@10/1 E5@12/1 D5@14/1",
          "A4@0/1 C5@2/1 E5@4/1 C5@6/1 A4@8/4",
        ],
      },
    ],
  },
};

// ─── Розбір нотації ───────────────────────────────────────────────────────

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const accidental = (s: string | undefined) => (s === "#" ? 1 : s === "b" ? -1 : 0);

const QUALITY: Record<string, number[]> = {
  "": [0, 4, 7],
  "5": [0, 7, 12],
  "6": [0, 4, 7, 9],
  "7": [0, 4, 7, 10],
  "9": [0, 4, 10, 14],
  "13": [0, 4, 10, 21],
  m: [0, 3, 7],
  m7: [0, 3, 7, 10],
  m9: [0, 3, 10, 14],
  maj7: [0, 4, 7, 11],
  maj9: [0, 4, 11, 14],
};

export type Chord = { root: number; notes: number[]; power: boolean };

export function parseChord(name: string): Chord {
  const m = /^([A-G])([#b]?)(.*)$/.exec(name);
  const notes = m && QUALITY[m[3]!];
  if (!m || !notes) throw new Error(`Невідомий акорд: ${name}`);
  return { root: (PC[m[1]!]! + accidental(m[2]) + 12) % 12, notes, power: m[3] === "5" };
}

/** Розкладка акорду від low угору: рок-квінти — від основного тону, решта — найближчим оберненням. */
export function voicing(c: Chord, low: number): number[] {
  const base = low + ((((c.root - low) % 12) + 12) % 12);
  if (c.power) return c.notes.map((n) => base + n);
  return [...new Set(c.notes.map((n) => low + ((((c.root + n - low) % 12) + 12) % 12)))].sort(
    (a, b) => a - b,
  );
}

export type Note = { step: number; midi: number[]; len: number };

export function parseBar(bar: string): Note[] {
  return bar
    .split(" ")
    .filter(Boolean)
    .map((token) => {
      const [notes, at] = token.split("@");
      const [step, len] = (at ?? "").split("/").map(Number);
      const midi = notes!.split("+").map((n) => {
        const m = /^([A-G])([#b]?)(\d)$/.exec(n);
        if (!m) throw new Error(`Невідома нота: ${token}`);
        return 12 * (Number(m[3]) + 1) + PC[m[1]!]! + accidental(m[2]);
      });
      if (!Number.isInteger(step) || !len) throw new Error(`Невідома нота: ${token}`);
      return { step: step!, midi, len };
    });
}
