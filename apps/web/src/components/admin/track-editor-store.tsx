"use client";
import dynamic from "next/dynamic";
import { create } from "zustand";

type EditorState = {
  open: boolean;
  /** Вікно вже колись відкривали: лишається на сторінці, щоб красиво закритися. */
  used: boolean;
  trackId: string | null;
  onSaved?: (() => void) | undefined;
};

export const useEditor = create<EditorState>(() => ({ open: false, used: false, trackId: null }));

/** Відкрити редактор пісні (`null` — нова пісня). */
export function openTrackEditor(trackId: string | null, onSaved?: () => void) {
  useEditor.setState({ open: true, used: true, trackId, onSaved });
}

const TrackEditor = dynamic(() => import("./track-editor"), { ssr: false });

/** Редактор потрібен лише адмінам, тож його код вантажиться, коли редактор відкрили. */
export function TrackEditorHost() {
  return useEditor((s) => s.used) ? <TrackEditor /> : null;
}
