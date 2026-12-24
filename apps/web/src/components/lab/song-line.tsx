"use client";
/** Пісня з тесту одним рядком: обкладинка, назва, жанр; якщо вона є в каталозі — можна слухати цілою. */
import { endpoints } from "@musicdb/contracts/client";
import type { EarId, EarSong } from "@musicdb/groove";
import { useEndpoint } from "@musicdb/sdk/react";
import { Check, Pause, Play } from "lucide-react";
import type { CSSProperties } from "react";
import { Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { genreHue, useGenreName } from "@/lab/hooks";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { playerStore, usePlayer } from "@/player/store";

export function SongLine({ song, genre, chosen }: { song: EarSong; genre: EarId; chosen?: boolean }) {
  const t = useT();
  const name = useGenreName();
  const [id, artist, title] = song;
  const info = useEndpoint(
    endpoints.lab.excerpts,
    { query: { ids: String(id) } as never },
    { staleTime: 3_600_000 },
  ).data?.items[0];
  const track = info?.track ?? null;
  const playing = usePlayer((s) => !!track && s.current?.track.id === track.id && s.status === "playing");
  const toggle = () => {
    if (!track) return;
    if (playing) playerStore.getState().pause();
    else playerStore.getState().playTrack(track, { type: "genre", name: name(genre) });
  };
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-3 rounded-xl border p-2 pr-3",
        chosen ? "border-accent/50 bg-accent-soft/50" : "border-line bg-surface-1/60",
      )}
      style={{ "--h": genreHue(genre) } as CSSProperties}
    >
      <div className="relative size-12 shrink-0 overflow-hidden rounded-lg">
        <Cover src={info?.coverUrl ?? null} seed={String(id)} alt="" size={48} rounded="none" />
        {track ? (
          <button
            type="button"
            onClick={toggle}
            aria-label={`${t(playing ? "lab.stop" : "lab.full")}: ${artist} — ${title}`}
            className="absolute inset-0 flex items-center justify-center bg-black/45 text-white hover:bg-black/60"
          >
            {playing ? (
              <Pause className="size-5" fill="currentColor" />
            ) : (
              <Play className="ml-0.5 size-5" fill="currentColor" />
            )}
          </button>
        ) : null}
      </div>
      <div className="min-w-0 flex-1 text-sm leading-snug">
        <div className="truncate font-semibold">
          {track ? (
            <Link href={`/track/${track.id}`} className="hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </div>
        <div className="truncate text-muted">{artist}</div>
        <div className="truncate text-[12.5px] text-[oklch(0.78_0.12_var(--h))]">{name(genre)}</div>
      </div>
      {chosen ? <Check className="size-4 shrink-0 text-accent" aria-label={t("lab.yourPick")} /> : null}
    </div>
  );
}
