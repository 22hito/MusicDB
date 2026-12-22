"use client";
/**
 * Список вибору сайту замість системного <select>: той малює браузер, і на темних сторінках його текст
 * ставав чорним на чорному. Довгий список має пошук; стрілки, Enter і Esc працюють з клавіатури.
 */
import { Check, ChevronDown, Search } from "lucide-react";
import { Popover } from "radix-ui";
import { type KeyboardEvent, type ReactNode, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

export type PickerOption<T extends string> = {
  value: T;
  label: string;
  /** Дрібний підпис праворуч: кількість тощо. */
  hint?: string;
  /** Заголовок групи — показується перед першим пунктом із ним. */
  group?: string;
};

const SEARCH_FROM = 14;

export function Picker<T extends string>({
  value,
  options,
  onChange,
  label,
  placeholder,
  tone = "surface",
  className,
  align = "start",
  icon,
}: {
  value: T;
  options: PickerOption<T>[];
  onChange: (v: T) => void;
  /** Назва для читачів екрана. */
  label: string;
  /** Що написати на кнопці, коли жоден пункт не обрано. */
  placeholder?: string;
  /** surface — на звичайному тлі; stage — на темній кольоровій сцені; headline — слово у великому заголовку. */
  tone?: "surface" | "stage" | "headline";
  className?: string;
  align?: "start" | "center" | "end";
  icon?: ReactNode;
}) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const searchable = options.length >= SEARCH_FROM;
  const needle = q.trim().toLowerCase();
  const shown = useMemo(
    () => (needle ? options.filter((o) => o.label.toLowerCase().includes(needle)) : options),
    [options, needle],
  );
  const current = options.find((o) => o.value === value);

  const reveal = (i: number, block: ScrollLogicalPosition = "nearest") =>
    requestAnimationFrame(() => list.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block }));
  const toggle = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    setQ("");
    const at = Math.max(
      0,
      options.findIndex((o) => o.value === value),
    );
    setActive(at);
    reveal(at, "center");
  };
  const pick = (o: PickerOption<T> | undefined) => {
    if (!o) return;
    setOpen(false);
    if (o.value !== value) onChange(o.value);
  };
  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: shown.length - 1 }[e.key];
    if (to !== undefined && !(searchable && (e.key === "Home" || e.key === "End"))) {
      e.preventDefault();
      const next = Math.max(0, Math.min(shown.length - 1, to));
      setActive(next);
      reveal(next);
    } else if (e.key === "Enter" || (e.key === " " && !searchable)) {
      e.preventDefault();
      pick(shown[active]);
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      <Popover.Trigger
        aria-label={`${label}: ${current?.label ?? placeholder ?? ""}`}
        className={cn(
          "inline-flex min-w-0 items-center outline-offset-2",
          tone === "headline"
            ? "max-w-full text-left underline decoration-fg/30 decoration-[0.05em] underline-offset-[0.16em] transition-[text-decoration-color] hover:decoration-accent data-[state=open]:decoration-accent"
            : "h-11 gap-2 rounded-full px-4 text-[14.5px] font-semibold whitespace-nowrap transition-[background-color,scale] active:scale-[0.98]",
          tone === "stage" && "bg-black/30 text-white hover:bg-black/45 data-[state=open]:bg-black/50",
          tone === "surface" && "bg-surface-2 text-fg hover:bg-surface-3 data-[state=open]:bg-surface-3",
          className,
        )}
      >
        {icon}
        {tone === "headline" ? (
          // Стрілка — частина тексту: у довгій назві переноситься разом з останнім словом.
          <span>
            {current?.label ?? placeholder}
            <ChevronDown
              className="ml-[0.14em] inline size-[0.42em] align-middle text-accent"
              strokeWidth={3}
              aria-hidden
            />
          </span>
        ) : (
          <>
            <span className="min-w-0 truncate first-letter:uppercase">{current?.label ?? placeholder}</span>
            <ChevronDown className="size-4 shrink-0 opacity-70" aria-hidden />
          </>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={8}
          collisionPadding={12}
          onKeyDown={onKey}
          onOpenAutoFocus={(e) => {
            if (searchable) return;
            e.preventDefault();
            list.current?.focus();
          }}
          className="z-[70] flex max-h-[min(420px,var(--radix-popover-content-available-height))] w-max max-w-[min(340px,calc(100vw-24px))] min-w-[max(200px,var(--radix-popover-trigger-width))] origin-[var(--radix-popover-content-transform-origin)] animate-fade-in flex-col overflow-hidden rounded-2xl bg-elevated text-fg shadow-[0_24px_60px_-16px_rgb(0_0_0/0.7)] ring-1 ring-line-strong"
        >
          {searchable ? (
            <label className="relative block border-b border-line">
              <Search
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                placeholder={t("common.search")}
                aria-label={t("common.search")}
                aria-controls={id}
                autoComplete="off"
                className="h-12 w-full bg-transparent pr-4 pl-11 text-[15px] outline-none"
              />
            </label>
          ) : null}
          <div
            ref={list}
            id={id}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={shown[active] ? `${id}-${active}` : undefined}
            className="scroll-area min-h-0 flex-1 overflow-y-auto p-1.5 outline-none"
          >
            {shown.map((o, i) => (
              <div key={o.value}>
                {o.group && o.group !== shown[i - 1]?.group ? (
                  <div className="px-3 pt-3 pb-1 text-[13px] font-semibold text-muted">{o.group}</div>
                ) : null}
                {/* biome-ignore lint/a11y/useKeyWithClickEvents: клавіатуру обробляє весь список */}
                <div
                  id={`${id}-${i}`}
                  data-i={i}
                  role="option"
                  aria-selected={o.value === value}
                  tabIndex={-1}
                  onPointerMove={() => active !== i && setActive(i)}
                  onClick={() => pick(o)}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-[15px] font-medium select-none",
                    active === i && "bg-surface-3",
                    o.value === value && "text-accent",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate first-letter:uppercase">{o.label}</span>
                  {o.hint ? <span className="text-[13px] text-muted tabular-nums">{o.hint}</span> : null}
                  {o.value === value ? <Check className="size-4 shrink-0" aria-hidden /> : null}
                </div>
              </div>
            ))}
            {shown.length ? null : (
              <p className="px-3 py-6 text-center text-[15px] text-muted">{t("catalog.nothing")}</p>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
