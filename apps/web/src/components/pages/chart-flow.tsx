"use client";
/**
 * Перша десятка чарту в просторі: обкладинки стоять рядом, як платівки на полиці, обрана — в центрі, з
 * платівкою, що виїхала з конверта, і величезним номером місця за нею. Гортається стрілками, пальцем,
 * коліщатком убік або натисканням на сусідню; колір сцени задає обрана.
 */
import type { ChartEntry } from "@musicdb/contracts/client";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from "react";
import { ArtistLinks, LikeButton } from "@/components/music/common";
import { Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { Vinyl } from "@/components/ui/vinyl";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { playerStore, usePlayer } from "@/player/store";
import "./stages.css";

/** Скільки сусідів видно з кожного боку. */
const SIDE = 4;

export function ChartFlow({
  tracks,
  at,
  onMove,
  context,
  onPlay,
}: {
  tracks: ChartEntry[];
  at: number;
  onMove: (i: number) => void;
  context: { type: string; id?: string };
  onPlay: (i: number) => void;
}) {
  const t = useT();
  const track = tracks[at]!;
  const current = usePlayer(
    (s) =>
      s.current?.track.id === track.id &&
      s.context?.type === context.type &&
      (s.context?.id ?? null) === (context.id ?? null),
  );
  const playing = usePlayer((s) => s.status === "playing" || s.status === "loading") && current;
  const n = tracks.length;
  // Повна десятка замкнена в коло: ліворуч від першого місця стоїть десяте. Короткий чарт має край.
  const loop = n > SIDE * 2;
  const go = (i: number) => onMove(loop ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)));
  const goRef = useRef(go);
  goRef.current = go;
  const atRef = useRef(at);
  atRef.current = at;

  // Далекі обкладинки майже не видно: вантажимо їх, коли головні вже на місці.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSettled(true), 1800);
    return () => clearTimeout(id);
  }, []);

  // Палець: одна обкладинка на кожні 90 пікселів руху, без очікування кінця жесту.
  const drag = useRef<{ x: number; from: number; at: number; moved: boolean } | null>(null);
  const onDown = (e: PointerEvent) => {
    drag.current = { x: e.clientX, from: at, at, moved: false };
  };
  const onDrag = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !e.buttons) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 8) d.moved = true;
    const next = d.from - Math.round(dx / 90);
    if (next === d.at) return;
    d.at = next;
    go(next);
  };

  // Тачпад: рух убік гортає десятку, рух униз лишається прокруткою сторінки.
  const shelf = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = shelf.current;
    if (!el) return;
    let sum = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      sum += e.deltaX;
      if (Math.abs(sum) < 60) return;
      goRef.current(atRef.current + Math.sign(sum));
      sum = 0;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("nav.top")}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        go(at + step);
      }}
    >
      <div
        ref={shelf}
        className="flow touch-pan-y select-none"
        onPointerDown={onDown}
        onPointerMove={onDrag}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <span key={track.rank} className="flow-rank serif-title" aria-hidden>
          {track.rank}
        </span>
        {tracks.map((x, i) => {
          const off = loop ? ((((i - at + n / 2) % n) + n) % n) - n / 2 : i - at;
          const near = Math.abs(off);
          return (
            <button
              key={x.id}
              type="button"
              tabIndex={near ? -1 : 0}
              aria-label={near ? `${x.rank}. ${x.title}` : `${t("common.play")} ${x.title}`}
              aria-hidden={near > SIDE}
              onClick={() => {
                if (drag.current?.moved) return;
                if (near) go(i);
                else if (current) playerStore.getState().togglePlay();
                else onPlay(i);
              }}
              className="flow-item"
              data-center={near === 0 || undefined}
              style={
                {
                  "--off": off,
                  "--near": near,
                  "--dir": Math.sign(off),
                  zIndex: 20 - near,
                  opacity: near > SIDE ? 0 : 1,
                  visibility: near > SIDE + 1 ? "hidden" : undefined,
                } as CSSProperties
              }
            >
              <Vinyl
                src={near < 2 ? x.release?.coverUrl : null}
                seed={x.id}
                playing={near === 0 && playing}
                imageSize={500}
                className="flow-disc absolute top-[3%] left-[3%] aspect-square w-[94%]"
              />
              <Cover
                src={near < 3 || settled ? x.release?.coverUrl : null}
                alt=""
                size={500}
                sizes="(min-width: 640px) 340px, 52vw"
                seed={x.id}
                rounded="sm"
                priority={near === 0}
                className="relative w-full shadow-[0_30px_60px_-20px_rgb(0_0_0/0.8)]"
              />
              {near ? (
                <span className="flow-badge serif-title" aria-hidden>
                  {x.rank}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="relative z-20 mx-auto flex max-w-[860px] items-center gap-3 sm:gap-6">
        <FlowArrow label={t("player.previous")} disabled={!loop && at === 0} onClick={() => go(at - 1)}>
          <ChevronLeft className="size-6" />
        </FlowArrow>
        <div key={track.id} className="min-w-0 flex-1 animate-fade-in text-center" aria-live="polite">
          <Link
            href={`/track/${track.id}`}
            className="serif-title line-clamp-2 pb-1 text-[32px] leading-[1.04] text-balance hover:underline sm:text-[54px]"
          >
            {track.title}
          </Link>
          <ArtistLinks
            artists={track.artists}
            className="mt-0.5 block truncate text-[17px] text-white/85 sm:text-[20px]"
          />
        </div>
        <FlowArrow label={t("player.next")} disabled={!loop && at === n - 1} onClick={() => go(at + 1)}>
          <ChevronRight className="size-6" />
        </FlowArrow>
      </div>
      <div className="relative z-20 mt-5 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => (current ? playerStore.getState().togglePlay() : onPlay(at))}
          className="inline-flex h-13 items-center gap-2.5 rounded-full bg-white px-7 text-[16px] font-bold text-black transition-transform active:scale-[0.97]"
        >
          {playing ? (
            <Pause className="size-5" fill="currentColor" strokeWidth={0} />
          ) : (
            <Play className="size-5" fill="currentColor" strokeWidth={0} />
          )}
          {t(playing ? "common.pause" : "common.play")}
        </button>
        <span className="flex h-13 items-center rounded-full bg-black/25 px-2 text-white">
          <LikeButton track={track} />
          <span className="pr-3 pl-1 text-[15px] font-medium">
            {t("top.listeners", { count: track.listeners || track.plays })}
          </span>
        </span>
      </div>
    </section>
  );
}

function FlowArrow({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex size-12 shrink-0 items-center justify-center rounded-full bg-black/25 transition-[background-color,scale,opacity] hover:bg-black/45 active:scale-[0.94] sm:size-14",
        "disabled:pointer-events-none disabled:opacity-30",
      )}
    >
      {children}
    </button>
  );
}
