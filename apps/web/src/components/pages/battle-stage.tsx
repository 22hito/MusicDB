"use client";
/**
 * Сцена батлу: заголовок, розмір, сітка з учасниками й кнопка «Почати»; сам турнір відкривається поверх.
 * Одна для готових наборів (жанр, плейлист) і для батлів користувачів — у тих ще рахується статистика.
 */
import type { Genre, Playlist, Track } from "@musicdb/contracts/client";
import { Crown, Shuffle } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Picker } from "@/components/ui/picker";
import { api } from "@/lib/api";
import type { SavedBattle } from "@/lib/battle-storage";
import { useT } from "@/lib/i18n";
import { BRACKET_MAX, Bracket } from "./battle-bracket";
import { Tournament } from "./battle-tournament";

export const BATTLE_SIZES = [4, 8, 16, 32, 64, 128, 256, 512, 1024];

export type Pool = {
  key: string;
  title: string;
  count: number;
  load: (size: number) => Promise<Track[]>;
  /** Готовий набір (плейлист, обрані пісні): можна зіграти всіма, скільки б їх не було. */
  whole?: boolean;
};

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Випадкові пісні жанру — сторінками по 100 з одним зерном, доки не набереться розмір турніру. */
export async function genreTracks(genre: Genre, size: number): Promise<Track[]> {
  const seed = Math.random().toString(36).slice(2, 10);
  const out: Track[] = [];
  let cursor: string | undefined;
  while (out.length < size) {
    const page = await api.tracks.browse({
      query: { genre: genre.slug, sort: "random", seed, limit: 100, ...(cursor ? { cursor } : {}) },
    });
    out.push(...page.items);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return out.slice(0, size);
}

/** Пісні цілої родини: порівну з її найбільших жанрів, без повторів. */
export async function familyTracks(list: Genre[], size: number): Promise<Track[]> {
  const pages = await Promise.all(list.map((g) => genreTracks(g, Math.min(size, g.trackCount))));
  const seen = new Set<string>();
  const out: Track[] = [];
  for (let i = 0; out.length < size && pages.some((p) => i < p.length); i++)
    for (const p of pages) {
      const x = p[i];
      if (x && !seen.has(x.id) && out.length < size) {
        seen.add(x.id);
        out.push(x);
      }
    }
  return out;
}

export const playlistPool = (p: Playlist): Pool => ({
  key: `playlist-${p.id}`,
  title: p.title,
  count: p.trackCount,
  whole: true,
  load: async () => playlistTracks(p.id),
});

export async function playlistTracks(id: string): Promise<Track[]> {
  const p = await api.playlists.get({ params: { id } });
  const seen = new Set<string>();
  return p.items.map((i) => i.track).filter((x) => !seen.has(x.id) && seen.add(x.id));
}

/** Пісні з усього каталогу: спершу ті, що тут слухають, далі випадкові. */
export async function anyTracks(size: number): Promise<Track[]> {
  const seed = Math.random().toString(36).slice(2, 10);
  const [known, random] = await Promise.all([
    api.tracks.browse({ query: { sort: "popular", limit: 100 } }),
    size > 64 ? randomTracks(seed, size) : Promise.resolve([] as Track[]),
  ]);
  const seen = new Set<string>();
  return [...shuffled(known.items), ...random]
    .filter((x) => !seen.has(x.id) && seen.add(x.id))
    .slice(0, size);
}

async function randomTracks(seed: string, size: number): Promise<Track[]> {
  const out: Track[] = [];
  let cursor: string | undefined;
  while (out.length < size) {
    const page = await api.tracks.browse({
      query: { sort: "random", seed, limit: 100, ...(cursor ? { cursor } : {}) },
    });
    out.push(...page.items);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return out;
}

/**
 * Жеребкування: беремо пісень із запасом і лишаємо по одній від виконавця, доки їх вистачає, —
 * інакше альбом одного артиста займав би пів турніру.
 */
async function drawLots(pool: Pool, size: number): Promise<Track[]> {
  const list = shuffled(await pool.load(size <= 128 ? Math.min(pool.count, size * 3) : size));
  const seen = new Set<string>();
  const first: Track[] = [];
  const rest: Track[] = [];
  for (const x of list) {
    const artist = x.artists[0]?.id ?? x.id;
    // Вступи, діалоги й заставки коротші за хвилину — лише коли більше нічого немає.
    (seen.has(artist) || x.durationMs < 60_000 ? rest : first).push(x);
    seen.add(artist);
  }
  return [...first, ...rest].slice(0, size);
}

/** Незвідний ключ зіграного турніру: за ним сервер не рахує той самий результат двічі. */
const newRunKey = () => `run-${crypto.randomUUID()}`;

type Game = {
  tracks: Track[];
  title: string;
  choices: (0 | 1)[];
  pool: Pool | null;
  battleId?: string | undefined;
  runKey: string;
};

export function BattleStage({
  pool,
  battleId,
  heading,
  controls,
  aside,
  resume,
  onClosed,
}: {
  pool: Pool;
  /** Батл користувача: результат піде в його статистику. */
  battleId?: string;
  heading: ReactNode;
  /** Кнопки перед вибором розміру: «що грає». */
  controls?: ReactNode;
  /** Кнопки після вибору розміру. */
  aside?: ReactNode;
  /** Незавершений турнір, який треба відкрити зараз. */
  resume?: SavedBattle | null;
  onClosed?: () => void;
}) {
  const t = useT();
  const [size, setSize] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const [lineup, setLineup] = useState<Track[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [game, setGame] = useState<Game | null>(null);

  const sizes = BATTLE_SIZES.filter((s) => s <= pool.count);
  if (pool.whole && pool.count > 4 && pool.count <= 1024 && !sizes.includes(pool.count))
    sizes.push(pool.count);
  // Готовий набір грає весь, якщо не завеликий; із жанру беремо 16.
  const wanted = size ?? (pool.whole ? 32 : 16);
  const actual = [...sizes].reverse().find((s) => s <= wanted) ?? 4;
  // Учасники — одразу, щойно змінили набір, розмір чи попросили інших.
  // biome-ignore lint/correctness/useExhaustiveDependencies: round перезапускає жеребкування
  useEffect(() => {
    let live = true;
    setLineup(null);
    setFailed(false);
    drawLots(pool, actual)
      .then((tracks) => {
        if (!live) return;
        // У плейлисті пісня могла повторюватись — тоді їх трохи менше, ніж обіцяв лічильник.
        if (tracks.length < (pool.whole ? 4 : actual)) setFailed(true);
        else setLineup(tracks);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [pool, actual, round]);

  useEffect(() => {
    if (resume)
      setGame({
        tracks: resume.initial,
        title: resume.title,
        choices: resume.choices,
        pool: null,
        battleId: resume.battleId,
        runKey: resume.runKey ?? newRunKey(),
      });
  }, [resume]);

  return (
    <>
      <section className="relative isolate overflow-hidden bg-[#0b0b10] px-4 pt-5 pb-7 text-white sm:px-6 sm:pt-7">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_70%_at_50%_55%,color-mix(in_oklab,var(--n-accent)_26%,transparent),transparent)]" />
        <div className="flex flex-col items-center text-center">
          {heading}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {controls}
            {sizes.length > 1 ? (
              <Picker
                tone="stage"
                align="center"
                label={t("battle.howMany")}
                value={String(actual)}
                onChange={(v) => setSize(Number(v))}
                options={sizes.map((n) => ({ value: String(n), label: t("release.songs", { count: n }) }))}
                className="h-12 bg-white/12 text-[16px] hover:bg-white/20 data-[state=open]:bg-white/20"
              />
            ) : null}
            <button
              type="button"
              onClick={() => setRound((n) => n + 1)}
              aria-label={t("battle.reroll")}
              title={t("battle.reroll")}
              className="flex size-12 items-center justify-center rounded-full bg-white/12 transition-[background-color,scale] hover:bg-white/20 active:scale-[0.95]"
            >
              <Shuffle className="size-5" />
            </button>
            {aside}
          </div>
        </div>

        <div className="mx-auto mt-7 max-w-[1180px]">
          <Bracket tracks={lineup} size={lineup?.length ?? actual}>
            <button
              type="button"
              disabled={!lineup}
              onClick={() =>
                lineup &&
                setGame({
                  tracks: lineup,
                  title: pool.title,
                  choices: [],
                  pool,
                  battleId,
                  runKey: newRunKey(),
                })
              }
              className="flex size-[92px] flex-col items-center justify-center rounded-full bg-accent text-[18px] font-bold text-on-accent shadow-[0_0_0_7px_#0b0b10,0_16px_40px_rgb(0_0_0/0.6)] transition-transform outline-offset-8 active:scale-[0.95] disabled:opacity-60 sm:size-[148px] sm:text-[24px]"
            >
              <Crown className="mb-1 size-6 sm:size-9" fill="currentColor" />
              {t("battle.genreStart")}
            </button>
          </Bracket>
        </div>
        {failed ? (
          <p className="mt-4 text-center text-[15px]">{t("battle.notEnough")}</p>
        ) : actual > BRACKET_MAX ? (
          <p className="mt-4 text-center text-[15px] text-white/75">
            {t("battle.andMore", { count: actual - BRACKET_MAX })}
          </p>
        ) : null}
      </section>

      {game ? (
        <Tournament
          key={game.runKey}
          initial={game.tracks}
          title={game.title}
          initialChoices={game.choices}
          battleId={game.battleId}
          runKey={game.runKey}
          onRematch={async () => {
            const n = game.tracks.length;
            const tracks = game.pool ? await drawLots(game.pool, n) : shuffled(game.tracks);
            setGame({ ...game, tracks, choices: [], runKey: newRunKey() });
          }}
          onExit={() => {
            setGame(null);
            setRound((n) => n + 1);
            onClosed?.();
          }}
        />
      ) : null}
    </>
  );
}
