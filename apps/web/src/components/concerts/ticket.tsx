"use client";
import type { Concert } from "@musicdb/contracts/client";
import { ArrowUpRight, Ticket as TicketIcon } from "lucide-react";
import { dayParts } from "@/components/releases/dates";
import { Cover } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { countryName } from "@/lib/concert-country";
import { useI18n } from "@/lib/i18n";
import "./concerts.css";

const cityOf = (c: { city: string; cityEn: string }, locale: string) => (locale === "uk" ? c.city : c.cityEn);

export { cityOf };

/** Найближчий концерт кожного артиста: інакше один великий тур займає весь блок. */
export function nearestPerArtist(items: Concert[]): Concert[] {
  const seen = new Set<string>();
  return items.filter((c) => {
    const key = c.festival ? c.id : (c.artists[0]?.id ?? c.id);
    return !seen.has(key) && seen.add(key);
  });
}

function price(c: Concert, locale: string) {
  if (!c.price || !c.currency) return null;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: c.currency,
      currencyDisplay: "narrowSymbol",
      maximumFractionDigits: 0,
    }).format(c.price);
  } catch {
    return `${c.price} ${c.currency}`;
  }
}

/**
 * Концерт квитком: дата на корінці, артист, місце й кнопка туди, де квитки. На сторінці артиста (solo) його ім'я
 * зайве — головним стає місто, а для фестивалю — його назва.
 */
export function ConcertTicket({
  c,
  solo = false,
  abroad = false,
}: {
  c: Concert;
  solo?: boolean;
  /** Дописувати країну до міста. */
  abroad?: boolean;
}) {
  const { t, locale } = useI18n();
  const p = dayParts(c.day, locale);
  const artist = c.artists[0];
  const names = c.artists.map((a) => a.name);
  const city = cityOf(c, locale) + (abroad && c.country ? `, ${countryName(c.country, locale)}` : "");
  const head = c.festival || !(artist || solo) ? c.title : solo ? city : names.slice(0, 3).join(", ");
  const where = [head === city ? null : city, c.venue, c.time].filter(Boolean).join(" · ");
  const from = price(c, locale);
  return (
    <li className="ticket flex min-w-0 items-stretch rounded-xl bg-surface-1 transition-colors hover:bg-surface-2">
      <div className="ticket-stub flex shrink-0 flex-col items-center justify-center leading-none">
        <span className="cond text-[34px] font-semibold tracking-tight sm:text-[46px]">{p.day}</span>
        <span className="mt-1 text-[12px] font-semibold text-muted">
          {p.month}, {p.weekday}
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2.5 px-3.5 py-3 sm:flex-nowrap sm:px-5">
        {!solo && artist && !c.festival ? (
          <Link href={`/artist/${artist.slug}`} aria-hidden tabIndex={-1} className="shrink-0">
            <Cover
              src={artist.imageUrl}
              alt=""
              size={120}
              seed={artist.id}
              rounded="full"
              className="size-12 sm:size-14"
            />
          </Link>
        ) : null}
        <div className="min-w-0 flex-1 basis-40">
          <div className="line-clamp-2 text-[15.5px] leading-snug font-semibold sm:text-[17px]">
            {!solo && artist && !c.festival ? (
              <Link href={`/artist/${artist.slug}`} className="hover:underline">
                {head}
              </Link>
            ) : (
              head
            )}
          </div>
          {c.festival && names.length ? (
            <div className="truncate text-[13px] text-muted">
              {names.slice(0, 4).join(", ")}
              {names.length > 4 ? ` +${names.length - 4}` : ""}
            </div>
          ) : null}
          <div className="line-clamp-2 text-[13px] leading-snug text-muted">{where}</div>
        </div>
        <a
          href={c.url}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={`${c.tickets ? t("concerts.tickets") : t("concerts.details")}: ${head}, ${p.day} ${p.monthLong}`}
          className={cn(
            "inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13.5px] font-bold transition-colors",
            c.tickets
              ? "bg-accent text-on-accent hover:brightness-110"
              : "border border-line-strong text-fg-2 hover:border-fg hover:text-fg",
          )}
        >
          {c.tickets ? <TicketIcon className="size-4" /> : null}
          {c.tickets
            ? from
              ? t("concerts.from", { price: from })
              : t("concerts.tickets")
            : t("concerts.details")}
          {c.tickets ? null : <ArrowUpRight className="size-4" />}
        </a>
      </div>
    </li>
  );
}
