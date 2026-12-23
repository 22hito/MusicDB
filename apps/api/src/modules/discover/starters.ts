/**
 * Знайомство після реєстрації: імена, які щось кажуть майже кожному, по черзі з різних жанрів. «Популярне» каталогу
 * тут не годиться — на молодому сайті це смак кількох перших слухачів.
 */
import { artists, type Database } from "@musicdb/db";
import { desc, inArray, sql } from "drizzle-orm";
import { memo } from "../../http/memo";
import { artistColumns } from "../catalog/hydrate";

const NAMES = [
  "Okean Elzy",
  "The Weeknd",
  "Metallica",
  "Billie Eilish",
  "Eminem",
  "Jerry Heil",
  "Queen",
  "Daft Punk",
  "Бумбокс",
  "Taylor Swift",
  "Rammstein",
  "Hans Zimmer",
  "KALUSH",
  "Lady Gaga",
  "Linkin Park",
  "Kendrick Lamar",
  "DakhaBrakha",
  "Arctic Monkeys",
  "BTS",
  "Artem Pivovarov",
  "Radiohead",
  "The Hardkiss",
  "Travis Scott",
  "ABBA",
  "Nirvana",
  "ONUKA",
  "Dua Lipa",
  "Miles Davis",
  "Скрябін",
  "Coldplay",
  "The Prodigy",
  "Bad Bunny",
  "Один в каное",
  "Lana Del Rey",
  "AC/DC",
  "Klavdia Petrivna",
  "Depeche Mode",
  "Drake",
  "Ludovico Einaudi",
  "Антитіла",
  "Rihanna",
  "Slipknot",
  "Go_A",
  "Imagine Dragons",
  "2Pac",
  "Tame Impala",
  "Жадан і Собаки",
  "Adele",
  "Pink Floyd",
  "alyona alyona",
  "Frank Sinatra",
  "Stray Kids",
  "KAZKA",
  "Twenty One Pilots",
  "Bob Marley & The Wailers",
  "Monatik",
  "Sabrina Carpenter",
  "System Of A Down",
  "Jamala",
  "Skrillex",
  "Ludwig van Beethoven",
  "Michael Jackson",
  "Латексфауна",
];

export function starterArtists(db: Database) {
  return memo("starters", 60 * 60_000, async () => {
    const order = NAMES.map((n) => n.toLowerCase());
    const rows = await db
      .select(artistColumns)
      .from(artists)
      .where(inArray(sql`lower(${artists.name})`, order))
      .orderBy(desc(artists.trackCount));
    // Тезки трапляються: перший у вибірці — той, у кого найбільше пісень.
    const best = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!best.has(r.name.toLowerCase())) best.set(r.name.toLowerCase(), r);
    return order.flatMap((n) => best.get(n) ?? []);
  });
}
