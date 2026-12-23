import { GAME_GENRES } from "@musicdb/groove";
import { describe, expect, it } from "vitest";
import { atlasFor } from "@/atlas/locale";
import { makeQuiz, olderPairs, QUIZ_LENGTH, SONG_FILTERS, songPool, WORLD } from "@/lib/quiz";

/** Та сама послідовність щоразу: тест не має падати раз на місяць. */
const seeded = (seed: number) => {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
};

describe("квізи", () => {
  it("десять питань, чотири різні варіанти, правильний серед них", () => {
    for (let seed = 1; seed < 40; seed++)
      for (const id of ["who", "ua", "cover", "decade", "genre", "atlas"] as const)
        for (const locale of ["uk", "en"] as const) {
          const quiz = makeQuiz(id, atlasFor(locale), seeded(seed));
          expect(quiz.length, id).toBeGreaterThanOrEqual(QUIZ_LENGTH);
          for (const q of quiz) {
            const ids = q.options.map((o) => o.id);
            expect(new Set(ids).size, `${id}: ${ids}`).toBe(4);
            expect(ids).toContain(q.right);
            expect(new Set(q.options.map((o) => o.label)).size).toBe(4);
          }
        }
  });

  it("жанр: серед варіантів лише один, що підходить пісні", () => {
    for (let seed = 1; seed < 40; seed++)
      for (const q of makeQuiz("genre", atlasFor("uk"), seeded(seed))) {
        const fits = q.options.filter((o) =>
          q.song!.genres.includes(String(GAME_GENRES.indexOf(o.id as (typeof GAME_GENRES)[number]))),
        );
        expect(fits.map((o) => o.id)).toEqual([q.right]);
      }
  });

  it("що старше: між піснями щонайменше двадцять років", () => {
    const pairs = olderPairs(60, seeded(3));
    expect(pairs).toHaveLength(60);
    for (const { songs, older } of pairs)
      expect(songs[1 - older]!.decade - songs[older]!.decade).toBeGreaterThanOrEqual(20);
  });

  it("вільна гра: у кожному відборі досить пісень, і кожну можна назвати", () => {
    for (const f of SONG_FILTERS) {
      const { songs, choices } = songPool(f);
      expect(songs.length, f).toBeGreaterThan(50);
      const names = new Set(choices.map((s) => `${s.artist}|${s.title}`.toLowerCase()));
      for (const s of songs)
        expect(names, `${s.artist} — ${s.title}`).toContain(`${s.artist}|${s.title}`.toLowerCase());
    }
    expect(WORLD.length).toBeGreaterThan(900);
  });
});
