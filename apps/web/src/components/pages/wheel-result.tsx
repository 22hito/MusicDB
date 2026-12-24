"use client";
/** Що випало: афіша жанру на всю сцену з першими піснями й решта плейлиста під нею. */
import { endpoints, type Genre, type Track } from "@musicdb/contracts/client";
import { useInfiniteEndpoint, useMe } from "@musicdb/sdk/react";
import { ListMusic, Play, RotateCcw } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { type CSSProperties, type RefObject, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useFamilyList } from "@/atlas/family-list";
import { familyOf } from "@/atlas/family-of";
import { Button, IconButton } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { api } from "@/lib/api";
import { useGenreName } from "@/lib/genre-name";
import { useT } from "@/lib/i18n";
import { useAuthGate } from "@/lib/use-auth-gate";
import { useCalm } from "@/lib/use-calm";
import { playerStore } from "@/player/store";
import { sectorIn, stageIn } from "./wheel-shape";

const SavePlaylistDialog = dynamic(
  () => import("@/components/music/save-playlist").then((m) => m.SavePlaylistDialog),
  { ssr: false },
);

export type WheelWin = {
  genre: Genre;
  name: string;
  paper: string;
  photo: string;
  flip: boolean;
  seed: string;
};

/** Скільки пісень лежить на самій афіші; решта — списком нижче. */
const ON_POSTER = 5;

export const playlistQuery = (genre: string, seed: string) => ({
  query: { genre, sort: "random" as const, seed, limit: 24 },
});

/** Випадкові пісні жанру з одним зерном — до 200 для відтворення. */
async function loadGenreTracks(slug: string, seed: string, max = 200): Promise<Track[]> {
  const out: Track[] = [];
  let cursor: string | undefined;
  while (out.length < max) {
    const page = await api.tracks.browse({
      query: { genre: slug, sort: "random", seed, limit: 100, ...(cursor ? { cursor } : {}) },
    });
    out.push(...page.items);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return out.slice(0, max);
}

function useWheelPlaylist({ genre, name, seed }: WheelWin) {
  const t = useT();
  const list = useInfiniteEndpoint(endpoints.tracks.browse, playlistQuery(genre.slug, seed));
  const tracks = useMemo(() => list.data?.pages.flatMap((p) => p.items as Track[]) ?? [], [list.data]);
  const context = { type: "wheel" as const, id: genre.id, name: `${t("nav.wheel")}, ${name}` };
  return { list, tracks, context };
}

export function WheelPoster({
  win,
  stage,
  disc,
  onAgain,
}: {
  win: WheelWin;
  /** Сцена й центр колеса: звідси береться сектор, з якого виростає афіша. */
  stage: RefObject<HTMLElement | null>;
  disc: RefObject<HTMLElement | null>;
  onAgain: () => void;
}) {
  const { genre, seed, name, paper, photo, flip } = win;
  const t = useT();
  const calm = useCalm();
  const genreLabel = useGenreName();
  const families = useFamilyList();
  const me = useMe().data;
  const gate = useAuthGate();
  const { list, tracks, context } = useWheelPlaylist(win);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const closing = useRef(false);

  const family = familyOf(genre, families);
  // Жанр, що є в атласі як піджанр, відкриваємо одразу на ньому.
  const home = families.find((f) => f.subs.includes(genre.slug));

  /** Від сектора під дзьобом до всієї сцени (або назад). */
  const unfold = (back: boolean) => {
    const box = stage.current?.getBoundingClientRect();
    const hub = disc.current?.getBoundingClientRect();
    if (!ref.current || !box || !hub) return null;
    const radius = Number.parseFloat(getComputedStyle(disc.current!).getPropertyValue("height"));
    const frames = [
      { clipPath: sectorIn(hub.left - box.left, hub.top - box.top, radius) },
      { clipPath: stageIn(box.width, box.height) },
    ];
    return ref.current.animate(back ? frames.reverse() : frames, {
      duration: calm ? 1 : back ? 340 : 620,
      easing: "cubic-bezier(0.7, 0, 0.15, 1)",
      fill: back ? "forwards" : "backwards",
    });
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: афіша розгортається один раз, коли з'явилась
  useLayoutEffect(() => {
    const a = unfold(false);
    return () => a?.cancel();
  }, []);

  const again = () => {
    if (closing.current) return;
    closing.current = true;
    document.getElementById("main-scroll")?.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
    const a = unfold(true);
    if (a) a.onfinish = onAgain;
    else onAgain();
  };

  const playAll = async () => {
    setBusy(true);
    try {
      const all = await loadGenreTracks(genre.slug, seed);
      if (all.length) playerStore.getState().playContext(all, 0, context);
      else toast(t("track.unavailable"));
    } finally {
      setBusy(false);
    }
  };

  // Коротка назва — одним рядком, довга — по слову на рядок: кегль рахується з найдовшого.
  const lines = name.length <= 12 ? [name] : name.split(/\s+(?!й |і |& )|(?<=-)/);
  const chars = Math.max(...lines.map((l) => l.length));

  return (
    <div
      ref={ref}
      className="wheel-poster"
      style={
        {
          backgroundColor: paper,
          "--paper": paper,
          "--chars": chars,
          "--lines": lines.length,
        } as CSSProperties
      }
    >
      <Image
        src={photo}
        alt=""
        width={1080}
        height={1080}
        sizes="(min-width: 1024px) 60vw, 100vw"
        className="wheel-poster-photo"
        data-flip={flip || undefined}
      />
      <div className="wheel-poster-body">
        <h2 className="wheel-poster-name">
          {lines.map((l) => (
            <span key={l} className="block whitespace-nowrap">
              {l}
            </span>
          ))}
        </h2>
        <p className="text-[17px] font-semibold sm:text-[20px]">
          {t("release.songs", { count: genre.trackCount })}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2 sm:mt-7 sm:gap-2.5">
          <button type="button" onClick={playAll} disabled={busy} className="wheel-ink wheel-ink-solid">
            <Play className="size-5" fill="currentColor" strokeWidth={0} /> {t("wheel.play")}
          </button>
          <button type="button" onClick={again} className="wheel-ink">
            <RotateCcw className="size-4.5" /> {t("wheel.again")}
          </button>
          {me ? (
            <IconButton
              label={t("wheel.save")}
              onClick={gate(() => setSaving(true))}
              className="size-12 border-2 border-[#0b0b10] text-[#0b0b10] hover:bg-black/10 hover:text-[#0b0b10]"
            >
              <ListMusic className="size-5" />
            </IconButton>
          ) : null}
          {family ? (
            <Link
              href={home ? `/atlas/${home.slug}#${genre.slug}` : `/atlas/${family.slug}`}
              className="px-2 py-2 text-[16px] font-semibold underline decoration-2 underline-offset-4 hover:no-underline"
            >
              {t("wheel.aboutGenre")}
            </Link>
          ) : null}
        </div>
        <ul className="wheel-covers">
          {tracks.slice(0, ON_POSTER).map((track, i) => (
            <li key={track.id}>
              <button
                type="button"
                onClick={() => playerStore.getState().playContext(tracks, i, context)}
                className="group block w-full text-left"
              >
                <span className="relative block transition-transform duration-200 group-hover:-translate-y-1.5">
                  <Cover src={track.release?.coverUrl} alt="" size={190} seed={track.id} rounded="sm" />
                  <span className="absolute right-2 bottom-2 flex size-10 items-center justify-center rounded-full bg-[#0b0b10] text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Play className="size-4.5" fill="currentColor" strokeWidth={0} />
                  </span>
                </span>
                <span className="mt-2 block truncate text-[15px] font-bold">{track.title}</span>
                <span className="block truncate text-[14px] font-medium opacity-75">
                  {track.artists.map((a) => a.name).join(", ")}
                </span>
              </button>
            </li>
          ))}
          {list.isLoading
            ? Array.from({ length: ON_POSTER }, (_, i) => (
                <li key={i} className="aspect-square rounded-sm bg-black/15" />
              ))
            : null}
        </ul>
      </div>
      {saving ? (
        <SavePlaylistDialog
          open
          onOpenChange={setSaving}
          defaultTitle={t("wheel.savedTitle", { genre: genreLabel(genre.name) })}
          loadTracks={() => loadGenreTracks(genre.slug, seed)}
        />
      ) : null}
    </div>
  );
}

/** Решта плейлиста — під афішею. */
export function WheelPlaylist({ win }: { win: WheelWin }) {
  const t = useT();
  const { list, tracks, context } = useWheelPlaylist(win);
  if (tracks.length <= ON_POSTER) return null;
  return (
    <section className="animate-rise px-2 pt-6 sm:px-4">
      <ul className="grid gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
        {tracks.slice(ON_POSTER).map((track, i) => (
          <li key={track.id} className="min-w-0">
            <button
              type="button"
              onClick={() => playerStore.getState().playContext(tracks, i + ON_POSTER, context)}
              className="group flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-2/70"
            >
              <span className="relative shrink-0">
                <Cover src={track.release?.coverUrl} alt="" size={56} seed={track.id} className="w-13" />
                <span className="absolute inset-0 hidden items-center justify-center rounded-md bg-black/50 group-hover:flex">
                  <Play className="size-4 text-white" fill="currentColor" strokeWidth={0} />
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{track.title}</span>
                <span className="block truncate text-[13.5px] text-muted">
                  {track.artists.map((a) => a.name).join(", ")}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {list.hasNextPage ? (
        <Button
          variant="outline"
          className="mx-2 mt-4"
          loading={list.isFetchingNextPage}
          onClick={() => list.fetchNextPage()}
        >
          {t("wheel.more")}
        </Button>
      ) : null}
    </section>
  );
}
