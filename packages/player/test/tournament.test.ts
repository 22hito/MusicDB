import { describe, expect, it } from "vitest";
import { podium, replayTournament, tournamentRanking } from "../src/tournament";

const play = (n: number) => {
  const songs = Array.from({ length: n }, (_, i) => `s${i}`);
  return {
    songs,
    state: replayTournament(
      songs,
      Array.from({ length: n - 1 }, (_, i) => (i % 2 ? 1 : 0)),
    ),
  };
};

describe("турнір із будь-якою кількістю пісень", () => {
  it("n − 1 вибір завжди дає переможця, і кожна пісня грає", () => {
    for (let n = 4; n <= 130; n++) {
      const { songs, state } = play(n);
      expect(state.champion).toBeTruthy();
      expect(state.steps).toHaveLength(n - 1);
      expect(new Set(tournamentRanking(state))).toEqual(new Set(songs));
      expect(podium(state).third).toHaveLength(2);
    }
  });

  it("сім пісень: три пари відбору, далі півфінал", () => {
    const songs = ["a", "b", "c", "d", "e", "f", "g"];
    const start = replayTournament(songs, []);
    expect(start.stage).toBe(7);
    expect(start.round).toEqual(["a", "b", "c", "d", "e", "f"]);
    const semi = replayTournament(songs, [0, 1, 0]);
    expect(semi.stage).toBe(4);
    expect(semi.round).toEqual(["a", "d", "e", "g"]);
  });

  it("рівна сітка працює як раніше", () => {
    const s = replayTournament(["a", "b", "c", "d"], [1, 0]);
    expect(s.stage).toBe(2);
    expect(s.pair).toEqual(["b", "c"]);
  });
});
