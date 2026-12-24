"use client";
/**
 * Оболонка застосунку N'Owl: суцільна бічна панель (логотип, розділи, бібліотека), вміст на всю площу
 * з «сяйвом» обкладинки, права панель (зараз грає / черга / текст) і плаваючий док плеєра внизу.
 * На телефоні — нижня навігація, міні-плеєр і повноекранний плеєр. Плеєр і відео живуть тут,
 * тож переходи між сторінками не переривають музику.
 */
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useEffect, useState } from "react";
import { SiteBackground, useHasSiteBackground } from "@/components/cosmetics";
import { cn } from "@/lib/cn";
import { createScrollBox, ScrollProvider } from "@/lib/scroll";
import { useUi } from "@/lib/ui-store";
import { PlayerEngine } from "@/player/engine";
import { usePlayer } from "@/player/store";
import { Aurora } from "./aurora";
import { MiniPlayer, MobileNav } from "./mobile";
import { PlayerDock } from "./player-bar";
import { Sidebar } from "./sidebar";
import { TopBar } from "./topbar";

/** Великі частини плеєра потрібні лише тому, хто вже щось слухає. */
const FullPlayer = dynamic(() => import("./full-player").then((m) => m.FullPlayer), { ssr: false });
const RightPanel = dynamic(() => import("./right-panel").then((m) => m.RightPanel), { ssr: false });

export function AppShell({ children }: { children: ReactNode }) {
  const [scroll] = useState(createScrollBox);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const collapsed = useUi((s) => s.sidebarCollapsed);
  const rightPanel = useUi((s) => s.rightPanel);
  const hasTrack = usePlayer((s) => !!s.current);
  const showRight = !!rightPanel && (hasTrack || rightPanel === "queue");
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
  }, [pathname]);

  return (
    <div
      className="fixed inset-0 flex bg-bg"
      style={
        {
          "--sidebar-w": collapsed ? "76px" : "268px",
          "--right-w": showRight ? "360px" : "0px",
        } as React.CSSProperties
      }
    >
      <div className="hidden w-[var(--sidebar-w)] shrink-0 border-r border-line/70 bg-surface-1/50 transition-[width] duration-300 ease-[var(--ease-out-expo)] md:block">
        <Sidebar />
      </div>
      <main className="relative isolate min-w-0 flex-1 overflow-hidden">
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
            <div key={pathname} className="page-enter min-h-full pt-16 pb-40 md:pb-32">
              {children}
            </div>
          </ScrollProvider>
        </div>
      </main>
      <div
        className={cn(
          "hidden shrink-0 border-l border-line/70 bg-surface-1/50 xl:block",
          showRight ? "w-[var(--right-w)]" : "w-0 border-l-0",
        )}
      >
        {showRight ? <RightPanel panel={rightPanel} /> : null}
      </div>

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
