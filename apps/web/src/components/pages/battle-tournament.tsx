"use client";
/**
 * Екран турніру батлу. Стан — початковий порядок і вибори (логіка — @musicdb/player/tournament),
 * тому «крок назад» миттєвий, а незавершений турнір зберігається й продовжується після оновлення сторінки.
 * «З приспіву» — пісні стартують із третини; «Не можу обрати» — монетка; рейтинг можна зберегти плейлистом.
 */
import { endpoints, type Track } from "@musicdb/contracts/client";
import {
  championPath,
  isPowerOfTwo,
  podium,
  replayTournament,
  type TournamentState,
  tournamentKey,
  tournamentRanking,
} from "@musicdb/player";
import { invalidate, useMe } from "@musicdb/sdk/react";
import { MEDALS, placeholderGradient } from "@musicdb/tokens";
import { useQueryClient } from "@tanstack/react-query";
import {
  Crown,
  Dices,
  ListMusic,
  Music,
  Network,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Undo2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { SavePlaylistDialog } from "@/components/music/save-playlist";
import { Button, IconButton } from "@/components/ui/button";
import { Confetti } from "@/components/ui/confetti";
import { api } from "@/lib/api";
import { addWinner, loadChorus, saveBattle, saveChorus } from "@/lib/battle-storage";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { sized } from "@/lib/image";
import { useAuthGate } from "@/lib/use-auth-gate";
import { playerStore } from "@/player/store";
import { loadYouTubeApi, type YTPlayer } from "@/player/youtube";
import { BRACKET_MAX, Bracket } from "./battle-bracket";
import "./stages.css";

type Media = { kind: "youtube"; videoId: string } | { kind: "audio"; url: string } | { kind: "none" };

/** Плеєр однієї сторони реєструє себе, щоб грав лише один бік і працювали «Послухати»/наведення. */
type SideControl = { play(): void; pause(): void };

/** «З приспіву»: старт із третини пісні (приспів зазвичай там), не пізніше 75 с. */
const chorusStart = (t: Track) => Math.min(75, Math.round((t.durationMs / 1000) * 0.33)) || 45;

export function Tournament({
  initial,
  title,
  initialChoices = [],
  battleId,
  runKey,
  onRematch,
  onExit,
}: {
  initial: Track[];
  title: string;
  initialChoices?: (0 | 1)[];
  battleId?: string | undefined;
  runKey: string;
  onRematch: () => void;
  onExit: () => void;
}) {
  const t = useT();
  const [choices, setChoices] = useState<(0 | 1)[]>(initialChoices);
  const state = useMemo(() => replayTournament(initial, choices), [initial, choices]);
  const [flash, setFlash] = useState<0 | 1 | null>(null);
  const [chorus, setChorus] = useState(false);
  const [playingSide, setPlayingSide] = useState<0 | 1 | null>(null);
  const controls = useRef<(SideControl | null)[]>([null, null]);
  const thumbs = useRef(new Map<string, string>());
  const recorded = useRef(false);
  const me = useMe().data;
  const qc = useQueryClient();
  const [winStats, setWinStats] = useState<{ wins: number; mine: number } | null>(null);
  const { size, rounds, champion, played } = state;
  const pair = state.pair;
  // Сітка: сама відкривається між раундами на дві секунди або кнопкою — доки не закриють.
  const [board, setBoard] = useState<"break" | "open" | null>(null);
  const { stage } = state;
  const drawn =
    size <= BRACKET_MAX ? initial : stage <= BRACKET_MAX && isPowerOfTwo(stage) ? state.round : null;
  const lastRound = useRef(stage);
  useEffect(() => {
    const before = lastRound.current;
    lastRound.current = stage;
    if (champion || stage >= before || stage > BRACKET_MAX) return;
    setBoard("break");
    const id = setTimeout(() => setBoard((b) => (b === "break" ? null : b)), 2400);
    return () => clearTimeout(id);
  }, [stage, champion]);

  useEffect(() => setChorus(loadChorus()), []);

  // Основний плеєр — на паузу: інакше звучало б три джерела одночасно.
  useEffect(() => {
    playerStore.getState().pause();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  // Збереження прогресу; після перемоги — запис у «Мої переможці» й очищення.
  useEffect(() => {
    if (champion) {
      saveBattle(null);
      if (!recorded.current) {
        recorded.current = true;
        addWinner(champion, title, size);
        if (battleId)
          api.battle
            .finish({
              params: { id: battleId },
              body: { runKey, order: initial.map((x) => x.id), choices: choices.join("") },
            })
            .then(() => invalidate(qc, endpoints.battle.get, endpoints.battle.list))
            .catch(() => toast.error(t("battle.statsFailed")));
        // Перемога зараховується пісні на сервері (раз на турнір); гостям — лише показуємо лічильник.
        const key = tournamentKey(
          initial.map((x) => x.id),
          choices,
        );
        const req = me
          ? api.battle.recordWin({
              body: { trackId: champion.id, battleKey: key, poolSize: size, poolTitle: title },
            })
          : api.battle.wins({ params: { id: champion.id } });
        req.then((r) => setWinStats({ wins: r.wins, mine: r.mine })).catch(() => setWinStats(null));
      }
    } else {
      recorded.current = false;
      setWinStats(null);
      saveBattle({ title, initial, choices, savedAt: Date.now(), battleId, runKey });
    }
  }, [champion, choices, initial, title, size, me, battleId, runKey, qc, t]);

  const roundTitle = useCallback(
    (len: number, m?: number) => {
      if (len === 2) return t("battle.final");
      if (!isPowerOfTwo(len)) return t("battle.qualifier");
      const pairLabel = m !== undefined ? ` — ${m}/${len / 2}` : "";
      if (len === 4) return `${t("battle.semifinal")}${pairLabel}`;
      if (len === 8) return `${t("battle.quarterfinal")}${pairLabel}`;
      const x = rounds - Math.log2(len) + 1;
      return m !== undefined
        ? `${t("battle.round", { x, n: rounds })}${pairLabel}`
        : t("battle.roundShort", { x });
    },
    [rounds, t],
  );

  const choose = useCallback(
    (side: 0 | 1) => {
      if (champion || flash !== null || !pair) return;
      for (const c of controls.current) c?.pause();
      setFlash(side);
      setTimeout(() => {
        setFlash(null);
        setChoices((c) => [...c, side]);
      }, 380);
    },
    [champion, flash, pair],
  );

  const undo = useCallback(() => {
    if (flash !== null) return;
    setChoices((c) => c.slice(0, -1));
  }, [flash]);

  const coin = useCallback(() => {
    choose(Math.random() < 0.5 ? 0 : 1);
  }, [choose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "z" || e.key === "я")) {
        e.preventDefault();
        undo();
      } else if (e.key === "Escape") {
        if (board) setBoard(null);
        else onExit();
      } else if (board) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setBoard(null);
        }
      } else if (!champion && (e.key === "ArrowLeft" || e.key === "1")) {
        e.preventDefault();
        choose(0);
      } else if (!champion && (e.key === "ArrowRight" || e.key === "2")) {
        e.preventDefault();
        choose(1);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [choose, undo, onExit, champion, board]);

  const register = (side: 0 | 1) => (c: SideControl | null) => {
    controls.current[side] = c;
  };
  const onSidePlay = (side: 0 | 1) => {
    controls.current[side === 0 ? 1 : 0]?.pause();
    setPlayingSide(side);
  };
  const thumbOf = useCallback(
    (track: Track) => track.release?.coverUrl ?? thumbs.current.get(track.id) ?? null,
    [],
  );

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-[60] flex animate-fade-in flex-col overflow-hidden",
        champion ? "bg-bg" : "arena text-white",
      )}
      role="dialog"
      aria-modal="true"
      aria-label={t("nav.battle")}
    >
      {champion ? <div className="champion-rays" aria-hidden /> : null}
      {champion || !pair ? null : <Backdrop pair={pair} flash={flash} />}

      <header className="relative z-20 flex items-center gap-2 px-4 pt-3 pb-2 sm:px-6 sm:pt-4">
        {champion ? (
          <span className="flex-1" />
        ) : (
          <div className="min-w-0 flex-1">
            <div className="arena-title truncate pb-0.5 text-[24px] sm:text-[34px]">{roundTitle(stage)}</div>
            <Pips round={state.round.length} match={state.match} />
          </div>
        )}
        {!champion ? (
          <>
            <button
              type="button"
              aria-pressed={chorus}
              onClick={() => {
                setChorus((c) => {
                  saveChorus(!c);
                  return !c;
                });
              }}
              title={t("battle.chorusHint")}
              className={cn(
                "hidden h-11 items-center gap-2 rounded-full px-4 text-[14.5px] font-semibold transition-colors sm:inline-flex",
                chorus ? "bg-white text-black" : "bg-black/45 hover:bg-black/65",
              )}
            >
              <SkipForward className="size-4" /> {t("battle.chorus")}
            </button>
            <RoundButton label={t("battle.random")} onClick={coin}>
              <Dices className="size-5" />
            </RoundButton>
            {drawn ? (
              <RoundButton label={t("battle.bracket")} onClick={() => setBoard("open")}>
                <Network className="size-5 -rotate-90" />
              </RoundButton>
            ) : null}
            <RoundButton label={t("battle.undo")} onClick={undo} disabled={!choices.length}>
              <Undo2 className="size-5" />
            </RoundButton>
            <RoundButton label={t("battle.exit")} onClick={onExit}>
              <X className="size-5" />
            </RoundButton>
          </>
        ) : (
          <IconButton label={t("battle.exit")} onClick={onExit}>
            <X className="size-5" />
          </IconButton>
        )}
      </header>

      {board && drawn && !champion ? (
        <div className="absolute inset-0 z-30 flex animate-fade-in flex-col items-center justify-center arena isolate gap-6 overflow-y-auto px-4 py-8 sm:px-10">
          <div className="arena-lights" aria-hidden />
          <h2 className="arena-title animate-pop text-[56px] sm:text-[110px]">{roundTitle(stage)}</h2>
          <div className="w-full max-w-[1180px]">
            <Bracket tracks={drawn} size={drawn.length} state={state}>
              <button
                type="button"
                onClick={() => setBoard(null)}
                className="flex size-[92px] items-center justify-center rounded-full bg-accent text-[18px] font-bold text-on-accent shadow-[0_0_0_7px_#0b0b10] transition-transform outline-offset-8 active:scale-[0.95] sm:size-[140px] sm:text-[22px]"
              >
                {t("battle.next")}
              </button>
            </Bracket>
          </div>
        </div>
      ) : null}

      {champion ? (
        <Champion
          state={state}
          title={title}
          winStats={winStats}
          thumbOf={thumbOf}
          roundTitle={roundTitle}
          onListen={() => {
            playerStore.getState().playContext([champion], 0, { type: "battle", name: t("nav.battle") });
            onExit();
          }}
          onRematch={onRematch}
        />
      ) : pair ? (
        <div className="relative z-10 grid min-h-0 flex-1 grid-rows-2 md:grid-cols-2 md:grid-rows-1">
          {pair.map((track, i) => {
            const side = i as 0 | 1;
            return (
              <BattleSide
                key={`${side}-${track.id}-${played}`}
                track={track}
                side={side}
                startAt={chorus ? chorusStart(track) : 0}
                flash={flash === null ? null : flash === side ? "win" : "lose"}
                playing={playingSide === side}
                register={register(side)}
                onPlay={() => onSidePlay(side)}
                onPause={() => setPlayingSide((p) => (p === side ? null : p))}
                onThumb={(url) => thumbs.current.set(track.id, url)}
                onChoose={() => choose(side)}
              />
            );
          })}
          <span
            key={played}
            className="vs-mark pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 text-[58px] leading-none text-white drop-shadow-[0_6px_24px_rgb(0_0_0/0.9)] md:top-[22%] md:text-[150px]"
            aria-hidden
          >
            VS
          </span>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}

/** Дві обкладинки на всю сцену: ліва й права половини (на телефоні — верх і низ). */
function Backdrop({ pair, flash }: { pair: [Track, Track]; flash: 0 | 1 | null }) {
  return (
    <div
      className="absolute inset-0 grid grid-rows-2 gap-[6px] bg-white md:grid-cols-2 md:grid-rows-1"
      aria-hidden
    >
      {pair.map((track, i) => {
        const cover = sized(track.release?.coverUrl, 1000);
        const [a, b] = placeholderGradient(track.id);
        return (
          <div
            key={`${i}-${track.id}`}
            className={cn(
              "relative overflow-hidden transition-[filter] duration-300",
              i ? "duel-b" : "duel-a",
              flash !== null && flash !== i && "brightness-[0.35] grayscale",
            )}
          >
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{ backgroundImage: cover ? `url("${cover}")` : `linear-gradient(135deg, ${a}, ${b})` }}
            />
            <div
              className={cn(
                "absolute inset-0 opacity-70 mix-blend-multiply",
                i ? "bg-[var(--blue)]" : "bg-[var(--red)]",
              )}
            />
            <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(8_8_12/0.94),rgb(8_8_12/0.35)_60%,rgb(8_8_12/0.6))]" />
          </div>
        );
      })}
    </div>
  );
}

/** Скільки пар у раунді й на якій ми зараз. Понад 32 пари — числом. */
function Pips({ round, match }: { round: number; match: number }) {
  const n = round / 2;
  if (n === 1) return null;
  if (n > 32)
    return (
      <div className="mt-1 text-[14.5px] font-medium text-white/85 tabular-nums">
        {match + 1} / {n}
      </div>
    );
  return (
    <div className="mt-2 flex max-w-xs gap-1" role="img" aria-label={`${match + 1} / ${n}`}>
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-1.5 flex-1 rounded-full",
            i < match ? "bg-accent" : i === match ? "bg-white" : "bg-white/30",
          )}
        />
      ))}
    </div>
  );
}

function RoundButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-black/45 transition-[background-color,scale] hover:bg-black/65 active:scale-[0.94] disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function BattleSide({
  track,
  side,
  startAt,
  flash,
  playing,
  register,
  onPlay,
  onPause,
  onThumb,
  onChoose,
}: {
  track: Track;
  side: 0 | 1;
  startAt: number;
  flash: "win" | "lose" | null;
  playing: boolean;
  register: (c: SideControl | null) => void;
  onPlay: () => void;
  onPause: () => void;
  onThumb: (url: string) => void;
  onChoose: () => void;
}) {
  const t = useT();
  const [media, setMedia] = useState<Media | null>(null);
  const control = useRef<SideControl | null>(null);
  const thumbCb = useRef(onThumb);
  thumbCb.current = onThumb;

  useEffect(() => {
    let cancelled = false;
    setMedia(null);
    (async (): Promise<Media> => {
      if (track.playback.youtubeVideoId) return { kind: "youtube", videoId: track.playback.youtubeVideoId };
      try {
        const src = await api.tracks.playback({
          params: { id: track.id },
          query: { prefer: track.playback.audio ? "audio" : "youtube" },
        });
        return src.type === "youtube"
          ? { kind: "youtube", videoId: src.videoId }
          : { kind: "audio", url: src.url };
      } catch {
        return { kind: "none" };
      }
    })().then((m) => {
      if (cancelled) return;
      setMedia(m);
      if (m.kind === "youtube") thumbCb.current(`https://i.ytimg.com/vi/${m.videoId}/hqdefault.jpg`);
    });
    return () => {
      cancelled = true;
    };
  }, [track.id, track.playback.youtubeVideoId, track.playback.audio]);

  const proxy = useMemo<SideControl>(
    () => ({ play: () => control.current?.play(), pause: () => control.current?.pause() }),
    [],
  );
  useEffect(() => {
    register(proxy);
    return () => register(null);
  }, [register, proxy]);

  return (
    <article
      className={cn(
        "flex min-h-0 min-w-0 flex-col items-center gap-2.5 px-4 text-center transition-[transform,opacity] duration-300 sm:px-8 md:justify-end md:gap-5 md:pb-10",
        side === 0 ? "justify-end max-md:pb-10" : "justify-end max-md:pb-5",
        flash === "win" && "scale-[1.03]",
        flash === "lose" && "opacity-30",
      )}
    >
      <div className="relative aspect-video overflow-hidden rounded-xl bg-black shadow-[0_24px_60px_-20px_rgb(0_0_0/0.9)] max-w-full max-md:h-[21dvh] md:w-full md:max-w-[620px]">
        {media?.kind === "youtube" ? (
          <YouTubeSide
            videoId={media.videoId}
            startAt={startAt}
            controlRef={control}
            onPlay={onPlay}
            onPause={onPause}
          />
        ) : media?.kind === "audio" ? (
          <AudioSide
            url={media.url}
            startAt={startAt}
            track={track}
            controlRef={control}
            onPlay={onPlay}
            onPause={onPause}
          />
        ) : media?.kind === "none" ? (
          <div className="flex size-full flex-col items-center justify-center gap-2 text-muted">
            <Music className="size-8" />
            <span className="text-sm">{t("battle.videoNotFound")}</span>
          </div>
        ) : (
          <div className="skeleton size-full" />
        )}
      </div>
      <div className="w-full min-w-0 max-w-[620px]">
        {/* Місце під два рядки: відео обох сторін стоять на одній висоті. */}
        <div className="md:flex md:min-h-[118px] md:items-end md:justify-center">
          <h2
            className="arena-title line-clamp-1 text-[24px] text-balance sm:text-[32px] md:line-clamp-2 md:text-[50px]"
            title={track.title}
          >
            {track.title}
          </h2>
        </div>
        <p className="mt-0.5 line-clamp-1 text-[14.5px] text-white/85 md:text-[18px]">
          {track.artists.map((x) => x.name).join(", ")}
        </p>
        <div className="mt-2.5 flex items-center justify-center gap-2 md:mt-5">
          <button
            type="button"
            onClick={onChoose}
            aria-label={`${t("battle.choose")}: ${track.title}`}
            className="h-12 rounded-full bg-accent px-6 text-[16px] font-bold text-on-accent transition-transform outline-offset-4 active:scale-[0.96] max-md:min-w-44 md:h-14 md:min-w-56 md:text-[19px]"
          >
            {t("battle.pick")}
          </button>
          <button
            type="button"
            onClick={() => (playing ? proxy.pause() : proxy.play())}
            disabled={!media || media.kind === "none"}
            aria-label={playing ? t("common.pause") : t("battle.listen")}
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-black transition-transform outline-offset-4 active:scale-[0.94] disabled:opacity-40 md:size-14"
          >
            {playing ? (
              <Pause className="size-5" fill="currentColor" strokeWidth={0} />
            ) : (
              <Play className="size-5 translate-x-[1px]" fill="currentColor" strokeWidth={0} />
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

function YouTubeSide({
  videoId,
  startAt,
  controlRef,
  onPlay,
  onPause,
}: {
  videoId: string;
  startAt: number;
  controlRef: React.RefObject<SideControl | null>;
  onPlay: () => void;
  onPause: () => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const handlers = useRef({ onPlay, onPause });
  handlers.current = { onPlay, onPause };

  useEffect(() => {
    let destroyed = false;
    void loadYouTubeApi().then(() => {
      if (destroyed || !mount.current) return;
      const host = document.createElement("div");
      mount.current.appendChild(host);
      player.current = new window.YT!.Player(host, {
        width: "100%",
        height: "100%",
        videoId,
        playerVars: { autoplay: 0, controls: 1, rel: 0, playsinline: 1, modestbranding: 1, start: startAt },
        events: {
          onReady: (e: { target: YTPlayer }) => {
            const s = playerStore.getState();
            e.target.setVolume(Math.round((s.muted ? 0 : s.volume) * 100));
          },
          onStateChange: (e: { data: number }) => {
            if (e.data === 1) handlers.current.onPlay();
            else if (e.data === 2 || e.data === 0) handlers.current.onPause();
          },
        },
      });
    });
    controlRef.current = {
      play: () => player.current?.playVideo?.(),
      pause: () => player.current?.pauseVideo?.(),
    };
    return () => {
      destroyed = true;
      controlRef.current = null;
      try {
        player.current?.destroy();
      } catch {
        // iframe уже прибрано
      }
      player.current = null;
      if (mount.current) mount.current.innerHTML = "";
    };
  }, [videoId, startAt, controlRef]);

  return <div ref={mount} className="size-full [&_iframe]:size-full" />;
}

function AudioSide({
  url,
  startAt,
  track,
  controlRef,
  onPlay,
  onPause,
}: {
  url: string;
  startAt: number;
  track: Track;
  controlRef: React.RefObject<SideControl | null>;
  onPlay: () => void;
  onPause: () => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState({ cur: 0, dur: 0, paused: true });
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    const s = playerStore.getState();
    el.volume = s.muted ? 0 : s.volume;
    controlRef.current = { play: () => void el.play().catch(() => {}), pause: () => el.pause() };
    return () => {
      el.pause();
      controlRef.current = null;
    };
  }, [controlRef]);
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  return (
    <div className="relative flex size-full flex-col items-center justify-center gap-4 p-4">
      {track.release?.coverUrl ? (
        <img
          src={track.release.coverUrl}
          alt=""
          className="absolute inset-0 size-full object-cover opacity-40 blur-sm"
        />
      ) : null}
      {/* biome-ignore lint/a11y/useMediaCaption: музика без тексту */}
      <audio
        ref={audio}
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => {
          if (startAt && e.currentTarget.duration > startAt) e.currentTarget.currentTime = startAt;
        }}
        onPlay={() => {
          setTime((x) => ({ ...x, paused: false }));
          onPlay();
        }}
        onPause={() => {
          setTime((x) => ({ ...x, paused: true }));
          onPause();
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setTime({ cur: el.currentTime, dur: el.duration || 0, paused: el.paused });
        }}
      />
      <button
        type="button"
        onClick={() => (time.paused ? controlRef.current?.play() : controlRef.current?.pause())}
        className="accent-grad relative flex size-16 items-center justify-center rounded-full shadow-xl transition-transform hover:scale-105 active:scale-95"
        aria-label={time.paused ? "play" : "pause"}
      >
        {time.paused ? (
          <Play className="size-7 translate-x-[2px]" fill="currentColor" strokeWidth={0} />
        ) : (
          <Pause className="size-7" fill="currentColor" strokeWidth={0} />
        )}
      </button>
      <div className="relative w-full max-w-xs">
        <button
          type="button"
          aria-label="seek"
          className="block h-1.5 w-full overflow-hidden rounded-full bg-white/20"
          onClick={(e) => {
            const el = audio.current;
            if (!el?.duration) return;
            const r = e.currentTarget.getBoundingClientRect();
            el.currentTime = ((e.clientX - r.left) / r.width) * el.duration;
          }}
        >
          <span
            className="block h-full bg-accent"
            style={{ width: `${time.dur ? (time.cur / time.dur) * 100 : 0}%` }}
          />
        </button>
        <div className="mt-1 text-center text-xs text-white/80 tabular-nums">
          {fmt(time.cur)} / {fmt(time.dur)}
        </div>
      </div>
    </div>
  );
}

function Champion({
  state,
  title,
  winStats,
  thumbOf,
  roundTitle,
  onListen,
  onRematch,
}: {
  state: TournamentState<Track>;
  title: string;
  winStats: { wins: number; mine: number } | null;
  thumbOf: (t: Track) => string | null;
  roundTitle: (len: number) => string;
  onListen: () => void;
  onRematch: () => void;
}) {
  const t = useT();
  const me = useMe().data;
  const gate = useAuthGate();
  const champion = state.champion!;
  const path = championPath(state);
  const places = podium(state);
  const cover = thumbOf(champion);

  const [saving, setSaving] = useState(false);
  const saveRanking = gate(() => setSaving(true));

  return (
    <div className="scroll-area relative z-10 min-h-0 flex-1 overflow-y-auto">
      <div className="relative mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="relative flex flex-col items-center text-center">
          <Confetti count={90} top="30%" />
          <div className="relative animate-pop">
            <Crown
              className="absolute -top-7 left-1/2 size-9 -translate-x-1/2 drop-shadow"
              style={{ color: MEDALS[0] }}
              fill="currentColor"
            />
            <div
              className="size-52 overflow-hidden rounded-xl shadow-2xl ring-4 sm:size-72"
              style={{ ["--tw-ring-color" as string]: MEDALS[0] }}
            >
              {cover ? (
                <img src={cover} alt="" className="size-full object-cover" />
              ) : (
                <div className="accent-grad flex size-full items-center justify-center">
                  <Music className="size-16" />
                </div>
              )}
            </div>
          </div>
          <span className="mt-5 text-[16px] font-semibold text-accent">{t("battle.champion")}</span>
          <h2 className="arena-title mt-1 text-[44px] text-balance sm:text-[80px]">{champion.title}</h2>
          <p className="mt-1 text-[17px] text-fg-2">{champion.artists.map((a) => a.name).join(", ")}</p>
          {/* Скільки разів ця пісня вигравала батли на всьому сайті. */}
          {winStats?.wins ? (
            <p className="mt-2 text-[15px] text-fg-2">
              {winStats.wins} {t("battle.titles", { count: winStats.wins })}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button size="lg" onClick={onListen}>
              <Play className="size-4" fill="currentColor" /> {t("battle.listenWinner")}
            </Button>
            {me ? (
              <Button size="lg" variant="outline" onClick={saveRanking}>
                <ListMusic className="size-4" /> {t("battle.saveRanking")}
              </Button>
            ) : null}
            <Button size="lg" variant="outline" onClick={onRematch}>
              <RotateCcw className="size-4" /> {t("battle.rematch")}
            </Button>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
          <section>
            <h3 className="serif-title mb-3 text-xl">{t("battle.path")}</h3>
            <ol className="relative space-y-3 border-l border-line pl-5">
              {path.map((m, i) => (
                <li
                  key={`${m.size}-${m.loser.id}`}
                  className="relative animate-rise"
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  <span
                    className={cn(
                      "absolute top-3 -left-[26px] size-3 rounded-full border-2 border-bg",
                      m.size === 2 ? "bg-accent" : "bg-line-strong",
                    )}
                  />
                  <span className="text-[13px] font-semibold text-accent">{roundTitle(m.size)}</span>
                  <div className="mt-1 flex items-center gap-3">
                    <Thumb src={thumbOf(m.loser)} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{m.loser.title}</div>
                      <div className="truncate text-xs text-muted">
                        {m.loser.artists.map((a) => a.name).join(", ")}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          {places.second ? (
            <section>
              <h3 className="serif-title mb-3 text-xl">{t("battle.podium")}</h3>
              <div className="grid grid-cols-3 items-end gap-2">
                <PodiumCol place={2} tracks={[places.second]} thumbOf={thumbOf} />
                <PodiumCol place={1} tracks={[champion]} thumbOf={thumbOf} />
                <PodiumCol place={3} tracks={places.third} thumbOf={thumbOf} />
              </div>
            </section>
          ) : null}
        </div>
      </div>
      <SavePlaylistDialog
        open={saving}
        onOpenChange={setSaving}
        defaultTitle={t("battle.rankingTitle", { title })}
        description={t("battle.rankingSaved")}
        loadTracks={() => tournamentRanking(state)}
      />
    </div>
  );
}

function Thumb({ src }: { src: string | null }) {
  return src ? (
    <img src={src} alt="" className="size-11 shrink-0 rounded-md object-cover" loading="lazy" />
  ) : (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-surface-3 text-muted">
      <Music className="size-5" />
    </span>
  );
}

function PodiumCol({
  place,
  tracks,
  thumbOf,
}: {
  place: 1 | 2 | 3;
  tracks: Track[];
  thumbOf: (t: Track) => string | null;
}) {
  const medal = MEDALS[place - 1]!;
  const height = { 1: "h-28", 2: "h-20", 3: "h-14" }[place];
  return (
    <div
      className="flex min-w-0 animate-rise flex-col items-center gap-2"
      style={{ animationDelay: `${place * 90}ms` }}
    >
      <div className="flex -space-x-3">
        {tracks.map((x) => (
          <div
            key={x.id}
            className="rounded-md ring-2"
            style={{ ["--tw-ring-color" as string]: medal }}
            title={`${x.artists.map((a) => a.name).join(", ")} — ${x.title}`}
          >
            <Thumb src={thumbOf(x)} />
          </div>
        ))}
      </div>
      <div className="w-full min-w-0 text-center">
        {tracks.map((x) => (
          <div key={x.id} className="truncate text-xs font-semibold">
            {x.title}
          </div>
        ))}
      </div>
      <div
        className={cn("flex w-full items-start justify-center rounded-t-lg pt-1", height)}
        style={{
          background: `linear-gradient(180deg, color-mix(in srgb, ${medal} 34%, transparent), transparent)`,
        }}
      >
        <span className="font-serif text-3xl font-bold" style={{ color: medal }}>
          {place}
        </span>
      </div>
    </div>
  );
}
