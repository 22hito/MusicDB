"use client";
import type { Artist, Genre, Playlist, Release, Shelf as ShelfData, Track } from "@musicdb/contracts/client";
import { placeholderGradient } from "@musicdb/tokens";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Cover } from "@/components/ui/cover";
import { ContextMenu } from "@/components/ui/menu";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { usePlayer } from "@/player/store";
import { PlayContextButton, SectionHeader, useIsContextActive } from "./common";
import { useTrackMenu } from "./track-actions";

type CardKind = "record" | "stack" | "person";

/**
 * Картка N'Owl: обкладинка й підпис під нею, нічого зайвого — як конверт на полиці магазину.
 * Кнопка відтворення з'являється в куті обкладинки при наведенні (і лишається, поки це грає).
 * Виконавці — круглі фото.
 */
function CardShell({
  href,
  cover,
  title,
  subtitle,
  play,
  active,
  kind = "record",
}: {
  href: string;
  cover: ReactNode;
  title: string;
  subtitle: ReactNode;
  play?: ReactNode;
  active?: boolean;
  kind?: CardKind;
  disc?: { src: string | null | undefined; seed: string };
}) {
  return (
    <Link
      href={href}
      className="group relative flex min-w-0 flex-col gap-2 rounded-md p-2 outline-none sm:p-2.5"
      data-active={active || undefined}
    >
      <div className="relative">
        {cover}
        {play ? (
          <div
            className={cn(
              "absolute right-2 bottom-2 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100",
              kind === "person" && "right-[8%] bottom-[8%]",
              active && "opacity-100",
            )}
          >
            {play}
          </div>
        ) : null}
      </div>
      <div className="min-w-0">
        <div
          className={cn(
            "truncate text-[14.5px] font-semibold underline-offset-2 group-hover:underline",
            active && "text-accent",
          )}
        >
          {title}
        </div>
        <div className="line-clamp-2 text-[13px] leading-snug text-muted">{subtitle}</div>
      </div>
    </Link>
  );
}

export function ReleaseCard({ release }: { release: Release }) {
  const t = useT();
  const context = { type: "album" as const, id: release.id, name: release.title };
  const active = useIsContextActive(context);
  const year = release.releaseDate?.slice(0, 4);
  return (
    <CardShell
      href={`/album/${release.id}`}
      active={active}
      disc={{ src: release.coverUrl, seed: release.id }}
      cover={
        <Cover src={release.coverUrl} alt={release.title} size={200} seed={release.id} className="w-full" />
      }
      title={release.title}
      subtitle={
        <>
          {release.type === "album"
            ? release.artists.map((a) => a.name).join(", ")
            : t(`release.${release.type}`)}
          {year ? `, ${year}` : ""}
        </>
      }
      play={
        <PlayContextButton
          size="md"
          context={context}
          tracks={async () => (await api.releases.get({ params: { id: release.id } })).tracks}
        />
      }
    />
  );
}

export function PlaylistCard({ playlist }: { playlist: Playlist }) {
  const t = useT();
  const context = { type: "playlist" as const, id: playlist.id, name: playlist.title };
  const active = useIsContextActive(context);
  return (
    <CardShell
      href={`/playlist/${playlist.id}`}
      active={active}
      kind="stack"
      cover={
        <Cover
          src={playlist.coverUrl}
          mosaic={playlist.mosaic}
          alt={playlist.title}
          size={200}
          seed={playlist.id}
          className="w-full"
        />
      }
      title={playlist.title}
      subtitle={playlist.description || t("library.playlistBy", { name: playlist.owner.name })}
      play={
        playlist.trackCount > 0 ? (
          <PlayContextButton
            size="md"
            context={context}
            tracks={async () =>
              (await api.playlists.get({ params: { id: playlist.id } })).items.map((i) => i.track)
            }
          />
        ) : undefined
      }
    />
  );
}

export function ArtistCard({ artist }: { artist: Artist }) {
  const t = useT();
  const context = { type: "artist" as const, id: artist.id, name: artist.name };
  const active = useIsContextActive(context);
  return (
    <CardShell
      href={`/artist/${artist.slug || artist.id}`}
      active={active}
      kind="person"
      cover={
        <Cover
          src={artist.imageUrl}
          alt={artist.name}
          size={200}
          seed={artist.id}
          rounded="full"
          className="w-full"
        />
      }
      title={artist.name}
      subtitle={t("library.artist")}
      play={
        <PlayContextButton
          size="md"
          context={context}
          tracks={async () => (await api.artists.get({ params: { id: artist.id } })).topTracks}
        />
      }
    />
  );
}

export function TrackCard({ track }: { track: Track }) {
  const menu = useTrackMenu(track);
  const ctx = { type: "radio" as const, id: track.id, name: track.title };
  // Картка пісні світиться, лише поки грає саме ця пісня (а не наступні з її радіо).
  const active = usePlayer((s) => s.current?.track.id === track.id);
  return (
    <ContextMenu items={menu}>
      <div>
        <CardShell
          href={`/track/${track.id}`}
          active={active}
          disc={{ src: track.release?.coverUrl, seed: track.release?.id ?? track.id }}
          cover={
            <Cover
              src={track.release?.coverUrl}
              alt={track.title}
              size={200}
              seed={track.release?.id ?? track.id}
              className="w-full"
            />
          }
          title={track.title}
          subtitle={track.artists.map((a) => a.name).join(", ")}
          play={
            <PlayContextButton
              size="md"
              context={ctx}
              trackId={track.id}
              tracks={async () => [
                track,
                ...(await api.tracks.radio({ params: { id: track.id }, query: { limit: 30 } })).items,
              ]}
            />
          }
        />
      </div>
    </ContextMenu>
  );
}

export function GenreCard({
  genre,
  className,
}: {
  genre: Pick<Genre, "id" | "name" | "slug">;
  className?: string;
}) {
  const [a, b] = placeholderGradient(genre.slug);
  return (
    <Link
      href={`/genre/${genre.slug}`}
      className={cn(
        "relative flex aspect-[16/9] items-end overflow-hidden rounded-md p-3.5 transition-[filter] duration-150 hover:brightness-110",
        className,
      )}
      style={{ background: `color-mix(in srgb, ${a} 55%, ${b})` }}
    >
      <span className="title-display text-[22px] text-white first-letter:">{genre.name}</span>
    </Link>
  );
}

/** Горизонтальна полиця з прокруткою й стрілками (на телефоні — свайп). */
export function Shelf({ title, href, children }: { title: string; href?: string; children: ReactNode }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () =>
      setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  const scroll = (dir: 1 | -1) =>
    ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section className="group/shelf relative">
      <SectionHeader title={title} {...(href ? { href, action: t("common.seeAll") } : {})} />
      <div className="relative -mx-2.5 sm:-mx-3">
        <div
          ref={ref}
          className="no-scrollbar grid snap-x snap-mandatory auto-cols-[minmax(150px,1fr)] grid-flow-col overflow-x-auto scroll-smooth sm:auto-cols-[minmax(170px,1fr)] lg:auto-cols-[calc((100%-0px)/5)] xl:auto-cols-[calc((100%-0px)/6)] 2xl:auto-cols-[calc((100%-0px)/7)]"
        >
          {children}
        </div>
        {!edges.start ? (
          <button
            type="button"
            aria-label={t("common.back")}
            onClick={() => scroll(-1)}
            className="absolute top-[38%] left-1 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-elevated/90 text-fg opacity-0 transition-opacity group-hover/shelf:opacity-100 md:flex"
          >
            <ChevronLeft className="size-5" />
          </button>
        ) : null}
        {!edges.end ? (
          <button
            type="button"
            aria-label={t("common.forward")}
            onClick={() => scroll(1)}
            className="absolute top-[38%] right-1 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-elevated/90 text-fg opacity-0 transition-opacity group-hover/shelf:opacity-100 md:flex"
          >
            <ChevronRight className="size-5" />
          </button>
        ) : null}
      </div>
    </section>
  );
}

export function ShelfView({ shelf }: { shelf: ShelfData }) {
  switch (shelf.kind) {
    case "tracks":
      return (
        <Shelf title={shelf.title}>
          {shelf.items.map((x) => (
            <div key={x.id} className="snap-start">
              <TrackCard track={x} />
            </div>
          ))}
        </Shelf>
      );
    case "releases":
      return (
        <Shelf title={shelf.title}>
          {shelf.items.map((x) => (
            <div key={x.id} className="snap-start">
              <ReleaseCard release={x} />
            </div>
          ))}
        </Shelf>
      );
    case "artists":
      return (
        <Shelf title={shelf.title}>
          {shelf.items.map((x) => (
            <div key={x.id} className="snap-start">
              <ArtistCard artist={x} />
            </div>
          ))}
        </Shelf>
      );
    case "playlists":
      return (
        <Shelf title={shelf.title}>
          {shelf.items.map((x) => (
            <div key={x.id} className="snap-start">
              <PlaylistCard playlist={x} />
            </div>
          ))}
        </Shelf>
      );
    case "genres":
      return (
        <section>
          <SectionHeader title={shelf.title} href="/search" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {shelf.items.slice(0, 12).map((g) => (
              <GenreCard key={g.id} genre={g} />
            ))}
          </div>
        </section>
      );
  }
}

/** Швидкий доступ на головній (нещодавнє): капсула з круглою обкладинкою; наведення — кнопка відтворення на ній. */
export function QuickTile({
  href,
  title,
  cover,
  onPlay,
}: {
  href: string;
  title: string;
  cover: ReactNode;
  onPlay?: () => void;
}) {
  const t = useT();
  return (
    <Link
      href={href}
      className="group flex h-14 min-w-0 items-center gap-3 overflow-hidden rounded-md bg-surface-1 pr-3 transition-colors hover:bg-surface-2"
    >
      <span className="relative size-14 shrink-0 overflow-hidden">
        {cover}
        {onPlay ? (
          <button
            type="button"
            aria-label={t("common.play")}
            onClick={(e) => {
              e.preventDefault();
              onPlay();
            }}
            className="absolute inset-0 hidden items-center justify-center bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 md:flex"
          >
            <svg viewBox="0 0 16 16" className="size-4 translate-x-[1px]" fill="currentColor" aria-hidden>
              <path d="M4 2.5v11a.5.5 0 0 0 .76.43l9-5.5a.5.5 0 0 0 0-.86l-9-5.5A.5.5 0 0 0 4 2.5Z" />
            </svg>
          </button>
        ) : null}
      </span>
      <span className="truncate text-[14px] font-semibold">{title}</span>
    </Link>
  );
}
