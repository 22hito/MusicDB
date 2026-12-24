"use client";
/** Рейтинг тижня: я й ті, за ким я стежу. Сім клітинок — сім днів, колір каже, з якої спроби. */
import { endpoints } from "@musicdb/contracts/client";
import type { DailyMode } from "@musicdb/groove";
import { useEndpoint, useMe } from "@musicdb/sdk/react";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/cover";
import Link from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { shareLink } from "@/lib/share";

export function DailyBoard({ mode }: { mode: DailyMode }) {
  const t = useT();
  const me = useMe();
  const board = useEndpoint(
    endpoints.daily.board,
    { query: { mode } },
    { enabled: !!me.data, staleTime: 30_000 },
  );
  if (me.isLoading || (me.data && !board.data)) return null;
  const rows = board.data?.items ?? [];
  const invite = () =>
    shareLink({ title: t("daily.inviteText"), url: `${location.origin}/user/${me.data?.id}` }).then(
      (copied) => copied && toast(t("daily.copied")),
      () => toast.error(t("errors.generic")),
    );
  return (
    <section className="mt-10 w-full border-t border-white/15 pt-6">
      <h2 className="text-[21px] font-bold">{t("daily.board")}</h2>
      {!me.data ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15.5px] text-white/75">{t("daily.boardGuest")}</p>
          <Link
            href={`/login?next=${mode === "ua" ? "/daily/ua" : "/daily"}`}
            className="inline-flex h-11 items-center rounded-full bg-white px-6 text-[15px] font-bold text-black"
          >
            {t("common.signIn")}
          </Link>
        </div>
      ) : (
        <>
          <ol className="mt-3">
            {rows.map((r, i) => (
              <li key={r.user.id} className="flex min-h-14 items-center gap-3">
                <span className="w-5 shrink-0 text-center font-[family-name:var(--font-cond)] text-[20px] font-semibold tabular-nums">
                  {i + 1}
                </span>
                <Link href={`/user/${r.user.id}`} className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Avatar src={r.user.image} name={r.user.name} size={34} />
                  <span
                    className={cn(
                      "truncate text-[15.5px]",
                      r.user.id === me.data?.id ? "font-bold" : "font-medium",
                    )}
                  >
                    {r.user.name}
                  </span>
                </Link>
                <span className="flex gap-1" aria-hidden>
                  {r.days.map((d, k) => (
                    <span
                      key={k}
                      className={cn(
                        "daily-mark flex size-[22px] items-center justify-center rounded-md text-[13px] font-bold text-black/75 max-[420px]:size-[18px]",
                        d === null
                          ? "daily-mark-none"
                          : d === 0
                            ? "daily-mark-miss"
                            : d < 4
                              ? "daily-mark-hit"
                              : "daily-mark-near",
                      )}
                    >
                      {d || ""}
                    </span>
                  ))}
                </span>
                <span
                  className="w-9 shrink-0 text-right font-[family-name:var(--font-cond)] text-[24px] font-semibold tabular-nums"
                  title={t("daily.points")}
                >
                  {r.points}
                </span>
              </li>
            ))}
          </ol>
          {rows.length < 2 ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 basis-52 text-[15.5px] text-white/75">{t("daily.boardEmpty")}</p>
              <button
                type="button"
                onClick={invite}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-white/14 px-5 text-[15px] font-semibold transition-colors hover:bg-white/22"
              >
                <UserPlus className="size-4.5" /> {t("daily.invite")}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
