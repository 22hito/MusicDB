/**
 * Листи сайту (поки що лише відновлення пароля) — через звичайний SMTP: підходить скринька Gmail з «паролем
 * застосунку» або будь-який поштовий сервіс. Без налаштувань SMTP_* пошта вимкнена, і сайт про це каже чесно.
 */
import nodemailer from "nodemailer";
import type { Env } from "../env";

export type Letter = { to: string; subject: string; text: string; html: string };
export type Mailer = { send(letter: Letter): Promise<void> };

export function createMailer(env: Env): Mailer | null {
  if (!env.SMTP_USER || !env.SMTP_PASSWORD) return null;
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    // Google показує пароль застосунку групами по чотири літери — пробіли в ньому зайві.
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD.replace(/\s+/g, "") },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12_000,
  });
  const from = { name: "N'Owl", address: env.MAIL_FROM ?? env.SMTP_USER };
  return {
    async send(letter) {
      await transport.sendMail({ from, ...letter });
    },
  };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const TEXTS = {
  uk: {
    subject: "Новий пароль для N'Owl",
    hello: "Вітаємо",
    body: "Хтось (сподіваємось, ви) попросив змінити пароль до вашого акаунта. Посилання діє одну годину.",
    button: "Задати новий пароль",
    ignore: "Якщо це були не ви, просто не зважайте на цей лист: пароль лишиться тим самим.",
  },
  en: {
    subject: "Your new N'Owl password",
    hello: "Hi",
    body: "Someone (hopefully you) asked to change the password for your account. The link works for one hour.",
    button: "Set a new password",
    ignore: "If it wasn't you, just ignore this email: your password stays the same.",
  },
};

export function resetLetter(user: { email: string; name: string }, url: string, locale: string): Letter {
  const t = TEXTS[locale === "en" ? "en" : "uk"];
  return {
    to: user.email,
    subject: t.subject,
    text: `${t.hello}, ${user.name}!\n\n${t.body}\n\n${url}\n\n${t.ignore}\n\nN'Owl`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#14161d">
<p style="font-size:20px;font-weight:700;margin:0 0 16px">N'Owl</p>
<p>${t.hello}, ${escapeHtml(user.name)}!</p><p>${t.body}</p>
<p style="margin:28px 0"><a href="${escapeHtml(url)}" style="background:#e8a33d;color:#14161d;text-decoration:none;font-weight:700;padding:13px 24px;border-radius:999px;display:inline-block">${t.button}</a></p>
<p style="color:#6a6f7d;font-size:14px">${t.ignore}</p></div>`,
  };
}
