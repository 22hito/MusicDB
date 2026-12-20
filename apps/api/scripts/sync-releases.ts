/**
 * Ручний запуск синхронізації нових релізів і анонсів (те саме, що робить щоденний cron):
 *   pnpm --filter @musicdb/api sync-releases            — звичайний запуск (до ~4 хв)
 *   SYNC_MINUTES=10 pnpm --filter @musicdb/api sync-releases — довше, щоб наповнити порожню базу
 */
import { loadEnv } from "../src/env";
import { runReleaseSync } from "../src/modules/releases-feed/sync";
import { createRuntime } from "../src/runtime";

const env = loadEnv({ ...process.env, LOG_LEVEL: process.env.LOG_LEVEL ?? "warn" });
const { deps, close } = createRuntime(env);
const minutes = Number(process.env.SYNC_MINUTES ?? 4);
console.log(`Синхронізація релізів (до ${minutes} хв)…`);
const run = await runReleaseSync(deps, {
  trigger: "admin",
  budgetMs: minutes * 60_000,
  artistLimit: 1000,
  worldImports: 25,
  worldLookups: 30,
});
if (!run) console.log("Інший запуск ще працює — спробуйте за кілька хвилин.");
else {
  console.log(run.status === "done" ? "Готово:" : `Помилка: ${run.error}`, run.stats);
  for (const i of (run.items ?? []).slice(0, 40))
    console.log(`  ${i.kind}\t${i.date ?? ""}\t${i.artist} — ${i.title}`);
}
await close();
process.exit(0);
