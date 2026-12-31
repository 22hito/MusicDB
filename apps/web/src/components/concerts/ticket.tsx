"use client";
import { type Concert, endpoints } from "@musicdb/contracts/client";
import { useEndpoint } from "@musicdb/sdk/react";
import { ArrowUpRight, ChevronDown, Ticket as TicketIcon } from "lucide-react";
import { useId, useState } from "react";
import { dayParts, daySpan, weekdaySpan } from "@/components/releases/dates";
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

type Priced = { price: number | null; priceMax: number | null };

/** «899–1599 zł», «250 zł»; low — лише нижня межа. */
export function money({ price, priceMax }: Priced, currency: string | null, locale: string, low = false) {
  if (!price || !currency) return null;
  const top = !low && priceMax && priceMax > price ? priceMax : null;
  try {
    const f = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      maximumFractionDigits: 0,
    });
    return top ? f.formatRange(price, top) : f.format(price);
  } catch {
    return `${top ? `${price}–${top}` : price} ${currency}`;
  }
}

const SHOWN_NAMES = 4;

/**
 * Концерт квитком: дата на корінці, артист, місце й кнопка туди, де квитки. На сторінці артиста (solo) його ім'я
 * зайве — головним стає місто, а для фестивалю — його назва. Фестиваль показує всі свої дні, а програма на багато дат —
 * найближчу. Коли на афіші є кілька видів квитків, сеансів чи більше учасників, квиток розгортається.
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
  const [open, setOpen] = useState(false);
  const panel = useId();
  const p = dayParts(c.day, locale);
  // Кілька днів поспіль — це фестиваль; окремі покази тієї самої програми мають кожен свою дату.
  const until = c.festival || !c.options ? c.until : null;
  const last = until ? dayParts(until, locale) : null;
  const artist = c.artists[0];
  const names = c.artists.map((a) => a.name);
  const city = cityOf(c, locale) + (abroad && c.country ? `, ${countryName(c.country, locale)}` : "");
  const head = c.festival || !(artist || solo) ? c.title : solo ? city : names.slice(0, 3).join(", ");
  // Адресу афіші пишуть і замість назви місця, і разом із нею.
  const venue =
    c.venue && c.address?.includes(c.venue)
      ? c.address
      : [c.venue, c.address].filter((x, k) => x && !(k && c.venue?.includes(x))).join(", ");
  const doors = c.doors && c.doors !== c.time ? t("concerts.doors", { time: c.doors }) : null;
  const where = [head === city ? null : city, venue, c.time, doors].filter(Boolean).join(" · ");
  // Варіантів кілька — «від» найдешевшого, а решту видно в розгорнутому квитку; один — одразу від і до.
  const range = c.options > 1 ? null : c.priceMax && money(c, c.currency, locale);
  const from = money(c, c.currency, locale, true);
  const acts = Math.max(c.acts, names.length);
  const more =
    c.options > 1
      ? c.festival
        ? t("concerts.kinds", { count: c.options })
        : c.dates > 1 && c.until
          ? t("concerts.moreDays", { count: c.dates - 1, date: daySpan(c.until, null, locale) })
          : t("concerts.shows", { count: c.options })
      : acts > (c.festival ? SHOWN_NAMES : Math.min(names.length, 3))
        ? t("concerts.acts", { count: acts })
        : null;
  return (
    <li className="min-w-0">
      <div className="ticket flex min-w-0 items-stretch rounded-xl bg-surface-1 transition-colors hover:bg-surface-2">
        <div className="ticket-stub flex shrink-0 flex-col items-center justify-center leading-none">
          {last ? (
            <>
              <span className="cond text-[24px] font-semibold tracking-tight whitespace-nowrap sm:text-[34px]">
                {p.day}–{last.day}
              </span>
              <span className="mt-1 text-center text-[12px] leading-tight font-semibold text-muted">
                {p.month === last.month ? p.month : `${p.month} – ${last.month}`}
                <br />
                {weekdaySpan(c.day, until, locale)}
              </span>
            </>
          ) : (
            <>
              <span className="cond text-[34px] font-semibold tracking-tight sm:text-[46px]">{p.day}</span>
              <span className="mt-1 text-[12px] font-semibold text-muted">
                {p.month}, {p.weekday}
              </span>
            </>
          )}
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
                {names.slice(0, SHOWN_NAMES).join(", ")}
                {acts > SHOWN_NAMES ? ` +${acts - Math.min(names.length, SHOWN_NAMES)}` : ""}
              </div>
            ) : null}
            <div className="line-clamp-2 text-[13px] leading-snug text-muted">{where}</div>
            {more ? (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panel}
                onClick={() => setOpen(!open)}
                className="-mb-1.5 inline-flex items-center gap-1 py-1.5 text-[13px] font-bold text-fg-2 hover:text-fg"
              >
                {more}
                <ChevronDown
                  className={cn("size-4 transition-transform", open && "rotate-180")}
                  aria-hidden
                />
              </button>
            ) : null}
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
                ? (range ?? t("concerts.from", { price: from }))
                : t("concerts.tickets")
              : t("concerts.details")}
            {c.tickets ? null : <ArrowUpRight className="size-4" />}
          </a>
        </div>
      </div>
      {open ? <Everything id={panel} c={c} /> : null}
    </li>
  );
}

const SHOWN_OPTIONS = 12;

/** Розгорнутий квиток: кожен сеанс чи вид квитка зі своєю ціною й усі учасники. */
function Everything({ id, c }: { id: string; c: Concert }) {
  const { t, locale } = useI18n();
  const [all, setAll] = useState(false);
  const { data, error } = useEndpoint(endpoints.concerts.detail, { params: { id: c.id } });
  const options = data?.options ?? [];
  return (
    <div
      id={id}
      className="mt-1 grid gap-4 rounded-xl bg-surface-1 px-3.5 py-3.5 sm:px-5"
      aria-busy={!data && !error}
    >
      {error ? <p className="text-[14px] text-muted">{t("common.error")}</p> : null}
      {!data && !error ? <div className="skeleton h-24 rounded-lg" /> : null}
      {options.length ? (
        <ul className="divide-y divide-line">
          {(all ? options : options.slice(0, SHOWN_OPTIONS)).map((o) => {
            const cost = o.tickets
              ? (money(o, c.currency, locale) ?? t("concerts.tickets"))
              : t("concerts.soldOut");
            return (
              <li key={`${o.day}${o.until}${o.time}${o.url}${o.price}`}>
                <a
                  href={o.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="group flex min-h-11 items-center gap-3 py-2 text-[14px]"
                >
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="font-semibold">{daySpan(o.day, o.until, locale)}</span>
                    <span className="text-muted">, {weekdaySpan(o.day, o.until, locale)}</span>
                    <span className="block text-[13px] text-muted">
                      {[o.time, o.doors && o.doors !== o.time ? t("concerts.doors", { time: o.doors }) : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 tabular-nums font-bold",
                      !o.tickets && "font-semibold text-muted",
                    )}
                  >
                    {cost}
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 text-muted group-hover:text-fg" aria-hidden />
                </a>
              </li>
            );
          })}
        </ul>
      ) : null}
      {options.length > SHOWN_OPTIONS && !all ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="justify-self-start text-[13px] font-bold text-muted hover:text-fg"
        >
          {t("concerts.allOptions", { count: options.length })}
        </button>
      ) : null}
      {data && data.lineup.length > 1 ? (
        <p className="text-[14px] leading-relaxed text-muted">
          {data.lineup.map((a, i) => (
            <span key={a.name}>
              {i ? ", " : ""}
              {a.slug ? (
                <Link
                  href={`/artist/${a.slug}`}
                  className="font-semibold text-fg-2 hover:text-fg hover:underline"
                >
                  {a.name}
                </Link>
              ) : (
                a.name
              )}
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}
