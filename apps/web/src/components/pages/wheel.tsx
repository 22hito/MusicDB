"use client";
/**
 * Колесо фортуни: випадковий жанр → готовий перемішаний плейлист цього жанру.
 *
 * Величезне колесо встає з-за нижнього краю, видно лише верхню половину. Сектори — концертні афіші: яскравий
 * папір, фото жанру чорною фарбою, назва рівно й великими літерами. Згори сидить сова й дзьобом показує
 * переможця; кнопка «Крутити» — вісь колеса. Афіша, що випала, розгортається на всю сцену з піснями.
 *
 * Крутити можна кнопкою, пробілом, дотиком або рукою (потягнути й відпустити). Результат завжди випадковий,
 * сила кидка змінює лише напрямок. Низ колеса не видно, тож це стрічка секторів, замкнена в коло: жанрів може
 * бути скільки завгодно, а сектор завжди однаково широкий.
 *
 * Режим «на вибування»: жанр, на якому зупинилось колесо, зникає; гра триває, доки не лишиться один.
 * Під час обертання (і посеред такої гри) склад колеса змінювати не можна; жанрів щонайменше 2.
 * Обертання рахується в JS — працює і зі «зменшеними анімаціями».
 */
import { endpoints, type Genre } from "@musicdb/contracts/client";
import { useEndpoint, useInfiniteEndpoint } from "@musicdb/sdk/react";
import { RotateCcw, SlidersHorizontal, Volume2, VolumeX } from "lucide-react";
import dynamic from "next/dynamic";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useFamilyList } from "@/atlas/family-list";
import { familyOf } from "@/atlas/family-of";
import { type PhotoId, photos } from "@/atlas/photos";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useGenreName } from "@/lib/genre-name";
import { useT } from "@/lib/i18n";
import { useCalm } from "@/lib/use-calm";
import { usePlayer } from "@/player/store";
import { WheelOwl } from "./wheel-owl";
import { playlistQuery, WheelPlaylist, WheelPoster, type WheelWin } from "./wheel-result";
import { Sector, type SectorData } from "./wheel-sector";
import { paperFor, SECTOR_CLIP, SECTOR_H, SECTOR_W, STEP } from "./wheel-shape";
import { useWheelSound } from "./wheel-sound";
import {
  loadWheelSettings,
  MIN_ON_WHEEL,
  MIN_SONGS,
  saveWheelSettings,
  type WheelSettings,
  wheelDefaults,
} from "./wheel-store";
import "./wheel.css";

const WheelSettingsDialogs = dynamic(() => import("./wheel-settings"), { ssr: false });

/** Скільки секунд крутиться: щоразу трохи по-різному. */
const SPIN_SECONDS = [3.4, 4.8] as const;
/** Стільки секторів досить, щоб закрити видиму половину колеса із запасом на край. */
const MIN_SECTORS = 9;
/** Далі від верху сектор уже під нижнім краєм сцени. */
const VISIBLE = 112;
/** Фото для жанрів, яких немає в атласі: саундтреки, дитячі, комедія. */
const SPARE_PHOTOS: PhotoId[] = ["hero-2", "experimental-1", "soul-1", "pop-2", "reggae-1"];

const mod = (x: number, n: number) => ((x % n) + n) % n;
/** Куди повернуто сектор i на стрічці з m секторів, коли колесо стоїть на куті a. */
const thetaOf = (i: number, m: number, a: number) =>
  mod(i * STEP + a + (m * STEP) / 2, m * STEP) - (m * STEP) / 2;

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Довге плавне гальмування: швидкість спадає до нуля без ривка наприкінці. */
const spinEase = (p: number) => 1 - (1 - p) ** 3.4;
const settleEase = (p: number) => 1 - (1 - p) ** 3;

const newSeed = () => Math.random().toString(36).slice(2, 10);

/** Поки жанри вантажаться, колесо вже стоїть: порожні афіші. */
const BLANK: SectorData[] = Array.from({ length: MIN_SECTORS }, (_, i) => ({ key: `blank${i}` }));

export function WheelView() {
  const t = useT();
  const calm = useCalm();
  const genreLabel = useGenreName();
  const families = useFamilyList();
  const hasTrack = usePlayer((s) => !!s.current);
  const { data } = useEndpoint(endpoints.genres.list, undefined, { staleTime: 10 * 60_000 });
  const all = useMemo(
    () =>
      (data?.items ?? [])
        .filter((g) => g.trackCount >= MIN_SONGS && g.slug !== "audiobooks")
        .sort((a, b) => b.trackCount - a.trackCount || a.name.localeCompare(b.name)),
    [data],
  );
  const [settings, setSettings] = useState<WheelSettings>(wheelDefaults);
  useEffect(() => setSettings(loadWheelSettings()), []);

  const [spinning, setSpinning] = useState(false);
  const spinningRef = useRef(false);
  // Гра на вибування: склад колеса на її початку й ті, хто вибув.
  const [roster, setRoster] = useState<Genre[] | null>(null);
  const [removed, setRemoved] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [gliding, setGliding] = useState(false);
  const [winner, setWinner] = useState<WheelWin | null>(null);
  /** Жанр уже відомий, поки колесо крутиться: пісні встигають завантажитись до зупинки. */
  const [ahead, setAhead] = useState<{ slug: string; seed: string } | null>(null);
  const [dialog, setDialog] = useState<"settings" | "genres" | null>(null);
  const [dialogSeen, setDialogSeen] = useState(false);
  const [announce, setAnnounce] = useState("");
  const inGame = settings.eliminate && roster !== null && !winner;

  useInfiniteEndpoint(endpoints.tracks.browse, playlistQuery(ahead?.slug ?? "", ahead?.seed ?? ""), {
    enabled: !!ahead,
  });

  const openDialog = (view: "settings" | "genres" | null) => {
    if (view) setDialogSeen(true);
    setDialog(view);
  };

  /** Зміна налаштувань — не під час обертання; зміна складу — ще й не посеред гри на вибування. */
  const update = (patch: Partial<WheelSettings>, opts: { composition?: boolean } = {}) => {
    if (spinningRef.current || (opts.composition && inGame)) return;
    if (opts.composition) setWinner(null);
    const next = { ...settings, ...patch };
    saveWheelSettings(next);
    setSettings(next);
  };

  // Випадковий склад — переважно з жанрів, де є що слухати: спершу 60 найбільших, решта — коли просять більше.
  const order = useMemo(() => [...shuffled(all.slice(0, 60)), ...shuffled(all.slice(60))], [all]);
  const count = Math.min(Math.max(settings.count, MIN_ON_WHEEL), Math.max(MIN_ON_WHEEL, all.length));
  const base = useMemo(() => {
    if (settings.mode === "custom") return all.filter((g) => settings.custom.includes(g.id));
    if (settings.mode === "family")
      return order.filter((g) => familyOf(g, families)?.slug === settings.family).slice(0, count);
    return order.slice(0, count);
  }, [settings.mode, settings.custom, settings.family, all, order, count, families]);
  // Родини, жанрів яких вистачить хоча б на маленьке колесо.
  const wheelFamilies = useMemo(() => {
    if (!dialogSeen) return [];
    const sizes = new Map<string, number>();
    for (const g of all) {
      const slug = familyOf(g, families)?.slug;
      if (slug) sizes.set(slug, (sizes.get(slug) ?? 0) + 1);
    }
    return families.filter((f) => (sizes.get(f.slug) ?? 0) >= 4);
  }, [dialogSeen, families, all]);

  /** Афіша жанру: фарба за місцем на колесі, фото родини (кожному жанру родини — інше, далі віддзеркалені). */
  const posters = useMemo(() => {
    const list = roster ?? base;
    const used = new Map<string, number>();
    return new Map(
      list.map((genre, i) => {
        const family = familyOf(genre, families);
        const pool = family?.photos ?? SPARE_PHOTOS;
        const slug = family?.slug ?? "";
        const nth = used.get(slug) ?? 0;
        used.set(slug, nth + 1);
        return [
          genre.id,
          {
            genre,
            name: genreLabel(genre.name),
            paper: paperFor(i, list.length),
            photo: photos[pool[nth % pool.length]!].src,
            flip: Math.floor(nth / pool.length) % 2 === 1,
          },
        ];
      }),
    );
  }, [roster, base, families, genreLabel]);

  const genres = useMemo(
    () => (roster ?? base).filter((g) => !removed.includes(g.id)),
    [roster, base, removed],
  );
  // Жанрів менше, ніж місць на видимій половині, — афіші повторюються по колу.
  const deck = useMemo<SectorData[]>(() => {
    if (!genres.length) return BLANK;
    const copies = Math.ceil(MIN_SECTORS / genres.length);
    return Array.from({ length: copies }, (_, c) =>
      genres.map((g) => ({ key: `${c}-${g.id}`, ...posters.get(g.id)! })),
    ).flat();
  }, [genres, posters]);

  const sound = useWheelSound(settings.sound);
  const sceneRef = useRef<HTMLDivElement>(null);
  const discRef = useRef<HTMLDivElement>(null);
  const owlRef = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  const under = useRef(-1);
  const raf = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      for (const id of timers.current) clearTimeout(id);
    },
    [],
  );

  /**
   * Ставить колесо на кут. Напряму в DOM і лише для видимих секторів: на старті афіші пролітають частіше,
   * ніж React встиг би перемалювати сторінку. Повертає true, якщо під дзьобом уже інша афіша.
   */
  const place = useCallback((a: number, m: number) => {
    angle.current = a;
    const nodes = discRef.current?.children;
    if (!nodes) return false;
    for (let i = 0; i < m; i++) {
      const el = nodes[i] as HTMLElement | undefined;
      if (!el) continue;
      const theta = thetaOf(i, m, a);
      const hidden = Math.abs(theta) > VISIBLE;
      if (el.hidden !== hidden) el.hidden = hidden;
      if (!hidden) el.style.transform = `rotate(${theta.toFixed(2)}deg)`;
    }
    const now = mod(Math.round(-a / STEP), m);
    if (now === under.current) return false;
    nodes[under.current]?.removeAttribute("data-on");
    nodes[now]?.setAttribute("data-on", "");
    under.current = now;
    return true;
  }, []);

  /** Світло за колесом бере фарбу афіші, що зупинилась (не щокадру: це найдорожче перемальовування сцени). */
  const tint = useCallback(() => {
    const paper = deck[under.current]?.paper;
    if (paper) sceneRef.current?.style.setProperty("--tint", paper);
  }, [deck]);

  // Склад змінився — розставляємо афіші заново.
  useLayoutEffect(() => {
    if (spinningRef.current) return;
    const nodes = discRef.current?.children;
    if (nodes) for (const el of nodes) el.removeAttribute("data-on");
    under.current = -1;
    place(angle.current, deck.length);
    tint();
  }, [deck, place, tint]);

  /** Рух від кута до кута; onStep — щоразу, як під дзьобом з'являється інша афіша. */
  const turn = useCallback(
    (to: number, ms: number, ease: (p: number) => number, onStep: () => void, done: () => void) => {
      const from = angle.current;
      const m = deck.length;
      const t0 = performance.now();
      const frame = (now: number) => {
        const p = Math.min(1, Math.max(0, (now - t0) / ms));
        if (place(from + (to - from) * ease(p), m)) onStep();
        if (p < 1) raf.current = requestAnimationFrame(frame);
        else done();
      };
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(frame);
    },
    [deck.length, place],
  );

  // Перша поява: колесо докочується на місце — видно, що воно крутиться.
  const rolledIn = useRef(false);
  useEffect(() => {
    if (rolledIn.current || !genres.length) return;
    rolledIn.current = true;
    if (calm) return;
    place(-STEP * 2, deck.length);
    turn(0, 1100, spinEase, () => {}, tint);
  }, [genres.length, deck.length, calm, place, turn, tint]);

  const enough = genres.length >= MIN_ON_WHEEL;
  const canSpin = !spinning && !leaving && !gliding && enough && !winner;

  const nudge = (dir: 1 | -1) => {
    owlRef.current?.animate(
      [{ rotate: `${dir * 7}deg` }, { rotate: `${dir * -2}deg`, offset: 0.6 }, { rotate: "0deg" }],
      { duration: 170, easing: "ease-out" },
    );
  };

  const reset = () => {
    if (spinningRef.current) return;
    setRoster(null);
    setRemoved([]);
    setLeaving(null);
    setWinner(null);
    setAhead(null);
  };

  const finishWin = (genre: Genre, seed: string) => {
    const poster = posters.get(genre.id)!;
    setWinner({ ...poster, seed });
    setAnnounce(poster.name);
    sound.win();
  };

  const knockOut = (genre: Genre, seed: string) => {
    const rest = genres.filter((g) => g.id !== genre.id);
    setLeaving(genre.id);
    setAnnounce(`${t("wheel.out")} ${genreLabel(genre.name)}`);
    sound.out();
    later(1000, () => {
      // Сусід стає на місце того, хто вибув, решта плавно зсувається.
      const at = genres.findIndex((g) => g.id === genre.id) % rest.length;
      angle.current = -at * STEP;
      setGliding(true);
      setRemoved((r) => [...r, genre.id]);
      setLeaving(null);
      later(450, () => {
        setGliding(false);
        if (rest.length === 1) later(350, () => finishWin(rest[0]!, seed));
      });
    });
  };

  const spin = (dir: 1 | -1 = 1) => {
    if (!canSpin) return;
    sound.unlock();
    if (settings.eliminate && !roster) setRoster(genres);
    const m = deck.length;
    const span = m * STEP;
    const landed = Math.floor(Math.random() * m);
    const genre = deck[landed]!.genre!;
    const seed = newSeed();
    // Переможець гри на вибування — той, хто лишиться; інакше — жанр, що випаде.
    const winning = settings.eliminate
      ? genres.length === 2
        ? genres.find((g) => g.id !== genre.id)!
        : null
      : genre;
    setAhead(winning ? { slug: winning.slug, seed } : null);
    const seconds = SPIN_SECONDS[0] + Math.random() * (SPIN_SECONDS[1] - SPIN_SECONDS[0]);
    // Спершу не в центр сектора, а куди випаде: виглядає природніше. Потім афіша м'яко стає рівно.
    const off = (Math.random() - 0.5) * STEP * 0.7;
    const goal = off - landed * STEP;
    const start = angle.current;
    const far = start + dir * seconds * 290;
    const end = dir > 0 ? far + mod(goal - far, span) : far - mod(far - goal, span);
    spinningRef.current = true;
    setSpinning(true);
    turn(
      end,
      seconds * 1000,
      spinEase,
      () => {
        nudge(dir);
        sound.tick();
      },
      () =>
        turn(
          end - off,
          280,
          settleEase,
          () => {},
          () => {
            spinningRef.current = false;
            setSpinning(false);
            tint();
            if (settings.eliminate) knockOut(genre, seed);
            else finishWin(genre, seed);
          },
        ),
    );
  };

  // Рукою: колесо їде за пальцем, а кинули досить швидко — крутиться далі само. Просто дотик — теж крутить.
  const grab = useRef<{ last: number; at: number; v: number; moved: number } | null>(null);
  const pointerAngle = (e: ReactPointerEvent) => {
    const r = discRef.current!.getBoundingClientRect();
    return (Math.atan2(e.clientY - r.top, e.clientX - r.left) * 180) / Math.PI;
  };
  const onGrab = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canSpin || e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelAnimationFrame(raf.current);
    grab.current = { last: pointerAngle(e), at: e.timeStamp, v: 0, moved: 0 };
  };
  const onDrag = (e: ReactPointerEvent) => {
    const g = grab.current;
    if (!g) return;
    const a = pointerAngle(e);
    const step = mod(a - g.last + 180, 360) - 180;
    const dt = Math.max(1, e.timeStamp - g.at);
    g.v = g.v * 0.5 + (step / dt) * 0.5;
    g.moved += Math.abs(step);
    g.last = a;
    g.at = e.timeStamp;
    if (place(angle.current + step, deck.length)) sound.tick();
  };
  const onRelease = (e: ReactPointerEvent) => {
    const g = grab.current;
    grab.current = null;
    if (!g) return;
    if (g.moved < 1) spin();
    else if (e.timeStamp - g.at < 90 && Math.abs(g.v) > 0.05) spin(g.v > 0 ? 1 : -1);
    else turn(Math.round(angle.current / STEP) * STEP, 260, settleEase, () => {}, tint);
  };

  // Пробіл або Enter — крутити (якщо фокус ні на чому: кнопка «Крутити» сама реагує на пробіл).
  const spinRef = useRef(spin);
  spinRef.current = spin;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if ((tag && tag !== "BODY") || dialog) return;
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        spinRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog]);

  // «Ще раз»: афіша згортається назад у сектор, і колесо одразу крутиться.
  const [respin, setRespin] = useState(false);
  useEffect(() => {
    if (!respin || winner) return;
    setRespin(false);
    if (!settings.eliminate) spinRef.current();
  }, [respin, winner, settings.eliminate]);
  const again = () => {
    if (settings.eliminate) reset();
    else setWinner(null);
    setRespin(true);
  };

  return (
    <div className="wheel-page" data-won={winner ? "" : undefined}>
      <section className="wheel-stage" data-dock={hasTrack || undefined}>
        <div
          ref={sceneRef}
          className="wheel-scene"
          data-state={spinning ? "spin" : "rest"}
          style={{ "--sector": SECTOR_CLIP, "--sw": SECTOR_W, "--sh": SECTOR_H } as CSSProperties}
          inert={!!winner}
        >
          <div className="wheel-glow" aria-hidden />
          <div
            className={cn("wheel-grab", canSpin && "cursor-grab active:cursor-grabbing")}
            onPointerDown={onGrab}
            onPointerMove={onDrag}
            onPointerUp={onRelease}
            onPointerCancel={() => {
              grab.current = null;
            }}
          />
          <div ref={discRef} className="wheel-disc" data-gliding={gliding || undefined} aria-hidden>
            {deck.map((s, i) => (
              <Sector
                key={s.key}
                data={s}
                theta={thetaOf(i, deck.length, 0)}
                hidden={Math.abs(thetaOf(i, deck.length, 0)) > VISIBLE}
                leaving={!!leaving && s.genre?.id === leaving}
              />
            ))}
          </div>
          <div ref={owlRef} className="wheel-owl" aria-hidden>
            <WheelOwl />
          </div>
          <button type="button" onClick={() => spin()} disabled={!canSpin} className="wheel-hub">
            {t("wheel.spin")}
          </button>
        </div>

        {winner ? (
          <WheelPoster key={winner.seed} win={winner} stage={sceneRef} disc={discRef} onAgain={again} />
        ) : null}

        <header className="wheel-bar">
          <div className="min-w-0">
            <h1 className="serif-title text-[24px] leading-tight sm:text-[30px]">{t("nav.wheel")}</h1>
            {inGame && roster ? (
              <p className="mt-1 text-[15px] text-fg-2">
                {t("wheel.koLeft", { count: genres.length, total: roster.length })}
              </p>
            ) : null}
            {!enough && all.length && !roster ? (
              <p className="mt-1 text-[15px] text-warning">{t("wheel.customEmpty")}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 gap-1.5">
            {inGame && !spinning ? (
              <IconButton label={t("wheel.restart")} size="lg" onClick={reset} className="wheel-chip">
                <RotateCcw className="size-5" />
              </IconButton>
            ) : null}
            <IconButton
              label={settings.sound ? t("wheel.soundOff") : t("wheel.soundOn")}
              size="lg"
              onClick={() => update({ sound: !settings.sound })}
              className="wheel-chip"
            >
              {settings.sound ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
            </IconButton>
            <button
              type="button"
              onClick={() => openDialog("settings")}
              disabled={spinning}
              className="wheel-chip flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold disabled:opacity-50"
            >
              <SlidersHorizontal className="size-4" />
              {t("wheel.which")}
            </button>
          </div>
        </header>
        <p className="sr-only" aria-live="polite">
          {announce}
        </p>
      </section>

      {winner ? <WheelPlaylist key={winner.seed} win={winner} /> : null}

      {dialogSeen ? (
        <WheelSettingsDialogs
          view={dialog}
          onView={openDialog}
          settings={settings}
          update={(patch) => update(patch, { composition: true })}
          onEliminate={(eliminate) => {
            update({ eliminate }, { composition: true });
            reset();
          }}
          locked={spinning || inGame}
          families={wheelFamilies}
          genres={all}
        />
      ) : null}
    </div>
  );
}
