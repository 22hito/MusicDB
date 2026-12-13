/**
 * Відновлення пароля через лист: посилання з токеном, новий пароль, завершення всіх сесій, без розкриття email.
 * (redirectTo поза WEB_ORIGINS better-auth відхиляє поза тестовим середовищем — у тестах перевірку origin вимкнено.)
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, ORIGIN, type TestApp } from "./harness";

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

const signIn = (email: string, password: string) =>
  t.app.request("/v1/auth/sign-in/email", {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

/** Даємо фоновим відправкам листів завершитися. */
const settle = () => new Promise((r) => setTimeout(r, 50));

describe("відновлення пароля", () => {
  it("лист → посилання → новий пароль; старий пароль і старі сесії більше не діють", async () => {
    const { cookie } = await t.signUp("reset@test.dev");
    await settle();
    t.mailer.sent.length = 0;

    const req = await t.request("POST", "/v1/auth/request-password-reset", {
      body: { email: "reset@test.dev", redirectTo: `${ORIGIN}/reset-password` },
    });
    expect(req.status).toBe(200);
    await settle();
    expect(t.mailer.sent).toHaveLength(1);
    const mail = t.mailer.sent[0]!;
    expect(mail.to).toBe("reset@test.dev");
    expect(mail.subject).toContain("пароля");
    const link = /https?:\/\/\S+?\/v1\/auth\/reset-password\/[^\s"<]+/.exec(mail.text)?.[0];
    expect(link).toBeTruthy();

    // Посилання з листа перевіряє токен і веде на сторінку сайту з ?token=…
    const url = new URL(link!);
    const hop = await t.app.request(url.pathname + url.search, { headers: { origin: ORIGIN } });
    expect(hop.status).toBe(302);
    const target = new URL(hop.headers.get("location")!);
    expect(`${target.origin}${target.pathname}`).toBe(`${ORIGIN}/reset-password`);
    const token = target.searchParams.get("token");
    expect(token).toBeTruthy();

    const reset = await t.request("POST", "/v1/auth/reset-password", {
      body: { token, newPassword: "new-password-456" },
    });
    expect(reset.status).toBe(200);

    expect((await signIn("reset@test.dev", "password-123")).status).toBe(401);
    expect((await signIn("reset@test.dev", "new-password-456")).status).toBe(200);
    // Сесія, відкрита до зміни пароля, завершена.
    expect((await t.request("GET", "/v1/me", { cookie })).status).toBe(401);

    // Токен одноразовий.
    const again = await t.request("POST", "/v1/auth/reset-password", {
      body: { token, newPassword: "third-password-789" },
    });
    expect(again.status).toBe(400);
  });

  it("невідомий email — та сама відповідь, лист не надсилається", async () => {
    t.mailer.sent.length = 0;
    const res = await t.request("POST", "/v1/auth/request-password-reset", {
      body: { email: "nobody@test.dev", redirectTo: `${ORIGIN}/reset-password` },
    });
    expect(res.status).toBe(200);
    await settle();
    expect(t.mailer.sent).toHaveLength(0);
  });

  it("підтвердження email надсилається при реєстрації", async () => {
    t.mailer.sent.length = 0;
    await t.signUp("verify@test.dev");
    await settle();
    expect(t.mailer.sent.map((m) => m.to)).toContain("verify@test.dev");
  });
});

describe("без поштового провайдера", () => {
  it("відновлення вимкнене з кодом RESET_PASSWORD_DISABLED", async () => {
    const { createAuth } = await import("../src/auth");
    const bare = createAuth(t.deps.env, t.db, null);
    const res = await bare.handler(
      new Request("http://localhost/v1/auth/request-password-reset", {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json" },
        body: JSON.stringify({ email: "reset@test.dev", redirectTo: `${ORIGIN}/reset-password` }),
      }),
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { code: string }).code).toBe("RESET_PASSWORD_DISABLED");
  });
});
