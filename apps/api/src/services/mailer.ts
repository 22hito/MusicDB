/**
 * Листи (відновлення пароля, підтвердження email). Провайдер — Resend (HTTP API, без SDK і SMTP).
 * Без RESEND_API_KEY пошти немає: відновлення пароля вимкнене, сайт показує, що функція недоступна.
 */
import type { Env } from "../env";

export type Mail = { to: string; subject: string; html: string; text: string };

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

export class ResendMailer implements Mailer {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(mail: Mail) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${this.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: this.from,
        to: [mail.to],
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
}

/** Для тестів: листи не надсилаються, а складаються в масив. */
export class RecordingMailer implements Mailer {
  readonly sent: Mail[] = [];
  async send(mail: Mail) {
    this.sent.push(mail);
  }
}

export function createMailer(env: Env): Mailer | null {
  if (!env.RESEND_API_KEY) return null;
  return new ResendMailer(env.RESEND_API_KEY, env.EMAIL_FROM);
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Лист у стилі сайту: темний фон, бурштинова кнопка, без зовнішніх картинок і шрифтів (поштовики їх ріжуть). */
export function brandedMail(opts: {
  to: string;
  subject: string;
  heading: string;
  intro: string;
  action: { label: string; url: string };
  outro: string;
}): Mail {
  const html = `<!doctype html><html lang="uk"><body style="margin:0;background:#090c14;padding:32px 12px;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#f1eee9">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#11131d;border-radius:16px;border:1px solid #272b37">
<tr><td style="padding:32px 32px 8px;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:600;color:#efba64">N'Owl</td></tr>
<tr><td style="padding:8px 32px 0;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:600">${esc(opts.heading)}</td></tr>
<tr><td style="padding:12px 32px 0;font-size:15px;line-height:1.6;color:#c0c4cd">${esc(opts.intro)}</td></tr>
<tr><td style="padding:24px 32px"><a href="${esc(opts.action.url)}" style="display:inline-block;background:#efba64;color:#201308;text-decoration:none;font-weight:700;font-size:15px;padding:12px 24px;border-radius:999px">${esc(opts.action.label)}</a></td></tr>
<tr><td style="padding:0 32px 28px;font-size:13px;line-height:1.6;color:#9398a5">${esc(opts.outro)}<br><br><span style="word-break:break-all">${esc(opts.action.url)}</span></td></tr>
</table></td></tr></table></body></html>`;
  const text = `${opts.heading}\n\n${opts.intro}\n\n${opts.action.label}: ${opts.action.url}\n\n${opts.outro}`;
  return { to: opts.to, subject: opts.subject, html, text };
}
