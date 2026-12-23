"use client";
/**
 * Встановлення сайту як застосунку. Chrome, Edge і Android дають подію, яку треба зловити одразу після
 * завантаження; Safari її не має — там лишається тільки підказка.
 */
import { create } from "zustand";

type PromptEvent = Event & { prompt(): Promise<{ outcome: "accepted" | "dismissed" }> };

export const useInstall = create<{ prompt: PromptEvent | null; installed: boolean }>()(() => ({
  prompt: null,
  installed: false,
}));

export function listenInstall() {
  const standalone =
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) useInstall.setState({ installed: true });
  const onPrompt = (e: Event) => {
    e.preventDefault();
    useInstall.setState({ prompt: e as PromptEvent });
  };
  const onInstalled = () => useInstall.setState({ prompt: null, installed: true });
  addEventListener("beforeinstallprompt", onPrompt);
  addEventListener("appinstalled", onInstalled);
  return () => {
    removeEventListener("beforeinstallprompt", onPrompt);
    removeEventListener("appinstalled", onInstalled);
  };
}

export async function install() {
  const { prompt } = useInstall.getState();
  if (!prompt) return;
  // Подія одноразова: після відмови браузер надішле нову.
  useInstall.setState({ prompt: null });
  await prompt.prompt();
}

export const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
