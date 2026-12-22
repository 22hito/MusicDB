"use client";
/**
 * Батл рояль: турнір пісень на вибування (4…1024) з жанру або плейлиста — свого чи спільноти.
 *
 * Сторінка — це вже перша пара: дві обкладинки лоб у лоб. Натиснули кращу — турнір почався, без вікон і
 * налаштувань. Під парою видно всіх учасників; арену (жанр) і розмір можна змінити тут же.
 */
import { endpoints, type Genre, type Playlist, type Track } from "@musicdb/contracts/client";
import { useEndpoint, useLibrary, useMe } from "@musicdb/sdk/react";
import { placeholderGradient } from "@musicdb/tokens";
import { Crown, Pause, Play, Shuffle, Swords } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAtlas } from "@/atlas/hooks";
import { familyGenres } from "@/atlas/play";
import { Button } from "@/components/ui/button";
import { confirm } from "@/components/ui/confirm";
import { Cover } from "@/components/ui/cover";
import { api } from "@/lib/api";
import {
  type BattleWinner,
  loadBattle,
  loadWinners,
  type SavedBattle,
  saveBattle,
} from "@/lib/battle-storage";
import { cn } from "@/lib/cn";
import { useGenreName } from "@/lib/genre-name";
import { useT } from "@/lib/i18n";
import { sized } from "@/lib/image";
import { playerStore, usePlayer } from "@/player/store";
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
    (seen.has(artist) ? rest : first).push(x);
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
  const arenas = useMemo<Pool[]>(
    () =>
      families
        .map((family) => {
          const list = familyGenres(family, battleGenres).slice(0, 4);
          return {
            key: family.slug,
            title: family.name,
            count: list.reduce((n, g) => n + g.trackCount, 0),
            load: (size: number) => familyTracks(list, size),
          };
        })
        .filter((x) => x.count >= 4),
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

  const choosePool = (p: Pool) => {
    setPool(p);
    document.getElementById("duel")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const playlistPool = (p: Playlist): Pool => ({
    key: `playlist-${p.id}`,
    title: p.title,
    count: p.trackCount,
    load: async () => playlistTracks(p.id),
  });
  const begin = (choices: (0 | 1)[]) =>
    lineup && setGame({ tracks: lineup, title: pool.title, choices, pool });

  const isArena = pool.key === "all" || arenas.some((a) => a.key === pool.key);
  const exactGenre = battleGenres.find((g) => `genre-${g.id}` === pool.key);

  return (
    <div className="pb-10">
      <h1 className="sr-only">{t("nav.battle")}</h1>
      <Duel
        pair={lineup ? [lineup[0]!, lineup[1]!] : null}
        failed={failed}
        title={pool.title}
        size={actual}
        onPick={(side) => begin([side])}
        onReroll={() => setRound((n) => n + 1)}
      />

      {saved ? (
        <section className="mx-4 mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-accent-soft p-4 sm:mx-6">
          <div className="min-w-[200px] flex-1">
            <strong className="block text-[16px] font-semibold">{t("battle.resumeTitle")}</strong>
            <span className="text-[14.5px] text-fg-2">
              {t("battle.resumeText", {
                title: saved.title,
                x: saved.choices.length,
                n: saved.initial.length - 1,
              })}
            </span>
          </div>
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

      <section className="grid gap-x-10 gap-y-7 px-4 pt-7 sm:px-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="min-w-0 space-y-6">
          <div>
            <h2 className="serif-title mb-3 text-[22px]">{t("battle.arena")}</h2>
            <div className="flex flex-wrap gap-1.5">
              {[anywhere, ...arenas].map((a) => (
                <ArenaButton key={a.key} on={pool.key === a.key} onClick={() => choosePool(a)}>
                  {a.title}
                </ArenaButton>
              ))}
              <select
                value={exactGenre?.id ?? ""}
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
                aria-label={t("battle.narrow")}
                className={cn(
                  "h-10 max-w-52 rounded-full border bg-transparent px-3.5 text-[14.5px] font-medium outline-none focus-visible:border-accent",
                  exactGenre ? "border-accent text-accent" : "border-line text-fg-2",
                )}
              >
                <option value="">{t("battle.narrow")}</option>
                {battleGenres.map((g) => (
                  <option key={g.id} value={g.id}>
                    {genreLabel(g.name)} ({g.trackCount})
                  </option>
                ))}
              </select>
              {!isArena && !exactGenre ? (
                <ArenaButton on onClick={() => choosePool(anywhere)}>
                  {pool.title}
                </ArenaButton>
              ) : null}
            </div>
          </div>
          <div>
            <h2 className="serif-title mb-3 text-[22px]">{t("battle.howMany")}</h2>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("battle.howMany")}>
              {sizes.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={actual === s}
                  onClick={() => setSize(s)}
                  className={cn(
                    "cond h-11 min-w-12 rounded-lg px-3 text-[20px] transition-colors",
                    actual === s ? "bg-accent text-on-accent" : "bg-surface-2 text-fg-2 hover:bg-surface-3",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-[14.5px] text-muted">
              {t("battle.choicesAhead", { count: actual - 1 })}
            </p>
          </div>
        </div>
        <Lineup tracks={lineup} size={actual} />
      </section>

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

      <PlaylistSection title={t("battle.ownHeading")}>
        {!me ? (
          <div className="flex flex-wrap items-center gap-4">
            <p className="text-[15px] text-muted">{t("battle.ownLogin")}</p>
            <Button variant="outline" size="sm" asChild>
              <Link href="/login?next=/battle">{t("common.signIn")}</Link>
            </Button>
          </div>
        ) : own.length === 0 ? (
          <p className="text-[15px] text-muted">{t("battle.ownEmpty")}</p>
        ) : (
          <PlaylistGrid playlists={own} onPick={(p) => choosePool(playlistPool(p))} />
        )}
      </PlaylistSection>

      {community.data?.items.length ? (
        <PlaylistSection title={t("battle.publicHeading")}>
          <PlaylistGrid
            playlists={community.data.items}
            onPick={(p) => choosePool(playlistPool(p))}
            showOwner
          />
        </PlaylistSection>
      ) : null}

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

/** Перша пара турніру: дві половини сцени, розрізані навскоси. Уся половина — кнопка «ця краща». */
function Duel({
  pair,
  failed,
  title,
  size,
  onPick,
  onReroll,
}: {
  pair: [Track, Track] | null;
  failed: boolean;
  title: string;
  size: number;
  onPick: (side: 0 | 1) => void;
  onReroll: () => void;
}) {
  const t = useT();
  return (
    <section id="duel" className="duel relative isolate overflow-hidden bg-[#08080b] text-white">
      {pair ? (
        pair.map((track, i) => (
          <DuelSide
            key={`${i}-${track.id}`}
            track={track}
            side={i as 0 | 1}
            onPick={() => onPick(i as 0 | 1)}
          />
        ))
      ) : (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-[16px] text-white/75">
          {failed ? t("battle.notEnough") : t("battle.drawing")}
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 p-4 sm:px-6 sm:pt-5">
        <p className="serif-title text-[24px] leading-tight [text-shadow:0_1px_12px_rgb(0_0_0/0.7)] sm:text-[30px]">
          {t("nav.battle")}
          <span className="block font-sans text-[14.5px] font-medium text-white/85">
            {t("battle.arenaLine", { title, size })}
          </span>
        </p>
        <button
          type="button"
          onClick={onReroll}
          className="pointer-events-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-black/60 whitespace-nowrap px-4 text-[14.5px] font-semibold backdrop-blur transition-transform active:scale-[0.97]"
        >
          <Shuffle className="size-4" /> {t("battle.reroll")}
        </button>
      </div>
      {pair ? (
        <span
          className="serif-title pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 text-[44px] italic [text-shadow:0_2px_18px_rgb(0_0_0/0.9)] sm:text-[84px]"
          aria-hidden
        >
          {t("explore.or")}
        </span>
      ) : null}
    </section>
  );
}

function DuelSide({ track, side, onPick }: { track: Track; side: 0 | 1; onPick: () => void }) {
  const t = useT();
  const context = { type: "battle" as const, id: `duel-${track.id}`, name: t("nav.battle") };
  const playing = usePlayer(
    (s) => s.current?.track.id === track.id && (s.status === "playing" || s.status === "loading"),
  );
  const cover = sized(track.release?.coverUrl, 1000);
  const [a, b] = placeholderGradient(track.id);
  const artists = track.artists.map((x) => x.name).join(", ");
  return (
    <div className={cn("duel-side group", side ? "is-right" : "is-left")}>
      <div
        className="duel-photo absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: cover ? `url("${cover}")` : `linear-gradient(135deg, ${a}, ${b})` }}
      />
      <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(0_0_0/0.9),rgb(0_0_0/0.35)_45%,rgb(0_0_0/0.25)_70%,rgb(0_0_0/0.55))]" />
      <button
        type="button"
        onClick={onPick}
        className="absolute inset-0 z-10 outline-offset-[-6px]"
        aria-label={`${t("battle.choose")}: ${track.title} — ${artists}`}
      />
      <div className="duel-text pointer-events-none absolute z-10">
        <h2 className="serif-title line-clamp-2 pb-1 text-[25px] leading-[1.1] sm:text-[38px]">
          {track.title}
        </h2>
        <p className="mt-1 line-clamp-1 text-[15px] text-white/85 sm:text-[17px]">{artists}</p>
        <div className="duel-actions mt-3 flex items-center gap-2 sm:mt-4">
          <span className="inline-flex h-11 items-center rounded-full bg-white px-5 text-[15px] font-semibold text-black transition-transform group-hover:scale-[1.03] group-active:scale-[0.97]">
            {t("battle.thisOne")}
          </span>
          <button
            type="button"
            onClick={() =>
              playing
                ? playerStore.getState().togglePlay()
                : playerStore.getState().playContext([track], 0, context)
            }
            aria-label={`${playing ? t("common.pause") : t("battle.listen")}: ${track.title}`}
            className="pointer-events-auto flex size-11 items-center justify-center rounded-full border-2 border-white/80 bg-black/40 active:scale-[0.95]"
          >
            {playing ? (
              <Pause className="size-4" fill="currentColor" strokeWidth={0} />
            ) : (
              <Play className="size-4 translate-x-[1px]" fill="currentColor" strokeWidth={0} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function ArenaButton({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "h-10 rounded-full border px-3.5 text-[14.5px] font-medium transition-colors",
        on
          ? "border-accent bg-accent text-on-accent"
          : "border-line text-fg-2 hover:border-line-strong hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}

/** Учасники парами, у порядку турніру. Більше 64 не малюємо — лише рахуємо. */
function Lineup({ tracks, size }: { tracks: Track[] | null; size: number }) {
  const t = useT();
  const shown = Math.min(size, 64);
  const pairs = Array.from({ length: shown / 2 }, (_, i) => i);
  const width =
    shown <= 8
      ? "w-[132px] sm:w-[176px]"
      : shown <= 16
        ? "w-[104px] sm:w-[124px]"
        : shown <= 32
          ? "w-[76px]"
          : "w-[60px]";
  return (
    <div className="min-w-0">
      <h2 className="serif-title mb-3 text-[22px]">{t("battle.lineup")}</h2>
      <ul className="flex flex-wrap gap-2.5">
        {pairs.map((i) => (
          <li key={i} className={cn("flex", width)}>
            {[i * 2, i * 2 + 1].map((k) => {
              const x = tracks?.[k];
              return x ? (
                <span key={k} className="min-w-0 flex-1" title={`${x.title} — ${x.artists[0]?.name ?? ""}`}>
                  <Cover
                    src={x.release?.coverUrl}
                    alt=""
                    size={100}
                    seed={x.id}
                    rounded="none"
                    className="w-full"
                  />
                </span>
              ) : (
                <span key={k} className="aspect-square flex-1 bg-surface-2" />
              );
            })}
          </li>
        ))}
      </ul>
      {size > shown ? (
        <p className="mt-2.5 text-[14.5px] text-muted">{t("battle.andMore", { count: size - shown })}</p>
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
