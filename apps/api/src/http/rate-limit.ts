/**
 * Обмеження частоти змінюючих запитів (POST/PUT/PATCH/DELETE) — захист від спаму повідомленнями,
 * рецензіями, скаргами й від скриптів, що перебирають ендпоінти.
 *
 * Лічильники в пам'яті процесу: в одному контейнері (Docker) це повноцінний ліміт, на Vercel — «найкраще,
 * що можна» в межах одного екземпляра функції. Спільне сховище (Postgres/Redis) — наступний крок (див.
 * docs/roadmap.md). Вхід/реєстрацію окремо обмежує better-auth.
 */
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../context";

export type RateLimitOptions = {
  /** Скільки змінюючих запитів за вікно дозволено людині, що увійшла. */
  userMax: number;
  /** …і гостю (за IP). */
  ipMax: number;
  windowMs: number;
  /** Не обмежувати (тести, локальна розробка). */
  disabled?: boolean;
  now?: () => number;
};

type Bucket = { count: number; resetAt: number };

const WRITE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** IP клієнта за проксі Vercel/Cloudflare/nginx. */
export function clientIp(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

export function writeRateLimit(opts: RateLimitOptions): MiddlewareHandler<AppEnv> {
  const buckets = new Map<string, Bucket>();
  const now = opts.now ?? Date.now;
  let lastSweep = now();

  return async (c, next) => {
    if (opts.disabled || !WRITE.has(c.req.method)) return next();
    const path = c.req.path;
    // Автентифікацію лімітує better-auth, вебхуки приходять від провайдерів із власними повторами.
    if (path.startsWith("/v1/auth/") || path.startsWith("/v1/telegram/")) return next();

    const user = c.get("user");
    // Модерація й адмінка (масові правки каталогу) — без ліміту.
    if (user && (user.role === "admin" || user.role === "moderator")) return next();
    const ip = clientIp(c.req.raw.headers);
    // Без IP (проксі не передав заголовок) усі гості потрапили б в один лічильник і блокували б одне одного.
    if (!user && ip === "unknown") return next();
    const key = user ? `u:${user.id}` : `ip:${ip}`;
    const max = user ? opts.userMax : opts.ipMax;
    const t = now();

    // Раз на вікно прибираємо прострочені лічильники, щоб мапа не росла безмежно.
    if (t - lastSweep > opts.windowMs) {
      for (const [k, b] of buckets) if (b.resetAt <= t) buckets.delete(k);
      lastSweep = t;
    }

    let b = buckets.get(key);
    if (!b || b.resetAt <= t) {
      b = { count: 0, resetAt: t + opts.windowMs };
      buckets.set(key, b);
    }
    b.count++;
    const remaining = Math.max(0, max - b.count);
    c.header("ratelimit-limit", String(max));
    c.header("ratelimit-remaining", String(remaining));
    c.header("ratelimit-reset", String(Math.ceil((b.resetAt - t) / 1000)));
    if (b.count > max) {
      const retry = Math.max(1, Math.ceil((b.resetAt - t) / 1000));
      c.header("retry-after", String(retry));
      return c.json(
        {
          type: "about:blank",
          title: "Забагато дій поспіль — спробуйте за хвилину",
          status: 429,
          code: "rate_limited",
        },
        429,
      );
    }
    return next();
  };
}
