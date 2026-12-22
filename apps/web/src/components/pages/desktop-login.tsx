"use client";
/**
 * Вхід у застосунок N'Owl для Windows: застосунок відкриває цю сторінку в системному браузері (Google
 * не пускає вхід у вбудованих вікнах). Без входу — на /login, після — людина сама підтверджує вхід.
 *
 * Підтвердження обов'язкове: ключ пари приходить у посиланні, тож посилання з чужим ключем, надіслане
 * в чаті, інакше віддало б сесію нападнику від самого відкриття сторінки.
 */
import { useMe } from "@musicdb/sdk/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export function DesktopLogin() {
  const { locale } = useI18n();
  const uk = locale === "uk";
  const me = useMe();
  const router = useRouter();
  const pair = useSearchParams().get("pair");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [paired, setPaired] = useState(false);
  const [refused, setRefused] = useState(false);

  /** Застосунок чекає на ключ пари — прив'язуємо сесію, і він увійде сам (без діалогу «Відкрити застосунок?»). */
  const pairApp = async (key: string) => {
    setBusy(true);
    setError(false);
    try {
      const r = await fetch("/v1/desktop/code", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pair: key }),
      });
      if (!r.ok) throw new Error(String(r.status));
      setPaired(true);
    } catch {
      setError(true);
    }
    setBusy(false);
  };

  /** Кожне відкриття — новий одноразовий код (повторне натискання не має «згорілого» коду). */
  const openApp = async () => {
    try {
      const r = await fetch("/v1/desktop/code", { method: "POST", credentials: "same-origin" });
      if (!r.ok) throw new Error(String(r.status));
      const { code } = (await r.json()) as { code: string };
      setError(false);
      setReady(true);
      location.href = `nowl://auth?code=${code}`;
    } catch {
      setError(true);
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: код запитуємо один раз — після того, як стало відомо про вхід
  useEffect(() => {
    if (me.isLoading) return;
    if (!me.data) {
      const back = pair ? `/desktop-login?pair=${pair}` : "/desktop-login";
      router.replace(`/login?next=${encodeURIComponent(back)}`);
      return;
    }
    if (!pair) void openApp();
  }, [me.isLoading, me.data, router]);

  const asking = !!pair && !!me.data && !paired && !error && !refused;
  const [title, text] = paired
    ? uk
      ? [
          "Готово! Ви увійшли в застосунок N'Owl",
          "Поверніться в застосунок — він уже оновився з вашим акаунтом. Цю вкладку можна закрити.",
        ]
      : [
          "Done! You're signed in to the N'Owl app",
          "Go back to the app — it has already signed you in. You can close this tab.",
        ]
    : refused
      ? uk
        ? ["Вхід скасовано", "Ніхто не отримав доступу до вашого акаунта. Цю вкладку можна закрити."]
        : ["Sign-in cancelled", "Nobody got access to your account. You can close this tab."]
      : error
        ? uk
          ? [
              "Не вдалося увійти в застосунок",
              "Оновіть сторінку або натисніть «Продовжити з Google» у застосунку ще раз.",
            ]
          : ["Couldn't sign in to the app", "Reload the page or tap “Continue with Google” in the app again."]
        : asking
          ? uk
            ? [
                "Увійти в застосунок N'Owl на комп'ютері?",
                "Застосунок отримає повний доступ до вашого акаунта. Продовжуйте, лише якщо щойно самі натиснули «Увійти» в застосунку N'Owl.",
              ]
            : [
                "Sign in to the N'Owl desktop app?",
                "The app will get full access to your account. Continue only if you have just pressed “Sign in” in the N'Owl app yourself.",
              ]
          : pair
            ? ["N'Owl", uk ? "Перевіряємо вхід…" : "Checking your sign-in…"]
            : uk
              ? [
                  "Повертаємось у застосунок N'Owl…",
                  "Якщо браузер спитає, дозвольте відкрити N'Owl. Цю вкладку потім можна закрити.",
                ]
              : [
                  "Returning to the N'Owl app…",
                  "If the browser asks, allow it to open N'Owl. You can close this tab afterwards.",
                ];

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-bg p-6 text-center">
      <Logo className="h-12" withText={false} />
      <h1 className="serif-title max-w-xl text-3xl text-balance">{title}</h1>
      <p className="max-w-md text-muted" aria-live="polite">
        {text}
      </p>
      {asking ? (
        <>
          <p className="rounded-full bg-surface-2 px-4 py-2 text-sm">
            {uk ? "Акаунт:" : "Account:"} <b>{me.data?.name}</b>
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="accent" size="lg" loading={busy} onClick={() => void pairApp(pair)}>
              {uk ? "Так, увійти в застосунок" : "Yes, sign in to the app"}
            </Button>
            <Button variant="outline" size="lg" disabled={busy} onClick={() => setRefused(true)}>
              {uk ? "Ні, це не я" : "No, that wasn't me"}
            </Button>
          </div>
          <p className="max-w-md text-sm text-subtle">
            {uk
              ? "Якщо це посилання вам хтось надіслав — натисніть «Ні»: так намагаються вкрасти акаунт."
              : "If someone sent you this link, press “No”: it is a way to steal an account."}
          </p>
        </>
      ) : null}
      {!pair && (ready || error) ? (
        <Button variant="accent" size="lg" onClick={() => void openApp()}>
          {uk ? "Відкрити застосунок" : "Open the app"}
        </Button>
      ) : null}
    </main>
  );
}
