/** Вигляд десятиліть у «Машині часу»: кольори сцени, шрифт року й носій, на якому тоді слухали музику. */
import type { Locale } from "@musicdb/i18n/core";
import { ERAS } from "@/atlas/eras";

export type DeviceKind =
  | "shellac"
  | "single"
  | "radio"
  | "lp"
  | "cassette"
  | "cd"
  | "mp3"
  | "phone"
  | "color-lp";
export type EraLook = {
  decade: number;
  /** Тло сцени, колір тексту на ньому, акцент. Пари перевірені на контраст ≥ 4.5. */
  bg: string;
  ink: string;
  accent: string;
  font: "serif" | "cond" | "sans";
  device: DeviceKind;
};

const LOOKS: EraLook[] = [
  { decade: 1940, bg: "#2d2118", ink: "#f3e4c8", accent: "#d9a35a", font: "serif", device: "shellac" },
  { decade: 1950, bg: "#0f5753", ink: "#fdf0da", accent: "#ff9a7a", font: "serif", device: "single" },
  { decade: 1960, bg: "#b93d12", ink: "#fff1da", accent: "#ffd24a", font: "serif", device: "radio" },
  { decade: 1970, bg: "#46210f", ink: "#ffe3b3", accent: "#f2a02e", font: "serif", device: "lp" },
  { decade: 1980, bg: "#1d1046", ink: "#f6eaff", accent: "#ff5fb4", font: "cond", device: "cassette" },
  { decade: 1990, bg: "#cfcabb", ink: "#191816", accent: "#b3260f", font: "cond", device: "cd" },
  { decade: 2000, bg: "#bcd4e6", ink: "#0a2340", accent: "#0b55a8", font: "sans", device: "mp3" },
  { decade: 2010, bg: "#f0c8c9", ink: "#32131a", accent: "#a01f3f", font: "sans", device: "phone" },
  { decade: 2020, bg: "#4b22c4", ink: "#ffffff", accent: "#ffc2ee", font: "sans", device: "color-lp" },
];

export const lookOf = (decade: number): EraLook =>
  LOOKS.find((l) => l.decade === decade) ?? (decade > 2020 ? LOOKS.at(-1)! : LOOKS[0]!);

const NOW: Record<Locale, string> = {
  uk: "Пісню роблять удома й викладають того ж дня, вірусним стає уривок на кілька секунд, а поруч знову продаються платівки.",
  en: "Songs are made at home and released the same day, a few seconds of one go viral, and vinyl is on sale again next to them.",
};

export const eraText = (decade: number, locale: Locale) =>
  decade >= 2020 ? NOW[locale] : (ERAS.find((e) => e.start === decade)?.text[locale] ?? "");
