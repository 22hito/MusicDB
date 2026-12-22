"use client";
/** Кнопка «послухати приклад»: шукає пісню в каталозі N'Owl і грає її; якщо пісні немає — пропонує пошук. */
import { Loader2, Play, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Example } from "@/atlas/data";
import { findExample } from "@/atlas/play";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { playerStore, usePlayer } from "@/player/store";

type SongRef = Pick<Example, "artist" | "title">;

export function usePlaySong(contextName: string) {
  const t = useT();
  const [state, setState] = useState<"idle" | "busy" | "missing">("idle");
  const [foundId, setFoundId] = useState<string | null>(null);
  const currentId = usePlayer((s) => s.current?.track.id ?? null);
  const play = async (song: SongRef) => {
    setState("busy");
    try {
      const track = await findExample(song);
      if (!track) {
        setState("missing");
        toast(t("atlas.notInCatalog", { title: song.title }), {
          action: {
            label: t("atlas.search"),
            onClick: () =>
              window.open(`/search?q=${encodeURIComponent(`${song.artist} ${song.title}`)}`, "_self"),
          },
        });
        return;
      }
      setFoundId(track.id);
      setState("idle");
      playerStore.getState().playTrack(track, { type: "genre", name: contextName });
    } catch {
      setState("idle");
      toast(t("atlas.playFailed"));
    }
  };
  return { play, state, playing: !!foundId && foundId === currentId };
}

export function SongButton({
  song,
  context,
  className,
}: {
  song: SongRef;
  context: string;
  className?: string;
}) {
  const t = useT();
  const { play, state, playing } = usePlaySong(context);
  return (
    <button
      type="button"
      onClick={() => play(song)}
      aria-label={t("atlas.playExample", { song: `${song.artist} — ${song.title}` })}
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full border transition-[transform,background-color,border-color] duration-150 active:scale-95",
        playing
          ? "border-transparent bg-[var(--c)] text-black"
          : "border-line-strong text-fg hover:border-[var(--c)] hover:bg-[var(--c-soft)]",
        className,
      )}
    >
      {state === "busy" ? (
        <Loader2 className="size-4 animate-spin" />
      ) : state === "missing" ? (
        <Search className="size-4" />
      ) : playing ? (
        <span className="eq" aria-hidden>
          <span style={{ background: "currentColor" }} />
          <span style={{ background: "currentColor" }} />
          <span style={{ background: "currentColor" }} />
        </span>
      ) : (
        <Play className="ml-0.5 size-4" fill="currentColor" />
      )}
    </button>
  );
}
