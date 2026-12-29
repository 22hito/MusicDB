"use client";
/**
 * Оболонка застосунку N'Owl: суцільна бічна панель (логотип, зони сайту, розділи зони, бібліотека), вміст на всю площу
 * з «сяйвом» обкладинки, права панель (зараз грає / черга / текст) і плаваючий док плеєра внизу.
 * На телефоні — нижня навігація, міні-плеєр і повноекранний плеєр. Плеєр і відео живуть тут,
 * тож переходи між сторінками не переривають музику.
 */
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useEffect, useState } from "react";
import { SiteBackground, useHasSiteBackground } from "@/components/cosmetics";
import { createScrollBox, ScrollProvider } from "@/lib/scroll";
import { useSiteZone } from "@/lib/site-zones";
import { useRightPanel, useUi } from "@/lib/ui-store";
import { PlayerEngine } from "@/player/engine";
import { usePlayer } from "@/player/store";
import { Aurora } from "./aurora";
import { MiniPlayer } from "./mobile";
import { PlayerDock } from "./player-bar";
import { ResizeHandle } from "./resize-handle";
import { Sidebar } from "./sidebar";
import { TopBar } from "./topbar";
import { MobileNav, useZoneMemory } from "./zones";

/** Великі частини плеєра потрібні лише тому, хто вже щось слухає. */
const FullPlayer = dynamic(() => import("./full-player").then((m) => m.FullPlayer), { ssr: false });
const RightPanel = dynamic(() => import("./right-panel").then((m) => m.RightPanel), { ssr: false });

export function AppShell({ children }: { children: ReactNode }) {
  const [scroll] = useState(createScrollBox);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const zone = useSiteZone(pathname);
  useZoneMemory(pathname);
  const collapsed = useUi((s) => s.sidebarCollapsed);
  const { panel, beside } = useRightPanel();
  const hasTrack = usePlayer((s) => !!s.current);
  const showRight = !!panel && (hasTrack || panel === "queue");
  const siteBg = useHasSiteBackground();

  useEffect(() => {
    const scrollEl = scroll.get();
    if (!scrollEl) return;
    const onScroll = () => setScrolled(scrollEl.scrollTop > 8);
    scrollEl.addEventListener("scroll", onScroll, { passive: true });
    return () => scrollEl.removeEventListener("scroll", onScroll);
  }, [scroll]);

  // Нова сторінка — прокрутка на початок.
  // biome-ignore lint/correctness/useExhaustiveDependencies: реагуємо саме на зміну шляху
  useEffect(() => {
    scroll.get()?.scrollTo({ top: 0 });
    useUi.getState().setDrawer(null);
  }, [pathname]);

  return (
    <div
      className="shell fixed inset-0 flex bg-bg"
      data-collapsed={collapsed ? "" : undefined}
      data-right={showRight && beside ? "" : undefined}
    >
      <div
        data-zone={zone}
        className="relative z-10 hidden @container/side w-(--sidebar-w) shrink-0 border-r border-line/70 bg-surface-1/50 transition-[width] duration-300 ease-[var(--ease-out-expo)] md:block"
      >
        <Sidebar />
        <ResizeHandle panel="sidebar" />
      </div>
      <main data-zone={zone} className="@container/page relative isolate min-w-0 flex-1 overflow-hidden">
        {siteBg ? <SiteBackground /> : <Aurora />}
        <div className="absolute inset-x-0 top-0 z-20">
          <Suspense>
            <TopBar scrolled={scrolled} />
          </Suspense>
        </div>
        <div
          ref={scroll.set}
          className="scroll-area relative z-10 h-full overflow-x-hidden overflow-y-auto"
          id="main-scroll"
        >
          <ScrollProvider box={scroll}>
            {/* Новий шлях — нова сторінка з'являється з легким підйомом. */}
            <div key={pathname} className="page-enter min-h-full pt-topbar pb-dock">
              {children}
            </div>
          </ScrollProvider>
        </div>
      </main>
      {/* Поруч зі сторінкою, а на планшеті чи у вузькому вікні, де місця немає, — поверх неї. */}
      {showRight ? (
        <div
          className={
            beside
              ? "relative z-10 w-(--right-w) shrink-0 border-l border-line/70 bg-surface-1/50"
              : "fixed top-[var(--desktop-titlebar,0px)] right-0 bottom-0 z-40 w-[min(var(--right-user,360px),100vw-48px)] animate-drawer border-l border-line bg-elevated pt-[env(safe-area-inset-top)] shadow-2xl shadow-black/60"
          }
        >
          <RightPanel
            panel={panel}
            {...(beside ? {} : { onClose: () => useUi.getState().setDrawer(null) })}
          />
          <ResizeHandle panel="right" />
        </div>
      ) : null}

      <div className="hidden md:block">
        <PlayerDock />
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 md:hidden">
        <MiniPlayer />
        <MobileNav />
      </div>

      {hasTrack ? <FullPlayer /> : null}
      <PlayerEngine />
    </div>
  );
}
