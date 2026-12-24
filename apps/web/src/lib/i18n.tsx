"use client";
import { type Locale, type Messages, type Translate, translatorOf } from "@musicdb/i18n/core";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { useSettings } from "./settings";

type Dictionaries = Partial<Record<Locale, Messages>>;

/** Словники, що приїхали разом зі сторінкою: на сайті — лише мова відвідувача (див. messages-uk, messages-en). */
export const MessagesContext = createContext<Dictionaries>({});

const load: Record<Locale, () => Promise<Messages>> = {
  uk: () => import("@musicdb/i18n/uk").then((m) => m.uk),
  en: () => import("@musicdb/i18n/en").then((m) => m.en),
};

const I18nContext = createContext<{ locale: Locale; t: Translate } | null>(null);

export function I18nProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const given = useContext(MessagesContext);
  const [extra, setExtra] = useState<Dictionaries>({});
  const stored = useSettings((s) => s.locale);
  // На сервері сховище налаштувань спільне для всіх і мови відвідувача не знає — її дає лише initialLocale.
  const asked = typeof window === "undefined" ? initialLocale : stored;
  // Сторінка 404 всередині оболонки отримує порожню мову.
  const wanted: Locale = asked === "en" ? "en" : "uk";
  const dicts = useMemo(() => ({ ...given, ...extra }), [given, extra]);
  // Мову щойно змінили в налаштуваннях: доки словник вантажиться, сайт лишається попередньою.
  const locale = dicts[wanted] ? wanted : ((Object.keys(given)[0] as Locale | undefined) ?? "uk");
  const missing = !dicts[wanted];
  useEffect(() => {
    if (!missing) return;
    let live = true;
    void load[wanted]().then((dict) => live && setExtra({ [wanted]: dict }));
    return () => {
      live = false;
    };
  }, [missing, wanted]);
  const value = useMemo(() => ({ locale, t: translatorOf(dicts[locale]!, locale) }), [locale, dicts]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("I18nProvider відсутній");
  return ctx;
}

export const useT = () => useI18n().t;
