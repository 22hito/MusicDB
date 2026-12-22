"use client";
/**
 * Батл рояль: турнір пісень на вибування (4…1024) з жанру або плейлиста — свого чи спільноти.
 *
 * Порядок простий: обрали, що грає, і скільки пісень — побачили сітку турніру — «Почати». Далі пари одна за
 * одною на весь екран (battle-tournament.tsx), та сама сітка показує, хто пройшов, і в кінці — переможець.
 */
import { endpoints, type Genre, type Playlist, type Track } from "@musicdb/contracts/client";
import { useEndpoint, useLibrary, useMe } from "@musicdb/sdk/react";
import { ChevronDown, Crown, Shuffle, Swords } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Family } from "@/atlas/data";
import { useAtlas } from "@/atlas/hooks";
import { familyGenres } from "@/atlas/play";
import { FamilyTile } from "@/components/atlas/family-tile";
import { Button } from "@/components/ui/button";
import { confirm } from "@/components/ui/confirm";
import { Cover } from "@/components/ui/cover";
import { Dialog } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import {
  type BattleWinner,
  loadBattle,
  loadWinners,
  type SavedBattle,
  saveBattle,
} from "@/lib/battle-storage";
import { useGenreName } from "@/lib/genre-name";
import { useT } from "@/lib/i18n";
import { BRACKET_MAX, Bracket } from "./battle-bracket";
import { Tournament } from "./battle-tournament";

export const BATTLE_SIZES = [4, 8, 16, 32, 64, 128, 256, 512, 1024];

type Pool = { key: string; title: string; count: number; load: (size: number) => Promise<Track[]> };

export function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Випадкові пісні жанру — сторінками по 100 з одним зерном, доки не набереться розмір турніру. */
async function genreTracks(genre: Genre, size: number): Promise<Track[]> {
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
async function familyTracks(list: Genre[], size: number): Promise<Track[]> {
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

async function playlistTracks(id: string): Promise<Track[]> {
  const p = await api.playlists.get({ params: { id } });
  const seen = new Set<string>();
  return p.items.map((i) => i.track).filter((x) => !seen.has(x.id) && seen.add(x.id));
}

/** Пісні з усього каталогу: спершу ті, що тут слухають, далі випадкові. */
async function anyTracks(size: number): Promise<Track[]> {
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

export function BattleView() {
  const t = useT();
  const me = useMe().data;
  const library = useLibrary().data;
  const genres = useEndpoint(endpoints.genres.list);
  const community = useEndpoint(endpoints.playlists.browse, { query: { minTracks: 4, limit: 48 } });
  const battleGenres = useMemo(
    () =>
      (genres.data?.items ?? [])
        .filter((g) => g.trackCount >= 4)
        .sort((a, b) => b.trackCount - a.trackCount || a.name.localeCompare(b.name)),
    [genres.data],
  );
  const { families } = useAtlas();
  const genreLabel = useGenreName();
  const anywhere: Pool = useMemo(
    () => ({ key: "all", title: t("battle.anyGenre"), count: 1024, load: anyTracks }),
    [t],
  );
  const arenas = useMemo<{ family: Family; pool: Pool }[]>(
    () =>
      families
        .map((family) => {
          const list = familyGenres(family, battleGenres).slice(0, 4);
          return {
            family,
            pool: {
              key: family.slug,
              title: family.name,
              count: list.reduce((n, g) => n + g.trackCount, 0),
              load: (size: number) => familyTracks(list, size),
            },
          };
        })
        .filter((x) => x.pool.count >= 4),
    [families, battleGenres],
  );
  const own = (library?.playlists ?? []).filter((p) => p.owner.id === me?.id && p.trackCount >= 4);

  const [pool, setPool] = useState<Pool>(anywhere);
  const [size, setSize] = useState(16);
  const [round, setRound] = useState(0);
  const [lineup, setLineup] = useState<Track[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [game, setGame] = useState<{
    tracks: Track[];
    title: string;
    choices: (0 | 1)[];
    pool: Pool | null;
  } | null>(null);
  // Незавершений турнір і «Мої переможці» — з браузера (лише після монтування).
  const [saved, setSaved] = useState<SavedBattle | null>(null);
  const [winners, setWinners] = useState<BattleWinner[]>([]);
  useEffect(() => {
    if (game) return;
    setSaved(loadBattle());
    setWinners(loadWinners());
  }, [game]);

  const sizes = BATTLE_SIZES.filter((s) => s <= pool.count);
  const actual = sizes.includes(size) ? size : (sizes.at(-1) ?? 4);
  // Учасники — одразу, щойно змінили арену, розмір чи попросили інших.
  // biome-ignore lint/correctness/useExhaustiveDependencies: round перезапускає жеребкування
  useEffect(() => {
    let live = true;
    setLineup(null);
    setFailed(false);
    drawLots(pool, actual)
      .then((tracks) => {
        if (!live) return;
        if (tracks.length < actual) setFailed(true);
        else setLineup(tracks);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [pool, actual, round]);

  const [choosing, setChoosing] = useState(false);
  const choosePool = (p: Pool) => {
    setPool(p);
    setChoosing(false);
  };
  const playlistPool = (p: Playlist): Pool => ({
    key: `playlist-${p.id}`,
    title: p.title,
    count: p.trackCount,
    load: async () => playlistTracks(p.id),
  });

  return (
    <div className="pb-10">
      <section className="relative isolate overflow-hidden bg-[#0b0b10] px-4 pt-5 pb-7 text-white sm:px-6">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_70%_at_50%_55%,color-mix(in_oklab,var(--n-accent)_26%,transparent),transparent)]" />
        <div className="flex flex-col items-center text-center">
          <h1 className="serif-title text-[42px] leading-none sm:text-[64px]">{t("nav.battle")}</h1>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setChoosing(true)}
              className="inline-flex h-12 max-w-[70vw] items-center gap-2 rounded-full bg-white/12 px-5 text-[16px] font-semibold transition-colors hover:bg-white/20"
            >
              <span className="truncate first-letter:uppercase">{pool.title}</span>
              <ChevronDown className="size-4 shrink-0" />
            </button>
            <select
              value={actual}
              onChange={(e) => setSize(Number(e.target.value))}
              aria-label={t("battle.howMany")}
              className="h-12 rounded-full bg-white/12 px-4 text-[16px] font-semibold outline-offset-2 hover:bg-white/20 [&>option]:text-black"
            >
              {sizes.map((n) => (
                <option key={n} value={n}>
                  {t("release.songs", { count: n })}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setRound((n) => n + 1)}
              aria-label={t("battle.reroll")}
              title={t("battle.reroll")}
              className="flex size-12 items-center justify-center rounded-full bg-white/12 transition-[background-color,scale] hover:bg-white/20 active:scale-[0.95]"
            >
              <Shuffle className="size-5" />
            </button>
          </div>
        </div>

        <div className="mx-auto mt-7 max-w-[1180px]">
          <Bracket tracks={lineup} size={actual}>
            <button
              type="button"
              disabled={!lineup}
              onClick={() => lineup && setGame({ tracks: lineup, title: pool.title, choices: [], pool })}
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

      {saved ? (
        <section className="mx-4 mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-accent-soft p-4 sm:mx-6">
          <strong className="min-w-[200px] flex-1 text-[16px] font-semibold">
            {t("battle.resumeText", {
              title: saved.title,
              x: saved.choices.length,
              n: saved.initial.length - 1,
            })}
          </strong>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              onClick={async () => {
                const ok = await confirm({
                  title: t("battle.dropSaved"),
                  description: t("battle.exitConfirm"),
                  danger: true,
                });
                if (!ok) return;
                saveBattle(null);
                setSaved(null);
              }}
            >
              {t("battle.dropSaved")}
            </Button>
            <Button
              onClick={() =>
                setGame({ tracks: saved.initial, title: saved.title, choices: saved.choices, pool: null })
              }
            >
              {t("battle.resume")}
            </Button>
          </div>
        </section>
      ) : null}

      {winners.length ? (
        <PlaylistSection title={t("battle.winnersTitle")}>
          <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
            {winners.map((w) => (
              <Link
                key={`${w.id}-${w.at}`}
                href={`/track/${w.id}`}
                className="group flex w-40 shrink-0 flex-col gap-2 rounded-lg p-2 transition-colors hover:bg-surface-2"
              >
                <div className="relative">
                  <Cover src={w.cover} alt="" size={160} seed={w.id} className="lift w-full" />
                  <Crown
                    className="absolute top-2 left-2 size-5 text-[#e9c46a] drop-shadow"
                    fill="currentColor"
                  />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[14.5px] font-semibold">{w.title}</div>
                  <div className="truncate text-[13px] text-muted">{w.artists}</div>
                  <div className="truncate text-[13px] text-subtle">
                    {w.pool}, {w.size}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </PlaylistSection>
      ) : null}

      <Dialog
        open={choosing}
        onOpenChange={setChoosing}
        title={t("battle.whatPlays")}
        className="max-w-[860px]"
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => choosePool(anywhere)}
            className="accent-grad flex aspect-[16/10] items-end rounded-2xl p-3.5 text-left transition-transform active:scale-[0.98]"
          >
            <span className="serif-title text-[18px] leading-tight">{anywhere.title}</span>
          </button>
          {arenas.map(({ family, pool: p }) => (
            <FamilyTile key={family.slug} family={family} onClick={() => choosePool(p)} />
          ))}
        </div>
        <label className="mt-5 block">
          <span className="sr-only">{t("battle.narrow")}</span>
          <select
            value=""
            onChange={(e) => {
              const g = battleGenres.find((x) => x.id === e.target.value);
              if (g)
                choosePool({
                  key: `genre-${g.id}`,
                  title: genreLabel(g.name),
                  count: g.trackCount,
                  load: (n) => genreTracks(g, n),
                });
            }}
            className="h-12 w-full rounded-full border border-line bg-surface-3 px-5 text-[15px] font-medium outline-none focus-visible:border-accent"
          >
            <option value="">{t("battle.narrow")}</option>
            {battleGenres.map((g) => (
              <option key={g.id} value={g.id}>
                {genreLabel(g.name)}
              </option>
            ))}
          </select>
        </label>
        {own.length ? (
          <>
            <h3 className="serif-title mt-7 mb-3 text-[20px]">{t("battle.ownHeading")}</h3>
            <PlaylistGrid playlists={own} onPick={(p) => choosePool(playlistPool(p))} />
          </>
        ) : null}
        {community.data?.items.length ? (
          <>
            <h3 className="serif-title mt-7 mb-3 text-[20px]">{t("battle.publicHeading")}</h3>
            <PlaylistGrid
              playlists={community.data.items}
              onPick={(p) => choosePool(playlistPool(p))}
              showOwner
            />
          </>
        ) : null}
      </Dialog>

      {game ? (
        <Tournament
          key={game.tracks.map((x) => x.id).join()}
          initial={game.tracks}
          title={game.title}
          initialChoices={game.choices}
          onRematch={async () => {
            const n = game.tracks.length;
            const tracks = game.pool ? await drawLots(game.pool, n) : shuffled(game.tracks);
            setGame({ ...game, tracks, choices: [] });
          }}
          onExit={() => {
            setGame(null);
            setRound((n) => n + 1);
          }}
        />
      ) : null}
    </div>
  );
}

function PlaylistSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="px-4 pt-8 sm:px-6">
      <h2 className="serif-title mb-3 text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function PlaylistGrid({
  playlists,
  onPick,
  showOwner,
}: {
  playlists: Playlist[];
  onPick: (p: Playlist) => void;
  showOwner?: boolean;
}) {
  const t = useT();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {playlists.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onPick(p)}
          className="group rounded-lg p-2 text-left transition-colors hover:bg-surface-2"
        >
          <div className="relative">
            <Cover
              src={p.coverUrl}
              mosaic={p.mosaic}
              alt=""
              size={200}
              seed={p.id}
              className="w-full shadow-md"
            />
            <span className="accent-grad absolute right-2 bottom-2 flex size-10 translate-y-2 items-center justify-center rounded-full opacity-0 shadow-lg transition-all group-hover:translate-y-0 group-hover:opacity-100">
              <Swords className="size-5" />
            </span>
          </div>
          <div className="mt-2 truncate text-sm font-semibold">{p.title}</div>
          <div className="truncate text-xs text-muted">
            {showOwner ? `${p.owner.name} · ` : ""}
            {t("release.songs", { count: p.trackCount })}
          </div>
        </button>
      ))}
    </div>
  );
}
