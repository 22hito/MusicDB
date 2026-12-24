"use client";
import { endpoints } from "@musicdb/contracts/client";
import { invalidate, useApi, useEndpoint, useMe } from "@musicdb/sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { EyeOff, Heart, ImagePlay, MonitorPlay, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { confirm } from "@/components/ui/confirm";
import Link from "@/components/ui/link";
import { useI18n } from "@/lib/i18n";

/** preview — сторінку приховано від користувачів (FEATURES.premium), її відкрив адмін. */
export function PremiumView({ preview = false }: { preview?: boolean }) {
  const { t, locale } = useI18n();
  const api = useApi();
  const qc = useQueryClient();
  const me = useMe().data;
  const plans = useEndpoint(endpoints.premium.plans);
  const [busy, setBusy] = useState(false);
  // Після переходу в Telegram — опитуємо статус, доки оплата не прийде (до 10 хвилин).
  const [waitingSince, setWaitingSince] = useState<number | null>(null);
  const sub = useEndpoint(endpoints.premium.subscription, undefined, {
    enabled: !!me,
    refetchInterval: (q) =>
      waitingSince && !q.state.data?.active && Date.now() - waitingSince < 600_000 ? 4000 : false,
  });
  const plan = plans.data?.plans[0];
  const stars = plan?.currency === "XTR";

  useEffect(() => {
    if (!waitingSince || !sub.data?.active) return;
    setWaitingSince(null);
    toast(t("premium.activated"));
    void invalidate(qc, endpoints.me.get);
  }, [waitingSince, sub.data?.active, qc, t]);
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(locale === "uk" ? "uk-UA" : "en-US", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  const checkout = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      const res = await api.premium.checkout({ body: { planId: plan.id } });
      if (res.type === "redirect") {
        // Бот у Telegram — у новій вкладці, щоб ця сторінка дочекалась оплати й показала статус.
        // (не "noopener": тоді window.open повертає null і не видно, чи вкладка відкрилась)
        const tab = res.url.startsWith("https://t.me/") ? window.open(res.url, "_blank") : null;
        if (tab) {
          tab.opener = null;
          setWaitingSince(Date.now());
          toast(t("premium.waiting"));
        } else location.href = res.url;
        return;
      }
      toast(t("premium.activated"));
      await invalidate(qc, endpoints.premium.subscription, endpoints.me.get);
    } catch {
      toast.error(t("premium.disabled"));
    } finally {
      setBusy(false);
    }
  };

  /** Не продовжувати / продовжувати знову (для Telegram — і в самому Telegram). */
  const setRenewal = async (enabled: boolean) => {
    if (
      !enabled &&
      sub.data?.until &&
      !(await confirm({
        title: t("premium.cancelConfirm"),
        description: t("premium.cancelConfirmText", { date: fmt(sub.data.until) }),
        confirmLabel: t("premium.cancel"),
      }))
    )
      return;
    setBusy(true);
    try {
      await (enabled ? api.premium.resume() : api.premium.cancel());
      await invalidate(qc, endpoints.premium.subscription);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("errors.generic"));
    } finally {
      setBusy(false);
    }
  };

  const benefits = [
    { icon: <ImagePlay className="size-5" />, text: t("premium.benefitBackground") },
    { icon: <UserRound className="size-5" />, text: t("premium.benefitAvatar") },
    { icon: <MonitorPlay className="size-5" />, text: t("premium.benefitSiteBackground") },
    { icon: <Heart className="size-5" />, text: t("premium.benefitSupport") },
  ];

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[700px] -translate-x-1/2 rounded-full bg-accent/20 blur-[140px]" />
      <div className="relative mx-auto max-w-4xl px-4 pt-10 pb-16 sm:px-6">
        {preview ? (
          <p className="mx-auto mb-6 flex w-fit items-center gap-2 rounded-full bg-warning/15 px-4 py-1.5 text-sm font-semibold text-warning">
            <EyeOff className="size-4" /> {t("premium.hiddenPreview")}
          </p>
        ) : null}
        <div className="flex flex-col items-center text-center">
          <Logo className="h-12" withText={false} />
          <h1 className="serif-title mt-5 text-[40px] leading-tight sm:text-[60px]">{t("premium.title")}</h1>
          <p className="mt-3 text-lg text-muted">{t("premium.subtitle")}</p>
        </div>

        <div className="mt-12 grid gap-6 items-start md:grid-cols-[1fr_380px]">
          <ul className="self-center">
            {benefits.map((b) => (
              <li key={b.text} className="flex items-center gap-4 border-b border-line/60 py-4 last:border-0">
                <span className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-accent">
                  {b.icon}
                </span>
                <span className="text-[16.5px] font-medium">{b.text}</span>
              </li>
            ))}
          </ul>

          <div className="rounded-3xl bg-surface-2 p-6 sm:p-7">
            {plan ? (
              <div className="serif-title text-[30px]">
                {t(stars ? "premium.priceStars" : "premium.price", { amount: plan.amount })}
              </div>
            ) : (
              <div className="skeleton mt-2 h-9 w-40 rounded" />
            )}
            {plan?.test ? (
              <div className="mt-1 text-xs font-semibold text-warning">{t("premium.test")}</div>
            ) : null}
            <p className="mt-3 text-[14.5px] text-muted">{t("premium.note")}</p>
            <div className="mt-6">
              {!me ? (
                <Button variant="accent" size="lg" className="w-full" asChild>
                  <Link href="/login?next=/premium">{t("common.signIn")}</Link>
                </Button>
              ) : sub.data?.active ? (
                <div className="space-y-3">
                  <p className="rounded-lg bg-success/15 p-3 text-sm font-semibold text-success">
                    {sub.data.cancelAtPeriodEnd
                      ? t("premium.canceled", { date: fmt(sub.data.until!) })
                      : t("premium.active", { date: fmt(sub.data.until!) })}
                  </p>
                  <Button variant="accent" className="w-full" asChild>
                    <Link href="/settings">{t("premium.customize")}</Link>
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full"
                    loading={busy}
                    onClick={() => void setRenewal(!!sub.data?.cancelAtPeriodEnd)}
                  >
                    {sub.data.cancelAtPeriodEnd ? t("premium.resume") : t("premium.cancel")}
                  </Button>
                </div>
              ) : (
                <Button
                  variant="accent"
                  size="lg"
                  className="w-full"
                  loading={busy}
                  disabled={!plan || !plans.data?.paymentsEnabled}
                  onClick={checkout}
                >
                  {plans.data?.paymentsEnabled === false
                    ? t("premium.disabled")
                    : stars
                      ? t("premium.subscribeTelegram")
                      : t("premium.subscribe", { amount: plan?.amount ?? 1 })}
                </Button>
              )}
              {stars && me && !sub.data?.active ? (
                <p className="mt-3 text-xs text-muted">{t("premium.telegramNote")}</p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
