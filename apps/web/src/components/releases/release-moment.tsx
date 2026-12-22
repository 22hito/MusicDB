"use client";
/** Коли саме вийде реліз: день, година й чий це час. Джерела знають лише день, тому це сказано прямо. */
import type { Announcement } from "@musicdb/contracts/client";
import { Info } from "lucide-react";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";
import { useNow } from "@/lib/use-now";
import { deviceZone, zoneLabel } from "@/lib/zone";
import { formatLongDate, localDate } from "./dates";

export function ReleaseMoment({
  a,
  explain = false,
  className,
}: {
  a: Pick<Announcement, "releaseDate" | "datePrecision" | "status">;
  /** Додати пояснення, звідки година. */
  explain?: boolean;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const now = useNow(60_000);
  const exact = a.datePrecision === "day";
  const ahead = now === null || localDate(a.releaseDate).getTime() > now;
  if (!exact)
    return (
      <p className={cn("text-[14px] text-muted", className)}>
        {formatLongDate(a.releaseDate, locale, a.datePrecision)}, {t("releases.monthOnlyShort")}
      </p>
    );
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "long" }).format(localDate(a.releaseDate));
  const zone = now === null ? null : zoneLabel(deviceZone(), locale, localDate(a.releaseDate));
  return (
    <div className={cn("text-[14px]", className)}>
      <p className="text-fg-2">
        {formatLongDate(a.releaseDate, locale)}, {weekday}
        {a.status === "upcoming" && ahead ? (
          <>
            , <span className="font-semibold text-fg tabular-nums">00:00</span>{" "}
            <span className="text-muted">
              {t("releases.yourTime")}
              {zone ? ` (${zone})` : ""}
            </span>
          </>
        ) : null}
      </p>
      {explain && a.status === "upcoming" ? (
        <p className="mt-2 flex max-w-prose gap-2 text-[13px] leading-snug text-muted">
          <Info className="mt-0.5 size-4 shrink-0 text-moon" aria-hidden />
          {ahead ? t("releases.midnightNote") : t("releases.arrivingNote")}
        </p>
      ) : null}
    </div>
  );
}
