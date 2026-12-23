"use client";
/** Повідомлення про помилку — один діалог на весь сайт; працює і без входу. Читають його в адмінці. */
import { useApi } from "@musicdb/sdk/react";
import { useState } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n";

const useBug = create<{ open: boolean }>()(() => ({ open: false }));
export const openBugDialog = () => useBug.setState({ open: true });

export function BugDialog() {
  const t = useT();
  const api = useApi();
  const open = useBug((s) => s.open);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await api.reports.bug({
        body: {
          description: text,
          screenshotUploadIds: [],
          context: {
            page: location.pathname,
            browser: navigator.userAgent.slice(0, 300),
            screen: `${innerWidth}×${innerHeight}`,
          },
        },
      });
      toast(t("about.bugThanks"));
      setText("");
      useBug.setState({ open: false });
    } catch {
      toast.error(t("errors.generic"));
    }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={(v) => useBug.setState({ open: v })} title={t("about.bugTitle")}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={4000}
        rows={5}
        aria-label={t("about.bugPlaceholder")}
        placeholder={t("about.bugPlaceholder")}
        className="w-full resize-y rounded-xl bg-surface-3 px-4 py-3 text-[16px] outline-none placeholder:text-subtle focus:ring-2 focus:ring-accent"
      />
      <p className="mt-2 text-[13.5px] text-muted">{t("about.bugHint")}</p>
      <div className="mt-5 flex justify-end">
        <Button onClick={send} loading={busy} disabled={text.trim().length < 5}>
          {t("about.bugSend")}
        </Button>
      </div>
    </Dialog>
  );
}
