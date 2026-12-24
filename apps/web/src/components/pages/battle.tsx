"use client";
/**
 * Батл рояль: турнір пісень на вибування. Сторінка — це сцена з готовим набором (жанр чи плейлист), кнопка
 * «Свій батл» і батли, які склали інші. Далі пари одна за одною на весь екран (battle-tournament.tsx).
 */
import { type Battle, endpoints, type Playlist } from "@musicdb/contracts/client";
import { useEndpoint, useInfiniteEndpoint, useLibrary, useMe } from "@musicdb/sdk/react";
import { ChevronDown, Crown, Plus, Swords } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { type FamilyLite, useFamilyList } from "@/atlas/family-list";
import { familyGenres } from "@/atlas/play";
import { FamilyTile } from "@/components/atlas/family-tile";
import { Button } from "@/components/ui/button";
import { confirm } from "@/components/ui/confirm";
import { Avatar, Cover } from "@/components/ui/cover";
import { Dialog } from "@/components/ui/dialog";
import Link from "@/components/ui/link";
import { Picker } from "@/components/ui/picker";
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
import { anyTracks, BattleStage, familyTracks, genreTracks, type Pool, playlistPool } from "./battle-stage";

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
  const families = useFamilyList();
  const genreLabel = useGenreName();
  const anywhere: Pool = useMemo(
    () => ({ key: "all", title: t("battle.anyGenre"), count: 1024, load: anyTracks }),
    [t],
  );
  const arenas = useMemo<{ family: FamilyLite; pool: Pool }[]>(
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
  const [resume, setResume] = useState<SavedBattle | null>(null);
  const [closed, setClosed] = useState(0);
  // Незавершений турнір і «Мої переможці» — з браузера (лише після монтування).
  const [saved, setSaved] = useState<SavedBattle | null>(null);
  const [winners, setWinners] = useState<BattleWinner[]>([]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: closed — турнір щойно закрили, перечитуємо
  useEffect(() => {
    setSaved(loadBattle());
    setWinners(loadWinners());
    setResume(null);
  }, [closed]);

  const [choosing, setChoosing] = useState(false);
  const [tab, setTab] = useState<"genre" | "playlist">("genre");
  const choosePool = (p: Pool) => {
    setPool(p);
    setChoosing(false);
  };

  return (
    <div className="pb-10">
      <BattleStage
        pool={pool}
        resume={resume}
        onClosed={() => setClosed((n) => n + 1)}
        heading={
          <h1 className="arena-title text-[54px] sm:text-[104px] low:text-[52px]">{t("nav.battle")}</h1>
        }
        controls={
          <button
            type="button"
            onClick={() => setChoosing(true)}
            className="inline-flex h-12 max-w-[70vw] items-center gap-2 rounded-full bg-white/12 px-5 text-[16px] font-semibold transition-colors hover:bg-white/20"
          >
            <span className="truncate first-letter:uppercase">{pool.title}</span>
            <ChevronDown className="size-4 shrink-0" />
          </button>
        }
        aside={
          <Link
            href="/battle/new"
            className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-5 text-[16px] font-semibold text-black transition-transform active:scale-[0.97]"
          >
            <Plus className="size-5" /> {t("battle.own")}
          </Link>
        }
      />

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
            <Button onClick={() => setResume(saved)}>{t("battle.resume")}</Button>
          </div>
        </section>
      ) : null}

      <SharedBattles />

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
        <div className="mb-5 flex gap-2" role="tablist">
          {(["genre", "playlist"] as const).map((x) => (
            <button
              key={x}
              type="button"
              role="tab"
              aria-selected={tab === x}
              onClick={() => setTab(x)}
              className={cn(
                "h-11 rounded-full px-5 text-[15px] font-semibold transition-colors",
                tab === x ? "bg-accent text-on-accent" : "bg-surface-3 hover:bg-line-strong",
              )}
            >
              {t(x === "genre" ? "battle.tabGenre" : "battle.tabPlaylist")}
            </button>
          ))}
        </div>
        {tab === "genre" ? (
          <>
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
            <Picker
              label={t("battle.narrow")}
              placeholder={t("battle.narrow")}
              value={"" as string}
              onChange={(id) => {
                const g = battleGenres.find((x) => x.id === id);
                if (g)
                  choosePool({
                    key: `genre-${g.id}`,
                    title: genreLabel(g.name),
                    count: g.trackCount,
                    load: (n) => genreTracks(g, n),
                  });
              }}
              options={battleGenres.map((g) => ({ value: g.id, label: genreLabel(g.name) }))}
              className="mt-4 h-12 w-full justify-between bg-surface-3"
            />
          </>
        ) : (
          <>
            {!me ? (
              <p className="flex flex-wrap items-center gap-3 text-[15px] text-muted">
                {t("battle.ownLogin")}
                <Button variant="outline" size="sm" asChild>
                  <Link href="/login?next=/battle">{t("common.signIn")}</Link>
                </Button>
              </p>
            ) : null}
            {own.length ? (
              <>
                <h3 className="serif-title mb-3 text-[20px]">{t("battle.ownHeading")}</h3>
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
          </>
        )}
      </Dialog>
    </div>
  );
}

/** Батли, які склали інші: спершу ті, що грають найчастіше. */
function SharedBattles() {
  const t = useT();
  const me = useMe().data;
  const [mine, setMine] = useState(false);
  const list = useInfiniteEndpoint(endpoints.battle.list, {
    query: { sort: "popular", limit: 24, ...(mine ? { mine: "true" as const } : {}) },
  });
  const items = list.data?.pages.flatMap((p) => p.items as Battle[]) ?? [];
  return (
    <section className="px-4 pt-9 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="serif-title text-[26px] sm:text-[32px]">{t("battle.shared")}</h2>
        {me ? (
          <div className="flex gap-1.5">
            {[false, true].map((x) => (
              <button
                key={String(x)}
                type="button"
                aria-pressed={mine === x}
                onClick={() => setMine(x)}
                className={cn(
                  "h-10 rounded-full px-4 text-[14.5px] font-semibold transition-colors",
                  mine === x ? "bg-accent text-on-accent" : "bg-surface-2 text-fg-2 hover:bg-surface-3",
                )}
              >
                {t(x ? "battle.sharedMine" : "battle.sharedAll")}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {items.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 wide:grid-cols-4">
          {items.map((b) => (
            <BattleCard key={b.id} battle={b} />
          ))}
        </div>
      ) : list.isLoading ? (
        <div className="skeleton h-56 rounded-3xl" />
      ) : (
        <Link
          href="/battle/new"
          className="flex min-h-40 items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-line-strong text-[18px] font-semibold text-fg-2 transition-colors hover:border-accent hover:text-accent"
        >
          <Plus className="size-6" /> {t("battle.beFirst")}
        </Link>
      )}
      {list.hasNextPage ? (
        <Button
          variant="outline"
          className="mt-4"
          loading={list.isFetchingNextPage}
          onClick={() => list.fetchNextPage()}
        >
          {t("wheel.more")}
        </Button>
      ) : null}
    </section>
  );
}

function BattleCard({ battle }: { battle: Battle }) {
  const t = useT();
  return (
    <Link
      href={`/battle/${battle.id}`}
      className="group overflow-hidden rounded-3xl bg-surface-1 transition-[background-color,scale] hover:bg-surface-2 active:scale-[0.99]"
    >
      {/* Плакат: дві пісні по кутах рингу, навскоси. */}
      <span className="arena relative block aspect-[16/10] overflow-hidden text-white">
        {[0, 1].map((i) => (
          <span key={i} className={cn("absolute inset-0", i ? "poster-b" : "poster-a")}>
            <Cover
              src={battle.covers[i % Math.max(1, battle.covers.length)]}
              alt=""
              size={500}
              seed={`${battle.id}-${i}`}
              rounded="none"
              className={cn(
                "absolute top-1/2 w-[66%] -translate-y-1/2 transition-transform duration-300 group-hover:scale-[1.05]",
                i ? "right-0" : "left-0",
              )}
            />
            <span
              className={cn(
                "absolute inset-0 mix-blend-multiply",
                i ? "bg-[var(--blue)] opacity-55" : "bg-[var(--red)] opacity-55",
              )}
            />
          </span>
        ))}
        <span className="vs-mark absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[64px] leading-none drop-shadow-[0_4px_16px_rgb(0_0_0/0.8)]">
          VS
        </span>
      </span>
      <span className="block p-4 sm:p-5">
        <span className="arena-title line-clamp-2 text-[26px]">{battle.title}</span>
        <span className="mt-2 flex items-center gap-2 text-[14.5px] text-muted">
          <Avatar src={battle.author.image} name={battle.author.name} size={22} />
          <span className="truncate">{battle.author.name}</span>
          <span className="ml-auto shrink-0 tabular-nums">
            {t("battle.plays", { count: battle.playCount })}
          </span>
        </span>
        {battle.leader ? (
          <span className="mt-3 flex items-center gap-2 text-[14.5px]">
            <Crown className="size-4 shrink-0 text-accent" fill="currentColor" aria-hidden />
            <span className="truncate font-medium">
              {battle.leader.title} — {battle.leader.artists}
            </span>
          </span>
        ) : (
          <span className="mt-3 block text-[14.5px] text-muted">
            {t("release.songs", { count: battle.trackCount })}
          </span>
        )}
      </span>
    </Link>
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

export function PlaylistGrid({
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
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 ultra:grid-cols-8">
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
