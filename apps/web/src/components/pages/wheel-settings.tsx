"use client";
/** Вікна колеса: які жанри на ньому, скільки їх і гра на вибування. Вантажиться, коли його відкрили. */
import type { Genre } from "@musicdb/contracts/client";
import { Check, Search } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { FamilyLite } from "@/atlas/family-list";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { GenreName, useGenreName } from "@/lib/genre-name";
import { useT } from "@/lib/i18n";
import { COUNTS, MIN_ON_WHEEL, type WheelSettings } from "./wheel-store";

export default function WheelSettingsDialogs({
  view,
  onView,
  settings,
  update,
  onEliminate,
  locked,
  families,
  genres,
}: {
  view: "settings" | "genres" | null;
  onView: (v: "settings" | "genres" | null) => void;
  settings: WheelSettings;
  /** Змінює склад колеса. */
  update: (patch: Partial<WheelSettings>) => void;
  onEliminate: (on: boolean) => void;
  locked: boolean;
  families: FamilyLite[];
  genres: Genre[];
}) {
  const t = useT();
  return (
    <>
      <Dialog
        open={view === "settings"}
        onOpenChange={(o) => onView(o ? "settings" : null)}
        title={t("wheel.settings")}
        className="max-w-[560px]"
      >
        <fieldset disabled={locked} className="space-y-7">
          <div>
            <h3 className="mb-3 text-[16px] font-semibold">{t("wheel.which")}</h3>
            <div className="flex flex-wrap gap-2">
              <Chip on={settings.mode === "random"} onClick={() => update({ mode: "random" })}>
                {t("wheel.anyGenres")}
              </Chip>
              {families.map((f) => (
                <Chip
                  key={f.slug}
                  on={settings.mode === "family" && settings.family === f.slug}
                  onClick={() => update({ mode: "family", family: f.slug })}
                >
                  {f.name}
                </Chip>
              ))}
              <Chip on={settings.mode === "custom"} onClick={() => onView("genres")}>
                {t("wheel.modeCustom")}
              </Chip>
            </div>
          </div>
          {settings.mode === "custom" ? null : (
            <div>
              <h3 className="mb-3 text-[16px] font-semibold">{t("wheel.howMany")}</h3>
              <div className="grid grid-cols-3 gap-2">
                {COUNTS.map((n) => (
                  <Chip
                    key={n}
                    on={settings.count === n}
                    onClick={() => update({ count: n })}
                    className="h-14 text-[22px] font-bold"
                  >
                    {n}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-surface-3 p-4">
            <span>
              <span className="block text-[16px] font-semibold">{t("wheel.knockout")}</span>
              <span className="block text-[14.5px] text-muted">{t("wheel.knockoutHint")}</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              aria-checked={settings.eliminate}
              checked={settings.eliminate}
              onChange={(e) => onEliminate(e.target.checked)}
              className="wheel-switch"
            />
          </label>
          <Button size="lg" className="w-full" onClick={() => onView(null)}>
            {t("common.done")}
          </Button>
        </fieldset>
      </Dialog>
      <GenrePicker
        open={view === "genres"}
        onOpenChange={(o) => onView(o ? "genres" : null)}
        genres={genres}
        selected={settings.custom}
        onChange={(custom) => update({ custom, mode: custom.length ? "custom" : "random" })}
      />
    </>
  );
}

function Chip({
  on,
  onClick,
  className,
  children,
}: {
  on: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "h-11 rounded-full px-4 text-[15px] font-medium transition-[background-color,scale] active:scale-[0.97] disabled:opacity-50",
        on ? "bg-accent text-on-accent" : "bg-surface-3 text-fg hover:bg-line-strong",
        className,
      )}
    >
      {children}
    </button>
  );
}

function GenrePicker({
  open,
  onOpenChange,
  genres,
  selected,
  onChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  genres: Genre[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const genreLabel = useGenreName();
  const t = useT();
  const [q, setQ] = useState("");
  const set = new Set(selected);
  const needle = q.trim().toLowerCase();
  const shown = genres.filter(
    (g) => g.name.toLowerCase().includes(needle) || genreLabel(g.name).toLowerCase().includes(needle),
  );
  const toggle = (id: string) => onChange(set.has(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("wheel.pickTitle")}
      description={t("wheel.customEmpty")}
    >
      <label className="relative mb-3 block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("wheel.searchGenre")}
          className="h-10 w-full rounded-full border border-line bg-surface-3 pr-3 pl-9 text-sm outline-none focus:border-accent"
        />
      </label>
      <ul className="scroll-area -mx-2 max-h-[46vh] overflow-y-auto">
        {shown.map((g) => (
          <li key={g.id}>
            <button
              type="button"
              onClick={() => toggle(g.id)}
              className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-surface-3"
            >
              <span
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors",
                  set.has(g.id) ? "border-accent bg-accent text-on-accent" : "border-line-strong",
                )}
              >
                {set.has(g.id) ? <Check className="size-3.5" strokeWidth={3} /> : null}
              </span>
              <span className="flex-1 truncate">
                <GenreName name={g.name} />
              </span>
              <span className="text-xs text-subtle tabular-nums">{g.trackCount}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-between gap-2">
        <span className={cn("text-sm", selected.length < MIN_ON_WHEEL ? "text-warning" : "text-muted")}>
          {t("wheel.selected", { count: selected.length })}
        </span>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => onChange([])}>
            {t("wheel.clear")}
          </Button>
          <Button size="sm" onClick={() => onOpenChange(false)} disabled={selected.length < MIN_ON_WHEEL}>
            {t("common.done")}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
