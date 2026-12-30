/**
 * Концерти: майбутні виступи з відкритих афіш і MusicBrainz. Зберігаємо факти й
 * посилання на квитки; минулі дні прибирає синхронізація.
 */
import {
  boolean,
  char,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createdAt, id, ts, updatedAt } from "./_columns";
import { artists } from "./catalog";

/** Один сеанс або вид квитка: у фестивалю це абонемент чи окремий день, у вистави на кілька днів — кожен показ. */
export type ConcertOption = {
  day: string;
  /** Останній день, якщо квиток діє на кілька. */
  until: string | null;
  time: string | null;
  doors: string | null;
  price: number | null;
  priceMax: number | null;
  /** false — продано. */
  tickets: boolean;
  /** Сторінка саме цього варіанта. */
  url: string | null;
};

export const concerts = pgTable(
  "concerts",
  {
    id: id(),
    /** vechornytsi | numotamo | moemisto | ticketsbox | gastroli | soldout | mticket | musicbrainz */
    source: text("source").notNull(),
    /** Адреса сторінки події або id події MusicBrainz. */
    sourceKey: text("source_key").notNull(),
    /** Куди вести людину; tickets — там справді продають квитки. */
    url: text("url").notNull(),
    tickets: boolean("tickets").notNull().default(false),
    title: text("title").notNull(),
    festival: boolean("festival").notNull().default(false),
    /** Дата й година (HH:MM) за місцевим часом концерту — без перерахунку поясів. */
    day: date("day").notNull(),
    time: text("time"),
    /** Останній день, якщо їх кілька. */
    until: date("until"),
    /** Коли відчиняють двері (HH:MM). */
    doors: text("doors"),
    /** Назва міста українською (якщо знаємо) й латиницею; латиницею — ключ для фільтра. */
    city: text("city").notNull(),
    cityEn: text("city_en").notNull(),
    country: char("country", { length: 2 }),
    venue: text("venue"),
    address: text("address"),
    /** Місце в MusicBrainz; відколи список готує GitHub, не заповнюється. */
    placeId: text("place_id"),
    /** Найдешевший і найдорожчий квиток з усіх варіантів. */
    price: integer("price"),
    priceMax: integer("price_max"),
    currency: text("currency"),
    /** Усі сеанси й види квитків, якщо їх більше одного. */
    options: jsonb("options").$type<ConcertOption[]>(),
    /** Усі учасники за афішею, зокрема й ті, кого немає в каталозі. */
    lineup: jsonb("lineup").$type<string[]>(),
    /** Коли читали сторінку події (для афіш, де в списку є не все). */
    detailsAt: ts("details_at"),
    /** «день|місто|хто»: той самий концерт із двох афіш — один рядок. */
    dedupeKey: text("dedupe_key").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("concerts_dedupe_key").on(t.dedupeKey),
    uniqueIndex("concerts_source_key").on(t.source, t.sourceKey),
    index("concerts_day_idx").on(t.day),
  ],
);

export const concertArtists = pgTable(
  "concert_artists",
  {
    concertId: text("concert_id")
      .notNull()
      .references(() => concerts.id, { onDelete: "cascade" }),
    artistId: text("artist_id")
      .notNull()
      .references(() => artists.id, { onDelete: "cascade" }),
    position: smallint("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.concertId, t.artistId] }),
    index("concert_artists_artist_idx").on(t.artistId),
  ],
);

/** Що й коли вже прочитано: список афіші, сторінка події або відрізок часу в MusicBrainz. */
export const concertChecks = pgTable(
  "concert_checks",
  {
    key: text("key").primaryKey(),
    source: text("source").notNull(),
    checkedAt: ts("checked_at"),
    /** Коли сторінку востаннє бачили в списку джерела. */
    seenAt: ts("seen_at").notNull().defaultNow(),
    /** Перше наповнення: про ці концерти не сповіщаємо, вони анонсовані давно. */
    quiet: boolean("quiet").notNull().default(false),
  },
  (t) => [index("concert_checks_next_idx").on(t.source, t.checkedAt)],
);
