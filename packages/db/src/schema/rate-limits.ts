/**
 * Лічильники обмеження частоти запитів. У Postgres, а не в пам'яті: на Vercel кожен екземпляр функції має
 * власну пам'ять, тож лічильник у процесі нічого не обмежує.
 */
import { index, integer, pgTable, text } from "drizzle-orm/pg-core";
import { ts } from "./_columns";

export const rateLimits = pgTable(
  "rate_limits",
  {
    /** «правило:хто» — напр. `POST /v1/plays:ip:1.2.3.4`. */
    key: text("key").primaryKey(),
    count: integer("count").notNull().default(1),
    resetAt: ts("reset_at").notNull(),
  },
  (t) => [index("rate_limits_reset_idx").on(t.resetAt)],
);
