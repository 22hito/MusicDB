"use client";
/** Анонси: обкладинка (або місячний дуотон фото виконавця), кнопка «Нагадати», картка й афішний рядок. */
import type { Announcement } from "@musicdb/contracts/client";
import { useRemindAnnouncement } from "@musicdb/sdk/react";
import { BellPlus, BellRing, Disc3 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Cover } from "@/components/ui/cover";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";
import { sized } from "@/lib/image";
import { useAuthGate } from "@/lib/use-auth-gate";
import { dayParts, daysUntil } from "./dates";
import { useCountdownLabel } from "./owl-countdown";

export const announcementHref = (a: Pick<Announcement, "id" | "release">) =>
  a.release ? `/album/${a.release.id}` : `/releases/upcoming/${a.id}`;

/** Обкладинка анонсу; поки її немає — фото виконавця в місячному дуотоні з назвою поверх. */
export function AnnouncementCover({
  a,
  size,
  className,
  rounded = "md",
}: {
  a: Announcement;
  size: number;
  className?: string;
  rounded?: "md" | "lg" | "none";
}) {
  const radius = rounded === "none" ? "" : rounded === "lg" ? "rounded-lg" : "rounded-md";
  if (a.coverUrl)
    return (
      <Cover src={a.coverUrl} alt={a.title} size={size} seed={a.id} rounded={rounded} className={className} />
    );
  const photo = sized(a.artistImage, size);
  return (
    <div
      className={cn("duotone grain aspect-square", radius, className)}
      data-tone="moon"
      role="img"
      aria-label={a.title}
    >
      {photo ? (
        <img src={photo} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
      ) : null}
      <div className="absolute inset-0 z-[2] flex flex-col justify-end p-[9%]">
        <span className="kicker text-[10px] text-white/80">{a.artistCredit}</span>
        <span className="serif-title line-clamp-3 text-[clamp(13px,4.5cqw,22px)] leading-tight text-white">
          {a.title}
        </span>
      </div>
      {!photo ? <Disc3 className="absolute top-[12%] right-[12%] z-[2] size-6 text-white/50" /> : null}
    </div>
  );
}

export function RemindButton({
  a,
  size = "md",
  className,
}: {
  a: Announcement;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const { t } = useI18n();
  const gate = useAuthGate();
  const remind = useRemindAnnouncement();
  const [on, setOn] = useState(!!a.viewer?.reminded);
  useEffect(() => setOn(!!a.viewer?.reminded), [a.viewer?.reminded]);
  if (a.status !== "upcoming") return null;
  const toggle = gate(() => {
    const next = !on;
    setOn(next);
    remind.mutate(
      { id: a.id, remind: next },
      {
        onSuccess: () => toast(next ? t("releases.remindedToast") : t("releases.unremindedToast")),
        onError: () => setOn(!next),
      },
    );
  });
  const Icon = on ? BellRing : BellPlus;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle();
      }}
      aria-pressed={on}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-all duration-200 active:scale-95",
        size === "sm" && "h-8 px-3 text-[12.5px]",
        size === "md" && "h-10 px-4 text-[13.5px]",
        size === "lg" && "h-12 px-6 text-[15px]",
        on
          ? "bg-[color-mix(in_srgb,var(--color-moon)_22%,transparent)] text-moon ring-1 ring-moon/50"
          : "border border-line-strong text-fg hover:border-moon hover:text-moon",
        className,
      )}
    >
      <Icon className={cn("size-4", on && "animate-pop")} />
      {on ? t("releases.reminded") : t("releases.remind")}
    </button>
  );
}

/** Афішний рядок (як дати туру на сторінці гурту): велике число дня, обкладинка, назва, відлік. */
export function DateRow({ a, index, compact }: { a: Announcement; index?: number; compact?: boolean }) {
  const { t, locale } = useI18n();
  const label = useCountdownLabel();
  const p = dayParts(a.releaseDate, locale);
  const days = daysUntil(a.releaseDate);
  const exact = a.datePrecision === "day";
  return (
    <Link
      href={announcementHref(a)}
      className={cn(
        "date-row group relative grid items-center gap-3 border-b border-line/60 px-2 py-3",
        compact ? "grid-cols-[56px_1fr]" : "grid-cols-[64px_56px_1fr]",
        !compact && "sm:grid-cols-[92px_72px_1fr_auto] sm:gap-5 sm:px-4 sm:hover:bg-surface-1/60",
      )}
      style={index !== undefined ? { animationDelay: `${Math.min(index, 12) * 40}ms` } : undefined}
    >
      <div className={cn("date-num cond flex flex-col leading-none", compact && "hidden")}>
        {exact ? (
          <>
            <span className={cn("text-[38px] font-semibold tracking-tight", !compact && "sm:text-[52px]")}>
              {p.day}
            </span>
            <span className="kicker mt-1 text-[11px] text-muted">
              {p.month} · {p.weekday}
            </span>
          </>
        ) : (
          <>
            <span className="text-[26px] font-semibold capitalize">{p.month}</span>
            <span className="kicker mt-1 text-[11px] text-muted">{p.year}</span>
          </>
        )}
      </div>
      <div className={cn("date-cover w-14", !compact && "sm:w-[72px]")}>
        <AnnouncementCover a={a} size={144} className="w-full shadow-[0_10px_24px_-12px_rgba(0,0,0,0.9)]" />
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="kicker text-[10.5px] text-moon">{t(`release.${a.type}`)}</span>
          <span className="kicker text-[10.5px] text-subtle">·</span>
          <span className="kicker text-[10.5px] text-subtle">
            {exact ? label(a.releaseDate, "day", days) : t("releases.monthOnlyShort")}
          </span>
        </div>
        <div className={cn("truncate text-[15px] font-semibold", !compact && "sm:text-[17px]")}>
          {a.title}
        </div>
        <div className="truncate text-[13px] text-muted">{a.artistCredit}</div>
      </div>
      <div
        className={cn(
          "flex items-center justify-end gap-3",
          compact ? "col-span-2" : "col-span-3 sm:col-span-1",
        )}
      >
        {a.reminderCount > 0 ? (
          <span className={cn("hidden text-[12px] text-subtle", !compact && "sm:inline")}>
            {t("releases.waiting", { count: a.reminderCount })}
          </span>
        ) : null}
        <RemindButton a={a} size="sm" />
      </div>
    </Link>
  );
}

/** Вертикальна картка анонсу для полиць: обкладинка з «місячною» датою-печаткою. */
export function AnnouncementCard({ a }: { a: Announcement }) {
  const { t, locale } = useI18n();
  const label = useCountdownLabel();
  const p = dayParts(a.releaseDate, locale);
  const exact = a.datePrecision === "day";
  return (
    <Link href={announcementHref(a)} className="group relative flex min-w-0 flex-col gap-2.5 p-2.5 sm:p-3">
      <div className="relative [container-type:inline-size]">
        <AnnouncementCover
          a={a}
          size={300}
          className="w-full shadow-[0_10px_28px_-12px_rgba(0,0,0,0.8)] transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-translate-y-1 group-hover:rotate-[-1.5deg]"
        />
        <div className="cond absolute -bottom-2 left-2 flex items-baseline gap-1 rounded-md bg-bg/90 px-2 py-1 leading-none shadow-lg ring-1 ring-moon/40 backdrop-blur">
          {exact ? (
            <>
              <span className="text-[20px] font-semibold text-moon">{p.day}</span>
              <span className="kicker text-[10px] text-muted">{p.month}</span>
            </>
          ) : (
            <span className="kicker text-[11px] text-moon">{p.monthLong}</span>
          )}
        </div>
      </div>
      <div className="min-w-0 px-0.5 pt-1.5">
        <div className="truncate text-[14.5px] font-semibold transition-colors group-hover:text-moon">
          {a.title}
        </div>
        <div className="truncate text-[12.5px] text-muted">
          {a.artistCredit} ·{" "}
          {exact ? label(a.releaseDate, "day", daysUntil(a.releaseDate)) : t("releases.soon")}
        </div>
      </div>
    </Link>
  );
}
