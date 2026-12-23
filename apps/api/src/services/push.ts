/**
 * Сповіщення в браузері (Web Push). Ключі сервера виводяться з AUTH_SECRET, тож окремого налаштування не
 * потрібно; якщо секрет зміниться, браузери підпишуться заново самі (див. apps/web/src/lib/push.ts).
 */
import { createECDH, hkdfSync } from "node:crypto";
import { pushSubscriptions, users } from "@musicdb/db";
import { eq, inArray } from "drizzle-orm";
import { sendNotification } from "web-push";
import type { Deps } from "../context";
import type { Env } from "../env";

export type PushMessage = { title: string; body: string; url: string; tag: string };

let cached: { secret: string; publicKey: string; privateKey: string } | null = null;
export function vapidKeys(env: Env) {
  if (cached?.secret === env.AUTH_SECRET) return cached;
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(Buffer.from(hkdfSync("sha256", env.AUTH_SECRET, "nowl", "web-push vapid v1", 32)));
  cached = {
    secret: env.AUTH_SECRET,
    publicKey: ecdh.getPublicKey("base64url"),
    privateKey: ecdh.getPrivateKey("base64url").padStart(43, "A"),
  };
  return cached;
}

/** Сервери сповіщень браузерів. Адресу надсилає клієнт, тож на інші сервер запитів не робить. */
const HOSTS = [
  /^fcm\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)push\.apple\.com$/,
  /(^|\.)notify\.windows\.com$/,
];
export function knownPushHost(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && HOSTS.some((h) => h.test(url.hostname));
  } catch {
    return false;
  }
}

const hourIn = (zone: string, at: Date) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(at));

/** З 22:00 до 9:00 не турбуємо: сповіщення чекає ранку людини. */
export function quietUntil(zone: string, now = new Date()): Date {
  const hour = hourIn(zone, now);
  if (hour >= 9 && hour < 22) return now;
  for (let h = 1; h <= 14; h++) {
    const at = new Date(Math.floor(now.getTime() / 3600_000 + h) * 3600_000);
    if (hourIn(zone, at) === 9) return at;
  }
  return now;
}

/** Поставити сповіщення про реліз у чергу для всіх браузерів цих людей. */
export async function queueReleasePush(
  deps: Deps,
  userIds: string[],
  release: { id: string; title: string; artists: string },
) {
  const rows = await deps.db
    .select({ endpoint: pushSubscriptions.endpoint, zone: pushSubscriptions.zone, locale: users.locale })
    .from(pushSubscriptions)
    .innerJoin(users, eq(users.id, pushSubscriptions.userId))
    .where(inArray(pushSubscriptions.userId, userIds));
  const groups = new Map<string, { at: Date; en: boolean; endpoints: string[] }>();
  for (const r of rows) {
    const at = quietUntil(r.zone);
    const en = r.locale === "en";
    const key = `${en}:${Math.floor(at.getTime() / 60_000)}`;
    const group = groups.get(key) ?? { at, en, endpoints: [] };
    group.endpoints.push(r.endpoint);
    groups.set(key, group);
  }
  for (const g of groups.values())
    for (let i = 0; i < g.endpoints.length; i += 100)
      await deps.jobs.enqueue(
        "push.send",
        {
          endpoints: g.endpoints.slice(i, i + 100),
          message: {
            title: release.artists,
            body: `${g.en ? "New release" : "Новий реліз"}: ${release.title}`,
            url: `/album/${release.id}`,
            tag: `release-${release.id}`,
          },
        },
        { delayMs: Math.max(0, g.at.getTime() - Date.now()) },
      );
}

export async function sendPush(deps: Deps, endpoints: string[], message: PushMessage) {
  const rows = await deps.db
    .select()
    .from(pushSubscriptions)
    .where(inArray(pushSubscriptions.endpoint, endpoints));
  const { publicKey, privateKey } = vapidKeys(deps.env);
  const gone: string[] = [];
  for (let i = 0; i < rows.length; i += 20)
    await Promise.all(
      rows.slice(i, i + 20).map(async (s) => {
        try {
          await sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify(message),
            {
              vapidDetails: {
                subject:
                  deps.env.webOrigins.find((o) => o.startsWith("https://")) ??
                  "mailto:nowl.support@gmail.com",
                publicKey,
                privateKey,
              },
              TTL: 24 * 3600,
              timeout: 6000,
            },
          );
        } catch (err) {
          // Браузер відписався або його більше немає.
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(s.endpoint);
          else deps.log.warn({ status }, "push failed");
        }
      }),
    );
  if (gone.length) await deps.db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, gone));
}
