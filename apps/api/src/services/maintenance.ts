/**
 * Щоденне прибирання: файли, завантаження яких так і не завершили, і прострочені одноразові записи.
 * Запускається разом із синхронізацією релізів (cron Vercel або таймер постійного сервера).
 */
import { assets, rateLimits, verifications } from "@musicdb/db";
import { and, inArray, lt } from "drizzle-orm";
import type { Deps } from "../context";
import { mergeGenreAliases } from "../modules/catalog/genre-merge";

const DAY = 24 * 3600_000;

export async function runMaintenance(deps: Deps): Promise<{ files: number }> {
  const { db, storage, log } = deps;
  try {
    const stale = await db
      .select({ id: assets.id, key: assets.storageKey })
      .from(assets)
      .where(
        and(inArray(assets.status, ["pending", "failed"]), lt(assets.createdAt, new Date(Date.now() - DAY))),
      )
      .limit(200);
    await deleteFiles(deps, stale);
    await db.delete(verifications).where(lt(verifications.expiresAt, new Date()));
    await db.delete(rateLimits).where(lt(rateLimits.resetAt, new Date()));
    const merged = await mergeGenreAliases(db);
    if (merged) log.info({ merged }, "genre duplicates merged");
    if (stale.length) log.info({ files: stale.length }, "stale uploads removed");
    return { files: stale.length };
  } catch (err) {
    log.warn({ err, storage: storage.constructor.name }, "maintenance failed");
    return { files: 0 };
  }
}

/** Стирає файли зі сховища разом із записами; файл, який не вдалося стерти, лишається до наступного разу. */
export async function deleteFiles(deps: Deps, list: { id: string; key: string }[]) {
  const done: string[] = [];
  for (let i = 0; i < list.length; i += 10) {
    await Promise.all(
      list.slice(i, i + 10).map(async (f) => {
        try {
          if (f.key) await deps.storage.delete(f.key);
          done.push(f.id);
        } catch (err) {
          deps.log.warn({ err, key: f.key }, "file delete failed");
        }
      }),
    );
  }
  if (done.length) await deps.db.delete(assets).where(inArray(assets.id, done));
}
