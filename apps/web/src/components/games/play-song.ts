"use client";
import { api } from "@/lib/api";
import { playerStore } from "@/player/store";

/** Увімкнути пісню з гри повністю; false — у каталозі її немає. */
export async function playGameSong(id: number): Promise<boolean> {
  const { track } = await api.games.track({ params: { id } });
  if (track) playerStore.getState().playContext([track], 0, { type: "catalog" });
  return !!track;
}
