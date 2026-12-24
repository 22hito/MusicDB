"use client";
/** Поле відповіді з підказками й перелік зроблених спроб — спільні для «Пісні дня» та вільної гри. */
import type { DailySong } from "@musicdb/groove";
import { DAILY_SECONDS } from "@musicdb/groove/clock";
import { Search, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import type { Try } from "@/lib/daily";
import { useT } from "@/lib/i18n";
import { latin } from "@/lib/latin";

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’"“”().,!?&-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
type Indexed = { song: DailySong; title: string; artist: string };
const indexes = new WeakMap<readonly DailySong[], Indexed[]>();
function indexOf(songs: readonly DailySong[]): Indexed[] {
  let index = indexes.get(songs);
  if (!index) {
    index = songs.map((song) => ({ song, title: plain(song.title), artist: plain(song.artist) }));
    indexes.set(songs, index);
  }
  return index;
}

function find(songs: readonly DailySong[], query: string): DailySong[] {
  const q = plain(query);
  if (q.length < 2) return [];
  // «Океан Ельзи» і «Okean Elzy» — той самий гурт: шукаємо й за латинським написанням.
  const forms = [q, latin(q)].map((x) => x.split(" "));
  return indexOf(songs)
    .filter((x) => forms.some((words) => words.every((w) => x.title.includes(w) || x.artist.includes(w))))
    .sort((a, b) => Number(b.title.startsWith(q)) - Number(a.title.startsWith(q)))
    .slice(0, 7)
    .map((x) => x.song);
}

export function GuessForm({
  songs,
  onGuess,
  onSkip,
  busy,
  step,
}: {
  songs: readonly DailySong[];
  onGuess: (s: DailySong) => void;
  onSkip: () => void;
  busy: boolean;
  step: number;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<DailySong | null>(null);
  const [active, setActive] = useState(0);
  const listId = useId();
  const hits = useMemo(() => (picked ? [] : find(songs, query)), [songs, query, picked]);
  const pick = (s: DailySong) => {
    setPicked(s);
    setQuery(`${s.artist} — ${s.title}`);
  };
  const next = DAILY_SECONDS[step + 1];

  return (
    <form
      className="mt-6 w-full"
      onSubmit={(e) => {
        e.preventDefault();
        if (picked) onGuess(picked);
        else if (hits[active]) pick(hits[active]);
      }}
    >
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-white/60" />
        <input
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={hits.length ? `${listId}-${active}` : undefined}
          aria-label={t("daily.placeholder")}
          placeholder={t("daily.placeholder")}
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPicked(null);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (!hits.length || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
            e.preventDefault();
            setActive((i) => (i + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length);
          }}
          className="h-14 w-full rounded-2xl bg-white/12 pr-11 pl-12 text-[17px] font-medium text-white outline-none placeholder:text-white/55 focus:bg-white/16 focus:ring-2 focus:ring-white/70"
        />
        {query ? (
          <button
            type="button"
            aria-label={t("common.close")}
            onClick={() => {
              setQuery("");
              setPicked(null);
            }}
            className="absolute top-1/2 right-2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-white/70 hover:text-white"
          >
            <X className="size-5" />
          </button>
        ) : null}
      </div>
      {hits.length ? (
        <div id={listId} role="listbox" className="mt-2 overflow-hidden rounded-2xl bg-black/45 py-1.5">
          {hits.map((s, i) => (
            <button
              key={s.id}
              id={`${listId}-${i}`}
              type="button"
              role="option"
              aria-selected={i === active}
              tabIndex={-1}
              onClick={() => pick(s)}
              className={cn(
                "flex w-full items-baseline gap-2.5 px-4 py-2.5 text-left hover:bg-white/12",
                i === active && "bg-white/10",
              )}
            >
              <span className="truncate text-[15.5px] font-semibold">{s.title}</span>
              <span className="truncate text-[13.5px] text-white/65">{s.artist}</span>
            </button>
          ))}
        </div>
      ) : query.trim().length > 2 && !picked ? (
        <p className="mt-3 px-1 text-[14.5px] text-white/70">{t("daily.nothing")}</p>
      ) : null}
      <div className="mt-3 flex gap-2.5">
        <button
          type="button"
          onClick={onSkip}
          disabled={busy}
          className="h-13 flex-1 rounded-full bg-white/12 px-4 text-[15.5px] font-semibold whitespace-nowrap transition-[background-color,transform] hover:bg-white/20 active:scale-[0.97]"
        >
          {next ? t("daily.skip") : t("daily.giveUp")}
          {next ? (
            <span className="ml-1.5 font-normal text-white/65">
              {t("daily.more", { n: next - DAILY_SECONDS[step]! })}
            </span>
          ) : null}
        </button>
        <button
          type="submit"
          disabled={!picked || busy}
          className="h-13 flex-1 rounded-full bg-white px-4 text-[15.5px] font-bold text-black transition-[opacity,transform] active:scale-[0.97] disabled:opacity-35"
        >
          {t("daily.check")}
        </button>
      </div>
    </form>
  );
}

export function Tries({ tries, songs }: { tries: Try[]; songs: readonly DailySong[] }) {
  const t = useT();
  if (!tries.length) return null;
  return (
    <ol className="mt-6 w-full space-y-1.5">
      {tries.map((x, i) => {
        const song = x.songId ? songs.find((s) => s.id === x.songId) : null;
        return (
          <li
            key={i}
            className="flex min-h-11 items-center gap-3 rounded-xl bg-white/8 px-3.5 py-2 text-[15px]"
          >
            <span
              className={cn("daily-mark size-3 shrink-0 rounded-full", `daily-mark-${x.mark}`)}
              aria-hidden
            />
            <span className={cn("min-w-0 flex-1 truncate", !song && "text-white/60")}>
              {song ? `${song.artist} — ${song.title}` : t("daily.skipped")}
            </span>
            {x.mark === "near" || x.mark === "genre" ? (
              <span className="shrink-0 text-[13px] font-semibold text-white/80">
                {x.mark === "near" ? t("daily.sameArtist") : t("daily.sameGenre")}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
