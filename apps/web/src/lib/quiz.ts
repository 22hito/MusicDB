/**
 * Питання для квізів. Усе складається в браузері зі списків пісень (packages/groove) та атласу жанрів, тож кожна гра
 * нова, а сервер віддає лише уривки й обкладинки.
 */
import {
  DAILY_SONGS,
  type DailySong,
  GAME_DECADES,
  GAME_GENRES,
  type GameDecade,
  type GameGenre,
  UA_ROWS,
  UA_SONGS,
  WORLD_ROWS,
} from "@musicdb/groove";
import type { Atlas } from "@/atlas/locale";

export const QUIZZES = ["song", "who", "ua", "cover", "decade", "older", "genre", "atlas"] as const;
export type QuizId = (typeof QUIZZES)[number];
export const isQuiz = (id: string): id is QuizId => (QUIZZES as readonly string[]).includes(id);
export const QUIZ_LENGTH = 10;

export type QuizSong = { id: number; artist: string; title: string; decade: number; genres: string };

export type Question = {
  /** Пісня, чий уривок чи обкладинку показуємо. */
  song?: QuizSong;
  /** Текст питання; без нього питання однакове для всього квізу. */
  ask?: { key: "first" | "family" | "took"; name: string; what?: string };
  options: { label: string; id: string; note?: string }[];
  /** id правильного варіанта. */
  right: string;
  /** Коротке пояснення після відповіді й сторінка, де про це докладніше. */
  fact?: string;
  href?: string;
};

export type Rnd = () => number;

export function shuffle<T>(list: readonly T[], rnd: Rnd = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export const WORLD: readonly QuizSong[] = WORLD_ROWS.map(([id, artist, title, decade, genres]) => ({
  id,
  artist,
  title,
  decade,
  genres,
}));
const UA: readonly QuizSong[] = UA_ROWS.map(([id, artist, title]) => ({
  id,
  artist,
  title,
  decade: 0,
  genres: "",
}));

/** Кожен виконавець — раз на гру: інакше третя пісня Queen сама себе підказує. */
function distinctArtists(list: readonly QuizSong[]): QuizSong[] {
  const seen = new Set<string>();
  return list.filter((s) => !seen.has(s.artist) && seen.add(s.artist));
}

const sharesGenre = (a: string, b: string) => [...a].some((g) => b.includes(g));

function artistQuestions(pool: readonly QuizSong[], n: number, rnd: Rnd): Question[] {
  const artists = distinctArtists(shuffle(pool, rnd));
  return artists.slice(0, n).map((song) => {
    // Хибні варіанти — з того самого десятиліття чи жанру, інакше відповідь видно без слухання.
    const near = artists.filter(
      (x) =>
        x.artist !== song.artist &&
        (song.decade ? x.decade === song.decade : song.genres ? sharesGenre(x.genres, song.genres) : true),
    );
    const rest = artists.filter((x) => x.artist !== song.artist && !near.includes(x));
    const wrong = [...shuffle(near, rnd), ...shuffle(rest, rnd)].slice(0, 3).map((x) => x.artist);
    return {
      song,
      options: shuffle([song.artist, ...wrong], rnd).map((label) => ({ label, id: label })),
      right: song.artist,
    };
  });
}

function decadeQuestions(n: number, rnd: Rnd): Question[] {
  return distinctArtists(
    shuffle(
      WORLD.filter((s) => s.decade),
      rnd,
    ),
  )
    .slice(0, n)
    .map((song) => {
      const at = GAME_DECADES.indexOf(song.decade as GameDecade);
      // Чотири десятиліття поспіль, і правильне не завжди скраю.
      const from = Math.max(0, Math.min(GAME_DECADES.length - 4, at - Math.floor(rnd() * 4)));
      return {
        song,
        options: GAME_DECADES.slice(from, from + 4).map((d) => ({ label: String(d), id: String(d) })),
        right: String(song.decade),
      };
    });
}

/** Сусідні жанри в одному питанні не ставимо: сперечатися, рок це чи метал, — не гра. Поп — усюди, тож його немає. */
const NEAR: Record<GameGenre, readonly GameGenre[]> = {
  pop: GAME_GENRES,
  rock: ["metal", "indie"],
  metal: ["rock", "indie"],
  hiphop: ["soul"],
  electronic: ["disco"],
  soul: ["disco", "hiphop"],
  indie: ["rock", "metal"],
  disco: ["soul", "electronic"],
};

/** Хто міняв жанри або кого радіо записало не туди: у питанні про жанр відповідь була б спірною. */
const DISPUTED = new Set(
  (
    "Depeche Mode|New Order|Gary Numan|Visage|Orchestral Manoeuvres In The Dark|Portishead|Flo Rida|Pitbull|M.I.A.|" +
    "The Black Eyed Peas|Kid Cudi|Rihanna|Bob Marley & The Wailers|Cher|Ace of Base|Beastie Boys|Cypress Hill|" +
    "Body Count|Skindred|Primus|John Frusciante|Guano Apes|Nelly Furtado|Justin Bieber|Jennifer Lopez|Doja Cat|" +
    "Post Malone|Macklemore|Elton John|Rod Stewart|Dr. John|Bay City Rollers|Prince|War|Gossip|Linkin Park|" +
    "Timbaland|David Bowie|Alan Braxe|Sheila"
  ).split("|"),
);

function genreQuestions(n: number, rnd: Rnd): Question[] {
  const only = WORLD.filter((s) => !DISPUTED.has(s.artist))
    .map((song) => ({ song, tags: song.genres.replace("0", "") }))
    .filter((x) => x.tags.length === 1);
  return distinctArtists(shuffle(only, rnd).map((x) => x.song))
    .slice(0, n)
    .map((song) => {
      const right = GAME_GENRES[Number(song.genres.replace("0", ""))]!;
      const far = GAME_GENRES.filter((g) => g !== "pop" && g !== right && !NEAR[right].includes(g));
      const picked: GameGenre[] = [];
      for (const g of shuffle(far, rnd)) if (!picked.some((p) => NEAR[p].includes(g))) picked.push(g);
      for (const g of shuffle(far, rnd)) if (picked.length < 3 && !picked.includes(g)) picked.push(g);
      return {
        song,
        options: shuffle([right, ...picked.slice(0, 3)], rnd).map((id) => ({ label: id, id })),
        right,
      };
    });
}

/** Пара пісень, між якими щонайменше двадцять років. */
export type Pair = { songs: [QuizSong, QuizSong]; older: 0 | 1 };
export function olderPairs(n: number, rnd: Rnd = Math.random): Pair[] {
  const pool = distinctArtists(
    shuffle(
      WORLD.filter((s) => s.decade),
      rnd,
    ),
  );
  const out: Pair[] = [];
  while (out.length < n && pool.length > 1) {
    const a = pool.shift()!;
    const i = pool.findIndex((b) => Math.abs(b.decade - a.decade) >= 20);
    if (i < 0) continue;
    const [b] = pool.splice(i, 1);
    out.push({ songs: [a, b!], older: a.decade < b!.decade ? 0 : 1 });
  }
  return out;
}

const stem = (s: string) => s.toLowerCase().slice(0, 4);

export function atlasQuestions(atlas: Atlas, n: number, rnd: Rnd = Math.random): Question[] {
  const { families, allSubgenres, relations, familyBySlug } = atlas;

  const first = (): Question | null => {
    const picked: typeof allSubgenres = [];
    for (const s of shuffle(allSubgenres, rnd)) {
      // Стиль складається роками: беремо лише ті, між якими чітка відстань.
      if (picked.every((p) => Math.abs(p.year - s.year) >= 12 && p.family.slug !== s.family.slug))
        picked.push(s);
      if (picked.length === 4) break;
    }
    if (picked.length < 4) return null;
    const right = [...picked].sort((a, b) => a.year - b.year)[0]!;
    return {
      ask: { key: "first", name: "" },
      options: picked.map((s) => ({ label: s.name, id: s.slug, note: String(s.year) })),
      right: right.slug,
      fact: right.text,
      href: `/atlas/${right.family.slug}`,
    };
  };

  const family = (): Question | null => {
    const s = shuffle(allSubgenres, rnd)[0]!;
    const name = s.name.toLowerCase();
    // «Дельта-блюз» з блюзом у варіантах — не питання; «джаз-рок» з роком серед хибних — нечесне.
    if (name.includes(stem(s.family.name)) || name.includes(stem(s.family.nameEn))) return null;
    const wrong = shuffle(families, rnd).filter(
      (f) =>
        f.slug !== s.family.slug &&
        !name.includes(stem(f.name)) &&
        !name.includes(stem(f.nameEn)) &&
        !relations.some(
          (l) =>
            (l.from === f.slug && l.to === s.family.slug) || (l.to === f.slug && l.from === s.family.slug),
        ),
    );
    if (wrong.length < 3) return null;
    return {
      ask: { key: "family", name: s.name },
      options: shuffle([s.family, ...wrong.slice(0, 3)], rnd).map((f) => ({ label: f.name, id: f.slug })),
      right: s.family.slug,
      fact: s.text,
      href: `/atlas/${s.family.slug}`,
    };
  };

  const took = (): Question | null => {
    const l = shuffle(
      relations.filter((r) => r.kind !== "mutual"),
      rnd,
    )[0]!;
    const [from, to] = [familyBySlug(l.from), familyBySlug(l.to)];
    if (!from || !to || l.took.toLowerCase().includes(stem(from.name))) return null;
    const linked = new Set(
      relations.filter((r) => r.to === l.to || r.from === l.to).flatMap((r) => [r.from, r.to]),
    );
    const wrong = shuffle(families, rnd).filter((f) => f.slug !== l.to && !linked.has(f.slug));
    if (wrong.length < 3) return null;
    return {
      ask: { key: "took", name: to.name, what: l.took },
      options: shuffle([from, ...wrong.slice(0, 3)], rnd).map((f) => ({ label: f.name, id: f.slug })),
      right: from.slug,
      fact: l.proof,
      href: `/atlas/${to.slug}`,
    };
  };

  const kinds = [family, first, took];
  const out: Question[] = [];
  const seen = new Set<string>();
  for (let i = 0; out.length < n && i < 600; i++) {
    const q = kinds[out.length % kinds.length]!();
    if (!q) continue;
    const key = `${q.ask!.key}-${q.ask!.name || q.right}-${q.ask!.what ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(q);
  }
  return out;
}

/** Із запасом у дві пісні: уривок могли прибрати. */
export function makeQuiz(
  id: Exclude<QuizId, "song" | "older">,
  atlas: Atlas,
  rnd: Rnd = Math.random,
): Question[] {
  const n = QUIZ_LENGTH + 2;
  if (id === "atlas") return atlasQuestions(atlas, QUIZ_LENGTH, rnd);
  if (id === "decade") return decadeQuestions(n, rnd);
  if (id === "genre") return genreQuestions(n, rnd);
  return artistQuestions(id === "ua" ? UA : WORLD, n, rnd);
}

// ─── «Вгадай пісню»: та сама гра, що й «Пісня дня», але без кінця й з вибором, що звучить ─────────────────

export type SongFilter = "all" | "ua" | `${GameDecade}` | GameGenre;
export const SONG_FILTERS: readonly SongFilter[] = [
  "all",
  "ua",
  ...GAME_DECADES.map((d) => `${d}` as const),
  ...GAME_GENRES,
];

const asSong = ({ id, artist, title }: QuizSong): DailySong => ({ id, artist, title, genre: "" });
const everything: readonly DailySong[] = (() => {
  const seen = new Set<string>();
  return [...WORLD.map(asSong), ...DAILY_SONGS.map((s) => ({ ...s, genre: "" }))].filter((s) => {
    const key = `${s.artist}|${s.title}`.toLowerCase();
    return !seen.has(key) && seen.add(key);
  });
})();

/** Що може випасти і що можна назвати у відповідь (друге завжди ширше). */
export function songPool(filter: SongFilter): { songs: readonly DailySong[]; choices: readonly DailySong[] } {
  if (filter === "ua") return { songs: UA.map(asSong), choices: UA_SONGS };
  const genre = String(GAME_GENRES.indexOf(filter as GameGenre));
  const songs =
    filter === "all"
      ? WORLD
      : /^\d+$/.test(filter)
        ? WORLD.filter((s) => String(s.decade) === filter)
        : WORLD.filter((s) => s.genres.includes(genre));
  return { songs: songs.map(asSong), choices: everything };
}
