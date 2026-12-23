/** Ігри: результати «Пісні дня», голоси «Батлу тижня» — і підписки браузерів на сповіщення. */
import { index, integer, pgTable, primaryKey, smallint, text } from "drizzle-orm/pg-core";
import { createdAt } from "./_columns";
import { users } from "./auth";

/** Одна гра людини за день. Гість — випадковий ключ браузера: рахуємо, скільки людей вгадали, без акаунта. */
export const dailyResults = pgTable(
  "daily_results",
  {
    /** all — спільна пісня дня, ua — українська. */
    mode: text("mode").notNull(),
    number: integer("number").notNull(),
    player: text("player").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    /** З якої спроби вгадано; 0 — не вгадано. */
    solved: smallint("solved").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.mode, t.number, t.player] }),
    index("daily_results_user_idx").on(t.userId, t.mode, t.number),
  ],
);

/** Голос у парі «Батлу тижня»: пари 0–3 — чвертьфінал, 4–5 — півфінал, 6 — фінал. */
export const weeklyVotes = pgTable(
  "weekly_votes",
  {
    week: integer("week").notNull(),
    match: smallint("match").notNull(),
    voter: text("voter").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    /** 0 — перша пісня пари, 1 — друга. */
    choice: smallint("choice").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.week, t.match, t.voter] }), index("weekly_votes_user_idx").on(t.userId)],
);

/** Браузер, який погодився на сповіщення (Web Push). */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    endpoint: text("endpoint").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    /** Часовий пояс браузера: вночі не будимо. */
    zone: text("zone").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);
