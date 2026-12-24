"use client";
/** Сторінка «Батлу тижня»: усі пари етапу й сітка до фіналу. */
import { Share2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { StageEnds, stageName, stageOf, useWeekly, WeeklyDuel } from "@/components/games/weekly";
import { Button } from "@/components/ui/button";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { shareLink } from "@/lib/share";
import { themeName } from "@/lib/themes";

export function WeeklyView() {
  const t = useT();
  const weekly = useWeekly();
  const { battle, clips } = weekly;
  if (weekly.failed)
    return (
      <div className="py-24 text-center">
        <p className="mb-4 text-muted">{t("common.error")}</p>
        <Button onClick={() => weekly.refetch()}>{t("common.retry")}</Button>
      </div>
    );
  const open =
    battle?.matches.flatMap((m, i) => (stageOf(i) === battle.stage && m.a !== null ? [i] : [])) ?? [];
  const share = () =>
    shareLink({ title: t("weekly.title"), url: `${location.origin}/battle/week` }).then(
      (copied) => copied && toast(t("daily.copied")),
      () => toast.error(t("errors.generic")),
    );
  return (
    <div className="weekly relative isolate -mt-topbar -mb-dock min-h-dvh pt-[calc(var(--topbar)+16px)] pb-[calc(var(--dock)+16px)] text-white">
      <div className="mx-auto max-w-[1180px] px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <h1 className="arena-title text-[50px] sm:text-[92px] low:text-[48px]">{t("weekly.title")}</h1>
            <p className="text-[21px] font-bold text-[var(--weekly)] sm:text-[26px]">
              {battle ? themeName(t, battle.theme) : "\u00a0"}
            </p>
          </div>
          <button
            type="button"
            onClick={share}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[16px] font-bold text-black transition-transform active:scale-[0.97]"
          >
            <Share2 className="size-5" /> {t("weekly.invite")}
          </button>
        </div>

        {battle ? (
          <>
            <h2 className="mt-8 text-[22px] font-bold">
              {stageName(t, battle.stage)}
              <span className="ml-2.5 text-[16px] font-medium text-white/75">
                <StageEnds battle={battle} />
              </span>
            </h2>
            <div
              className={cn(
                "mt-4 grid gap-x-6 gap-y-7",
                battle.stage < 2 ? "lg:grid-cols-2" : "max-w-[760px]",
              )}
            >
              {open.map((i) => (
                <WeeklyDuel key={i} weekly={weekly} match={i} big={battle.stage === 2} />
              ))}
            </div>

            <h2 className="mt-12 text-[22px] font-bold">{t("battle.bracket")}</h2>
            <div className="mt-4 grid gap-6 md:grid-cols-3 md:gap-4">
              {[[0, 1, 2, 3], [4, 5], [6]].map((round, stage) => (
                <section key={stage} className="flex flex-col">
                  <h3
                    className={cn(
                      "mb-2.5 text-[15.5px] font-semibold",
                      stage === battle.stage ? "text-[var(--weekly)]" : "text-white/70",
                    )}
                  >
                    {stageName(t, stage)}
                  </h3>
                  <ol className="flex flex-1 flex-col justify-around gap-3">
                    {round.map((i) => {
                      const m = battle.matches[i]!;
                      return (
                        <li key={i} className="overflow-hidden rounded-xl bg-black/35">
                          {([m.a, m.b] as const).map((n, k) => {
                            const song = n === null ? null : battle.songs[n]!;
                            const out = m.winner !== null && m.winner !== n;
                            return (
                              <div
                                key={k}
                                className={cn(
                                  "flex h-[52px] items-center gap-3 pr-3.5",
                                  k === 0 && "border-b border-white/10",
                                  out && "opacity-45",
                                )}
                              >
                                <span className="size-[52px] shrink-0 bg-white/8">
                                  {song && clips.get(song.id)?.coverUrl ? (
                                    <img
                                      src={clips.get(song.id)!.coverUrl!}
                                      alt=""
                                      className="size-full object-cover"
                                    />
                                  ) : null}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[14.5px] font-semibold">
                                    {song?.title}
                                  </span>
                                  <span className="block truncate text-[13px] text-white/70">
                                    {song?.artist}
                                  </span>
                                </span>
                                {m.winner !== null ? (
                                  <span className="text-[15px] font-bold tabular-nums">
                                    {m.votes[k as 0 | 1]}
                                  </span>
                                ) : null}
                              </div>
                            );
                          })}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
            </div>
            {battle.previous ? (
              <p className="mt-10 flex flex-wrap items-center gap-2.5 text-[16.5px]">
                <Trophy className="size-5 text-[var(--weekly)]" />
                {t("weekly.previous", {
                  theme: themeName(t, battle.previous.theme),
                  song: `${battle.previous.artist} — ${battle.previous.title}`,
                })}
              </p>
            ) : null}
          </>
        ) : (
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[300px] animate-pulse rounded-2xl bg-white/8" />
            ))}
          </div>
        )}
        <p className="mt-10">
          <Link href="/battle" className="text-[16px] font-semibold underline underline-offset-4">
            {t("weekly.solo")}
          </Link>
        </p>
      </div>
    </div>
  );
}
