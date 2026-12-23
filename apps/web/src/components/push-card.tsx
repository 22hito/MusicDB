"use client";
/** Увімкнути сповіщення про релізи: картка на сторінці сповіщень і рядок у налаштуваннях. */
import { useMe } from "@musicdb/sdk/react";
import { BellRing } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { checkPush, disablePush, enablePush, usePush } from "@/lib/push";

export function usePushToggle() {
  const t = useT();
  const me = useMe().data;
  const state = usePush((s) => s.state);
  const [busy, setBusy] = useState(false);
  const id = me?.id;
  useEffect(() => {
    if (id) void checkPush(id);
  }, [id]);
  const toggle = async (on: boolean) => {
    if (!id || busy) return;
    setBusy(true);
    try {
      if (!on) await disablePush();
      else if ((await enablePush(id)) === "on") toast(t("push.done"));
    } catch {
      toast.error(t("push.failed"));
    }
    setBusy(false);
  };
  return { state, busy, toggle };
}

export const pushHint = (t: ReturnType<typeof useT>, state: string) =>
  state === "blocked" ? t("push.blocked") : state === "install" ? t("push.install") : t("push.hint");

export function PushCard() {
  const t = useT();
  const { state, busy, toggle } = usePushToggle();
  if (state === "unknown" || state === "on" || state === "unsupported") return null;
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-accent-soft p-4 sm:p-5">
      <BellRing className="size-6 shrink-0 text-accent" />
      <div className="min-w-0 flex-1 basis-56">
        <h2 className="text-[17px] font-bold">{t("push.title")}</h2>
        <p className="text-[15px] text-muted">{pushHint(t, state)}</p>
      </div>
      {state === "off" ? (
        <Button variant="accent" disabled={busy} onClick={() => toggle(true)}>
          {t("push.enable")}
        </Button>
      ) : null}
    </section>
  );
}

const ASKED = "nowl-push-asked";
/** Один раз, коли людина вперше стежить за виконавцем: саме тоді зрозуміло, навіщо сповіщення. */
export async function offerPush(t: ReturnType<typeof useT>, userId: string) {
  try {
    if (localStorage.getItem(ASKED)) return;
    await checkPush(userId);
    if (usePush.getState().state !== "off") return;
    localStorage.setItem(ASKED, "1");
  } catch {
    return;
  }
  toast(t("push.offer"), {
    duration: 12_000,
    action: {
      label: t("push.enable"),
      onClick: () =>
        enablePush(userId).then(
          (state) => state === "on" && toast(t("push.done")),
          () => toast.error(t("push.failed")),
        ),
    },
  });
}
