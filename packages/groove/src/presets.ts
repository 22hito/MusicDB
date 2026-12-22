/**
 * Еталонні ґруви жанрів. Кожен — типовий такт, за яким музиканти впізнають стиль; це узагальнення, а не
 * транскрипція конкретної пісні. Академічної та експериментальної музики тут немає навмисно: сітка з 16
 * кроків їх не описує (вільний метр, форма замість біту) — для них є атлас.
 */
import { type Groove, type Pattern, pattern } from "./groove";

/** Набір тембрів для синтезу. */
export type Kit = "acoustic" | "brush" | "808" | "909" | "break" | "metal" | "latin";
export type BassVoice = "sub" | "synth" | "upright" | "finger" | "reese" | "pick" | "wobble";
export type ChordVoice =
  | "piano"
  | "epiano"
  | "organ"
  | "stab"
  | "pad"
  | "pluck"
  | "power"
  | "chop"
  | "accordion"
  | "nylon";

export type Sound = {
  kit: Kit;
  bass: BassVoice;
  chord: ChordVoice;
  /** Тоніка, MIDI. */
  root: number;
  /** Акорд у півтонах від тоніки. */
  notes: number[];
  /** Зсув гармонії по тактах (півтони). */
  prog: number[];
  /** Нота баса на кожному кроці (півтони від тоніки). */
  bassNotes: number[];
  /** Арпеджіо: ноти акорду по одній замість разом. */
  arp?: boolean;
};

export type GenreId =
  | "boom-bap"
  | "old-school"
  | "trap"
  | "drill"
  | "house"
  | "techno"
  | "trance"
  | "drum-and-bass"
  | "dubstep"
  | "uk-garage"
  | "ambient"
  | "synth-pop"
  | "disco"
  | "funk"
  | "soul"
  | "neo-soul"
  | "roots-reggae"
  | "ska"
  | "dancehall"
  | "reggaeton"
  | "salsa"
  | "bossa-nova"
  | "afrobeat"
  | "swing"
  | "bebop"
  | "chicago-blues"
  | "rock-and-roll"
  | "hard-rock"
  | "punk"
  | "thrash"
  | "doom"
  | "honky-tonk"
  | "hopak";

export type GenrePreset = {
  id: GenreId;
  name: { uk: string; en: string };
  /** Родина атласу і піджанр у ній (якщо описаний). */
  family: string;
  sub: string | null;
  groove: Groove;
  sound: Sound;
};

const MIN7 = [0, 3, 7, 10];
const MAJ7 = [0, 4, 7, 11];
const DOM9 = [0, 4, 10, 14];
const MIN = [0, 3, 7];
const MAJ = [0, 4, 7];
const POWER = [0, 7, 12];

type Raw = [
  id: GenreId,
  uk: string,
  en: string,
  family: string,
  sub: string | null,
  params: [bpm: number, swing: number, unit: 8 | 16, drive: number, space: number],
  rows: [kick: string, snare: string, hat: string, perc: string, bass: string, chord: string],
  sound: Omit<Sound, "bassNotes"> & { bassNotes?: number[] },
];

const NONE = "................";

const RAW: Raw[] = [
  [
    "boom-bap",
    "Бум-бап",
    "Boom bap",
    "hip-hop",
    "boom-bap",
    [90, 0.55, 16, 0.25, 0.15],
    [
      "x.....x...x.....",
      "....X.......X..o",
      "x.x.x.x.x.x.x.x.",
      NONE,
      "x.....x.x.......",
      "x...............",
    ],
    {
      kit: "break",
      bass: "finger",
      chord: "epiano",
      root: 45,
      notes: MIN7,
      prog: [0, 0, 5, 3],
      bassNotes: [0, 0, 0, 0, 0, 0, 7, 7, 5, 5, 5, 5, 3, 3, 3, 3],
    },
  ],
  [
    "old-school",
    "Олд-скул хіп-хоп",
    "Old-school hip-hop",
    "hip-hop",
    "old-school",
    [112, 0, 16, 0.2, 0.25],
    [
      "x..x..x...x.....",
      "....X.......X...",
      "x.xxx.xxx.xxx.xx",
      "x..x..x.x.x..x..",
      "x..x..x.........",
      "x..x............",
    ],
    { kit: "808", bass: "synth", chord: "stab", root: 40, notes: MIN, prog: [0, 0, 0, -2] },
  ],
  [
    "trap",
    "Трап",
    "Trap",
    "hip-hop",
    "trap",
    [140, 0, 16, 0.35, 0.45],
    [
      "x.....x.....x...",
      "........X.......",
      "xoxoxoxxxoxoxxxx",
      NONE,
      "X.....x.....x...",
      "x.......x.......",
    ],
    {
      kit: "808",
      bass: "sub",
      chord: "pluck",
      root: 38,
      notes: [0, 3, 7, 12],
      prog: [0, 0, -4, -2],
      arp: true,
    },
  ],
  [
    "drill",
    "Дрил",
    "Drill",
    "hip-hop",
    "drill",
    [142, 0, 16, 0.35, 0.35],
    [
      "x..x......x..x..",
      "........X.....x.",
      "x..x..x.x..x..x.",
      NONE,
      "X..x..x....x..x.",
      "x...............",
    ],
    {
      kit: "808",
      bass: "sub",
      chord: "piano",
      root: 37,
      notes: [0, 3, 8],
      prog: [0, 0, 1, -2],
      bassNotes: [0, 0, 0, 12, 12, 12, 0, 0, 0, 0, 0, -2, -2, -2, 1, 1],
    },
  ],
  [
    "house",
    "Хаус",
    "House",
    "electronic",
    "house",
    [124, 0.15, 16, 0.15, 0.3],
    [
      "X...X...X...X...",
      "....x.......x...",
      "..X...X...X...X.",
      "x.ox..ox..ox..ox",
      "..x..x....x..x..",
      "...x..x....x..x.",
    ],
    { kit: "909", bass: "synth", chord: "stab", root: 45, notes: MIN7, prog: [0, 0, 5, 5] },
  ],
  [
    "techno",
    "Техно",
    "Techno",
    "electronic",
    "techno",
    [133, 0, 16, 0.55, 0.45],
    [
      "X...X...X...X...",
      NONE,
      "..x...x...x...x.",
      "...x..x....x....",
      ".xxx.xxx.xxx.xxx",
      "......x.........",
    ],
    { kit: "909", bass: "sub", chord: "stab", root: 41, notes: MIN, prog: [0, 0, 0, 0] },
  ],
  [
    "trance",
    "Транс",
    "Trance",
    "electronic",
    "trance",
    [138, 0, 16, 0.2, 0.8],
    [
      "X...X...X...X...",
      "....x.......x...",
      "..X...X...X...X.",
      NONE,
      "..x...x...x...x.",
      "xxxxxxxxxxxxxxxx",
    ],
    {
      kit: "909",
      bass: "synth",
      chord: "pluck",
      root: 45,
      notes: [0, 3, 7, 12, 15, 12, 7, 3],
      prog: [0, -4, 3, -2],
      arp: true,
    },
  ],
  [
    "drum-and-bass",
    "Драм-енд-бейс",
    "Drum and bass",
    "electronic",
    "drum-and-bass",
    [174, 0, 16, 0.4, 0.3],
    [
      "X.........x.....",
      "....X..o....X...",
      "x.x.x.x.x.x.x.x.",
      NONE,
      "x.........x..x..",
      "x...............",
    ],
    { kit: "break", bass: "reese", chord: "pad", root: 41, notes: MIN7, prog: [0, 0, 3, -2] },
  ],
  [
    "dubstep",
    "Дабстеп",
    "Dubstep",
    "electronic",
    "dubstep",
    [140, 0.1, 16, 0.75, 0.4],
    ["X.........x.....", "........X.......", "x..x..x...x..x..", NONE, "x...x...x...x...", NONE],
    { kit: "808", bass: "wobble", chord: "pad", root: 40, notes: MIN, prog: [0, 0, 1, 0] },
  ],
  [
    "uk-garage",
    "UK garage",
    "UK garage",
    "electronic",
    null,
    [132, 0.65, 16, 0.15, 0.3],
    [
      "X.........x.....",
      "....X.......X...",
      "..x...X...x..xX.",
      ".x.....x.x.....x",
      "x..x......x..x..",
      "..x....x..x.....",
    ],
    { kit: "909", bass: "synth", chord: "organ", root: 43, notes: MIN7, prog: [0, 0, 5, 3] },
  ],
  [
    "ambient",
    "Ембієнт",
    "Ambient",
    "electronic",
    "ambient",
    [70, 0, 16, 0, 1],
    [NONE, NONE, NONE, NONE, "x...............", "x..............."],
    { kit: "808", bass: "sub", chord: "pad", root: 41, notes: [0, 7, 11, 14, 16], prog: [0, -3, 5, 0] },
  ],
  [
    "synth-pop",
    "Синті-поп",
    "Synth-pop",
    "pop",
    "synth-pop",
    [118, 0, 16, 0.1, 0.4],
    [
      "x...x...x...x...",
      "....X.......X...",
      "x.x.x.x.x.x.x.x.",
      NONE,
      "x.x.x.x.x.x.x.x.",
      "x.......x.......",
    ],
    { kit: "909", bass: "synth", chord: "pad", root: 41, notes: MAJ, prog: [0, 7, -3, 5] },
  ],
  [
    "disco",
    "Диско",
    "Disco",
    "soul-funk",
    "disco",
    [118, 0, 16, 0.1, 0.25],
    [
      "X...X...X...X...",
      "....X.......X...",
      "x.X.x.X.x.X.x.X.",
      "xxxxxxxxxxxxxxxx",
      "x.x.x.x.x.x.x.x.",
      "..xx..x...xx..x.",
    ],
    {
      kit: "acoustic",
      bass: "finger",
      chord: "chop",
      root: 40,
      notes: MIN7,
      prog: [0, 5, -2, 3],
      bassNotes: [0, 0, 12, 12, 0, 0, 12, 12, 0, 0, 12, 12, 0, 0, 12, 12],
    },
  ],
  [
    "funk",
    "Фанк",
    "Funk",
    "soul-funk",
    "funk",
    [104, 0.2, 16, 0.25, 0.1],
    [
      "X.x....x..x..x..",
      "....X..o.o..X..o",
      "xxxxxxxxxxxxxxXx",
      NONE,
      "X..x..xx..x.x..x",
      "..x..xx...x..x..",
    ],
    {
      kit: "acoustic",
      bass: "finger",
      chord: "chop",
      root: 40,
      notes: DOM9,
      prog: [0, 0, 0, 0],
      bassNotes: [0, 0, 0, 0, 0, 0, 10, 12, 0, 0, 7, 7, 10, 10, 12, 10],
    },
  ],
  [
    "soul",
    "Соул",
    "Soul",
    "soul-funk",
    "soul",
    [106, 0.3, 8, 0.2, 0.25],
    [
      "x.....x.x.......",
      "x...x...x...x...",
      "x.x.x.x.x.x.x.x.",
      "....X.......X...",
      "x..x.xx.x..x.x..",
      "x...x...x...x...",
    ],
    {
      kit: "acoustic",
      bass: "finger",
      chord: "piano",
      root: 41,
      notes: MAJ,
      prog: [0, -3, 5, 7],
      bassNotes: [0, 0, 0, 4, 4, 7, 9, 9, 0, 0, 0, 7, 7, 4, 4, 2],
    },
  ],
  [
    "neo-soul",
    "Нео-соул",
    "Neo-soul",
    "soul-funk",
    "neo-soul",
    [82, 0.75, 16, 0.1, 0.25],
    [
      "x......x..x.....",
      "....x.......x...",
      "x.xox.xox.xox.xo",
      NONE,
      "x......x..x..x..",
      "x......x........",
    ],
    {
      kit: "brush",
      bass: "finger",
      chord: "epiano",
      root: 41,
      notes: [0, 3, 7, 10, 14],
      prog: [0, 5, -2, 3],
      bassNotes: [0, 0, 0, 0, 0, 0, 0, 12, 12, 12, 10, 10, 10, 7, 7, 7],
    },
  ],
  [
    "roots-reggae",
    "Рутс-реггі",
    "Roots reggae",
    "reggae",
    "roots-reggae",
    [76, 0.35, 16, 0.1, 0.45],
    [
      "........X.......",
      "........X.......",
      "x.x.x.x.x.x.x.x.",
      NONE,
      "x.....x.x...x...",
      "..x...x...x...x.",
    ],
    {
      kit: "acoustic",
      bass: "sub",
      chord: "organ",
      root: 45,
      notes: MIN,
      prog: [0, 0, 5, 5],
      bassNotes: [0, 0, 0, 0, 0, 0, 3, 3, 7, 7, 7, 7, 5, 5, 3, 3],
    },
  ],
  [
    "ska",
    "Ска",
    "Ska",
    "reggae",
    "ska",
    [152, 0.25, 8, 0.2, 0.2],
    [
      "x...x...x...x...",
      "....X.......X...",
      "x.x.x.x.x.x.x.x.",
      NONE,
      "x...x...x...x...",
      "..x...x...x...x.",
    ],
    {
      kit: "acoustic",
      bass: "upright",
      chord: "chop",
      root: 43,
      notes: MAJ,
      prog: [0, 5, 7, 0],
      bassNotes: [0, 0, 0, 0, 4, 4, 4, 4, 7, 7, 7, 7, 9, 9, 9, 9],
    },
  ],
  [
    "dancehall",
    "Дансхол",
    "Dancehall",
    "reggae",
    "dancehall",
    [98, 0, 16, 0.25, 0.25],
    [
      "X..x....X..x....",
      "......X.......X.",
      "x.x.x.x.x.x.x.x.",
      NONE,
      "x..x..x.........",
      "......x.......x.",
    ],
    { kit: "808", bass: "sub", chord: "stab", root: 41, notes: MIN, prog: [0, 0, -2, 0] },
  ],
  [
    "reggaeton",
    "Реггетон",
    "Reggaeton",
    "latin",
    "reggaeton",
    [94, 0, 16, 0.2, 0.25],
    [
      "X...X...X...X...",
      "...x..X....x..X.",
      "x.x.x.x.x.x.x.x.",
      NONE,
      "x.....x.x.....x.",
      "x...............",
    ],
    {
      kit: "808",
      bass: "sub",
      chord: "pluck",
      root: 45,
      notes: [0, 3, 7, 12],
      prog: [0, -4, 3, -2],
      arp: true,
    },
  ],
  [
    "salsa",
    "Сальса",
    "Salsa",
    "latin",
    "salsa",
    [98, 0, 16, 0.05, 0.2],
    [
      "......x.....x...",
      NONE,
      "x.xxx.xxx.xxx.xx",
      "x..x..x...x.x...",
      "......x.....x...",
      "x.xx.xx.x.xx.x.x",
    ],
    {
      kit: "latin",
      bass: "upright",
      chord: "piano",
      root: 41,
      notes: [0, 7, 12, 16, 12, 7],
      prog: [0, 5, 7, 5],
      arp: true,
      bassNotes: [0, 0, 0, 0, 0, 0, 7, 7, 7, 7, 7, 7, 12, 12, 12, 12],
    },
  ],
  [
    "bossa-nova",
    "Босанова",
    "Bossa nova",
    "latin",
    "bossa-nova",
    [68, 0, 16, 0, 0.2],
    [
      "o..oo..oo..oo..o",
      NONE,
      "xoxoxoxoxoxoxoxo",
      "x..x..x...x..x..",
      "x..xx..xx..xx..x",
      "x..x..x...x..x..",
    ],
    {
      kit: "brush",
      bass: "upright",
      chord: "nylon",
      root: 41,
      notes: MAJ7,
      prog: [0, 2, -5, 0],
      bassNotes: [0, 0, 0, 7, 7, 7, 7, 0, 0, 0, 0, 7, 7, 7, 7, 0],
    },
  ],
  [
    "afrobeat",
    "Афробіт",
    "Afrobeat",
    "world",
    "afrobeat",
    [108, 0.15, 16, 0.1, 0.25],
    [
      "x..x...x..x.....",
      "....o..o....x..o",
      "xoxxoxxoxoxxoxxo",
      "x..x..x...x.x...",
      "x..x..x.x.......",
      "...x..x....x..x.",
    ],
    {
      kit: "latin",
      bass: "finger",
      chord: "chop",
      root: 43,
      notes: MIN7,
      prog: [0, 0, 5, 0],
      bassNotes: [0, 0, 0, 0, 0, 0, 7, 7, 10, 10, 7, 7, 5, 5, 3, 3],
    },
  ],
  [
    "swing",
    "Свінг",
    "Swing",
    "jazz",
    "swing",
    [152, 0.95, 8, 0, 0.3],
    [
      "o...o...o...o...",
      NONE,
      "x...x.x.x...x.x.",
      "....x.......x...",
      "x...x...x...x...",
      "x.....x.........",
    ],
    {
      kit: "brush",
      bass: "upright",
      chord: "piano",
      root: 41,
      notes: [4, 9, 10, 14],
      prog: [0, 5, 7, 0],
      bassNotes: [0, 0, 0, 0, 4, 4, 4, 4, 7, 7, 7, 7, 9, 9, 9, 9],
    },
  ],
  [
    "bebop",
    "Бібоп",
    "Bebop",
    "jazz",
    "bebop",
    [228, 0.6, 8, 0, 0.25],
    [
      "x.......o.....x.",
      "......o...x.....",
      "x...x.x.x...x.x.",
      "....x.......x...",
      "x...x...x...x...",
      "......x...x.....",
    ],
    {
      kit: "brush",
      bass: "upright",
      chord: "piano",
      root: 41,
      notes: [3, 7, 10, 14],
      prog: [0, 5, -2, 3],
      bassNotes: [0, 0, 0, 0, 3, 3, 3, 3, 7, 7, 7, 7, 6, 6, 6, 6],
    },
  ],
  [
    "chicago-blues",
    "Чиказький блюз",
    "Chicago blues",
    "blues",
    "chicago-blues",
    [92, 1, 8, 0.45, 0.2],
    [
      "x.......x.x.....",
      "....X.......X...",
      "x.x.x.x.x.x.x.x.",
      NONE,
      "x.x.x.x.x.x.x.x.",
      "......x...x.....",
    ],
    {
      kit: "acoustic",
      bass: "finger",
      chord: "organ",
      root: 40,
      notes: [4, 10, 16],
      prog: [0, 5, 7, 0],
      bassNotes: [0, 0, 0, 0, 4, 4, 4, 4, 7, 7, 7, 7, 9, 9, 7, 7],
    },
  ],
  [
    "rock-and-roll",
    "Рок-н-рол",
    "Rock and roll",
    "rock",
    "rock-and-roll",
    [170, 0.4, 8, 0.4, 0.2],
    [
      "x...x...x...x...",
      "....X.....x.X...",
      "x.x.x.x.x.x.x.x.",
      NONE,
      "x...x...x...x...",
      "x.x.x.x.x.x.x.x.",
    ],
    {
      kit: "acoustic",
      bass: "upright",
      chord: "power",
      root: 40,
      notes: [0, 7],
      prog: [0, 5, 7, 0],
      bassNotes: [0, 0, 0, 0, 4, 4, 4, 4, 7, 7, 7, 7, 9, 9, 9, 9],
    },
  ],
  [
    "hard-rock",
    "Хард-рок",
    "Hard rock",
    "rock",
    "hard-rock",
    [122, 0, 16, 0.75, 0.25],
    [
      "X.....x.x.x.....",
      "....X.......X...",
      "X.x.X.x.X.x.X.x.",
      NONE,
      "x.x.x.x.x.x.x.x.",
      "X.....x.x.......",
    ],
    { kit: "acoustic", bass: "pick", chord: "power", root: 40, notes: POWER, prog: [0, 3, 5, 0] },
  ],
  [
    "punk",
    "Панк",
    "Punk",
    "rock",
    "punk",
    [184, 0, 16, 0.85, 0.1],
    [
      "X.....x.X.x.....",
      "....X.......X...",
      "X.X.X.X.X.X.X.X.",
      NONE,
      "x.x.x.x.x.x.x.x.",
      "x.x.x.x.x.x.x.x.",
    ],
    { kit: "acoustic", bass: "pick", chord: "power", root: 45, notes: POWER, prog: [0, 5, 7, 5] },
  ],
  [
    "thrash",
    "Треш-метал",
    "Thrash metal",
    "metal",
    "thrash",
    [196, 0, 16, 1, 0.1],
    [
      "x.xxx.xxx.xxx.xx",
      "....X.......X...",
      "x...x...x...x...",
      NONE,
      "x.xxx.xxx.xxx.xx",
      "x.xxx.xxx.xxx.xx",
    ],
    { kit: "metal", bass: "pick", chord: "power", root: 40, notes: POWER, prog: [0, 0, 1, 3] },
  ],
  [
    "doom",
    "Дум-метал",
    "Doom metal",
    "metal",
    "doom",
    [62, 0, 16, 1, 0.55],
    [
      "X.....x.x.......",
      "....X.......X...",
      "x...x...x...x...",
      NONE,
      "x.......x.......",
      "X.......x.......",
    ],
    { kit: "metal", bass: "pick", chord: "power", root: 38, notes: POWER, prog: [0, 0, 6, 1] },
  ],
  [
    "honky-tonk",
    "Хонкі-тонк",
    "Honky-tonk",
    "country-folk",
    "honky-tonk",
    [116, 0.15, 8, 0.1, 0.15],
    [
      "x.......x.......",
      "....x..o....x.oo",
      "x.x.x.x.x.x.x.x.",
      NONE,
      "x.......x.......",
      "....x.x.....x.x.",
    ],
    {
      kit: "brush",
      bass: "upright",
      chord: "nylon",
      root: 43,
      notes: MAJ,
      prog: [0, 5, 7, 0],
      bassNotes: [0, 0, 0, 0, 0, 0, 0, 0, 7, 7, 7, 7, 7, 7, 7, 7],
    },
  ],
  [
    "hopak",
    "Гопак",
    "Hopak",
    "world",
    "ukrainian-folk",
    [132, 0, 16, 0, 0.2],
    ["X...x...X...x...", NONE, NONE, "x.xxx.x.x.xxx.x.", "x...x...x...x...", "..x...x...x...x."],
    {
      kit: "acoustic",
      bass: "upright",
      chord: "accordion",
      root: 45,
      notes: MIN,
      prog: [0, 0, 7, 0],
      bassNotes: [0, 0, 0, 0, -5, -5, -5, -5, 0, 0, 0, 0, -5, -5, -5, -5],
    },
  ],
];

export const PRESETS: GenrePreset[] = RAW.map(([id, uk, en, family, sub, p, rows, sound]) => ({
  id,
  name: { uk, en },
  family,
  sub,
  groove: {
    bpm: p[0],
    swing: p[1],
    swingUnit: p[2],
    drive: p[3],
    space: p[4],
    rows: {
      kick: pattern(rows[0]),
      snare: pattern(rows[1]),
      hat: pattern(rows[2]),
      perc: pattern(rows[3]),
      bass: pattern(rows[4]),
      chord: pattern(rows[5]),
    } satisfies Record<string, Pattern>,
  },
  sound: { ...sound, bassNotes: sound.bassNotes ?? new Array<number>(16).fill(0) },
}));

const byId = new Map(PRESETS.map((p) => [p.id, p]));
export const presetById = (id: string | null | undefined) => byId.get(id as GenreId);
