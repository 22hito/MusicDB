"use client";
import type { Locale } from "@musicdb/i18n/core";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";
import { useChangeLocale } from "@/lib/use-change-locale";

export const LANGUAGES: { locale: Locale; short: string; name: string }[] = [
  { locale: "uk", short: "UA", name: "Українська" },
  { locale: "en", short: "EN", name: "English" },
];

/** Мова сайту. Обидві назви видно завжди, тож зрозуміло і яка зараз, і яку можна вибрати. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { t, locale } = useI18n();
  const change = useChangeLocale();
  return (
    <fieldset
      aria-label={t("settings.language")}
      className={cn("flex h-10 shrink-0 rounded-xl border border-line/80 bg-surface-1/70 p-1", className)}
    >
      {LANGUAGES.map((l) => (
        <button
          key={l.locale}
          type="button"
          lang={l.locale}
          title={l.name}
          aria-label={`${l.short} — ${l.name}`}
          aria-pressed={l.locale === locale}
          onClick={() => l.locale !== locale && void change(l.locale)}
          className={cn(
            "tap w-8 rounded-lg max-[359px]:w-6 min-[360px]:max-[379px]:w-7 text-[12.5px] font-bold transition-colors",
            l.locale === locale ? "bg-surface-3 text-fg" : "text-muted hover:text-fg",
          )}
        >
          {l.short}
        </button>
      ))}
    </fieldset>
  );
}
