"use client";
/**
 * Лабораторія біту: сітка 6 × 16, темп, свінг і характер звуку. Сова після кожної зміни каже, який це жанр,
 * пояснює ознаками й підказує, чого бракує до сусіднього. Нижче — міст, що перетворює один жанр на інший.
 */
import {
  BPM_MAX,
  BPM_MIN,
  bridge,
  classify,
  cloneGroove,
  type EarSong,
  earGenre,
  emptyRow,
  encodeGroove,
  explain,
  FAR,
  type GenreId,
  type Groove,
  type Hit,
  morph,
  neighbours,
  PRESETS,
  presetById,
  ROWS,
  type Row,
} from "@musicdb/groove";
import { ArrowRight, Eraser, Headphones, Link2, Minus, Music2, Pause, Play, Plus } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { familyBySlug } from "@/atlas/data";
import { LevelSwitch } from "@/components/atlas/levels";
import { BeatEye } from "@/components/lab/owl-eyes";
import { Button } from "@/components/ui/button";
import { PageTitle, Segmented } from "@/components/ui/heading";
import Link from "@/components/ui/link";
import { playExcerpt, stopExcerpt, useExcerpt } from "@/lab/excerpt";
import { genreHue, useGenreName, useStopOnLeave, useTraitText } from "@/lab/hooks";
import { playBeat, stopBeat, updateBeat, useBeat } from "@/lab/player";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";
import { shareLink } from "@/lib/share";

const KEY = "lab";
const ROW_META: Record<Row, { label: `lab.row${string}`; color: string }> = {
  kick: { label: "lab.rowKick", color: "var(--n-accent)" },
  snare: { label: "lab.rowSnare", color: "var(--color-signal)" },
  hat: { label: "lab.rowHat", color: "var(--color-moon)" },
  perc: { label: "lab.rowPerc", color: "var(--n-accent-2)" },
  bass: { label: "lab.rowBass", color: "var(--color-signal-2)" },
  chord: { label: "lab.rowChord", color: "var(--n-success)" },
};
/** Натискання: тиша → удар → акцент → тиша. */
const CYCLE: Record<Hit, Hit> = { 0: 2, 1: 2, 2: 3, 3: 0 };

export function LabBeatView({ initial, sound }: { initial: Groove | null; sound: GenreId | null }) {
  useStopOnLeave();
  const { t, locale } = useI18n();
  const name = useGenreName();
  const [base, setBase] = useState<GenreId>(
    sound ?? (initial ? classify(initial)[0]?.preset.id : null) ?? "house",
  );
  const [groove, setGroove] = useState<Groove>(() => cloneGroove(initial ?? presetById(base)!.groove));
  const [turning, setTurning] = useState<GenreId | null>(null);
  const turn = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const playing = useBeat((s) => s.key === KEY);
  const matches = useMemo(() => classify(groove), [groove]);

  useEffect(() => () => clearInterval(turn.current), []);
  const [melody, setMelody] = useState(true);
  const loading = useBeat((s) => s.key === KEY && s.loading);
  useEffect(() => updateBeat(KEY, groove, base, melody), [groove, base, melody]);

  const play = (g = groove, from = base) => playBeat(KEY, { groove: g, base: from, melody });
  const halt = () => {
    clearInterval(turn.current);
    setTurning(null);
  };
  const edit = (patch: Partial<Groove>) => {
    halt();
    setGroove((g) => ({ ...g, ...patch }));
  };
  const load = (id: GenreId) => {
    halt();
    setBase(id);
    setGroove(cloneGroove(presetById(id)!.groove));
  };
  const toggle = (row: Row, step: number) => {
    halt();
    setGroove((g) => {
      const next = cloneGroove(g);
      next.rows[row][step] = CYCLE[next.rows[row][step]!];
      return next;
    });
  };
  /** Плавне перетворення на жанр: 16 маленьких змін за кілька секунд, щоб почути кожну. */
  const turnInto = (id: GenreId) => {
    halt();
    const from = groove;
    const to = presetById(id)!.groove;
    let k = 0;
    setTurning(id);
    if (!playing) play();
    turn.current = setInterval(() => {
      k++;
      setGroove(morph(from, to, k / 16));
      if (k === 8) setBase(id);
      if (k >= 16) halt();
    }, 380);
  };
  const copy = async () => {
    const url = `${location.origin}/lab/beat?b=${encodeGroove(groove)}&s=${base}`;
    const best = matches[0];
    if (await shareLink({ title: best ? name(best.preset.id) : t("lab.beatTitle"), url }))
      toast.success(t("lab.copied"));
  };

  const groups = useMemo(() => {
    const map = new Map<string, typeof PRESETS>();
    for (const p of PRESETS) map.set(p.family, [...(map.get(p.family) ?? []), p]);
    return [...map].map(([slug, list]) => {
      const f = familyBySlug(slug);
      return { label: (locale === "uk" ? f?.name : f?.nameEn) ?? slug, list };
    });
  }, [locale]);

  return (
    <div className="pb-14">
      <PageTitle pre={t("lab.beatPre")} accent={t("lab.beatAccent")} sub={t("lab.beatSub")} />
      <div className="grid gap-5 px-4 sm:px-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
        <section className="min-w-0 rounded-[22px] border border-line bg-surface-1/70 p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <Button
              variant="accent"
              size="lg"
              className="min-w-[9.5rem] px-6"
              onClick={() => (playing ? stopBeat() : play())}
              loading={loading}
            >
              {playing ? (
                <Pause className="size-5" fill="currentColor" />
              ) : (
                <Play className="size-5" fill="currentColor" />
              )}
              {t(playing ? "lab.stop" : "lab.play")}
            </Button>
            <label className="order-first flex min-w-0 basis-full items-center gap-2.5 text-sm text-muted sm:order-none sm:basis-auto">
              <span className="hidden xxl:inline">{t("lab.preset")}</span>
              <select
                value={base}
                onChange={(e) => load(e.target.value as GenreId)}
                aria-label={t("lab.preset")}
                className="h-12 min-w-0 flex-1 rounded-full border border-line-strong bg-surface-2 px-4 text-[15px] font-semibold text-fg sm:w-48"
              >
                {groups.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.list.map((p) => (
                      <option key={p.id} value={p.id}>
                        {name(p.id)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={melody}
              onClick={() => setMelody((m) => !m)}
              className={melody ? "text-accent" : undefined}
            >
              <Music2 className="size-4" /> {t("lab.melody")}
            </Button>
            <div className="ml-auto flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  edit({ rows: Object.fromEntries(ROWS.map((r) => [r, emptyRow()])) as Groove["rows"] })
                }
              >
                <Eraser className="size-4" /> {t("lab.clearGrid")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void copy()} aria-label={t("lab.copy")}>
                <Link2 className="size-4" /> {t("lab.share")}
              </Button>
            </div>
          </div>
          {/* Телефон: відповідь сови нижче сітки, тож коротко — завжди перед очима. */}
          <div className="sticky top-2 z-10 mb-4 flex items-center gap-2 rounded-full border border-line bg-elevated/95 px-4 py-2 text-[15px] shadow-lg backdrop-blur xl:hidden">
            <span className="text-muted">{t("lab.hears")}:</span>
            <b className="truncate">
              {!matches[0]
                ? t("lab.silence")
                : matches[0].distance > FAR
                  ? t("lab.ownStyle")
                  : name(matches[0].preset.id)}
            </b>
          </div>
          <Grid groove={groove} onToggle={toggle} />
          <Knobs groove={groove} onChange={edit} />
        </section>
        <Verdict groove={groove} matches={matches} turning={turning} onTurn={turnInto} playing={playing} />
      </div>
      <Bridge
        onMove={(g, sound) => {
          halt();
          setBase(sound);
          setGroove(g);
          if (!playing) play(g, sound);
        }}
      />
    </div>
  );
}

// ─── Сітка ────────────────────────────────────────────────────────────────

function Grid({ groove, onToggle }: { groove: Groove; onToggle: (row: Row, step: number) => void }) {
  const { t } = useI18n();
  const step = useBeat((s) => (s.key === KEY ? s.step : -1));
  const box = useRef<HTMLDivElement>(null);

  /** Стрілки ходять по клітинках: Tab заходить у сітку один раз, а не 96. */
  const onKey = (e: KeyboardEvent, r: number, s: number) => {
    const move = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
    if (!move) return;
    e.preventDefault();
    const row = (r + move[0]! + ROWS.length) % ROWS.length;
    const col = (s + move[1]! + 16) % 16;
    box.current?.querySelector<HTMLButtonElement>(`[data-cell="${row}-${col}"]`)?.focus();
  };

  return (
    <div ref={box} className="space-y-3 sm:space-y-2">
      {ROWS.map((row, r) => {
        const meta = ROW_META[row];
        return (
          <div
            key={row}
            className="items-center gap-3 sm:grid sm:grid-cols-[5.6rem_1fr]"
            style={{ "--cell": meta.color } as CSSProperties}
          >
            <div className="mb-1 flex items-center gap-2 text-[13px] font-semibold sm:mb-0">
              <span className="size-2 rounded-full" style={{ background: meta.color }} aria-hidden />
              {t(meta.label as "lab.rowKick")}
            </div>
            {/* Телефон — два рядки по 8 клітинок, щоб влучати пальцем. */}
            <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-16">
              {groove.rows[row].map((hit, s) => (
                <button
                  key={s}
                  type="button"
                  data-cell={`${r}-${s}`}
                  data-on={hit > 0}
                  data-now={s === step}
                  tabIndex={r === 0 && s === 0 ? 0 : -1}
                  aria-label={t("lab.cell", { row: t(meta.label as "lab.rowKick"), n: s + 1 })}
                  aria-pressed={hit > 0}
                  onClick={() => onToggle(row, s)}
                  onKeyDown={(e) => onKey(e, r, s)}
                  className={cn(
                    "beat-cell relative h-9 rounded-[9px] border sm:h-10",
                    s % 4 === 0 ? "border-line-strong bg-surface-3" : "border-line bg-surface-2",
                    s % 4 === 0 && s > 0 && "sm:ml-0.5",
                  )}
                >
                  {hit ? (
                    <span
                      className={cn(
                        "absolute rounded-[6px]",
                        hit === 1
                          ? "inset-[32%] opacity-70"
                          : hit === 2
                            ? "inset-[3px] opacity-85"
                            : "inset-0",
                      )}
                      style={{ background: "var(--cell)" }}
                    />
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Slider({
  label,
  value,
  text,
  onChange,
}: {
  label: string;
  value: number;
  text: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex justify-between text-[13px]">
        <span className="font-semibold">{label}</span>
        <span className="text-muted tabular-nums">{text}</span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="lab-range"
        style={{ "--fill": `${value * 100}%` } as CSSProperties}
      />
    </label>
  );
}

function Knobs({ groove, onChange }: { groove: Groove; onChange: (patch: Partial<Groove>) => void }) {
  const { t } = useI18n();
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const tempo = (bpm: number) => onChange({ bpm: Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(bpm))) });
  const fill = ((groove.bpm - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 100;
  return (
    <div className="mt-6 grid gap-x-8 gap-y-4 border-t border-line pt-5 sm:grid-cols-2">
      <div>
        <div className="flex justify-between text-[13px]">
          <label htmlFor="lab-tempo" className="font-semibold">
            {t("lab.tempo")}
          </label>
          <span className="text-muted tabular-nums">
            {t("lab.tempoValue", { n: Math.round(groove.bpm) })}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => tempo(groove.bpm - 1)}
            aria-label={`${t("lab.tempo")} −1`}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-3 hover:bg-elevated"
          >
            <Minus className="size-4" />
          </button>
          <input
            id="lab-tempo"
            type="range"
            min={BPM_MIN}
            max={BPM_MAX}
            value={Math.round(groove.bpm)}
            onChange={(e) => tempo(Number(e.target.value))}
            className="lab-range"
            style={{ "--fill": `${fill}%` } as CSSProperties}
          />
          <button
            type="button"
            onClick={() => tempo(groove.bpm + 1)}
            aria-label={`${t("lab.tempo")} +1`}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-3 hover:bg-elevated"
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>
      <div>
        <Slider
          label={t("lab.swing")}
          value={groove.swing}
          text={pct(groove.swing)}
          onChange={(swing) => onChange({ swing })}
        />
        {groove.swing >= 0.12 ? (
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
            {t("lab.swingUnit")}
            <Segmented
              value={String(groove.swingUnit)}
              onChange={(v) => onChange({ swingUnit: v === "8" ? 8 : 16 })}
              options={[
                { value: "8", label: t("lab.swing8") },
                { value: "16", label: t("lab.swing16") },
              ]}
            />
          </div>
        ) : null}
      </div>
      <Slider
        label={t("lab.drive")}
        value={groove.drive}
        text={pct(groove.drive)}
        onChange={(drive) => onChange({ drive })}
      />
      <Slider
        label={t("lab.space")}
        value={groove.space}
        text={pct(groove.space)}
        onChange={(space) => onChange({ space })}
      />
    </div>
  );
}

// ─── Що чує сова ──────────────────────────────────────────────────────────

function Verdict({
  groove,
  matches,
  turning,
  onTurn,
  playing,
}: {
  groove: Groove;
  matches: ReturnType<typeof classify>;
  turning: GenreId | null;
  onTurn: (id: GenreId) => void;
  playing: boolean;
}) {
  const { t } = useI18n();
  const name = useGenreName();
  const trait = useTraitText();
  const step = useBeat((s) => (s.key === KEY ? s.step : -1));
  const best = matches[0];
  const id = best?.preset.id;
  const far = !!best && best.distance > FAR;
  const why = id ? explain(groove, id) : null;
  const perfect = !!why && !why.missing.length && !why.extra.length;
  return (
    <aside
      className="relative overflow-hidden rounded-[22px] border border-line bg-surface-1/70 p-5 sm:p-6"
      style={{ "--h": id ? genreHue(id) : 285 } as CSSProperties}
    >
      <div
        className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-[oklch(0.7_0.16_var(--h)/0.2)] blur-3xl transition-colors duration-500"
        aria-hidden
      />
      <div className="relative flex items-center gap-4">
        <svg viewBox="0 0 240 240" className="size-24 shrink-0 sm:size-28" aria-hidden>
          <BeatEye groove={groove} step={playing ? step : -1} open={matches.length > 0} />
        </svg>
        <div className="min-w-0" aria-live="polite">
          <p className="kicker text-[11px] text-muted">{t("lab.hears")}</p>
          <h2 className="serif-title mt-1 text-[30px] leading-[1.08] text-balance sm:text-[34px]">
            {!id ? t("lab.silence") : far ? t("lab.ownStyle") : name(id)}
          </h2>
          {id && !far ? <p className="mt-1 text-sm text-muted">{t("lab.byRhythm")}</p> : null}
        </div>
      </div>

      <div className="relative mt-5 space-y-5">
        {id && !far ? <RealSong key={id} id={id} /> : null}
        {!id ? <p className="text-muted">{t("lab.silenceText")}</p> : null}
        {id && far ? <p className="text-muted">{t("lab.ownStyleText", { genre: name(id) })}</p> : null}
        {why && !far ? (
          <div>
            <h3 className="text-sm font-semibold text-muted">{t("lab.because")}</h3>
            <ul className="mt-2 space-y-2">
              {why.because.slice(0, 4).map((x) => (
                <li key={x} className="flex gap-2.5 text-[15px] leading-snug">
                  <span
                    className="mt-[7px] size-2 shrink-0 rounded-full bg-[oklch(0.72_0.16_var(--h))]"
                    aria-hidden
                  />
                  {trait(x)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {why && id && !perfect ? (
          <div>
            <h3 className="text-sm font-semibold text-muted">{t("lab.toBecome", { genre: name(id) })}</h3>
            <ul className="mt-2 space-y-1.5 text-[14.5px] leading-snug text-fg-2">
              {why.missing.slice(0, 2).map((x) => (
                <li key={x}>
                  <b className="text-success">{t("lab.add")}:</b> {trait(x)}
                </li>
              ))}
              {why.extra.slice(0, 2).map((x) => (
                <li key={x}>
                  <b className="text-danger">{t("lab.remove")}:</b> {trait(x)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {id ? (
          <div>
            <h3 className="text-sm font-semibold text-muted">
              {turning ? t("lab.turning", { genre: name(turning) }) : t("lab.turnInto")}
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {(perfect ? neighbours(id, 4) : [best!.preset, ...neighbours(id, 3)]).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onTurn(p.id)}
                  className={cn(
                    "rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors",
                    turning === p.id
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line-strong hover:border-fg",
                  )}
                >
                  {name(p.id)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <LevelSwitch name="lab-level" />
        {id ? (
          <Link
            href={`/atlas/${best!.preset.family}`}
            className="group inline-flex items-center gap-2 py-1 text-sm font-semibold hover:text-accent"
          >
            {t("lab.openAtlas")}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        ) : null}
      </div>
    </aside>
  );
}

/** Справжня пісня цього жанру поруч із бітом: ритм — лише скелет, і різницю чесніше почути, ніж описати. */
function RealSong({ id }: { id: GenreId }) {
  const { t } = useI18n();
  const name = useGenreName();
  const key = `real-${id}`;
  const on = useExcerpt((s) => s.key === key);
  const busy = useExcerpt((s) => s.key === key && s.loading);
  const [song, setSong] = useState<EarSong | null>(null);
  const turn = useRef(0);
  // Гопака серед жанрів тесту немає — його приклад лежить в українській пісні.
  const songs = useMemo(() => {
    const list =
      earGenre(id)?.songs ?? earGenre("ukrainian-folk")!.songs.filter((s) => s[1] === "Тінь Сонця");
    return [...list];
  }, [id]);
  const listen = async () => {
    if (on) return stopExcerpt();
    const k = turn.current++ % songs.length;
    const queue = [...songs.slice(k), ...songs.slice(0, k)];
    const got = await playExcerpt(
      key,
      queue.map((s) => s[0]),
    );
    if (got) setSong(queue.find((s) => s[0] === got)!);
    else if (!useExcerpt.getState().key) toast(t("lab.unavailable"));
  };
  return (
    <div className="rounded-2xl border border-line bg-surface-2/60 p-3.5">
      <Button variant="outline" size="sm" onClick={() => void listen()} loading={busy} aria-pressed={on}>
        {on ? <Pause className="size-4" fill="currentColor" /> : <Headphones className="size-4" />}
        {t(on ? "lab.stop" : "lab.real", { genre: name(id) })}
      </Button>
      <p className="mt-2 text-[13.5px] leading-snug text-muted" aria-live="polite">
        {song ? `${song[1]} — ${song[2]}` : t("lab.realHint")}
      </p>
    </div>
  );
}

// ─── Міст ─────────────────────────────────────────────────────────────────

function Bridge({ onMove }: { onMove: (g: Groove, sound: GenreId) => void }) {
  const { t, locale } = useI18n();
  const name = useGenreName();
  const [from, setFrom] = useState<GenreId>("disco");
  const [to, setTo] = useState<GenreId>("techno");
  const [pos, setPos] = useState(0);
  const a = presetById(from)!;
  const b = presetById(to)!;
  const spans = useMemo(() => bridge(a.groove, b.groove), [a, b]);
  const via = spans.filter((s) => s.id !== from && s.id !== to);
  const move = (p: number) => {
    setPos(p);
    onMove(morph(a.groove, b.groove, p), p < 0.5 ? from : to);
  };
  const sorted = useMemo(
    () => [...PRESETS].sort((x, y) => name(x.id).localeCompare(name(y.id), locale)),
    [name, locale],
  );
  const pick = (label: string, value: GenreId, set: (id: GenreId) => void, other: GenreId) => (
    <label className="flex items-center gap-2.5 text-sm text-muted">
      {label}
      <select
        value={value}
        onChange={(e) => {
          set(e.target.value as GenreId);
          setPos(0);
        }}
        className="h-11 min-w-0 rounded-full border border-line-strong bg-surface-2 px-4 text-[15px] font-semibold text-fg"
      >
        {sorted.map((p) => (
          <option key={p.id} value={p.id} disabled={p.id === other}>
            {name(p.id)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <section className="mx-4 mt-5 rounded-[22px] border border-line bg-surface-1/70 p-5 sm:mx-6 sm:p-7">
      <h2 className="serif-title text-[28px]">{t("lab.bridgeTitle")}</h2>
      <p className="mt-2 max-w-3xl text-muted">{t("lab.bridgeText")}</p>
      <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3">
        {pick(t("lab.bridgeFrom"), from, setFrom, to)}
        {pick(t("lab.bridgeTo"), to, setTo, from)}
      </div>
      <div className="relative mt-6">
        <div className="flex h-14 overflow-hidden rounded-2xl" aria-hidden>
          {spans.map((s) => (
            <div
              key={`${s.id}-${s.from}`}
              className="flex min-w-0 items-center justify-center border-r-2 border-bg px-1 last:border-r-0"
              style={
                {
                  width: `${(s.to - s.from) * 100}%`,
                  background: `oklch(0.5 0.13 ${genreHue(s.id)})`,
                } as CSSProperties
              }
            >
              <span className="truncate text-[13px] font-semibold text-white">
                {s.to - s.from > 0.1 ? name(s.id) : ""}
              </span>
            </div>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={48}
          value={Math.round(pos * 48)}
          onChange={(e) => move(Number(e.target.value) / 48)}
          aria-label={t("lab.bridgePos")}
          aria-valuetext={name(spans.findLast((s) => pos >= s.from)?.id ?? from)}
          className="lab-range mt-2"
          style={{ "--fill": `${pos * 100}%` } as CSSProperties}
        />
      </div>
      <p className="mt-2 text-sm text-fg-2">
        {via.length
          ? t("lab.bridgeVia", { genres: [...new Set(via.map((s) => name(s.id)))].join(" → ") })
          : t("lab.bridgeDirect")}
      </p>
    </section>
  );
}
