"use client";
import { useBadges, useMe } from "@musicdb/sdk/react";
import { Compass, Home, Library, Map as MapIcon, Pause, Play, Search } from "lucide-react";
import { usePathname } from "next/navigation";
import { LikeButton } from "@/components/music/common";
import Link from "@/components/ui/link";
import { Vinyl } from "@/components/ui/vinyl";
import { cn } from "@/lib/cn";
import { useDominantColor } from "@/lib/color";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-store";
import { playerStore, usePlayer } from "@/player/store";
import { ExcerptMark } from "./player-bar";

export function MobileNav() {
  const t = useT();
  const pathname = usePathname();
  const me = useMe().data;
  const badges = useBadges().data;
  // П'ять розділів — стільки зручно влучати пальцем; решта — плитками в «Цікавому».
  const exploreRoutes = [
    "/explore",
    "/quiz",
    "/releases",
    "/community",
    "/messages",
    "/lab",
    "/time-machine",
    "/top",
    "/catalog",
    "/wheel",
    "/battle",
    "/daily",
    "/taste",
    "/graph",
    "/artists",
    "/recommendations",
  ];
  const items: { href: string; label: string; icon: typeof Home; active: boolean; badge?: number }[] = [
    { href: "/", label: t("nav.home"), icon: Home, active: pathname === "/" },
    { href: "/atlas", label: t("nav.atlasShort"), icon: MapIcon, active: pathname.startsWith("/atlas") },
    {
      href: "/search",
      label: t("nav.search"),
      icon: Search,
      active: pathname.startsWith("/search") || pathname.startsWith("/genre"),
    },
    {
      href: "/explore",
      label: t("nav.explore"),
      icon: Compass,
      active: exploreRoutes.some((r) => pathname.startsWith(r)),
      badge: me ? (badges?.messages ?? 0) + (badges?.messageRequests ?? 0) : 0,
    },
    {
      href: "/library",
      label: t("nav.library"),
      icon: Library,
      active: pathname.startsWith("/library") || pathname.startsWith("/collection"),
    },
  ];
  return (
    <nav
      className="safe-bottom grid border-t border-line/60 bg-bg/85 pt-1.5 backdrop-blur-xl backdrop-saturate-150"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            "relative flex flex-col items-center gap-0.5 pb-1.5 text-[11px] font-medium max-[359px]:text-[10.5px] max-[359px]:tracking-tight transition-colors",
            item.active ? "text-fg" : "text-muted",
          )}
        >
          {/* Активний розділ — капсула під іконкою, як у системних навігаціях телефонів. */}
          <span
            className={cn(
              "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
              item.active && "bg-accent/15 text-accent",
            )}
          >
            <item.icon className="size-[22px]" strokeWidth={item.active ? 2.4 : 1.8} />
          </span>
          <span className="low:sr-only">{item.label}</span>
          {item.badge ? (
            <span className="absolute top-0.5 left-1/2 ml-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold text-on-accent">
              {item.badge}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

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
