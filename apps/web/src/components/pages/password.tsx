"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
/** Відновлення пароля: запит листа (/forgot-password) і новий пароль за посиланням з нього (/reset-password). */
import Link from "@/components/ui/link";
import { authClient } from "@/lib/auth-client";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { useT } from "@/lib/i18n";
import { AuthCard, AuthError, Field } from "./auth";

export function ForgotPassword() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"form" | "busy" | "sent" | "off" | "error">("form");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState("busy");
    const res = await authClient.requestPasswordReset({
      email,
      redirectTo: `${location.origin}/reset-password`,
    });
    // Сервер без пошти відповідає помилкою для будь-якої адреси — це не каже, чи є такий акаунт.
    setState(!res.error ? "sent" : res.error.status === 400 ? "off" : "error");
  };
  return (
    <AuthCard
      title={t("auth.forgotTitle")}
      subtitle={state === "sent" || state === "off" ? null : t("auth.forgotText")}
    >
      {state === "sent" ? (
        <p role="status" className="mt-5 text-center text-[15.5px] text-pretty">
          {t("auth.forgotSent")}
        </p>
      ) : state === "off" ? (
        <p role="status" className="mt-5 text-center text-[15.5px] text-pretty">
          {t("auth.forgotOff")}{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold text-accent hover:underline">
            {SUPPORT_EMAIL}
          </a>
        </p>
      ) : (
        <form onSubmit={submit} className="mt-7 space-y-4">
          <Field
            label={t("auth.email")}
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="email"
            required
          />
          {state === "error" ? <AuthError>{t("errors.generic")}</AuthError> : null}
          <Button type="submit" size="lg" className="w-full" loading={state === "busy"}>
            {t("auth.forgotSend")}
          </Button>
        </form>
      )}
      <BackToLogin />
    </AuthCard>
  );
}

export function ResetPassword() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(!token || params.has("error"));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await authClient.resetPassword({ newPassword: password, token: token! });
    setBusy(false);
    if (res.error) return setExpired(true);
    toast(t("auth.passwordSaved"));
    router.replace("/login");
  };
  return (
    <AuthCard title={t("auth.forgotTitle")} subtitle={null}>
      {expired ? (
        <div className="mt-5 text-center">
          <p className="text-[15.5px]">{t("auth.linkExpired")}</p>
          <Button asChild size="lg" className="mt-6 w-full">
            <Link href="/forgot-password">{t("auth.forgotSend")}</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-7 space-y-4">
          <Field
            label={t("auth.newPassword")}
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            minLength={8}
            required
          />
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            {t("auth.savePassword")}
          </Button>
        </form>
      )}
      <BackToLogin />
    </AuthCard>
  );
}

function BackToLogin() {
  const t = useT();
  return (
    <p className="mt-6 text-center text-sm">
      <Link href="/login" className="font-bold underline-offset-2 hover:underline">
        {t("auth.backToLogin")}
      </Link>
    </p>
  );
}
