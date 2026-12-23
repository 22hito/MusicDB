"use client";
/** Перший крок після реєстрації: кого людина слухає. Від цього залежать новинки, сповіщення й рекомендації. */
import { type Artist, endpoints } from "@musicdb/contracts/client";
import { useEndpoint, useMe } from "@musicdb/sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Cover } from "@/components/ui/cover";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

const ENOUGH = 3;

export function WelcomeView() {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim());
  const starters = useEndpoint(endpoints.discover.starters).data?.items;
  // У каталозі ще може не бути відомих імен (власна копія сайту) — тоді показуємо, хто є.
  const few = !!starters && starters.length < 12;
  const all = useEndpoint(endpoints.artists.list, { query: { limit: 48 } }, { enabled: few }).data?.items;
  const popular = (few ? all : starters) ?? [];
  const found = useEndpoint(
    endpoints.discover.search,
    { query: { q, types: ["artist"], limit: 21 } },
    { enabled: q.length > 1 },
  );
  const [picked, setPicked] = useState<Artist[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!me.isLoading && !me.data) router.replace("/signup");
  }, [me.isLoading, me.data, router]);

  const has = (a: Artist) => picked.some((x) => x.id === a.id);
  const toggle = (a: Artist) => setPicked((s) => (has(a) ? s.filter((x) => x.id !== a.id) : [...s, a]));
  // Знайдених через пошук лишаємо на видноті: інакше після очищення поля вони ніби зникають.
  const extra = picked.filter((p) => !popular.some((a) => a.id === p.id));
  const list = q.length > 1 ? (found.data?.artists ?? []) : [...extra, ...popular];
  const left = Math.max(0, ENOUGH - picked.length);

  const finish = async () => {
    setBusy(true);
    const done = await Promise.allSettled(
      picked.map((a) => api.library.followArtist({ params: { id: a.id } })),
    );
    if (done.every((r) => r.status === "rejected")) {
      setBusy(false);
      toast.error(t("errors.generic"));
      return;
    }
    await qc.invalidateQueries();
    toast(t("welcome.saved"));
    router.replace("/");
  };

  return (
    <div className="mx-auto max-w-[1080px] px-4 sm:px-6">
      <h1 className="serif-title pt-4 text-[36px] leading-tight sm:text-[52px]">{t("welcome.title")}</h1>
      <p className="mt-2 text-[16.5px] text-muted">{t("welcome.lead")}</p>
      <label className="relative mt-5 block max-w-[440px]">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("welcome.search")}
          aria-label={t("welcome.search")}
          className="h-13 w-full rounded-full bg-surface-2 pr-5 pl-12 text-[16px] outline-none placeholder:text-subtle focus:ring-2 focus:ring-accent"
        />
      </label>

      <ul className="mt-7 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5 lg:grid-cols-7">
        {list.length === 0 && !q
          ? Array.from({ length: 14 }, (_, i) => (
              <li key={i} className="skeleton aspect-square rounded-full" />
            ))
          : null}
        {list.map((a) => {
          const on = has(a);
          return (
            <li key={a.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(a)}
                className="group block w-full text-center transition-transform active:scale-[0.96]"
              >
                <span
                  className={cn(
                    "relative block rounded-full outline-3 outline-offset-3 outline-transparent transition-[outline-color]",
                    on && "outline-accent",
                  )}
                >
                  <Cover src={a.imageUrl} alt="" size={180} seed={a.id} rounded="full" className="w-full" />
                  {on ? (
                    <span className="absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full bg-accent text-on-accent">
                      <Check className="size-5" strokeWidth={3} />
                    </span>
                  ) : null}
                </span>
                <span className="mt-2.5 line-clamp-2 block text-[14px] leading-tight font-semibold">
                  {a.name}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {q.length > 1 && found.data && !list.length ? (
        <p className="text-muted">{t("search.noResults", { query: q })}</p>
      ) : null}

      <div className="sticky bottom-20 z-10 mt-8 flex items-center justify-center gap-3 md:bottom-6">
        <button
          type="button"
          onClick={() => router.replace("/")}
          className="h-12 rounded-full bg-elevated px-6 text-[15px] font-semibold shadow-lg shadow-black/40"
        >
          {t("welcome.later")}
        </button>
        <Button
          size="lg"
          onClick={finish}
          loading={busy}
          disabled={left > 0}
          className="shadow-lg shadow-black/40 disabled:opacity-100 disabled:brightness-75"
        >
          {left ? t("welcome.left", { count: left }) : t("welcome.done")}
        </Button>
      </div>
    </div>
  );
}
