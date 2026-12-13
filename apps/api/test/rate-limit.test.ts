/** Ліміт змінюючих запитів: окремо на людину й на IP, читання й вхід не обмежуються, вікно скидається. */
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { AppEnv, SessionUser } from "../src/context";
import { writeRateLimit } from "../src/http/rate-limit";

function app(opts: { user?: Partial<SessionUser> | null; clock: { t: number } }) {
  const a = new Hono<AppEnv>();
  a.use("*", async (c, next) => {
    c.set("user", (opts.user ?? null) as SessionUser | null);
    await next();
  });
  a.use("/v1/*", writeRateLimit({ userMax: 3, ipMax: 2, windowMs: 60_000, now: () => opts.clock.t }));
  a.all("/v1/*", (c) => c.json({ ok: true }));
  return a;
}

const post = (a: Hono<AppEnv>, path = "/v1/ratings", ip = "1.1.1.1") =>
  a.request(path, { method: "POST", headers: { "x-forwarded-for": `${ip}, 10.0.0.1` } });

describe("ліміт змінюючих запитів", () => {
  it("гість — за IP; після ліміту 429 з Retry-After; інший IP не зачеплено", async () => {
    const clock = { t: 0 };
    const a = app({ clock });
    expect((await post(a)).status).toBe(200);
    const second = await post(a);
    expect(second.headers.get("ratelimit-remaining")).toBe("0");
    const third = await post(a);
    expect(third.status).toBe(429);
    expect(third.headers.get("retry-after")).toBe("60");
    expect(((await third.json()) as { code: string }).code).toBe("rate_limited");
    expect((await post(a, "/v1/ratings", "2.2.2.2")).status).toBe(200);
  });

  it("людина, що увійшла — свій ліміт; вікно скидається", async () => {
    const clock = { t: 0 };
    const a = app({ user: { id: "u1", role: "user" }, clock });
    for (let i = 0; i < 3; i++) expect((await post(a)).status).toBe(200);
    expect((await post(a)).status).toBe(429);
    clock.t = 60_001;
    expect((await post(a)).status).toBe(200);
  });

  it("читання, вхід і адміністратори не обмежуються", async () => {
    const clock = { t: 0 };
    const guest = app({ clock });
    for (let i = 0; i < 5; i++) {
      expect((await guest.request("/v1/tracks")).status).toBe(200);
      expect((await post(guest, "/v1/auth/sign-in/email")).status).toBe(200);
    }
    // Гість без IP (проксі не передав заголовок) — не обмежується, щоб не блокувати всіх гостей разом.
    for (let i = 0; i < 5; i++)
      expect((await guest.request("/v1/plays", { method: "POST" })).status).toBe(200);
    const admin = app({ user: { id: "a", role: "admin" }, clock });
    for (let i = 0; i < 6; i++) expect((await post(admin)).status).toBe(200);
  });
});
