"use client";
/** «Батл тижня»: пара пісень, голос одним дотиком, після голосу — як проголосували всі. */
import { endpoints, type WeeklyBattle } from "@musicdb/contracts/client";
import { queryKey, useEndpoint } from "@musicdb/sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import Link from "@/components/ui/link";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useI18n, useT } from "@/lib/i18n";
import { playerKey } from "@/lib/player-key";
import { themeName } from "@/lib/themes";
import { useClip } from "./clip";
import { useClips } from "./use-clips";
import "../pages/stages.css";
import "./weekly.css";

const FIRST = [0, 4, 6] as const;
export const stageOf = (m: number) => (m < 4 ? 0 : m < 6 ? 1 : 2);

export function useWeekly() {
  const t = useT();
  const qc = useQueryClient();
  // Ключ голосу — лише в браузері: на сервері він був би спільний для всіх.
  const [voter, setVoter] = useState<string | null>(null);
  useEffect(() => setVoter(playerKey()), []);
  const input = { query: { voter: voter ?? undefined } };
  const q = useEndpoint(endpoints.games.weekly, input, {
    enabled: !!voter,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const battle = q.data;
  const ids = useMemo(() => battle?.songs.map((s) => s.id) ?? [], [battle?.songs]);
  const { clips, refetch } = useClips(ids);
  const [heard, setHeard] = useState<number | null>(null);
  const clip = useClip(heard === null ? undefined : clips.get(heard)?.url, 30, () => void refetch());
  const { play, stop } = clip;
  // biome-ignore lint/correctness/useExhaustiveDependencies: вмикаємо, щойно людина обрала іншу пісню
  useEffect(() => {
    if (heard !== null) play();
  }, [heard]);
  const listen = (id: number) => {
    if (heard === id) clip.toggle();
    else setHeard(id);
  };
  const vote = async (match: number, choice: 0 | 1) => {
    if (!voter) return;
    try {
      const next = await api.games.vote({ body: { match, choice, voter } });
      qc.setQueryData(queryKey(endpoints.games.weekly, input), next);
    } catch {
      toast.error(t("errors.generic"));
    }
  };
  return {
    battle,
    clips,
    vote,
    listen,
    stop,
    playing: clip.playing ? heard : null,
    failed: !!q.error && !battle,
    refetch: q.refetch,
  };
}
type Weekly = ReturnType<typeof useWeekly>;

/** Коли закінчується етап: «до 26 грудня». */
export function StageEnds({ battle }: { battle: WeeklyBattle }) {
  const { t, locale } = useI18n();
  const last = new Date(Date.parse(battle.stageEndsAt) - 60_000);
  const day = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Kyiv",
  }).format(last);
  return <>{t("weekly.until", { day })}</>;
}

export const stageName = (t: ReturnType<typeof useT>, stage: number) =>
  t(stage === 0 ? "battle.quarterfinal" : stage === 1 ? "battle.semifinal" : "battle.final");

export function WeeklyDuel({ weekly, match, big }: { weekly: Weekly; match: number; big?: boolean }) {
  const t = useT();
  const { battle, clips, playing, listen, vote } = weekly;
  const [busy, setBusy] = useState<0 | 1 | null>(null);
  const m = battle?.matches[match];
  if (!battle || !m || m.a === null || m.b === null) return null;
  const total = m.votes[0] + m.votes[1];
  const shown = m.mine !== null || m.winner !== null;
  return (
    <div className={cn("weekly-duel grid grid-cols-2 gap-2.5", big ? "sm:gap-4" : "sm:gap-3")}>
      {([m.a, m.b] as const).map((n, i) => {
        const song = battle.songs[n]!;
        const cover = clips.get(song.id)?.coverUrl;
        const part = total ? Math.round((m.votes[i as 0 | 1] / total) * 100) : 0;
        const share = i === 0 ? part : total ? 100 - Math.round((m.votes[0] / total) * 100) : 0;
        const mine = m.mine === i;
        return (
          <div key={song.id} className="weekly-side relative isolate overflow-hidden rounded-2xl">
            <button
              type="button"
              disabled={busy !== null || m.winner !== null}
              aria-pressed={mine}
              onClick={async () => {
                setBusy(i as 0 | 1);
                await vote(match, i as 0 | 1);
                setBusy(null);
              }}
              className="flex w-full flex-col text-left"
            >
              <span
                className={cn(
                  "relative block w-full overflow-hidden bg-white/8",
                  big ? "aspect-square" : "aspect-[5/4]",
                )}
              >
                {cover ? <img src={cover} alt="" className="size-full object-cover" /> : null}
                <span className="weekly-shade absolute inset-0" />
                {shown ? (
                  <span
                    className={cn(
                      "weekly-share absolute right-3 bottom-1.5 text-[38px] sm:text-[46px]",
                      share < 50 && "text-white/65",
                    )}
                  >
                    {share}%
                  </span>
                ) : null}
              </span>
              <span className="relative block w-full px-3.5 pt-2.5 pb-3">
                <span
                  className="weekly-bar absolute inset-y-0 left-0 -z-10"
                  style={{ width: shown ? `${share}%` : 0 }}
                />
                <span className="block truncate text-[16px] font-bold sm:text-[17px]">{song.title}</span>
                <span className="block truncate text-[14px] text-white/75">{song.artist}</span>
                <span
                  className={cn(
                    "mt-2.5 flex h-10 items-center justify-center gap-1.5 rounded-full text-[15px] font-bold transition-colors",
                    mine ? "bg-[var(--weekly)] text-black" : "bg-white/16",
                    m.winner !== null && !mine && "invisible",
                  )}
                >
                  {mine ? (
                    <>
                      <Check className="size-4.5" strokeWidth={3} /> {t("weekly.voted")}
                    </>
                  ) : (
                    t("weekly.vote")
                  )}
                </span>
              </span>
            </button>
            <button
              type="button"
              disabled={!clips.get(song.id)}
              onClick={() => listen(song.id)}
              aria-label={`${playing === song.id ? t("daily.stop") : t("common.play")}: ${song.title}`}
              className="absolute top-2.5 left-2.5 flex size-11 items-center justify-center rounded-full bg-white text-black shadow-lg transition-transform active:scale-95 disabled:opacity-40"
            >
              {playing === song.id ? (
                <Pause className="size-5" fill="currentColor" strokeWidth={0} />
              ) : (
                <Play className="size-5 translate-x-px" fill="currentColor" strokeWidth={0} />
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Блок на головній: одна пара за раз, після голосу — наступна. */
export function WeeklyBand() {
  const t = useT();
  const weekly = useWeekly();
  const { battle } = weekly;
  const open = useMemo(
    () => battle?.matches.flatMap((m, i) => (stageOf(i) === battle.stage && m.a !== null ? [i] : [])) ?? [],
    [battle],
  );
  const [at, setAt] = useState<number | null>(null);
  const left = open.filter((i) => battle?.matches[i]?.mine === null);
  // Спершу показуємо пару, де людина ще не голосувала; далі гортаємо самі, але даємо роздивитися відсотки.
  useEffect(() => {
    if (at === null && open.length) setAt(left[0] ?? open[0]!);
  }, [at, open, left]);
  const mine = at === null ? null : battle?.matches[at]?.mine;
  const [voted, setVoted] = useState(false);
  const nextUp = left[0];
  useEffect(() => {
    if (!voted || mine === null || nextUp === undefined) return;
    const id = setTimeout(() => {
      setAt(nextUp);
      setVoted(false);
    }, 1800);
    return () => clearTimeout(id);
  }, [voted, mine, nextUp]);
  if (weekly.failed) return null;
  if (!battle || at === null) return <div className="skeleton h-[420px] rounded-[22px] sm:h-[360px]" />;
  const current = open.includes(at) ? at : open[0]!;
  return (
    <section className="weekly rounded-[22px] p-4 text-white sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 className="arena-title text-[30px] sm:text-[42px]">{t("weekly.title")}</h2>
          <p className="text-[16px] font-semibold text-[var(--weekly)]">{themeName(t, battle.theme)}</p>
        </div>
        <p className="text-[14.5px] text-white/75">
          {stageName(t, battle.stage)}, <StageEnds battle={battle} />
        </p>
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-center gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(240px,1fr)] lg:gap-8 xl:grid-cols-[minmax(0,620px)_minmax(0,1fr)] wide:grid-cols-[minmax(0,760px)_minmax(0,1fr)]">
        <WeeklyDuel
          key={current}
          match={current}
          weekly={{
            ...weekly,
            vote: async (m, c) => {
              await weekly.vote(m, c);
              setVoted(true);
            },
          }}
        />
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 lg:flex-col lg:items-stretch lg:gap-2">
          <div className="flex gap-1.5 lg:flex-col">
            {open.map((i) => {
              const m = battle.matches[i]!;
              const n = i - FIRST[battle.stage as 0 | 1 | 2] + 1;
              const total = m.votes[0] + m.votes[1];
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={t("weekly.pair", { n })}
                  aria-current={i === current || undefined}
                  onClick={() => {
                    setVoted(false);
                    setAt(i);
                  }}
                  className={cn(
                    "flex size-10 items-center justify-center rounded-full text-[16px] font-bold transition-colors lg:h-auto lg:w-full lg:justify-start lg:gap-4 lg:rounded-xl lg:px-4 lg:py-2.5 lg:text-left",
                    i === current ? "bg-white text-black" : "bg-white/12 hover:bg-white/22",
                  )}
                >
                  {m.mine !== null && i !== current ? (
                    <Check className="size-5 shrink-0 text-[var(--weekly)] lg:hidden" strokeWidth={3} />
                  ) : (
                    <span className="lg:hidden">{n}</span>
                  )}
                  <span className="hidden min-w-0 flex-1 lg:block">
                    {([m.a, m.b] as const).map((x, k) => (
                      <span
                        key={k}
                        className="flex items-baseline justify-between gap-3 text-[15px] leading-snug"
                      >
                        <span className={cn("truncate", m.mine === k ? "font-bold" : "font-medium")}>
                          {x === null ? "" : `${battle.songs[x]!.artist}, ${battle.songs[x]!.title}`}
                        </span>
                        {m.mine !== null && total ? (
                          <span className="tabular-nums">
                            {k
                              ? 100 - Math.round((m.votes[0] / total) * 100)
                              : Math.round((m.votes[0] / total) * 100)}
                            %
                          </span>
                        ) : null}
                      </span>
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <Link
            href="/battle/week"
            className="inline-flex h-10 items-center gap-2 text-[15px] font-semibold whitespace-nowrap underline-offset-4 hover:underline lg:mt-2 lg:px-4"
          >
            {t("weekly.bracket")} <ArrowRight className="size-4.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
