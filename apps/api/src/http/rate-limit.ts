/**
 * Обмеження частоти запитів із лічильниками в Postgres (працює й на serverless, де пам'ять не спільна).
 * Вікно фіксоване: перший запит відкриває його, після ліміту — 429 з Retry-After.
 */
import { rateLimits } from "@musicdb/db";
import { sql } from "drizzle-orm";
import type { Context } from "hono";
import type { AppEnv, Deps } from "../context";
import { tooMany } from "./errors";

export type Limit = { max: number; windowSeconds: number };

/** М'який спільний ліміт для запитів, що щось змінюють: людина не впирається, скрипт — так. */
export const WRITE_LIMIT: Limit = { max: 180, windowSeconds: 60 };

/**
 * IP клієнта. Vercel і Caddy самі задають X-Forwarded-For і не пропускають підроблене значення від клієнта,
 * тож перша адреса — справжня. Без проксі адреси немає — тоді ліміт за IP не застосовується, щоб усі
 * відвідувачі не ділили один лічильник.
 */
export function clientIp(c: Context): string | null {
  const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || c.req.header("x-real-ip")?.trim() || null;
}

/** Рахує запит; якщо ліміт вичерпано — кидає 429. */
export async function hit(deps: Deps, c: Context, key: string, limit: Limit): Promise<void> {
  if (!deps.env.rateLimit) return;
  let row: { count: number; resetAt: Date } | undefined;
  try {
    const resetAt = new Date(Date.now() + limit.windowSeconds * 1000);
    [row] = await deps.db
      .insert(rateLimits)
      .values({ key, count: 1, resetAt })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          count: sql`case when ${rateLimits.resetAt} <= now() then 1 else ${rateLimits.count} + 1 end`,
          resetAt: sql`case when ${rateLimits.resetAt} <= now() then excluded.reset_at else ${rateLimits.resetAt} end`,
        },
      })
      .returning({ count: rateLimits.count, resetAt: rateLimits.resetAt });
  } catch (err) {
    // Лічильник — захист, а не залежність: якщо він недоступний, сайт має працювати далі.
    deps.log.warn({ err, key }, "rate limit unavailable");
    return;
  }
  if (row && row.count > limit.max) {
    c.header("retry-after", String(Math.max(1, Math.ceil((row.resetAt.getTime() - Date.now()) / 1000))));
    throw tooMany();
  }
}

/** Ліміт для ендпоінта з таблиці контрактів: на людину, без входу — на IP. */
export async function limitEndpoint(
  deps: Deps,
  c: Context<AppEnv>,
  endpoint: { method: string; path: string; rateLimit?: Limit },
): Promise<void> {
  const limit = endpoint.rateLimit ?? (endpoint.method === "GET" ? null : WRITE_LIMIT);
  if (!limit) return;
  const user = c.get("user");
  const ip = user ? null : clientIp(c);
  if (!user && !ip) return;
  const rule = endpoint.rateLimit ? `${endpoint.method} ${endpoint.path}` : "write";
  await hit(deps, c, `${rule}:${user ? `u:${user.id}` : `ip:${ip}`}`, limit);
}

/**
 * Вхід і реєстрація: better-auth має власний ліміт, але в пам'яті процесу. Тут — спільний для всіх
 * екземплярів: за IP (перебір акаунтів) і за email (перебір пароля одного акаунта з багатьох адрес).
 */
export async function limitAuth(deps: Deps, c: Context<AppEnv>): Promise<void> {
  if (!deps.env.rateLimit || c.req.method !== "POST") return;
  const signIn = c.req.path.startsWith("/v1/auth/sign-in/email");
  const signUp = c.req.path.startsWith("/v1/auth/sign-up/");
  if (!signIn && !signUp) return;
  const ip = clientIp(c);
  if (ip) {
    await hit(
      deps,
      c,
      `${signIn ? "sign-in" : "sign-up"}:ip:${ip}`,
      signIn ? { max: 20, windowSeconds: 300 } : { max: 10, windowSeconds: 3600 },
    );
  }
  if (signIn) {
    const body = (await c.req.raw
      .clone()
      .json()
      .catch(() => null)) as { email?: unknown } | null;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase().slice(0, 320) : "";
    if (email) await hit(deps, c, `sign-in:email:${email}`, { max: 30, windowSeconds: 900 });
  }
}
