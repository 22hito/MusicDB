"use client";
import { formatDuration } from "@musicdb/i18n/core";
import { FEATURES } from "@musicdb/tokens";
import {
  Expand,
  ListMusic,
  Maximize2,
  MicVocal,
  MonitorPlay,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Video,
  VideoOff,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useState } from "react";
import { ArtistLinks, LikeButton } from "@/components/music/common";
import { IconButton, Spinner } from "@/components/ui/button";
import Link from "@/components/ui/link";
import { Slider } from "@/components/ui/slider";
import { Vinyl } from "@/components/ui/vinyl";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { useRightPanel, useUi } from "@/lib/ui-store";
import { playerStore, usePlayer } from "@/player/store";
import { enterVideoFullscreen, usePlayingSource } from "@/player/video-slot";
import { SleepTimerButton } from "./sleep-timer";

/**
 * Плаваючий док плеєра N'Owl (замість смуги на всю ширину): капсула над вмістом, обкладинка — платівка,
 * що обертається під час відтворення, тонка шкала прогресу вздовж верхнього краю.
 */
export function PlayerDock() {
  const t = useT();
  const current = usePlayer((s) => s.current);
  const playing = usePlayer((s) => s.status === "playing");
  const track = current?.track;
  const { panel: rightPanel } = useRightPanel();
  const toggleRight = useUi((s) => s.toggleRightPanel);
  const setFull = useUi((s) => s.setFullPlayer);
  const source = usePlayingSource((s) => s.kind);
  const isVideo = source === "youtube";
  const videoHidden = useUi((s) => s.videoHidden);
  // Перемикач відео — і для пісні з відео, що зараз грає з файлу (увімкнення перемкне на відео).
  const hasVideo = isVideo || !!track?.playback.youtubeVideoId;
  const setVideoHidden = useUi((s) => s.setVideoHidden);

  // Доки нічого не грає, дванадцять вимкнених кнопок лише закривали б сторінку. Док з'являється з першою піснею.
  if (!track) return null;

  return (
    <section
      className="@container/page pointer-events-none fixed right-[calc(var(--right-w)+env(safe-area-inset-right,0px)+16px)] bottom-4 left-[calc(var(--sidebar-w)+env(safe-area-inset-left,0px)+16px)] z-30 flex animate-dock-in justify-center low:bottom-2"
      aria-label={t("player.nowPlaying")}
    >
      <div className="pointer-events-auto relative w-full max-w-[1080px] overflow-hidden rounded-[22px] border border-line/80 bg-elevated/97 shadow-[0_22px_60px_-24px_rgba(0,0,0,0.85)] backdrop-blur-xl">
        <Scrubber />
        <div className="grid h-[72px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 pr-3 pl-2.5 max-lg:grid-cols-[minmax(0,1fr)_auto_auto] max-lg:gap-2 low:h-16">
          <div className="flex min-w-0 items-center gap-3">
            {track ? (
              <>
                <Link
                  href={track.release ? `/album/${track.release.id}` : `/track/${track.id}`}
                  className="shrink-0"
                  aria-label={track.release?.title ?? track.title}
                >
                  <Vinyl
                    src={track.release?.coverUrl}
                    seed={track.release?.id ?? track.id}
                    playing={playing}
                    size={52}
                  />
                </Link>
                <div className="min-w-0">
                  <Link
                    href={`/track/${track.id}`}
                    className="block truncate text-sm font-semibold hover:underline"
                  >
                    {track.title}
                  </Link>
                  <div className="flex items-center gap-1.5 overflow-hidden">
                    <ExcerptMark />
                    <ArtistLinks
                      artists={track.artists}
                      className="block min-w-0 truncate text-xs text-muted"
                    />
                  </div>
                </div>
                <LikeButton track={track} size="sm" className="ml-0.5" />
                {FEATURES.lyrics && track.hasLyrics ? (
                  <button
                    type="button"
                    onClick={() => toggleRight("lyrics")}
                    aria-pressed={rightPanel === "lyrics"}
                    className={cn(
                      "hidden h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-semibold transition-colors lg:inline-flex",
                      rightPanel === "lyrics"
                        ? "border-accent/60 bg-accent-soft text-accent"
                        : "border-line text-muted hover:border-line-strong hover:text-fg",
                    )}
                  >
                    <MicVocal className="size-3.5" />
                    {t("player.lyrics")}
                  </button>
                ) : null}
              </>
            ) : (
              <span className="flex items-center gap-3 pl-1 text-sm text-subtle">
                <Vinyl src={null} seed="idle" playing={false} size={52} />
                {t("player.nothingPlaying")}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <TimeLabel kind="position" />
            <Controls />
            <TimeLabel kind="duration" />
          </div>

          <div className="flex items-center justify-end gap-0.5">
            <IconButton
              label={t("player.nowPlaying")}
              size="sm"
              active={!!track && rightPanel === "now-playing"}
              onClick={() => toggleRight("now-playing")}
              disabled={!track}
            >
              <MonitorPlay className="size-[18px]" />
            </IconButton>
            <IconButton
              label={t("player.queue")}
              size="sm"
              active={rightPanel === "queue"}
              onClick={() => toggleRight("queue")}
            >
              <ListMusic className="size-[18px]" />
            </IconButton>
            {/* Коли сторінку звужено панелями, лишаємо головне: ці дії є в повноекранному плеєрі. */}
            <span className="contents @max-[36rem]/page:hidden">
              <SleepTimerButton />
            </span>
            <Volume className="max-lg:hidden" />
            {hasVideo ? (
              <IconButton
                label={videoHidden || !isVideo ? t("player.showVideo") : t("player.hideVideo")}
                size="sm"
                active={isVideo && !videoHidden}
                onClick={() => setVideoHidden(isVideo ? !videoHidden : false)}
              >
                {videoHidden || !isVideo ? (
                  <VideoOff className="size-[18px]" />
                ) : (
                  <Video className="size-[18px]" />
                )}
              </IconButton>
            ) : null}
            {isVideo ? (
              <IconButton
                label={t("player.videoFullscreen")}
                size="sm"
                onClick={enterVideoFullscreen}
                className="@max-[36rem]/page:hidden"
              >
                <Expand className="size-4" />
              </IconButton>
            ) : null}
            <IconButton label={t("player.expand")} size="sm" onClick={() => setFull(true)} disabled={!track}>
              <Maximize2 className="size-4" />
            </IconButton>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Повної пісні зараз немає звідки взяти — грає офіційний уривок; без позначки це виглядало б як збій. */
export function ExcerptMark() {
  const t = useT();
  const on = usePlayingSource((s) => s.excerpt);
  if (!on) return null;
  return (
    <span
      title={t("player.excerptHint")}
      className="shrink-0 rounded bg-accent-soft px-1.5 py-px text-[11px] font-semibold text-accent"
    >
      {t("player.excerpt")}
    </span>
  );
}

function TimeLabel({ kind }: { kind: "position" | "duration" }) {
  const value = usePlayer((s) => (kind === "position" ? s.positionMs : s.durationMs));
  const has = usePlayer((s) => !!s.current);
  return (
    <span className="w-10 text-center text-[11px] text-muted tabular-nums max-lg:hidden">
      {has ? formatDuration(value) : "–:––"}
    </span>
  );
}

/** Тонка шкала прогресу вздовж верхнього краю дока: наведення — товщає, клік чи перетягування — перемотування. */
function Scrubber() {
  const t = useT();
  const position = usePlayer((s) => s.positionMs);
  const duration = usePlayer((s) => s.durationMs);
  const hasTrack = usePlayer((s) => !!s.current);
  const [drag, setDrag] = useState<number | null>(null);
  const ratio = duration ? Math.min(1, (drag ?? position) / duration) : 0;
  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * duration;
  };
  return (
    <div
      role="slider"
      tabIndex={hasTrack ? 0 : -1}
      aria-label={t("player.seek")}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration / 1000)}
      aria-valuenow={Math.round(position / 1000)}
      className={cn(
        "group/scrub absolute inset-x-0 top-0 z-10 h-3 -translate-y-1",
        hasTrack && duration ? "cursor-pointer" : "pointer-events-none",
      )}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(at(e));
      }}
      onPointerMove={(e) => drag !== null && setDrag(at(e))}
      onPointerUp={(e) => {
        if (drag !== null) playerStore.getState().seek(at(e));
        setDrag(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") playerStore.getState().seek(position + 5000);
        if (e.key === "ArrowLeft") playerStore.getState().seek(Math.max(0, position - 5000));
      }}
    >
      <span className="absolute inset-x-0 top-1 h-[3px] bg-line/80 transition-[height] group-hover/scrub:h-[5px]" />
      <span
        className="absolute top-1 left-0 h-[3px] bg-gradient-to-r from-accent-lo to-accent transition-[height] group-hover/scrub:h-[5px]"
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  );
}

export function Controls({ large }: { large?: boolean }) {
  const t = useT();
  const status = usePlayer((s) => s.status);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const hasTrack = usePlayer((s) => !!s.current);
  const st = playerStore.getState;
  const playing = status === "playing" || status === "loading";
  const iconSize = large ? "size-7" : "size-5";
  const extra = large ? {} : { className: "@max-[36rem]/page:hidden" };
  return (
    <div className={cn("flex items-center", large ? "gap-6" : "gap-2")}>
      <IconButton
        label={shuffle ? t("player.shuffleOn") : t("player.shuffleOff")}
        size={large ? "lg" : "sm"}
        active={shuffle}
        onClick={() => st().toggleShuffle()}
        disabled={!hasTrack}
        {...extra}
      >
        <Shuffle className={large ? "size-6" : "size-4"} />
      </IconButton>
      <IconButton
        label={t("player.previous")}
        size={large ? "lg" : "sm"}
        onClick={() => st().previous()}
        disabled={!hasTrack}
        className="text-fg/80"
      >
        <SkipBack className={iconSize} fill="currentColor" />
      </IconButton>
      <button
        type="button"
        aria-label={playing ? t("player.pause") : t("player.play")}
        onClick={() => st().togglePlay()}
        disabled={!hasTrack}
        className={cn(
          "accent-grad flex items-center justify-center rounded-full hover:scale-105 active:scale-95 disabled:opacity-40",
          large ? "size-16" : "size-8",
        )}
      >
        {status === "loading" ? (
          <Spinner className={large ? "size-7" : "size-4"} />
        ) : playing ? (
          <Pause className={large ? "size-7" : "size-4"} fill="currentColor" strokeWidth={0} />
        ) : (
          <Play
            className={cn(large ? "size-7" : "size-4", "translate-x-[1px]")}
            fill="currentColor"
            strokeWidth={0}
          />
        )}
      </button>
      <IconButton
        label={t("player.next")}
        size={large ? "lg" : "sm"}
        onClick={() => st().next()}
        disabled={!hasTrack}
        className="text-fg/80"
      >
        <SkipForward className={iconSize} fill="currentColor" />
      </IconButton>
      <IconButton
        label={
          repeat === "off"
            ? t("player.repeatOff")
            : repeat === "all"
              ? t("player.repeatAll")
              : t("player.repeatOne")
        }
        size={large ? "lg" : "sm"}
        active={repeat !== "off"}
        onClick={() => st().cycleRepeat()}
        disabled={!hasTrack}
        {...extra}
      >
        {repeat === "one" ? (
          <Repeat1 className={large ? "size-6" : "size-4"} />
        ) : (
          <Repeat className={large ? "size-6" : "size-4"} />
        )}
      </IconButton>
    </div>
  );
}

export function Progress({ className }: { className?: string }) {
  const t = useT();
  const position = usePlayer((s) => s.positionMs);
  const duration = usePlayer((s) => s.durationMs);
  const hasTrack = usePlayer((s) => !!s.current);
  const [preview, setPreview] = useState<number | null>(null);
  return (
    <div className={cn("flex w-full items-center gap-2 text-xs text-muted tabular-nums", className)}>
      <span className="w-10 text-right">{formatDuration(preview ?? position)}</span>
      <Slider
        value={position}
        max={duration || 1}
        label={t("player.seek")}
        disabled={!hasTrack}
        onPreview={setPreview}
        onCommit={(v) => playerStore.getState().seek(v)}
        step={1000}
      />
      <span className="w-10">{formatDuration(duration)}</span>
    </div>
  );
}

/** На телефоні гучність міняють кнопки на корпусі, тож там повзунка немає. */
export function Volume({ className }: { className?: string }) {
  const t = useT();
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const shown = muted ? 0 : volume;
  const Icon = shown === 0 ? VolumeX : shown < 0.5 ? Volume1 : Volume2;
  return (
    <div
      className={cn("flex w-[140px] items-center gap-1 phone:hidden", className)}
      onWheel={(e) => {
        const { volume: now, muted: off, setVolume } = playerStore.getState();
        setVolume(Math.max(0, Math.min(1, (off ? 0 : now) - Math.sign(e.deltaY) * 0.05)));
      }}
    >
      <IconButton
        label={muted ? t("player.unmute") : t("player.mute")}
        size="sm"
        onClick={() => playerStore.getState().toggleMute()}
      >
        <Icon className="size-[18px]" />
      </IconButton>
      <Slider
        value={Math.round(shown * 100)}
        max={100}
        label={t("player.volume")}
        onPreview={(v) => v !== null && playerStore.getState().setVolume(v / 100)}
        onCommit={(v) => playerStore.getState().setVolume(v / 100)}
      />
    </div>
  );
}
