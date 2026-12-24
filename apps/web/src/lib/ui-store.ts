"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useMedia } from "./use-media";

export type RightPanel = "now-playing" | "queue" | "lyrics" | null;

type UiState = {
  rightPanel: RightPanel;
  /** Та сама панель поверх сторінки — коли поруч для неї немає місця. Не запам'ятовується. */
  drawer: RightPanel;
  sidebarCollapsed: boolean;
  fullPlayer: boolean;
  /** Сховати плаваюче відео (звук грає далі); у панелях і повноекранному плеєрі відео лишається. */
  videoHidden: boolean;
  setVideoHidden(hidden: boolean): void;
  setRightPanel(panel: RightPanel): void;
  setDrawer(panel: RightPanel): void;
  toggleRightPanel(panel: Exclude<RightPanel, null>): void;
  toggleSidebar(): void;
  setFullPlayer(open: boolean): void;
};

/** Місця вистачає і для сторінки, і для панелі поруч. Та сама межа — у .shell (globals.css). */
const BESIDE = "(min-width: 1280px)";

export const useUi = create<UiState>()(
  persist(
    (set, get) => ({
      rightPanel: "now-playing",
      drawer: null,
      sidebarCollapsed: false,
      fullPlayer: false,
      videoHidden: false,
      setVideoHidden: (videoHidden) => set({ videoHidden }),
      setRightPanel: (rightPanel) => set({ rightPanel }),
      setDrawer: (drawer) => set({ drawer }),
      toggleRightPanel: (panel) =>
        matchMedia(BESIDE).matches
          ? set({ rightPanel: get().rightPanel === panel ? null : panel })
          : set({ drawer: get().drawer === panel ? null : panel }),
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
      setFullPlayer: (fullPlayer) => set({ fullPlayer }),
    }),
    {
      name: "nowl-ui",
      partialize: (s) => ({
        rightPanel: s.rightPanel,
        sidebarCollapsed: s.sidebarCollapsed,
        videoHidden: s.videoHidden,
      }),
    },
  ),
);

/** Відкрита панель і чи стоїть вона поруч зі сторінкою (інакше — поверх неї). */
export function useRightPanel(): { panel: RightPanel; beside: boolean } {
  const beside = useMedia(BESIDE);
  const panel = useUi((s) => (beside ? s.rightPanel : s.drawer));
  return { panel, beside };
}
