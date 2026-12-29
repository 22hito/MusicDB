"use client";
import { Pause, Play } from "lucide-react";
import { LikeButton } from "@/components/music/common";
import { Vinyl } from "@/components/ui/vinyl";
import { useDominantColor } from "@/lib/color";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-store";
import { playerStore, usePlayer } from "@/player/store";
import { ExcerptMark } from "./player-bar";

export function MiniPlayer() {
  const t = useT();
  const current = usePlayer((s) => s.current);
  const status = usePlayer((s) => s.status);
  const progress = usePlayer((s) => (s.durationMs ? s.positionMs / s.durationMs : 0));
  const setFull = useUi((s) => s.setFullPlayer);
  const track = current?.track;
  const color = useDominantColor(track?.release?.coverUrl, track?.release?.id ?? track?.id ?? "x");
  if (!track) return null;
  const playing = status === "playing" || status === "loading";
  return (
    <div className="px-2 pb-1.5">
      {/* Капсула з платівкою, як док на комп'ютері; тонка шкала прогресу — по верхньому краю. */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setFull(true)}
        onKeyDown={(e) => e.key === "Enter" && setFull(true)}
        className="relative flex h-[60px] items-center gap-3 overflow-hidden rounded-[20px] border border-line/80 py-2 pr-1.5 pl-2 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl"
        style={{ background: `color-mix(in srgb, ${color} 22%, var(--n-elevated))` }}
      >
        <span className="absolute inset-x-0 top-0 h-[2px] bg-white/10">
          <span
            className="block h-full bg-gradient-to-r from-accent-lo to-accent"
            style={{ width: `${progress * 100}%` }}
          />
        </span>
        <Vinyl
          src={track.release?.coverUrl}
          seed={track.release?.id ?? track.id}
          playing={status === "playing"}
          size={44}
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px] font-semibold text-fg">{track.title}</div>
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <ExcerptMark />
            <span className="truncate">{track.artists.map((a) => a.name).join(", ")}</span>
          </div>
        </div>
        <LikeButton track={track} size="sm" />
        <button
          type="button"
          aria-label={playing ? t("player.pause") : t("player.play")}
          onClick={(e) => {
            e.stopPropagation();
            playerStore.getState().togglePlay();
          }}
          className="accent-grad flex size-10 shrink-0 items-center justify-center rounded-full"
        >
          {playing ? (
            <Pause className="size-[18px]" fill="currentColor" strokeWidth={0} />
          ) : (
            <Play className="size-[18px] translate-x-[1px]" fill="currentColor" strokeWidth={0} />
          )}
        </button>
      </div>
    </div>
  );
}
