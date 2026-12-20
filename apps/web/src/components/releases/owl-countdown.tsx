"use client";
/**
 * Відлік до релізу — очима сови. Ліве око — дні, праве — години (у день виходу: години й хвилини).
 * Кільце навколо зіниці — скільки ще чекати; повіки кліпають. Дата відома лише приблизно — сова дрімає
 * (повіки напівопущені, у зіницях «?»). Реліз вийшов — очі широко відкриті.
 */
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";
import { localDate } from "./dates";

function useNow(intervalMs: number) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function remaining(date: string, now: number) {
  const ms = Math.max(0, localDate(date).getTime() - now);
  return {
    ms,
    days: Math.floor(ms / 86_400_000),
    hours: Math.floor((ms % 86_400_000) / 3_600_000),
    minutes: Math.floor((ms % 3_600_000) / 60_000),
  };
}

const C = 2 * Math.PI * 40;

function Eye({ cx, value, label, fraction }: { cx: number; value: string; label: string; fraction: number }) {
  return (
    <g>
      <circle
        cx={cx}
        cy={60}
        r={50}
        style={{ fill: "color-mix(in srgb, var(--n-accent) 22%, transparent)" }}
      />
      <circle cx={cx} cy={60} r={40} fill="none" strokeWidth={7} style={{ stroke: "var(--n-surface-3)" }} />
      <circle
        className="owl-eye-ring"
        cx={cx}
        cy={60}
        r={40}
        fill="none"
        strokeWidth={7}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - Math.min(1, Math.max(0.02, fraction)))}
        transform={`rotate(-90 ${cx} 60)`}
        style={{ stroke: "var(--color-moon)" }}
      />
      <circle cx={cx} cy={60} r={33} style={{ fill: "var(--n-bg)" }} />
      <circle cx={cx + 20} cy={38} r={3.2} style={{ fill: "var(--n-text)", opacity: 0.7 }} />
      <text
        x={cx}
        y={value.length > 2 ? 67 : 69}
        textAnchor="middle"
        className="cond"
        style={{ fill: "var(--n-text)", fontSize: value.length > 2 ? 24 : 30, fontWeight: 600 }}
      >
        {value}
      </text>
      <text
        x={cx}
        y={84}
        textAnchor="middle"
        className="cond"
        style={{ fill: "var(--n-text-muted)", fontSize: 10, letterSpacing: "0.12em" }}
      >
        {label.toUpperCase()}
      </text>
      {/* Повіка: колір «пір'я», опускається згори. */}
      <rect
        className="owl-lid"
        x={cx - 41}
        y={19}
        width={82}
        height={82}
        rx={41}
        style={{ fill: "color-mix(in srgb, var(--n-accent) 55%, var(--n-surface-2))" }}
      />
    </g>
  );
}

export function OwlCountdown({
  date,
  precision = "day",
  released = false,
  className,
  title,
}: {
  date: string;
  precision?: "day" | "month" | "year";
  released?: boolean;
  className?: string;
  title?: string;
}) {
  const { t } = useI18n();
  const now = useNow(30_000);
  const r = now ? remaining(date, now) : null;
  const sleeping = precision !== "day" && !released;
  const out = released || (r !== null && r.ms === 0 && precision === "day");

  let left = { value: "·", label: t("releases.days"), fraction: 0.5 };
  let right = { value: "·", label: t("releases.hours"), fraction: 0.5 };
  if (sleeping) {
    left = { value: "?", label: t("releases.days"), fraction: 0.15 };
    right = { value: "?", label: t("releases.hours"), fraction: 0.15 };
  } else if (out) {
    left = { value: "!", label: "", fraction: 1 };
    right = { value: "!", label: "", fraction: 1 };
  } else if (r) {
    if (r.days > 0) {
      left = { value: String(r.days), label: t("releases.days"), fraction: Math.min(1, r.days / 60) };
      right = { value: String(r.hours), label: t("releases.hours"), fraction: r.hours / 24 };
    } else {
      left = { value: String(r.hours), label: t("releases.hours"), fraction: r.hours / 24 };
      right = { value: String(r.minutes), label: t("releases.minutes"), fraction: r.minutes / 60 };
    }
  }

  return (
    <svg
      viewBox="0 0 220 128"
      className={cn("owl-eyes block", className)}
      data-sleep={sleeping || undefined}
      role="img"
      aria-label={title ?? `${left.value} ${left.label} ${right.value} ${right.label}`}
    >
      {/* Пір'яні «вушка» над очима. */}
      <path
        d="M22 20 L44 6 L48 26 Z"
        style={{ fill: "color-mix(in srgb, var(--n-accent) 45%, transparent)" }}
      />
      <path
        d="M198 20 L176 6 L172 26 Z"
        style={{ fill: "color-mix(in srgb, var(--n-accent) 45%, transparent)" }}
      />
      <Eye cx={58} {...left} />
      <Eye cx={162} {...right} />
      <path d="M102 86 L118 86 L110 102 Z" style={{ fill: "var(--n-accent)" }} />
    </svg>
  );
}

/** Короткий підпис відліку: «Сьогодні», «Завтра», «через 5 днів», «березень 2027». */
export function useCountdownLabel() {
  const { t, locale } = useI18n();
  return (date: string, precision: "day" | "month" | "year" = "day", days?: number) => {
    if (precision === "year") return localDate(date).getFullYear().toString();
    if (precision === "month")
      return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(localDate(date));
    const n = days ?? 0;
    if (n <= 0) return t("releases.today");
    if (n === 1) return t("releases.tomorrow");
    return t("releases.inDays", { count: n });
  };
}
