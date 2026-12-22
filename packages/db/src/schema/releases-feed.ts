/**
 * Стрічка релізів: анонси майбутніх релізів, нагадування користувачів і журнал автоматичної синхронізації.
 *
 * Анонс з'являється, коли джерело (Deezer, Apple Music, MusicBrainz через ListenBrainz) знає дату релізу в
 * майбутньому. У день виходу синхронізація шукає реліз на Deezer, імпортує треки й прив'язує release_id —
 * анонс стає «вийшло», підписники й ті, хто натиснув «Нагадати», отримують сповіщення.
 */
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createdAt, id, ts, updatedAt } from "./_columns";
import { users } from "./auth";
import { artists, type ExternalIds, releases, releaseType } from "./catalog";

export const announcementStatus = pgEnum("announcement_status", ["upcoming", "released", "cancelled"]);

/** Наскільки точна дата: MusicBrainz інколи знає лише місяць («2027-03») або рік. */
export type DatePrecision = "day" | "month" | "year";

export const releaseAnnouncements = pgTable(
  "release_announcements",
  {
    id: id(),
    title: text("title").notNull(),
    type: releaseType("type").notNull().default("album"),
    /** Дата виходу; для неточних дат — перший день місяця/року (див. date_precision). */
    releaseDate: date("release_date").notNull(),
    datePrecision: text("date_precision").$type<DatePrecision>().notNull().default("day"),
    coverUrl: text("cover_url"),
    /** Як виконавців підписано в джерелі («A & B») — якщо когось немає в каталозі. */
    artistCredit: text("artist_credit").notNull(),
    status: announcementStatus("status").notNull().default("upcoming"),
    /** Реліз у каталозі, коли анонс вийшов і треки імпортовано. */
    releaseId: text("release_id").references(() => releases.id, { onDelete: "set null" }),
    /** deezer | itunes | musicbrainz | listenbrainz | manual */
    source: text("source").notNull(),
    sourceUrl: text("source_url"),
    externalIds: jsonb("external_ids").$type<ExternalIds>(),
    /** Ключ дедуплікації: нормалізовані «виконавець|назва» — одне джерело не дублює інше. */
    dedupeKey: text("dedupe_key").notNull(),
    reminderCount: integer("reminder_count").notNull().default(0),
    /** Коли підписникам надіслано «анонсовано» / «вийшло» (щоб не повторювати). */
    announcedNotifiedAt: ts("announced_notified_at"),
    releasedNotifiedAt: ts("released_notified_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("release_announcements_dedupe_key").on(t.dedupeKey),
    index("release_announcements_date_idx").on(t.status, t.releaseDate),
  ],
);

export const announcementArtists = pgTable(
  "announcement_artists",
  {
    announcementId: text("announcement_id")
      .notNull()
      .references(() => releaseAnnouncements.id, { onDelete: "cascade" }),
    artistId: text("artist_id")
      .notNull()
      .references(() => artists.id, { onDelete: "cascade" }),
    position: smallint("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.announcementId, t.artistId] }),
    index("announcement_artists_artist_idx").on(t.artistId),
  ],
);

/** «Нагадати»: сповіщення в день виходу без підписки на виконавця. */
export const announcementReminders = pgTable(
  "announcement_reminders",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    announcementId: text("announcement_id")
      .notNull()
      .references(() => releaseAnnouncements.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.announcementId] }),
    index("announcement_reminders_announcement_idx").on(t.announcementId),
  ],
);

export type SyncRunStats = {
  artistsChecked: number;
  releasesImported: number;
  tracksImported: number;
  artistsCreated: number;
  announcementsCreated: number;
  announcementsReleased: number;
  notificationsSent: number;
  errors: number;
};

/** Що саме додала синхронізація — для журналу в адмінці. */
export type SyncRunItem = {
  kind: "release" | "announcement" | "released";
  id: string;
  title: string;
  artist: string;
  date: string | null;
};

/** Журнал запусків автоматичної синхронізації (cron, воркер або кнопка в адмінці). */
export const catalogSyncRuns = pgTable(
  "catalog_sync_runs",
  {
    id: id(),
    trigger: text("trigger").notNull(),
    status: text("status").$type<"running" | "done" | "failed">().notNull().default("running"),
    stats: jsonb("stats").$type<SyncRunStats>(),
    items: jsonb("items").$type<SyncRunItem[]>(),
    error: text("error"),
    startedAt: ts("started_at").notNull().defaultNow(),
    finishedAt: ts("finished_at"),
  },
  (t) => [index("catalog_sync_runs_started_idx").on(t.startedAt.desc())],
);

/**
 * Черга наповнення каталогу: виконавці Deezer, чиї найпопулярніші альбоми ще не імпортовані. passes — скільки
 * разів виконавця вже обробляли (щоразу по кілька альбомів, тож каталог росте вшир, а не одним артистом).
 */
export const catalogGrowth = pgTable(
  "catalog_growth",
  {
    deezerId: text("deezer_id").primaryKey(),
    name: text("name").notNull(),
    fans: integer("fans").notNull().default(0),
    /** 0 — кураторський список, 1 — виконавці каталогу й схожі на кураторських, далі — схожі на схожих. */
    depth: smallint("depth").notNull().default(1),
    passes: smallint("passes").notNull().default(0),
    done: boolean("done").notNull().default(false),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("catalog_growth_next_idx").on(t.done, t.passes, t.depth, t.fans.desc())],
);
