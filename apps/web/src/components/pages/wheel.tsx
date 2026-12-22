"use client";
/**
 * Колесо фортуни: випадковий жанр → готовий перемішаний плейлист цього жанру.
 *
 * Колесо — величезна платівка, що не вміщається в екран; голка стоїть збоку (на телефоні — згори), і поруч
 * великими літерами біжить назва жанру, який зараз під нею. Платівку можна крутнути кнопкою, пробілом або
 * рукою: потягнути й відпустити. Результат завжди випадковий, сила кидка змінює лише напрямок і тривалість.
 *
 * Режим «на вибування»: жанр, на якому зупинилось колесо, зникає; гра триває, доки не лишиться один.
 * Під час обертання (і посеред такої гри) склад колеса змінювати не можна; жанрів щонайменше 2.
 * Обертання рахується в JS — працює і зі «зменшеними анімаціями».
 */
import { endpoints, type Genre, type Track } from "@musicdb/contracts/client";
import { useEndpoint, useInfiniteEndpoint, useMe } from "@musicdb/sdk/react";
import {
  Check,
  ListMusic,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import Link from "next/link";
import {
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { familyOf } from "@/atlas/family-of";
import { useAtlas } from "@/atlas/hooks";
import "@/atlas/atlas.css";
import { SavePlaylistDialog } from "@/components/music/save-playlist";
import { Button, IconButton } from "@/components/ui/button";
import { Confetti } from "@/components/ui/confetti";
import { Cover } from "@/components/ui/cover";
import { Dialog } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/heading";
import { NumStepper } from "@/components/ui/stepper";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { GenreName, useGenreName } from "@/lib/genre-name";
import { useT } from "@/lib/i18n";
import { useAuthGate } from "@/lib/use-auth-gate";
import { playerStore } from "@/player/store";

const MIN_SONGS = 5;
const MIN_ON_WHEEL = 2;
const STORE_KEY = "nowl-wheel";

type Settings = {
  mode: "random" | "custom";
  count: number;
  secMin: number;
  secMax: number;
  custom: string[];
  sound: boolean;
  eliminate: boolean;
};
const defaults: Settings = {
  mode: "random",
  count: 10,
  secMin: 3,
  secMax: 6,
  custom: [],
  sound: true,
  eliminate: false,
};

function loadSettings(): Settings {
  try {
    return { ...defaults, ...(JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}") as Partial<Settings>) };
  } catch {
    return defaults;
  }
}

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Крива cubic-bezier (як у CSS) — довге плавне гальмування колеса. */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const x = (t: number) => ((ax * t + bx) * t + cx) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (p: number) => {
    let t = p;
    for (let i = 0; i < 8; i++) {
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= (x(t) - p) / d;
    }
    t = Math.min(1, Math.max(0, t));
    return ((ay * t + by) * t + cy) * t;
  };
}
const spinEase = bezier(0.12, 0.72, 0.2, 1);

/** Звук язичка й перемоги — короткі синтезовані клацання (WebAudio, без файлів). */
function useWheelSound(enabled: boolean) {
  const ctx = useRef<AudioContext | null>(null);
  const lastTick = useRef(0);
  const blip = useCallback(
    (freq: number, at: number, dur: number, vol: number, type: OscillatorType = "triangle") => {
      const ac = ctx.current;
      if (!ac) return;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, ac.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + at + dur);
      osc.connect(gain).connect(ac.destination);
      osc.start(ac.currentTime + at);
      osc.stop(ac.currentTime + at + dur + 0.02);
    },
    [],
  );
  return {
    unlock: () => {
      if (!enabled) return;
      try {
        ctx.current ??= new AudioContext();
        if (ctx.current.state === "suspended") void ctx.current.resume();
      } catch {
        // без звуку
      }
    },
    tick: () => {
      if (!enabled || !ctx.current) return;
      const now = performance.now();
      if (now - lastTick.current < 28) return;
      lastTick.current = now;
      blip(1700, 0, 0.025, 0.05, "square");
    },
    out: () => {
      if (!enabled || !ctx.current) return;
      blip(330, 0, 0.18, 0.06);
      blip(247, 0.12, 0.22, 0.06);
    },
    win: () => {
      if (!enabled || !ctx.current) return;
      for (const [i, f] of [523, 659, 784, 1047].entries()) blip(f, i * 0.09, 0.28, 0.08);
    },
  };
}

type Outcome = { genre: Genre; kind: "winner" | "out"; left: number };

/** Де голка: на широкому екрані — ліворуч (270° за годинниковою від верху), на телефоні — згори. */
function useNeedle() {
  const [side, setSide] = useState(true);
  useEffect(() => {
    const mq = matchMedia("(min-width: 1024px)");
    const on = () => setSide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return side ? 270 : 0;
}

const mod = (x: number, n: number) => ((x % n) + n) % n;

export function WheelView() {
  const t = useT();
  const genreLabel = useGenreName();
  const { families } = useAtlas();
  const { data } = useEndpoint(endpoints.genres.list);
  const all = useMemo(
    () =>
      (data?.items ?? [])
        .filter((g) => g.trackCount >= MIN_SONGS && g.slug !== "audiobooks")
        .sort((a, b) => b.trackCount - a.trackCount || a.name.localeCompare(b.name)),
    [data],
  );
  const [settings, setSettings] = useState<Settings>(defaults);
  useEffect(() => setSettings(loadSettings()), []);

  const [spinning, setSpinning] = useState(false);
  const spinningRef = useRef(false);
  // Гра на вибування: склад колеса на її початку й ті, хто вибув.
  const [roster, setRoster] = useState<Genre[] | null>(null);
  const [removed, setRemoved] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [winner, setWinner] = useState<{ genre: Genre; seed: string } | null>(null);
  const [history, setHistory] = useState<Genre[]>([]);
  const [tuning, setTuning] = useState(false);
  const [picking, setPicking] = useState(false);
  const [confettiKey, setConfettiKey] = useState("");
  const inGame = settings.eliminate && roster !== null && !winner;

  /** Зміна налаштувань — не під час обертання; зміна складу — ще й не посеред гри на вибування. */
  const update = (patch: Partial<Settings>, opts: { composition?: boolean } = {}) => {
    if (spinningRef.current) return;
    if (opts.composition && inGame) return;
    if (opts.composition) {
      setOutcome(null);
      setWinner(null);
    }
    setSettings((s) => {
      const next = { ...s, ...patch };
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(next));
      } catch {
        // приватний режим
      }
      return next;
    });
  };

  // Випадковий склад — переважно з жанрів, де є що слухати: спершу 60 найбільших, решта — коли просять більше.
  const order = useMemo(() => [...shuffled(all.slice(0, 60)), ...shuffled(all.slice(60))], [all]);
  const count = Math.min(Math.max(settings.count, MIN_ON_WHEEL), Math.max(MIN_ON_WHEEL, all.length));
  const base = useMemo(
    () =>
      settings.mode === "custom" ? all.filter((g) => settings.custom.includes(g.id)) : order.slice(0, count),
    [settings.mode, settings.custom, all, order, count],
  );
  const genres = useMemo(
    () => (roster ?? base).filter((g) => !removed.includes(g.id)),
    [roster, base, removed],
  );
  // Колір жанру — відтінок його родини в атласі; у чужих атласу жанрів — за місцем на колесі.
  const hues = useMemo(() => {
    const list = roster ?? base;
    return new Map(list.map((g, i) => [g.id, familyOf(g, families)?.hue ?? Math.round((i * 137.5) % 360)]));
  }, [roster, base, families]);
  const hueOf = useCallback((g: Genre) => hues.get(g.id) ?? 80, [hues]);

  const sound = useWheelSound(settings.sound);
  const needle = useNeedle();
  const stageRef = useRef<HTMLElement>(null);
  const discRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  const raf = useRef(0);
  const lastSeg = useRef(-1);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      for (const id of timers.current) clearTimeout(id);
    },
    [],
  );

  /**
   * Ставить платівку на кут і, якщо під голкою інший жанр, міняє назву й колір сцени. Напряму в DOM:
   * на старті жанри змінюються частіше, ніж React встиг би перемалювати сторінку.
   */
  const place = useCallback(
    (a: number, list: Genre[]) => {
      angle.current = a;
      if (discRef.current) discRef.current.style.transform = `rotate(${a}deg)`;
      if (!list.length) return false;
      const under = Math.floor(mod(needle - a, 360) / (360 / list.length)) % list.length;
      const g = list[under]!;
      const changed = under !== lastSeg.current;
      lastSeg.current = under;
      const name = genreLabel(g.name);
      if (readout.current) {
        readout.current.textContent = name;
        // Довгі назви («альтернативний рок») — меншим кеглем, щоб слово не ламалося посередині.
        const longest = Math.max(...name.split(/[\s/-]+/).map((w) => w.length));
        readout.current.style.setProperty("--fit", String(Math.min(1, 7.4 / longest)));
      }
      stageRef.current?.style.setProperty("--h", String(hueOf(g)));
      for (const el of discRef.current?.querySelectorAll<SVGElement>("[data-seg]") ?? [])
        el.toggleAttribute("data-on", Number(el.dataset.seg) === under);
      return changed;
    },
    [needle, genreLabel, hueOf],
  );
  // Склад, мова чи розкладка змінилися — перечитуємо, що під голкою.
  useLayoutEffect(() => {
    if (spinningRef.current) return;
    lastSeg.current = -1;
    place(angle.current, genres);
  }, [place, genres]);

  const enough = genres.length >= MIN_ON_WHEEL;
  const canSpin = !spinning && !leaving && enough && !(settings.eliminate && winner && roster);

  const flick = (dir: 1 | -1) => {
    const pin = pinRef.current;
    if (!pin) return;
    pin.style.transition = "none";
    pin.style.rotate = `${dir * -7}deg`;
    requestAnimationFrame(() => {
      pin.style.transition = "rotate 160ms cubic-bezier(.34,1.56,.64,1)";
      pin.style.rotate = "0deg";
    });
  };

  const reset = () => {
    if (spinningRef.current) return;
    setRoster(null);
    setRemoved([]);
    setLeaving(null);
    setOutcome(null);
    setWinner(null);
  };

  const finishWin = (genre: Genre) => {
    setWinner({ genre, seed: Math.random().toString(36).slice(2, 10) });
    setOutcome({ genre, kind: "winner", left: 1 });
    setHistory((h) => [genre, ...h.filter((x) => x.id !== genre.id)].slice(0, 8));
    setConfettiKey(Math.random().toString(36));
    sound.win();
  };

  const spin = (dir: 1 | -1 = 1) => {
    if (!canSpin) return;
    sound.unlock();
    const wheel = genres;
    if (settings.eliminate && !roster) setRoster(wheel);
    setWinner(null);
    setOutcome(null);
    const dur = settings.secMin + Math.random() * (settings.secMax - settings.secMin);
    const n = wheel.length;
    const seg = 360 / n;
    const landed = Math.floor(Math.random() * n);
    const turns = Math.max(3, Math.round(dur * 1.1)) + Math.floor(Math.random() * 2);
    // Не в центр сектора — у випадкову точку всередині (без самого краю): виглядає природніше.
    const target = landed * seg + seg * (0.18 + Math.random() * 0.64);
    const start = angle.current;
    const goal = needle - target;
    const end =
      dir > 0 ? start + turns * 360 + mod(goal - start, 360) : start - turns * 360 - mod(start - goal, 360);
    spinningRef.current = true;
    setSpinning(true);
    const t0 = performance.now();
    const frame = (now: number) => {
      const p = Math.min(1, (now - t0) / (dur * 1000));
      if (place(start + (end - start) * spinEase(p), wheel)) {
        flick(dir);
        sound.tick();
      }
      if (p < 1) {
        raf.current = requestAnimationFrame(frame);
        return;
      }
      spinningRef.current = false;
      setSpinning(false);
      const genre = wheel[landed]!;
      if (!settings.eliminate) {
        finishWin(genre);
        return;
      }
      // На вибування: жанр підсвічується, потім зникає з колеса; лишився один — переможець.
      const left = n - 1;
      setOutcome({ genre, kind: "out", left });
      setLeaving(genre.id);
      sound.out();
      timers.current.push(
        setTimeout(() => {
          setRemoved((r) => [...r, genre.id]);
          setLeaving(null);
          setOutcome(null);
          if (left === 1) {
            const last = wheel.find((g) => g.id !== genre.id)!;
            timers.current.push(setTimeout(() => finishWin(last), 350));
          }
        }, 1300),
      );
    };
    raf.current = requestAnimationFrame(frame);
  };

  // Рукою: тягнемо платівку за пальцем, а кинули досить швидко — крутиться далі сама.
  const grab = useRef<{ from: number; angle: number; last: number; at: number; v: number } | null>(null);
  const pointerAngle = (e: ReactPointerEvent) => {
    const r = discRef.current!.getBoundingClientRect();
    return (
      (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI
    );
  };
  const onGrab = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canSpin) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const a = pointerAngle(e);
    grab.current = { from: a, angle: angle.current, last: a, at: e.timeStamp, v: 0 };
  };
  const onDrag = (e: ReactPointerEvent) => {
    const g = grab.current;
    if (!g) return;
    const a = pointerAngle(e);
    const step = mod(a - g.last + 180, 360) - 180;
    const dt = Math.max(1, e.timeStamp - g.at);
    g.v = g.v * 0.5 + (step / dt) * 0.5;
    g.angle += step;
    g.last = a;
    g.at = e.timeStamp;
    if (place(g.angle, genres)) sound.tick();
  };
  const onRelease = (e: ReactPointerEvent) => {
    const g = grab.current;
    grab.current = null;
    if (!g) return;
    const still = e.timeStamp - g.at > 90;
    const moved = Math.abs(g.angle - angle.current) > 0.1 || Math.abs(g.v) > 0;
    if (!moved || still || Math.abs(g.v) < 0.12) {
      if (moved) setOutcome(null);
      return;
    }
    spin(g.v > 0 ? 1 : -1);
  };

  // Пробіл або Enter — крутити (якщо фокус ні на чому: кнопка «Крутити» сама реагує на пробіл).
  const spinRef = useRef(spin);
  spinRef.current = spin;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if ((tag && tag !== "BODY") || picking || tuning) return;
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        spinRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picking, tuning]);

  const locked = spinning || inGame;
  const won = winner && !spinning ? winner : null;

  return (
    <div className="pb-6">
      <section
        ref={stageRef}
        className="atlas-hue wheel-stage relative isolate h-[clamp(620px,calc(100dvh-150px),720px)] overflow-hidden lg:h-[clamp(560px,calc(100dvh-110px),820px)]"
        style={{ "--h": 80 } as CSSProperties}
      >
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(90%_120%_at_85%_60%,var(--c-soft),transparent_70%)]" />

        {/* Платівка: більша за сцену, видно лише її край біля голки. */}
        <div className="absolute top-[340px] left-1/2 aspect-square w-[max(150vw,620px)] -translate-x-1/2 lg:top-1/2 lg:left-[47%] lg:h-[142%] lg:w-auto lg:translate-x-0 lg:-translate-y-1/2">
          <div
            ref={discRef}
            onPointerDown={onGrab}
            onPointerMove={onDrag}
            onPointerUp={onRelease}
            onPointerCancel={() => {
              grab.current = null;
            }}
            className={cn(
              "size-full touch-pan-y rounded-full will-change-transform select-none",
              canSpin ? "cursor-grab active:cursor-grabbing" : "cursor-default",
            )}
            style={{ transform: `rotate(${angle.current}deg)` }}
          >
            <Disc genres={genres} hueOf={hueOf} leaving={leaving} vertical={needle === 0} />
          </div>
        </div>

        {/* Голка */}
        <div
          ref={pinRef}
          className="pointer-events-none absolute top-[322px] left-1/2 z-10 h-12 w-[5px] -translate-x-1/2 origin-top rounded-full bg-accent shadow-[0_0_0_4px_var(--n-bg)] lg:top-1/2 lg:left-[calc(47%-26px)] lg:h-[5px] lg:w-[72px] lg:translate-x-0 lg:-translate-y-1/2 lg:origin-left"
          aria-hidden
        />

        {/* Табло */}
        <div className="absolute inset-x-0 top-0 z-10 flex h-[312px] flex-col px-4 pt-4 sm:px-6 lg:inset-y-0 lg:right-auto lg:h-auto lg:w-[44%]">
          <div className="flex items-start justify-between gap-3">
            <h1 className="serif-title text-[24px] leading-tight sm:text-[28px]">{t("nav.wheel")}</h1>
            <div className="flex gap-1.5">
              <IconButton
                label={t("wheel.settings")}
                onClick={() => setTuning(true)}
                className="bg-surface-2/80"
                disabled={spinning}
              >
                <SlidersHorizontal className="size-5" />
              </IconButton>
              <IconButton
                label={settings.sound ? t("wheel.soundOff") : t("wheel.soundOn")}
                onClick={() => update({ sound: !settings.sound })}
                className="bg-surface-2/80"
              >
                {settings.sound ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
              </IconButton>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col justify-center lg:pb-10">
            <p className="text-[15px] text-muted" aria-live="polite">
              {spinning
                ? t("wheel.spinning")
                : outcome?.kind === "out"
                  ? t("wheel.out")
                  : won
                    ? t("wheel.result")
                    : settings.eliminate && roster
                      ? t("wheel.koLeft", { count: genres.length, total: roster.length })
                      : t("wheel.underNeedle")}
            </p>
            {/* Текст ставить place(), React його не чіпає. */}
            <div
              ref={readout}
              className={cn(
                "wheel-readout serif-title mt-1 text-[var(--c)]",
                outcome?.kind === "out" && "line-through decoration-2 opacity-60",
              )}
            />
            {won ? <About genre={won.genre} /> : null}
            <div className="mt-4 flex flex-wrap items-center gap-2 lg:mt-6">
              {won ? <WheelActions genre={won.genre} seed={won.seed} /> : null}
              {settings.eliminate && winner && roster ? (
                <Button size="lg" variant="outline" onClick={reset}>
                  <RotateCcw className="size-4" /> {t("wheel.restart")}
                </Button>
              ) : (
                <Button
                  size="lg"
                  variant={won ? "outline" : "accent"}
                  className={cn(!won && "min-w-44")}
                  disabled={!canSpin}
                  onClick={() => spin()}
                >
                  {won ? <RotateCcw className="size-4" /> : null}
                  {won ? t("wheel.spinAgain") : t("wheel.spin")}
                </Button>
              )}
              {inGame && !spinning ? (
                <Button variant="ghost" onClick={reset}>
                  {t("wheel.restart")}
                </Button>
              ) : null}
            </div>
            {!enough && all.length ? (
              <p className="mt-3 text-sm text-warning">{t("wheel.customEmpty")}</p>
            ) : !won && !spinning ? (
              <p className="mt-3 hidden text-[14px] text-subtle lg:block">{t("wheel.hintDrag")}</p>
            ) : null}
          </div>

          {history.length > 1 && !spinning ? (
            <p className="hidden pb-5 text-[14px] text-muted lg:block">
              {t("wheel.before")}{" "}
              {history.slice(won ? 1 : 0, 6).map((g, i) => (
                <span key={g.id}>
                  {i ? ", " : ""}
                  <button
                    type="button"
                    onClick={() => setWinner({ genre: g, seed: Math.random().toString(36).slice(2, 10) })}
                    className="text-fg-2 underline-offset-2 hover:text-fg hover:underline"
                  >
                    <GenreName name={g.name} />
                  </button>
                </span>
              ))}
            </p>
          ) : null}
        </div>
        {outcome?.kind === "winner" ? <Confetti key={confettiKey} /> : null}
      </section>

      {won ? <WheelPlaylist key={won.seed} genre={won.genre} seed={won.seed} /> : null}

      <Dialog open={tuning} onOpenChange={setTuning} title={t("wheel.settings")}>
        <div className="space-y-5 text-[15px]">
          <Row label={t("wheel.which")}>
            <Segmented
              value={settings.mode}
              disabled={locked}
              onChange={(mode) => update({ mode }, { composition: true })}
              options={[
                { value: "random", label: t("wheel.modeRandom") },
                { value: "custom", label: t("wheel.modeCustom") },
              ]}
            />
          </Row>
          {settings.mode === "random" ? (
            <Row label={t("wheel.count")}>
              <NumStepper
                label={t("wheel.count")}
                value={count}
                min={MIN_ON_WHEEL}
                max={Math.max(MIN_ON_WHEEL, Math.min(60, all.length))}
                disabled={locked}
                onChange={(v) => update({ count: v }, { composition: true })}
              />
            </Row>
          ) : (
            <Row label={t("wheel.selected", { count: settings.custom.length })}>
              <Button
                variant="outline"
                size="sm"
                disabled={locked}
                onClick={() => {
                  setTuning(false);
                  setPicking(true);
                }}
              >
                <Plus className="size-4" /> {t("wheel.pick")}
              </Button>
            </Row>
          )}
          <Row label={t("wheel.duration")}>
            <span className="flex items-center gap-1">
              <NumStepper
                label={t("wheel.duration")}
                value={settings.secMin}
                min={1}
                max={30}
                onChange={(v) => update({ secMin: v, secMax: Math.max(v, settings.secMax) })}
              />
              <span className="text-muted">—</span>
              <NumStepper
                label={t("wheel.duration")}
                value={settings.secMax}
                min={1}
                max={30}
                onChange={(v) => update({ secMax: v, secMin: Math.min(v, settings.secMin) })}
              />
            </span>
          </Row>
          <label className="flex cursor-pointer items-start justify-between gap-4">
            <span>
              {t("wheel.eliminate")}
              <span className="block text-[13.5px] text-muted">{t("wheel.eliminateHint")}</span>
            </span>
            <input
              type="checkbox"
              checked={settings.eliminate}
              disabled={locked}
              onChange={(e) => {
                update({ eliminate: e.target.checked }, { composition: true });
                reset();
              }}
              className="mt-1 size-5 accent-[var(--n-accent)]"
            />
          </label>
        </div>
      </Dialog>

      <GenrePicker
        open={picking}
        onOpenChange={setPicking}
        genres={all}
        selected={settings.custom}
        onChange={(custom) => update({ custom }, { composition: true })}
      />
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span>{label}</span>
      {children}
    </div>
  );
}

/** Що це за жанр — одним реченням з атласу, якщо він там описаний. */
function About({ genre }: { genre: Genre }) {
  const t = useT();
  const { families, allSubgenres } = useAtlas();
  const family = familyOf(genre, families);
  const sub = allSubgenres.find((s) => s.slug === genre.slug);
  const text = sub?.text ?? family?.tagline;
  return (
    <p className="mt-2 max-w-[46ch] text-[15px] text-pretty text-fg-2 max-lg:line-clamp-2 sm:text-[17px]">
      {text ? `${text} ` : ""}
      {family ? (
        <Link
          href={`/atlas/${(sub?.family ?? family).slug}${sub ? `#${sub.slug}` : ""}`}
          className="font-semibold whitespace-nowrap text-fg underline underline-offset-4 hover:text-[var(--c)]"
        >
          {t("wheel.inAtlas")}
        </Link>
      ) : null}
    </p>
  );
}

/**
 * Платівка: чорний вініл з доріжками, кожен жанр — сектор із кольоровим краєм. Сектор під голкою
 * (data-on, ставить place()) заливається кольором повністю — видно, що саме зараз «грає».
 */
function Disc({
  genres,
  hueOf,
  leaving,
  vertical,
}: {
  genres: Genre[];
  hueOf: (g: Genre) => number;
  leaving: string | null;
  vertical: boolean;
}) {
  const genreLabel = useGenreName();
  const n = Math.max(1, genres.length);
  const seg = 360 / n;
  const point = (deg: number, r: number) => {
    const rad = (deg * Math.PI) / 180;
    return `${(Math.sin(rad) * r).toFixed(3)} ${(-Math.cos(rad) * r).toFixed(3)}`;
  };
  const slice = (a0: number, a1: number, r0: number, r1: number) =>
    n === 1
      ? `M0 ${-r1} A${r1} ${r1} 0 1 1 -0.01 ${-r1} Z`
      : `M${point(a0, r0)} L${point(a0, r1)} A${r1} ${r1} 0 ${seg > 180 ? 1 : 0} 1 ${point(a1, r1)} L${point(a1, r0)} A${r0} ${r0} 0 ${seg > 180 ? 1 : 0} 0 ${point(a0, r0)} Z`;
  const fontSize = n <= 8 ? 5.4 : n <= 14 ? 4.6 : n <= 24 ? 3.6 : n <= 40 ? 2.6 : 1.9;
  const maxChars = Math.max(8, Math.round(100 / fontSize));
  return (
    <svg viewBox="-101 -101 202 202" className="pointer-events-none size-full" aria-hidden>
      <circle r="100.6" fill="#050507" />
      {genres.map((g, i) => {
        const a0 = i * seg;
        const mid = a0 + seg / 2;
        const full = genreLabel(g.name);
        const label = full.length > maxChars ? `${full.slice(0, maxChars - 1)}…` : full;
        return (
          <g
            key={g.id}
            data-seg={i}
            className="atlas-hue wheel-seg"
            style={
              {
                "--h": hueOf(g),
                opacity: leaving === g.id ? 0.2 : 1,
                transition: "opacity .8s ease",
              } as CSSProperties
            }
          >
            <path d={slice(a0, a0 + seg, 30, 100)} className="wheel-face" />
            <path d={slice(a0, a0 + seg, 95.5, 100)} className="wheel-edge" />
            {/* Підпис від краю до центра: біля голки його видно рівно (на телефоні — вздовж голки). */}
            <text
              transform={
                vertical ? `rotate(${mid - 90}) translate(86 0)` : `rotate(${mid + 90}) translate(-86 0)`
              }
              textAnchor={vertical ? "end" : "start"}
              dominantBaseline="central"
              fontSize={fontSize}
              fontWeight={600}
              className="wheel-label"
            >
              {label}
            </text>
          </g>
        );
      })}
      {/* Доріжки вінілу */}
      {[88, 81, 74, 67, 60, 53, 46, 39].map((r) => (
        <circle key={r} r={r} fill="none" stroke="#fff" strokeOpacity="0.05" strokeWidth="0.35" />
      ))}
      <circle r="30" fill="var(--n-accent)" />
      <circle r="28.4" fill="none" stroke="#000" strokeOpacity="0.25" strokeWidth="0.4" />
      <circle r="2.2" fill="#050507" />
    </svg>
  );
}

/** Випадкові пісні жанру з одним зерном — до 200 для відтворення. */
async function loadGenreTracks(slug: string, seed: string, max = 200): Promise<Track[]> {
  const out: Track[] = [];
  let cursor: string | undefined;
  while (out.length < max) {
    const page = await api.tracks.browse({
      query: { genre: slug, sort: "random", seed, limit: 100, ...(cursor ? { cursor } : {}) },
    });
    out.push(...page.items);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return out.slice(0, max);
}

function useWheelContext(genre: Genre) {
  const t = useT();
  const genreLabel = useGenreName();
  return { type: "wheel" as const, id: genre.id, name: `${t("nav.wheel")}, ${genreLabel(genre.name)}` };
}

/** «Слухати» й «Зберегти» біля назви жанру, що випав. */
function WheelActions({ genre, seed }: { genre: Genre; seed: string }) {
  const genreLabel = useGenreName();
  const t = useT();
  const me = useMe().data;
  const gate = useAuthGate();
  const context = useWheelContext(genre);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const playAll = async () => {
    setBusy(true);
    try {
      const all = await loadGenreTracks(genre.slug, seed);
      if (all.length) playerStore.getState().playContext(all, 0, context);
      else toast(t("track.unavailable"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button size="lg" variant="accent" onClick={playAll} loading={busy}>
        <Play className="size-4" fill="currentColor" /> {t("wheel.play")}
      </Button>
      {me ? (
        <IconButton
          label={t("wheel.save")}
          onClick={gate(() => setSaving(true))}
          className="size-11 bg-surface-2/80"
        >
          <ListMusic className="size-5" />
        </IconButton>
      ) : null}
      <SavePlaylistDialog
        open={saving}
        onOpenChange={setSaving}
        defaultTitle={t("wheel.savedTitle", { genre: genreLabel(genre.name) })}
        loadTracks={() => loadGenreTracks(genre.slug, seed)}
      />
    </>
  );
}

function WheelPlaylist({ genre, seed }: { genre: Genre; seed: string }) {
  const genreLabel = useGenreName();
  const t = useT();
  const list = useInfiniteEndpoint(endpoints.tracks.browse, {
    query: { genre: genre.slug, sort: "random", seed, limit: 24 },
  });
  const tracks = useMemo(() => list.data?.pages.flatMap((p) => p.items as Track[]) ?? [], [list.data]);
  const context = useWheelContext(genre);
  return (
    <section className="animate-rise px-2 pt-8 sm:px-4">
      <h2 className="serif-title mb-3 px-2 text-[24px]">
        {t("wheel.playlistTitle", { genre: genreLabel(genre.name), count: genre.trackCount })}
      </h2>
      <ul className="grid gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
        {tracks.map((track, i) => (
          <li key={track.id} className="min-w-0">
            <button
              type="button"
              onClick={() => playerStore.getState().playContext(tracks, i, context)}
              className="group flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-2/70"
            >
              <span className="relative shrink-0">
                <Cover src={track.release?.coverUrl} alt="" size={56} seed={track.id} className="w-13" />
                <span className="absolute inset-0 hidden items-center justify-center rounded-md bg-black/50 group-hover:flex">
                  <Play className="size-4 text-white" fill="currentColor" strokeWidth={0} />
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{track.title}</span>
                <span className="block truncate text-[13.5px] text-muted">
                  {track.artists.map((a) => a.name).join(", ")}
                </span>
              </span>
            </button>
          </li>
        ))}
        {list.isLoading
          ? Array.from({ length: 9 }, (_, i) => <li key={i} className="skeleton m-2 h-12 rounded-md" />)
          : null}
      </ul>
      {list.hasNextPage ? (
        <Button
          variant="outline"
          className="mx-2 mt-4"
          loading={list.isFetchingNextPage}
          onClick={() => list.fetchNextPage()}
        >
          {t("wheel.more")}
        </Button>
      ) : null}
    </section>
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
