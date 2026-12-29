"use client";
import { endpoints } from "@musicdb/contracts/client";
import type { Locale } from "@musicdb/i18n/core";
import { connectRealtime, queryKey } from "@musicdb/sdk";
import { ApiProvider, applyRealtimeEvent, startPolling, useMe } from "@musicdb/sdk/react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Tooltip } from "radix-ui";
import { type ReactNode, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { TrackEditorHost } from "@/components/admin/track-editor-store";
import { client, realtimeUrl } from "@/lib/api";
import { I18nProvider, useT } from "@/lib/i18n";
import { writeCookie } from "@/lib/settings";
import { ZoneContext } from "@/lib/use-now";
import { DEFAULT_ZONE, deviceZone, ZONE_COOKIE } from "@/lib/zone";
import { BugDialog } from "./bug-dialog";
import { ReportDialog } from "./report-dialog";
import { ConfirmHost } from "./ui/confirm";

export function Providers({
  locale,
  zone = DEFAULT_ZONE,
  guest = false,
  children,
}: {
  locale: Locale;
  zone?: string;
  /** Сервер бачить, що cookie сесії немає: про людину можна не питати API й одразу малювати вигляд гостя. */
  guest?: boolean;
  children: ReactNode;
}) {
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          // Дані сторінки, з якої пішли, тримаємо п'ять хвилин: цього досить, щоб «назад» було миттєвим.
          gcTime: 5 * 60_000,
          retry: (count, err) =>
            count < 2 &&
            !(err && "status" in err && [401, 403, 404, 422].includes((err as { status: number }).status)),
          refetchOnWindowFocus: false,
        },
      },
    });
    if (guest) client.setQueryData(queryKey(endpoints.me.get), null);
    return client;
  });
  useEffect(() => {
    // Сервер теж має знати, котрий у людини день: «сьогодні» і «завтра» він малює до гідрації.
    if (deviceZone() !== zone) writeCookie(ZONE_COOKIE, deviceZone());
  }, [zone]);
  return (
    <QueryClientProvider client={queryClient}>
      <ApiProvider client={client} guest={guest}>
        <I18nProvider initialLocale={locale}>
          <ZoneContext.Provider value={zone}>
            <Tooltip.Provider delayDuration={400} skipDelayDuration={200}>
              {children}
              <RealtimeSync />
              <ReportDialog />
              <BugDialog />
              <ConfirmLayer />
              <TrackEditorHost />
              <Toaster
                position="bottom-center"
                offset={104}
                mobileOffset={136}
                toastOptions={{
                  className:
                    "!bg-elevated !text-fg !border !border-line !rounded-xl !font-semibold !shadow-2xl !shadow-black/50 [&_[data-button]]:!bg-accent [&_[data-button]]:!text-on-accent",
                }}
              />
            </Tooltip.Provider>
          </ZoneContext.Provider>
        </I18nProvider>
      </ApiProvider>
    </QueryClientProvider>
  );
}

/** WebSocket для залогінених: події сервера оновлюють кеш запитів; нове повідомлення — тост. */
/** На Vercel WebSocket немає (NEXT_PUBLIC_REALTIME=off) — тоді опитування. */
const REALTIME_ON = process.env.NEXT_PUBLIC_REALTIME !== "off";

function RealtimeSync() {
  const me = useMe().data;
  const qc = useQueryClient();
  const t = useT();
  useEffect(() => {
    if (!me || REALTIME_ON) return;
    return startPolling(qc, {
      isVisible: () => document.visibilityState === "visible",
      inMessages: () => location.pathname.startsWith("/messages"),
    });
  }, [me, qc]);
  useEffect(() => {
    if (!me || !REALTIME_ON) return;
    const conn = connectRealtime({
      url: realtimeUrl(),
      onEvent: (event) => {
        applyRealtimeEvent(qc, event);
        if (
          event.type === "message" &&
          event.message.sender?.id !== me.id &&
          !location.pathname.startsWith(`/messages/${event.message.conversationId}`)
        ) {
          toast(event.message.sender?.name ?? t("messages.title"), {
            description: event.message.body || "📎",
          });
        }
      },
    });
    const onVisible = () => document.visibilityState === "visible" && conn.reconnect();
    const onOnline = () => conn.reconnect();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      conn.close();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [me, qc, t]);
  return null;
}

function ConfirmLayer() {
  const t = useT();
  return <ConfirmHost cancel={t("common.cancel")} ok={t("common.confirm")} />;
}
