"use client";
/**
 * Наповнення каталогу до цілі. Один запит працює до хвилини (ліміт Vercel), тож сторінка надсилає їх один за
 * одним, доки відкрита. Закрили — наступного разу продовжить з того самого місця: черга лежить у базі.
 */
import type { CatalogGrowth } from "@musicdb/contracts/client";
import { endpoints } from "@musicdb/contracts/client";
import { useApi, useEndpoint } from "@musicdb/sdk/react";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

const TARGET = 500_000;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function CatalogGrowthCard() {
  const { t, locale } = useI18n();
  const api = useApi();
  const first = useEndpoint(endpoints.admin.growth, { query: { target: TARGET } }).data;
  const [last, setLast] = useState<CatalogGrowth | null>(null);
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const running = useRef(false);
  useEffect(
    () => () => {
      running.current = false;
    },
    [],
  );
  const now = last ?? first;
  const num = (n: number) => n.toLocaleString(locale);

  const start = async () => {
    running.current = true;
    setOn(true);
    setFailed(false);
    let errors = 0;
    while (running.current) {
      try {
        const r = await api.admin.grow({ body: { target: TARGET } });
        errors = 0;
        setLast(r);
        if (r.stopped === "busy") await pause(60_000);
        else if (r.stopped) break;
        // Без паузи між запусками: таймери у вкладці на тлі браузер сповільнює до одного на хвилину.
      } catch {
        // Обірваний запуск ще хвилину-півтори вважається живим — чекаємо, доки його замок зніметься.
        if (++errors >= 5) {
          setFailed(true);
          break;
        }
        await pause(95_000);
      }
    }
    running.current = false;
    setOn(false);
  };
  const stop = () => {
    running.current = false;
    setOn(false);
  };

  if (!now) return <div className="skeleton h-36 rounded-xl" />;
  const share = Math.min(100, (now.tracks / TARGET) * 100);
  const state = failed ? "failed" : now.stopped && !on ? now.stopped : null;
  return (
    <section className="rounded-xl bg-surface-2 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t("admin.growth.title")}</h2>
        {on ? (
          <Button variant="outline" size="sm" onClick={stop}>
            <Pause className="size-4" fill="currentColor" /> {t("admin.growth.stop")}
          </Button>
        ) : (
          <Button variant="accent" size="sm" onClick={() => void start()} disabled={now.tracks >= TARGET}>
            <Play className="size-4" fill="currentColor" /> {t("admin.growth.start")}
          </Button>
        )}
      </div>
      <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full bg-accent" style={{ width: `${share}%` }} />
      </div>
      <p className="mt-2 text-sm text-muted tabular-nums" aria-live="polite">
        {t("admin.growth.progress", {
          tracks: num(now.tracks),
          target: num(TARGET),
          mb: num(now.databaseMb),
        })}
      </p>
      <p className="mt-1 text-sm text-muted">
        {state ? t(`admin.growth.${state}`) : t(on ? "admin.growth.running" : "admin.growth.hint")}
      </p>
    </section>
  );
}
