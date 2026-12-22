"use client";
/** Сторінка батлу користувача: сцена з сіткою, під нею рейтинг пісень за всіма зіграними турнірами. */
import { type BattleDetail, type BattleEntry, endpoints } from "@musicdb/contracts/client";
import { invalidate, useEndpoint, useMe } from "@musicdb/sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Crown, Play, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { confirm } from "@/components/ui/confirm";
import { Avatar, Cover } from "@/components/ui/cover";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { shareLink } from "@/lib/share";
import { playerStore } from "@/player/store";
import { BattleStage, type Pool } from "./battle-stage";

export function BattleSharedView({ id, initial }: { id: string; initial: BattleDetail }) {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe().data;
  const { data = initial } = useEndpoint(endpoints.battle.get, { params: { id } }, { initialData: initial });
  // Набір не залежить від статистики: оновлені цифри не мають перезапускати жеребкування.
  const key = data.entries
    .map((e) => e.track.id)
    .sort()
    .join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: склад батлу визначає key
  const pool = useMemo<Pool>(
    () => ({
      key: id,
      title: data.title,
      count: data.entries.length,
      whole: true,
      load: async () => data.entries.map((e) => e.track),
    }),
    [id, key],
  );
  const canDelete = me && (me.id === data.author.id || me.role === "admin" || me.role === "moderator");
  const tracks = data.entries.map((e) => e.track);

  return (
    <div className="pb-10">
      <BattleStage
        pool={pool}
        battleId={id}
        heading={
          <>
            <Link href="/battle" className="mb-3 text-[15px] font-medium text-white/75 hover:text-white">
              <ArrowLeft className="mr-1.5 inline size-4 align-[-2px]" />
              {t("battle.allBattles")}
            </Link>
            <h1 className="serif-title max-w-4xl text-[36px] leading-[1.03] text-balance sm:text-[60px]">
              {data.title}
            </h1>
            <Link
              href={`/user/${data.author.username ?? data.author.id}`}
              className="mt-3 flex items-center gap-2 text-[15.5px] text-white/85 hover:text-white"
            >
              <Avatar src={data.author.image} name={data.author.name} size={26} />
              {data.author.name}, {t("battle.plays", { count: data.playCount })}
            </Link>
          </>
        }
        aside={
          <>
            <RoundAction
              label={t("common.share")}
              onClick={async () => {
                if (await shareLink({ title: data.title, url: `${location.origin}/battle/${id}` }))
                  toast.success(t("common.linkCopied"));
              }}
            >
              <Share2 className="size-5" />
            </RoundAction>
            {canDelete ? (
              <RoundAction
                label={t("battle.deleteBattle")}
                onClick={async () => {
                  const ok = await confirm({
                    title: t("battle.deleteBattle"),
                    description: t("battle.deleteConfirm"),
                    danger: true,
                  });
                  if (!ok) return;
                  try {
                    await api.battle.remove({ params: { id } });
                    await invalidate(qc, endpoints.battle.list);
                    router.push("/battle");
                  } catch {
                    toast.error(t("common.error"));
                  }
                }}
              >
                <Trash2 className="size-5" />
              </RoundAction>
            ) : null}
          </>
        }
      />

      <section className="px-4 pt-9 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="serif-title text-[26px] sm:text-[32px]">
            {t(data.playCount ? "battle.ranking" : "battle.lineup")}
          </h2>
          <Button
            variant="outline"
            onClick={() =>
              playerStore.getState().playContext(tracks, 0, { type: "battle", id, name: data.title })
            }
          >
            <Play className="size-4" fill="currentColor" /> {t("common.play")}
          </Button>
        </div>
        <ol className="gap-x-10 lg:columns-2">
          {data.entries.map((e, i) => (
            <Row key={e.track.id} entry={e} place={i + 1} ranked={data.playCount > 0} />
          ))}
        </ol>
      </section>
    </div>
  );
}

function Row({ entry, place, ranked }: { entry: BattleEntry; place: number; ranked: boolean }) {
  const t = useT();
  const { track, titles, won, played } = entry;
  const rate = played ? Math.round((won / played) * 100) : 0;
  return (
    <li
      className={cn(
        "grid break-inside-avoid items-center gap-3 py-2",
        ranked ? "grid-cols-[40px_56px_minmax(0,1fr)_auto]" : "grid-cols-[56px_minmax(0,1fr)]",
      )}
    >
      {ranked ? (
        <span
          className={cn(
            "text-center font-serif text-[26px] leading-none font-semibold",
            place <= 3 && titles ? "text-accent" : "text-muted",
          )}
        >
          {place}
        </span>
      ) : null}
      <Cover src={track.release?.coverUrl} alt="" size={120} seed={track.id} className="w-14" />
      <div className="min-w-0">
        <Link
          href={`/track/${track.id}`}
          className="block truncate text-[16px] font-semibold hover:underline"
        >
          {track.title}
        </Link>
        <p className="truncate text-[14px] text-muted">{track.artists.map((a) => a.name).join(", ")}</p>
        {ranked && played ? (
          <div
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3"
            role="img"
            aria-label={t("battle.winRate", { n: rate })}
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${rate}%` }} />
          </div>
        ) : null}
      </div>
      {ranked ? (
        <div className="min-w-[72px] text-right">
          <div className="text-[17px] font-semibold tabular-nums">{played ? `${rate}%` : "—"}</div>
          {titles ? (
            <div className="flex items-center justify-end gap-1 text-[14px] text-accent tabular-nums">
              <Crown className="size-3.5" fill="currentColor" aria-hidden /> {titles}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function RoundAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-12 items-center justify-center rounded-full bg-white/12 transition-[background-color,scale] hover:bg-white/20 active:scale-[0.95]"
    >
      {children}
    </button>
  );
}
