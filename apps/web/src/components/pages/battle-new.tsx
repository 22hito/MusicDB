"use client";
/**
 * Складання свого батлу: шукаємо пісні або додаємо цілий плейлист, даємо назву й публікуємо — тоді його
 * зможе зіграти будь-хто, а результати підуть у спільну статистику. Можна й просто зіграти самому, без
 * публікації та входу. ?playlist=… — одразу з піснями цього плейлиста.
 */
import { BATTLE_MAX, BATTLE_MIN, endpoints, type Playlist, type Track } from "@musicdb/contracts/client";
import { invalidate, useEndpoint, useInfiniteEndpoint, useLibrary, useMe } from "@musicdb/sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ListMusic, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import { Dialog } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { useAuthGate } from "@/lib/use-auth-gate";
import { PlaylistGrid } from "./battle";
import { BattleStage, type Pool, playlistTracks } from "./battle-stage";

export function BattleNewView() {
  return (
    <Suspense>
      <BattleNew />
    </Suspense>
  );
}

function BattleNew() {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const gate = useAuthGate();
  const me = useMe().data;
  const library = useLibrary().data;
  const params = useSearchParams();
  const [title, setTitle] = useState("");
  const [chosen, setChosen] = useState<Track[]>([]);
  const [q, setQ] = useState("");
  const query = useDeferredValue(q.trim());
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [solo, setSolo] = useState<Pool | null>(null);

  const found = useInfiniteEndpoint(endpoints.tracks.browse, {
    query: { limit: 30, sort: "popular", ...(query ? { q: query } : {}) },
  });
  const results = found.data?.pages.flatMap((p) => p.items as Track[]) ?? [];
  const community = useEndpoint(
    endpoints.playlists.browse,
    { query: { minTracks: 4, limit: 48 } },
    { enabled: picking },
  );
  const own = (library?.playlists ?? []).filter((p) => p.trackCount >= 1);
  const ids = useMemo(() => new Set(chosen.map((x) => x.id)), [chosen]);

  const add = (list: Track[]) => {
    const fresh = list.filter((x, i) => !ids.has(x.id) && list.findIndex((y) => y.id === x.id) === i);
    const room = BATTLE_MAX - chosen.length;
    if (fresh.length > room) toast(t("battle.full", { max: BATTLE_MAX }));
    setChosen([...chosen, ...fresh.slice(0, room)]);
  };
  const toggle = (x: Track) => (ids.has(x.id) ? setChosen(chosen.filter((y) => y.id !== x.id)) : add([x]));
  const addPlaylist = async (p: Playlist) => {
    setPicking(false);
    try {
      add(await playlistTracks(p.id));
      if (!title) setTitle(p.title.slice(0, 80));
    } catch {
      toast.error(t("battle.notEnough"));
    }
  };

  // Прийшли зі сторінки плейлиста — його пісні вже тут.
  const from = params.get("playlist");
  const loaded = useRef(false);
  useEffect(() => {
    if (!from || loaded.current) return;
    loaded.current = true;
    api.playlists
      .get({ params: { id: from } })
      .then((p) => {
        const seen = new Set<string>();
        setChosen(
          p.items
            .map((i) => i.track)
            .filter((x) => !seen.has(x.id) && seen.add(x.id))
            .slice(0, BATTLE_MAX),
        );
        setTitle(p.title.slice(0, 80));
      })
      .catch(() => toast.error(t("battle.notEnough")));
  }, [from, t]);

  const enough = chosen.length >= BATTLE_MIN;
  const publish = gate(async () => {
    if (!enough || !title.trim() || busy) return;
    setBusy(true);
    try {
      const battle = await api.battle.create({
        body: { title: title.trim(), trackIds: chosen.map((x) => x.id) },
      });
      await invalidate(qc, endpoints.battle.list);
      toast.success(t("battle.published"));
      router.push(`/battle/${battle.id}`);
    } catch {
      toast.error(t("common.error"));
      setBusy(false);
    }
  });

  if (solo)
    return (
      <div className="pb-10">
        <BattleStage
          pool={solo}
          heading={<h1 className="serif-title text-[34px] leading-none sm:text-[52px]">{solo.title}</h1>}
          controls={
            <button
              type="button"
              onClick={() => setSolo(null)}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-white/12 px-5 text-[16px] font-semibold hover:bg-white/20"
            >
              <ArrowLeft className="size-5" /> {t("common.back")}
            </button>
          }
        />
      </div>
    );

  return (
    <div className="px-4 pt-5 pb-28 sm:px-6 sm:pt-7">
      <h1 className="serif-title text-[40px] leading-[1.02] sm:text-[56px]">{t("battle.newTitle")}</h1>

      <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* Звідки беремо */}
        <section className="min-w-0 max-lg:order-2">
          <div className="flex gap-2">
            <label className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("battle.addSongs")}
                aria-label={t("battle.addSongs")}
                className="h-12 w-full rounded-full bg-surface-2 pr-4 pl-12 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </label>
            <Button variant="outline" className="h-12 shrink-0" onClick={() => setPicking(true)}>
              <ListMusic className="size-5" />{" "}
              <span className="max-sm:hidden">{t("battle.fromPlaylist")}</span>
              <span className="sm:hidden">{t("battle.tabPlaylist")}</span>
            </Button>
          </div>
          <ul className="mt-3 lg:max-h-[62vh] lg:overflow-y-auto">
            {results.map((x) => {
              const on = ids.has(x.id);
              return (
                <li key={x.id}>
                  <button
                    type="button"
                    onClick={() => toggle(x)}
                    aria-pressed={on}
                    className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-surface-2"
                  >
                    <Cover
                      src={x.release?.coverUrl}
                      alt=""
                      size={120}
                      seed={x.id}
                      className="w-13 shrink-0"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15.5px] font-semibold">{x.title}</span>
                      <span className="block truncate text-[14px] text-muted">
                        {x.artists.map((a) => a.name).join(", ")}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-full",
                        on ? "bg-accent text-on-accent" : "bg-surface-3",
                      )}
                    >
                      {on ? <Check className="size-5" strokeWidth={3} /> : <Plus className="size-5" />}
                    </span>
                  </button>
                </li>
              );
            })}
            {found.isLoading
              ? Array.from({ length: 6 }, (_, i) => <li key={i} className="skeleton my-2 h-14 rounded-xl" />)
              : null}
            {!found.isLoading && !results.length ? (
              <li className="py-10 text-center text-[16px] text-muted">{t("catalog.nothing")}</li>
            ) : null}
          </ul>
        </section>

        {/* Що вже обрано */}
        <section className="min-w-0">
          <label className="block">
            <span className="mb-2 block text-[15px] font-semibold">{t("battle.newName")}</span>
            <input
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("battle.namePlaceholder")}
              className="h-14 w-full rounded-2xl bg-surface-2 px-5 text-[18px] font-semibold outline-none placeholder:font-normal focus-visible:ring-2 focus-visible:ring-accent"
            />
          </label>
          <div className="mt-5 flex min-h-9 items-center justify-between gap-3">
            <p className="text-[15px] font-semibold" aria-live="polite">
              {t("battle.chosen", { count: chosen.length, max: BATTLE_MAX })}
              {enough ? null : (
                <span className="ml-2 font-normal text-muted">
                  {t("battle.needMore", { count: BATTLE_MIN })}
                </span>
              )}
            </p>
            {chosen.length ? (
              <Button variant="ghost" size="sm" onClick={() => setChosen([])}>
                {t("battle.clearAll")}
              </Button>
            ) : null}
          </div>
          <ul className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-6 xl:grid-cols-8">
            {chosen.map((x) => (
              <li key={x.id} className="animate-fade-in">
                <button
                  type="button"
                  onClick={() => toggle(x)}
                  title={`${x.title} — ${x.artists[0]?.name ?? ""}`}
                  aria-label={`${t("common.delete")}: ${x.title}`}
                  className="group relative block w-full"
                >
                  <Cover src={x.release?.coverUrl} alt="" size={200} seed={x.id} className="w-full" />
                  <span className="absolute inset-0 flex items-center justify-center rounded-md bg-black/60 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <X className="size-6 text-white" />
                  </span>
                </button>
              </li>
            ))}
            {Array.from({ length: Math.max(0, 8 - chosen.length) }, (_, i) => (
              <li
                key={`empty-${i}`}
                className="aspect-square rounded-md border-2 border-dashed border-line-strong"
              />
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button size="lg" onClick={publish} disabled={!enough || !title.trim()} loading={busy}>
              {t("battle.publish")}
            </Button>
            <Button
              size="lg"
              variant="outline"
              disabled={!enough}
              onClick={() =>
                setSolo({
                  key: `solo-${chosen.length}`,
                  title: title.trim() || t("battle.newTitle"),
                  count: chosen.length,
                  whole: true,
                  load: async () => chosen,
                })
              }
            >
              {t("battle.playOnly")}
            </Button>
          </div>
        </section>
      </div>

      <Dialog
        open={picking}
        onOpenChange={setPicking}
        title={t("battle.fromPlaylist")}
        className="max-w-[860px]"
      >
        {!me ? (
          <p className="flex flex-wrap items-center gap-3 text-[15px] text-muted">
            {t("battle.ownLogin")}
            <Button variant="outline" size="sm" asChild>
              <Link href="/login?next=/battle/new">{t("common.signIn")}</Link>
            </Button>
          </p>
        ) : null}
        {own.length ? <PlaylistGrid playlists={own} onPick={addPlaylist} /> : null}
        {me && !own.length && !community.isLoading && !community.data?.items.length ? (
          <p className="text-[16px] text-muted">{t("battle.noPlaylists")}</p>
        ) : null}
        {community.data?.items.length ? (
          <>
            <h3 className="serif-title mt-7 mb-3 text-[20px]">{t("battle.publicHeading")}</h3>
            <PlaylistGrid playlists={community.data.items} onPick={addPlaylist} showOwner />
          </>
        ) : null}
      </Dialog>
    </div>
  );
}
