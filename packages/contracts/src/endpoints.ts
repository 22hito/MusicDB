/**
 * Таблиця всіх ендпоінтів API v1 — єдине джерело правди:
 * сервер реєструє маршрути й валідує вхід за нею, SDK типізує виклики, OpenAPI генерується з неї ж.
 */

import { z } from "zod";
import { Id, IsoDate, IsoDateTime, Ok, PageQuery, page } from "./common";
import { endpoint } from "./endpoint";
import { BATTLE_MAX, BATTLE_MIN } from "./limits";
import {
  Announcement,
  Artist,
  ArtistDetail,
  CalendarDay,
  CatalogStats,
  ChartEntry,
  Concert,
  ConcertDetail,
  ConcertTour,
  CosmeticPreset,
  CosmeticSlot,
  Era,
  Genre,
  HistoryEntry,
  HomeFeed,
  Lyrics,
  Me,
  MyStats,
  PlaybackSource,
  PlayContext,
  Playlist,
  PlaylistDetail,
  PlaylistItem,
  Profile,
  Rating,
  Release,
  ReleaseDetail,
  ReleaseType,
  Role,
  SearchResults,
  SearchType,
  Taste,
  Timeline,
  Track,
  TrackDetail,
  TrackSource,
  UserCard,
  UserRef,
  Visibility,
} from "./models";
import {
  AuditEntry,
  BugReport,
  BugReportDraft,
  CorrectionDraft,
  CreateUploadBody,
  Report,
  ReportDraft,
  Submission,
  SubmissionStatus,
  TrackDraft,
  TrackDraftPatch,
  TrackLookupItem,
  UploadStatus,
  UploadTicket,
} from "./moderation";
import {
  Badges,
  Conversation,
  Message,
  Notification,
  Post,
  SendMessageBody,
  Thread,
  ThreadDetail,
} from "./social";

const csv = z
  .union([z.string(), z.array(z.string())])
  .transform((v) => (Array.isArray(v) ? v : v.split(",")).map((s) => s.trim()).filter(Boolean));

const IdParam = z.object({ id: Id });
const Items = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) });

// ─── Я ────────────────────────────────────────────────────────────────────

const me = {
  get: endpoint({
    method: "GET",
    path: "/v1/me",
    summary: "Поточний користувач",
    tag: "me",
    auth: "user",
    response: Me,
  }),
  update: endpoint({
    method: "PATCH",
    path: "/v1/me",
    summary: "Змінити профіль",
    tag: "me",
    auth: "user",
    body: z.object({
      name: z.string().trim().min(1).max(60).optional(),
      username: z
        .string()
        .trim()
        .regex(/^[a-zA-Z0-9_.]{3,30}$/)
        .optional(),
      bio: z.string().trim().max(300).nullable().optional(),
      locale: z.enum(["uk", "en"]).optional(),
      isPrivate: z.boolean().optional(),
      avatarUploadId: Id.nullable().optional(),
    }),
    response: Me,
  }),
  delete: endpoint({
    method: "DELETE",
    path: "/v1/me",
    summary: "Видалити акаунт і всі дані",
    tag: "me",
    auth: "user",
    body: z.object({ confirm: z.literal("DELETE") }),
  }),
  badges: endpoint({
    method: "GET",
    path: "/v1/me/badges",
    summary: "Лічильники бейджів",
    tag: "me",
    auth: "user",
    response: Badges,
  }),
  sessions: endpoint({
    method: "GET",
    path: "/v1/me/sessions",
    summary: "Пристрої, з яких виконано вхід",
    tag: "me",
    auth: "user",
    response: Items(
      z.object({
        id: Id,
        userAgent: z.string().nullable(),
        ipAddress: z.string().nullable(),
        createdAt: IsoDateTime,
        lastActiveAt: IsoDateTime,
        current: z.boolean(),
      }),
    ),
  }),
  stats: endpoint({
    method: "GET",
    path: "/v1/me/stats",
    summary: "Моя статистика прослуховувань за період",
    tag: "me",
    auth: "user",
    query: z.object({
      period: z.enum(["week", "month", "year", "all"]).default("month"),
      /** Часовий пояс користувача (IANA) — для годин, днів тижня й серії днів. */
      tz: z.string().max(64).optional(),
    }),
    response: MyStats,
  }),
  revokeSession: endpoint({
    method: "DELETE",
    path: "/v1/me/sessions/:id",
    summary: "Вийти на пристрої",
    tag: "me",
    auth: "user",
    params: IdParam,
  }),
  setCosmetic: endpoint({
    method: "PUT",
    path: "/v1/me/cosmetics",
    summary:
      "Оформлення профілю Premium: власна анімація (uploadId), готовий фон (preset) або прибрати (обидва null)",
    tag: "me",
    auth: "user",
    body: z.object({
      slot: CosmeticSlot,
      uploadId: Id.nullable().optional(),
      preset: CosmeticPreset.nullable().optional(),
    }),
    response: Me,
  }),
};

// ─── Каталог ──────────────────────────────────────────────────────────────

const TrackSort = z.enum(["popular", "newest", "oldest", "title", "rating", "added"]);
/** Колонки таблиці каталогу, за якими можна сортувати в обидва боки (як у таблиці v1). */
const TrackColumn = z.enum(["title", "artist", "release", "duration", "album", "plays", "rating", "added"]);
const Seed = z.string().regex(/^[a-zA-Z0-9]{1,32}$/);

const tracks = {
  browse: endpoint({
    method: "GET",
    path: "/v1/tracks",
    summary: "Перегляд каталогу з фільтрами",
    tag: "catalog",
    auth: "public",
    query: PageQuery.extend({
      source: TrackSource.optional(),
      /** Жанр (slug або id); кілька — через кому: пісні будь-якого з них. */
      genre: z.string().max(600).optional(),
      /** Текстовий фільтр: назва, виконавець, альбом (кілька слів — усі мають збігтися). */
      q: z.string().trim().max(200).optional(),
      /** Десятиліття за датою релізу: 1990 → 1990–1999. */
      decade: z.coerce.number().int().min(1900).max(2100).multipleOf(10).optional(),
      sort: z.union([TrackSort, z.literal("random")]).default("popular"),
      /** Сортування за колонкою таблиці; має пріоритет над sort. */
      column: TrackColumn.optional(),
      dir: z.enum(["asc", "desc"]).default("asc"),
      /** Зерно для sort=random — стабільний порядок між сторінками. */
      seed: Seed.optional(),
      playable: z.enum(["any", "audio"]).default("any"),
      ids: csv.optional(),
    }),
    response: page(Track),
    edgeSeconds: 120,
  }),
  get: endpoint({
    method: "GET",
    path: "/v1/tracks/:id",
    summary: "Трек",
    tag: "catalog",
    auth: "optional",
    params: IdParam,
    response: TrackDetail,
  }),
  lyrics: endpoint({
    method: "GET",
    path: "/v1/tracks/:id/lyrics",
    summary: "Текст пісні",
    tag: "catalog",
    auth: "public",
    params: IdParam,
    response: Lyrics,
    cacheSeconds: 300,
  }),
  playback: endpoint({
    method: "GET",
    path: "/v1/tracks/:id/playback",
    summary: "Джерело відтворення (підписане посилання або YouTube)",
    tag: "catalog",
    auth: "optional",
    params: IdParam,
    query: z.object({ prefer: z.enum(["audio", "youtube"]).default("audio") }),
    response: PlaybackSource,
  }),
  radio: endpoint({
    method: "GET",
    path: "/v1/tracks/:id/radio",
    summary: "Схожі треки — автопродовження черги",
    tag: "catalog",
    auth: "optional",
    params: IdParam,
    query: z.object({ limit: z.coerce.number().int().min(1).max(100).default(30), exclude: csv.optional() }),
    response: Items(Track),
  }),
};

const artists = {
  list: endpoint({
    method: "GET",
    path: "/v1/artists",
    summary: "Виконавці",
    tag: "catalog",
    auth: "public",
    query: PageQuery.extend({
      q: z.string().trim().max(100).optional(),
      sort: z.enum(["popular", "tracks", "followers", "name", "name_desc", "newest"]).default("popular"),
    }),
    response: page(Artist),
    edgeSeconds: 300,
  }),
  get: endpoint({
    method: "GET",
    path: "/v1/artists/:id",
    summary: "Сторінка виконавця (id або slug)",
    tag: "catalog",
    auth: "optional",
    params: IdParam,
    response: ArtistDetail,
  }),
  tracks: endpoint({
    method: "GET",
    path: "/v1/artists/:id/tracks",
    summary: "Усі треки виконавця",
    tag: "catalog",
    auth: "public",
    params: IdParam,
    query: PageQuery.extend({ sort: TrackSort.default("popular") }),
    response: page(Track),
    edgeSeconds: 300,
  }),
};

const releases = {
  get: endpoint({
    method: "GET",
    path: "/v1/releases/:id",
    summary: "Реліз (альбом, сингл, EP)",
    tag: "catalog",
    auth: "optional",
    params: IdParam,
    response: ReleaseDetail,
  }),
  newReleases: endpoint({
    method: "GET",
    path: "/v1/releases",
    summary: "Нові релізи",
    tag: "catalog",
    auth: "public",
    query: PageQuery.extend({
      type: ReleaseType.optional(),
      /** Лише за останні N днів. */
      days: z.coerce.number().int().min(1).max(365).optional(),
    }),
    response: page(Release),
    cacheSeconds: 120,
  }),
  calendar: endpoint({
    method: "GET",
    path: "/v1/releases/calendar",
    summary: "Календар релізів: анонси й вихід по днях місяця",
    tag: "catalog",
    auth: "optional",
    query: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }),
    response: z.object({
      month: z.string(),
      days: z.array(CalendarDay),
      /** Анонси з датою «десь у цьому місяці» (точний день невідомий). */
      monthOnly: z.array(Announcement),
    }),
  }),
};

const announcements = {
  list: endpoint({
    method: "GET",
    path: "/v1/announcements",
    summary: "Анонси: майбутні релізи (найближчі першими)",
    tag: "catalog",
    auth: "optional",
    query: PageQuery.extend({
      type: ReleaseType.optional(),
      /** following — лише виконавці, за якими стежиш; reminded — лише з нагадуванням. */
      scope: z.enum(["all", "following", "reminded"]).default("all"),
      artistId: Id.optional(),
    }),
    response: page(Announcement),
  }),
  get: endpoint({
    method: "GET",
    path: "/v1/announcements/:id",
    summary: "Анонс",
    tag: "catalog",
    auth: "optional",
    params: IdParam,
    response: Announcement.extend({ moreUpcoming: z.array(Announcement) }),
  }),
  remind: endpoint({
    method: "PUT",
    path: "/v1/announcements/:id/reminder",
    summary: "Нагадати в день виходу",
    tag: "catalog",
    auth: "user",
    params: IdParam,
    response: z.object({ reminded: z.boolean(), reminderCount: z.number().int() }),
  }),
  unremind: endpoint({
    method: "DELETE",
    path: "/v1/announcements/:id/reminder",
    summary: "Скасувати нагадування",
    tag: "catalog",
    auth: "user",
    params: IdParam,
    response: z.object({ reminded: z.boolean(), reminderCount: z.number().int() }),
  }),
};

const concerts = {
  list: endpoint({
    method: "GET",
    path: "/v1/concerts",
    summary: "Майбутні концерти за датою",
    tag: "catalog",
    auth: "public",
    query: PageQuery.extend({
      /** ISO 3166-1 alpha-2. */
      country: z.string().length(2).optional(),
      /** Місто латиницею (cityEn). */
      city: z.string().max(80).optional(),
      artistId: Id.optional(),
      /** Лише ті, чиїх виконавців можна послухати на сайті. */
      known: z.enum(["true", "false"]).optional(),
    }),
    response: page(Concert),
    edgeSeconds: 300,
  }),
  tours: endpoint({
    method: "GET",
    path: "/v1/concerts/tours",
    summary: "Хто виступає: концерти, зібрані за виконавцями каталогу",
    tag: "catalog",
    auth: "public",
    query: z.object({
      country: z.string().length(2).optional(),
      limit: z.coerce.number().int().min(1).max(60).default(24),
    }),
    response: Items(ConcertTour),
    edgeSeconds: 300,
  }),
  places: endpoint({
    method: "GET",
    path: "/v1/concerts/places",
    summary: "Країни й міста, де є концерти",
    tag: "catalog",
    auth: "public",
    response: z.object({
      countries: z.array(z.object({ code: z.string(), count: z.number().int() })),
      cities: z.array(
        z.object({
          city: z.string(),
          cityEn: z.string(),
          country: z.string().nullable(),
          count: z.number().int(),
        }),
      ),
    }),
    edgeSeconds: 300,
  }),
  detail: endpoint({
    method: "GET",
    path: "/v1/concerts/:id",
    summary: "Усі види квитків, сеанси й учасники концерту",
    tag: "catalog",
    auth: "public",
    params: z.object({ id: Id }),
    response: ConcertDetail,
    edgeSeconds: 300,
  }),
  mine: endpoint({
    method: "GET",
    path: "/v1/me/concerts",
    summary: "Концерти виконавців, за якими стежиш",
    tag: "me",
    auth: "user",
    query: z.object({ country: z.string().length(2).optional() }),
    response: Items(Concert),
  }),
};

const genres = {
  list: endpoint({
    method: "GET",
    path: "/v1/genres",
    summary: "Жанри",
    tag: "catalog",
    auth: "public",
    response: Items(Genre),
    cacheSeconds: 300,
  }),
  get: endpoint({
    method: "GET",
    path: "/v1/genres/:id",
    summary: "Жанр (id або slug) з популярними виконавцями",
    tag: "catalog",
    auth: "public",
    params: IdParam,
    response: Genre.extend({ topArtists: z.array(Artist), related: z.array(Genre) }),
    edgeSeconds: 300,
  }),
};

const discover = {
  starters: endpoint({
    method: "GET",
    path: "/v1/starters",
    summary: "Відомі виконавці різних жанрів — для знайомства після реєстрації",
    tag: "discover",
    auth: "public",
    response: z.object({ items: z.array(Artist) }),
    edgeSeconds: 3600,
  }),
  home: endpoint({
    method: "GET",
    path: "/v1/home",
    summary: "Головна: персональні полиці",
    tag: "discover",
    auth: "optional",
    response: HomeFeed,
  }),
  charts: endpoint({
    method: "GET",
    path: "/v1/charts/top",
    summary: "Чарт найпрослуханіших",
    tag: "discover",
    auth: "public",
    query: z.object({
      period: z.enum(["day", "week", "month", "all"]).default("week"),
      source: TrackSource.optional(),
      genre: z.string().max(80).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(100),
    }),
    /**
     * Ранжування — за кількістю людей, які слухали (як у v1), далі — за прослуховуваннями.
     * previousRank — місце за попередній такий самий період (null — не було або «весь час»), isNew — новинка.
     */
    response: Items(ChartEntry),
    cacheSeconds: 120,
  }),
  timeline: endpoint({
    method: "GET",
    path: "/v1/time-machine",
    summary: "Машина часу: скільки пісень у кожному десятилітті й році (усіх або одного жанру)",
    tag: "discover",
    auth: "public",
    query: z.object({ genre: z.string().max(600).optional() }),
    response: Timeline,
    cacheSeconds: 600,
  }),
  era: endpoint({
    method: "GET",
    path: "/v1/time-machine/:from/:to",
    summary: "Головне за рік або десятиліття: пісні, альбоми, жанри, виконавці",
    tag: "discover",
    auth: "public",
    params: z.object({
      from: z.coerce.number().int().min(1900).max(2100),
      to: z.coerce.number().int().min(1900).max(2100),
    }),
    response: Era,
    cacheSeconds: 300,
  }),
  stats: endpoint({
    method: "GET",
    path: "/v1/stats/catalog",
    summary: "Лічильники каталогу: пісні, жанри, альбоми, сингли",
    tag: "discover",
    auth: "public",
    query: z.object({ source: TrackSource.optional(), playable: z.enum(["any", "audio"]).default("any") }),
    response: CatalogStats,
    cacheSeconds: 600,
  }),
  search: endpoint({
    method: "GET",
    path: "/v1/search",
    summary: "Пошук по всьому",
    tag: "discover",
    auth: "public",
    query: z.object({
      q: z.string().trim().min(1).max(200),
      types: csv.pipe(z.array(SearchType)).optional(),
      limit: z.coerce.number().int().min(1).max(50).default(10),
    }),
    response: SearchResults,
    edgeSeconds: 120,
  }),
  recommendations: endpoint({
    method: "GET",
    path: "/v1/me/recommendations",
    summary: "Рекомендації на основі прослуховувань",
    tag: "discover",
    auth: "user",
    query: z.object({ limit: z.coerce.number().int().min(1).max(50).default(30) }),
    response: Items(Track.extend({ reason: z.string() })),
  }),
  taste: endpoint({
    method: "GET",
    path: "/v1/me/taste",
    summary: "Ваш смак і люди зі схожим смаком",
    tag: "discover",
    auth: "user",
    response: Taste,
  }),
};

// ─── Бібліотека ───────────────────────────────────────────────────────────

const library = {
  overview: endpoint({
    method: "GET",
    path: "/v1/me/library",
    summary: "Бібліотека для бічної панелі",
    tag: "library",
    auth: "user",
    response: z.object({
      likedCount: z.number().int(),
      playlists: z.array(Playlist),
      artists: z.array(Artist),
      releases: z.array(Release),
    }),
  }),
  likedTracks: endpoint({
    method: "GET",
    path: "/v1/me/tracks",
    summary: "Вподобані треки",
    tag: "library",
    auth: "user",
    query: PageQuery,
    response: page(z.object({ track: Track, likedAt: IsoDateTime })),
  }),
  likedIds: endpoint({
    method: "GET",
    path: "/v1/me/tracks/ids",
    summary: "Id усіх вподобаних треків (для сердечок у списках)",
    tag: "library",
    auth: "user",
    response: z.object({ ids: z.array(Id) }),
  }),
  likeTrack: endpoint({
    method: "PUT",
    path: "/v1/me/tracks/:id",
    summary: "Вподобати трек",
    tag: "library",
    auth: "user",
    params: IdParam,
  }),
  unlikeTrack: endpoint({
    method: "DELETE",
    path: "/v1/me/tracks/:id",
    summary: "Прибрати з вподобаних",
    tag: "library",
    auth: "user",
    params: IdParam,
  }),
  saveRelease: endpoint({
    method: "PUT",
    path: "/v1/me/releases/:id",
    summary: "Зберегти реліз",
    tag: "library",
    auth: "user",
    params: IdParam,
  }),
  unsaveRelease: endpoint({
    method: "DELETE",
    path: "/v1/me/releases/:id",
    summary: "Прибрати реліз",
    tag: "library",
    auth: "user",
    params: IdParam,
  }),
  followArtist: endpoint({
    method: "PUT",
    path: "/v1/me/following/artists/:id",
    summary: "Підписатися на виконавця",
    tag: "library",
    auth: "user",
    params: IdParam,
  }),
  unfollowArtist: endpoint({
    method: "DELETE",
    path: "/v1/me/following/artists/:id",
    summary: "Відписатися від виконавця",
    tag: "library",
    auth: "user",
    params: IdParam,
  }),
  history: endpoint({
    method: "GET",
    path: "/v1/me/history",
    summary: "Історія прослуховувань",
    tag: "library",
    auth: "user",
    query: PageQuery,
    response: page(HistoryEntry),
  }),
  clearHistory: endpoint({
    method: "DELETE",
    path: "/v1/me/history",
    summary: "Очистити історію",
    tag: "library",
    auth: "user",
  }),
  reportPlay: endpoint({
    method: "POST",
    path: "/v1/plays",
    rateLimit: { max: 60, windowSeconds: 60 },
    summary: "Зарахувати прослуховування",
    tag: "library",
    auth: "optional",
    body: z.object({
      trackId: Id,
      msPlayed: z
        .number()
        .int()
        .min(0)
        .max(6 * 3600_000),
      context: PlayContext.optional(),
      platform: z.enum(["web", "android", "ios", "desktop"]).default("web"),
    }),
    response: z.object({ counted: z.boolean() }),
    status: 202,
  }),
};

// ─── Плейлисти ────────────────────────────────────────────────────────────

const playlists = {
  create: endpoint({
    method: "POST",
    path: "/v1/playlists",
    summary: "Створити плейлист",
    tag: "playlists",
    auth: "user",
    body: z.object({
      title: z.string().trim().min(1).max(100),
      description: z.string().trim().max(300).optional(),
      visibility: Visibility.default("private"),
      trackIds: z.array(Id).max(500).default([]),
    }),
    response: Playlist,
    status: 201,
  }),
  browse: endpoint({
    method: "GET",
    path: "/v1/playlists",
    summary: "Публічні плейлисти спільноти",
    tag: "playlists",
    auth: "public",
    query: PageQuery.extend({
      minTracks: z.coerce.number().int().min(0).max(1024).default(0),
      sort: z.enum(["popular", "recent"]).default("popular"),
    }),
    response: page(Playlist),
    cacheSeconds: 60,
  }),
  get: endpoint({
    method: "GET",
    path: "/v1/playlists/:id",
    summary: "Плейлист",
    tag: "playlists",
    auth: "optional",
    params: IdParam,
    response: PlaylistDetail,
  }),
  update: endpoint({
    method: "PATCH",
    path: "/v1/playlists/:id",
    summary: "Змінити плейлист",
    tag: "playlists",
    auth: "user",
    params: IdParam,
    body: z.object({
      title: z.string().trim().min(1).max(100).optional(),
      description: z.string().trim().max(300).nullable().optional(),
      visibility: Visibility.optional(),
      collaborative: z.boolean().optional(),
      coverUploadId: Id.nullable().optional(),
    }),
    response: Playlist,
  }),
  delete: endpoint({
    method: "DELETE",
    path: "/v1/playlists/:id",
    summary: "Видалити плейлист",
    tag: "playlists",
    auth: "user",
    params: IdParam,
  }),
  addItems: endpoint({
    method: "POST",
    path: "/v1/playlists/:id/items",
    summary: "Додати треки",
    tag: "playlists",
    auth: "user",
    params: IdParam,
    body: z.object({ trackIds: z.array(Id).min(1).max(500), afterItemId: Id.nullable().optional() }),
    response: Items(PlaylistItem),
    status: 201,
  }),
  removeItem: endpoint({
    method: "DELETE",
    path: "/v1/playlists/:id/items/:itemId",
    summary: "Прибрати трек",
    tag: "playlists",
    auth: "user",
    params: z.object({ id: Id, itemId: Id }),
  }),
  moveItem: endpoint({
    method: "PATCH",
    path: "/v1/playlists/:id/items/:itemId",
    summary: "Перемістити трек (після іншого; null — на початок)",
    tag: "playlists",
    auth: "user",
    params: z.object({ id: Id, itemId: Id }),
    body: z.object({ afterItemId: Id.nullable() }),
  }),
  follow: endpoint({
    method: "PUT",
    path: "/v1/playlists/:id/follow",
    summary: "Зберегти чужий плейлист",
    tag: "playlists",
    auth: "user",
    params: IdParam,
  }),
  unfollow: endpoint({
    method: "DELETE",
    path: "/v1/playlists/:id/follow",
    summary: "Прибрати чужий плейлист",
    tag: "playlists",
    auth: "user",
    params: IdParam,
  }),
};

// ─── Оцінки ───────────────────────────────────────────────────────────────

const ratings = {
  list: endpoint({
    method: "GET",
    path: "/v1/tracks/:id/ratings",
    summary: "Оцінки й рецензії треку",
    tag: "ratings",
    auth: "public",
    params: IdParam,
    query: PageQuery.extend({ withReview: z.coerce.boolean().default(false) }),
    response: page(Rating).extend({
      summary: z.object({
        average: z.number().nullable(),
        count: z.number().int(),
        histogram: z.array(z.number().int()).length(10),
      }),
    }),
  }),
  put: endpoint({
    method: "PUT",
    path: "/v1/tracks/:id/rating",
    summary: "Поставити оцінку",
    tag: "ratings",
    auth: "user",
    params: IdParam,
    body: z.object({
      score: z.number().int().min(0).max(100),
      review: z.string().trim().max(5000).nullable().optional(),
    }),
    response: Rating,
  }),
  delete: endpoint({
    method: "DELETE",
    path: "/v1/tracks/:id/rating",
    summary: "Прибрати оцінку",
    tag: "ratings",
    auth: "user",
    params: IdParam,
  }),
};

// ─── Люди ─────────────────────────────────────────────────────────────────

const users = {
  get: endpoint({
    method: "GET",
    path: "/v1/users/:id",
    summary: "Профіль (id або username)",
    tag: "users",
    auth: "optional",
    params: IdParam,
    response: Profile,
  }),
  common: endpoint({
    method: "GET",
    path: "/v1/users/:id/common",
    summary: "Спільне з людиною: пісні, які подобаються чи слухаються обом",
    tag: "users",
    auth: "user",
    params: IdParam,
    response: Items(Track),
  }),
  playlists: endpoint({
    method: "GET",
    path: "/v1/users/:id/playlists",
    summary: "Публічні плейлисти людини",
    tag: "users",
    auth: "optional",
    params: IdParam,
    query: PageQuery,
    response: page(Playlist),
  }),
  followers: endpoint({
    method: "GET",
    path: "/v1/users/:id/followers",
    summary: "Підписники",
    tag: "users",
    auth: "optional",
    params: IdParam,
    query: PageQuery,
    response: page(UserCard),
  }),
  following: endpoint({
    method: "GET",
    path: "/v1/users/:id/following",
    summary: "Підписки",
    tag: "users",
    auth: "optional",
    params: IdParam,
    query: PageQuery,
    response: page(UserCard),
  }),
  follow: endpoint({
    method: "PUT",
    path: "/v1/users/:id/follow",
    summary: "Підписатися",
    tag: "users",
    auth: "user",
    params: IdParam,
  }),
  unfollow: endpoint({
    method: "DELETE",
    path: "/v1/users/:id/follow",
    summary: "Відписатися",
    tag: "users",
    auth: "user",
    params: IdParam,
  }),
  block: endpoint({
    method: "PUT",
    path: "/v1/users/:id/block",
    summary: "Заблокувати",
    tag: "users",
    auth: "user",
    params: IdParam,
  }),
  unblock: endpoint({
    method: "DELETE",
    path: "/v1/users/:id/block",
    summary: "Розблокувати",
    tag: "users",
    auth: "user",
    params: IdParam,
  }),
};

// ─── Спілкування ──────────────────────────────────────────────────────────

const conversations = {
  list: endpoint({
    method: "GET",
    path: "/v1/conversations",
    summary: "Розмови",
    tag: "messages",
    auth: "user",
    query: PageQuery.extend({ folder: z.enum(["inbox", "requests"]).default("inbox") }),
    response: page(Conversation),
  }),
  open: endpoint({
    method: "POST",
    path: "/v1/conversations",
    rateLimit: { max: 20, windowSeconds: 3600 },
    summary: "Відкрити розмову з людиною",
    tag: "messages",
    auth: "user",
    body: z.object({ userId: Id }),
    response: Conversation,
  }),
  get: endpoint({
    method: "GET",
    path: "/v1/conversations/:id",
    summary: "Розмова",
    tag: "messages",
    auth: "user",
    params: IdParam,
    response: Conversation,
  }),
  messages: endpoint({
    method: "GET",
    path: "/v1/conversations/:id/messages",
    summary: "Повідомлення (новіші спершу)",
    tag: "messages",
    auth: "user",
    params: IdParam,
    query: PageQuery,
    response: page(Message),
  }),
  send: endpoint({
    method: "POST",
    path: "/v1/conversations/:id/messages",
    rateLimit: { max: 40, windowSeconds: 60 },
    summary: "Надіслати повідомлення",
    tag: "messages",
    auth: "user",
    params: IdParam,
    body: SendMessageBody,
    response: Message,
    status: 201,
  }),
  read: endpoint({
    method: "POST",
    path: "/v1/conversations/:id/read",
    summary: "Позначити прочитаним",
    tag: "messages",
    auth: "user",
    params: IdParam,
  }),
  respond: endpoint({
    method: "POST",
    path: "/v1/conversations/:id/respond",
    summary: "Прийняти чи відхилити запит на листування",
    tag: "messages",
    auth: "user",
    params: IdParam,
    body: z.object({ accept: z.boolean() }),
  }),
  clear: endpoint({
    method: "POST",
    path: "/v1/conversations/:id/clear",
    summary: "Видалити історію в себе",
    tag: "messages",
    auth: "user",
    params: IdParam,
  }),
  deleteMessage: endpoint({
    method: "DELETE",
    path: "/v1/messages/:id",
    summary: "Видалити своє повідомлення",
    tag: "messages",
    auth: "user",
    params: IdParam,
  }),
};

const threads = {
  list: endpoint({
    method: "GET",
    path: "/v1/threads",
    summary: "Обговорення",
    tag: "community",
    auth: "optional",
    query: PageQuery,
    response: page(Thread),
  }),
  create: endpoint({
    method: "POST",
    path: "/v1/threads",
    rateLimit: { max: 10, windowSeconds: 3600 },
    summary: "Нова гілка",
    tag: "community",
    auth: "user",
    body: z.object({ title: z.string().trim().min(3).max(200), body: z.string().trim().min(1).max(10_000) }),
    response: Thread,
    status: 201,
  }),
  get: endpoint({
    method: "GET",
    path: "/v1/threads/:id",
    summary: "Гілка з дописами",
    tag: "community",
    auth: "optional",
    params: IdParam,
    response: ThreadDetail,
  }),
  reply: endpoint({
    method: "POST",
    path: "/v1/threads/:id/posts",
    rateLimit: { max: 20, windowSeconds: 60 },
    summary: "Відповісти в гілці",
    tag: "community",
    auth: "user",
    params: IdParam,
    body: z.object({ body: z.string().trim().min(1).max(10_000), replyToId: Id.optional() }),
    response: Post,
    status: 201,
  }),
  subscribe: endpoint({
    method: "PUT",
    path: "/v1/threads/:id/subscription",
    summary: "Стежити за гілкою",
    tag: "community",
    auth: "user",
    params: IdParam,
  }),
  unsubscribe: endpoint({
    method: "DELETE",
    path: "/v1/threads/:id/subscription",
    summary: "Не стежити за гілкою",
    tag: "community",
    auth: "user",
    params: IdParam,
  }),
  delete: endpoint({
    method: "DELETE",
    path: "/v1/threads/:id",
    summary: "Видалити гілку",
    tag: "community",
    auth: "user",
    params: IdParam,
  }),
  deletePost: endpoint({
    method: "DELETE",
    path: "/v1/posts/:id",
    summary: "Видалити допис",
    tag: "community",
    auth: "user",
    params: IdParam,
  }),
};

const notifications = {
  list: endpoint({
    method: "GET",
    path: "/v1/notifications",
    summary: "Сповіщення",
    tag: "notifications",
    auth: "user",
    query: PageQuery,
    response: page(Notification),
  }),
  markRead: endpoint({
    method: "POST",
    path: "/v1/notifications/read",
    summary: "Позначити прочитаними (усі, якщо ids не вказано)",
    tag: "notifications",
    auth: "user",
    body: z.object({ ids: z.array(z.number().int()).max(500).optional() }),
  }),
};

// ─── Файли, заявки, скарги ────────────────────────────────────────────────

const uploads = {
  create: endpoint({
    method: "POST",
    path: "/v1/uploads",
    rateLimit: { max: 60, windowSeconds: 3600 },
    summary: "Почати завантаження файлу",
    tag: "uploads",
    auth: "user",
    body: CreateUploadBody,
    response: UploadTicket,
    status: 201,
  }),
  complete: endpoint({
    method: "POST",
    path: "/v1/uploads/:id/complete",
    summary: "Файл завантажено — почати обробку",
    tag: "uploads",
    auth: "user",
    params: IdParam,
    response: UploadStatus,
  }),
  status: endpoint({
    method: "GET",
    path: "/v1/uploads/:id",
    summary: "Стан обробки файлу",
    tag: "uploads",
    auth: "user",
    params: IdParam,
    response: UploadStatus,
  }),
};

const submissions = {
  lookup: endpoint({
    method: "GET",
    path: "/v1/lookup/tracks",
    rateLimit: { max: 30, windowSeconds: 60 },
    summary: "Підказки для заявки: пісні з iTunes/Deezer і схожі пісні, що вже є в каталозі",
    tag: "submissions",
    auth: "user",
    query: z.object({ q: z.string().trim().min(2).max(200) }),
    response: z.object({ items: z.array(TrackLookupItem), existing: z.array(Track) }),
  }),
  create: endpoint({
    method: "POST",
    path: "/v1/submissions",
    summary: "Заявка: нова пісня або правка",
    tag: "submissions",
    auth: "user",
    body: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("catalog_track"), track: TrackDraft }),
      z.object({ kind: z.literal("community_track"), track: TrackDraft }),
      z.object({ kind: z.literal("correction"), correction: CorrectionDraft }),
    ]),
    response: Submission,
    status: 201,
  }),
  mine: endpoint({
    method: "GET",
    path: "/v1/me/submissions",
    summary: "Мої заявки",
    tag: "submissions",
    auth: "user",
    query: PageQuery,
    response: page(Submission),
  }),
  withdraw: endpoint({
    method: "DELETE",
    path: "/v1/submissions/:id",
    summary: "Відкликати заявку",
    tag: "submissions",
    auth: "user",
    params: IdParam,
  }),
};

const reports = {
  create: endpoint({
    method: "POST",
    path: "/v1/reports",
    rateLimit: { max: 20, windowSeconds: 3600 },
    summary: "Поскаржитися",
    tag: "safety",
    auth: "user",
    body: ReportDraft,
    response: Ok,
    status: 201,
  }),
  bug: endpoint({
    method: "POST",
    path: "/v1/bug-reports",
    rateLimit: { max: 5, windowSeconds: 3600 },
    summary: "Повідомити про помилку",
    tag: "safety",
    auth: "optional",
    body: BugReportDraft,
    response: Ok,
    status: 201,
  }),
};

// ─── Адміністрування ──────────────────────────────────────────────────────

const AdminTrackBody = TrackDraft.extend({ source: TrackSource.default("catalog") });

/** Рядок адмінського списку пісень: усі поля, які редагуються, і ознаки якості даних. */
export const AdminTrackRow = z.object({
  id: Id,
  title: z.string(),
  artists: z.array(z.string()),
  releaseTitle: z.string().nullable(),
  releaseDate: IsoDate.nullable(),
  coverUrl: z.string().nullable(),
  durationMs: z.number().int(),
  genres: z.array(z.string()),
  explicit: z.boolean(),
  isrc: z.string().nullable(),
  youtubeVideoId: z.string().nullable(),
  hasAudio: z.boolean(),
  hasLyrics: z.boolean(),
  status: z.enum(["draft", "processing", "published", "hidden", "removed"]),
  source: TrackSource,
  playCount: z.number().int(),
  updatedAt: IsoDateTime,
});
export type AdminTrackRow = z.infer<typeof AdminTrackRow>;
/** Результат звірки з офіційними платформами (tools/catalog-verify). */
export const CatalogCheck = z.object({
  status: z.string(),
  checkedAt: IsoDateTime,
  /** id на платформах: deezer, musicbrainz, itunes. */
  ids: z.record(z.string(), z.string()),
  applied: z.record(
    z.string(),
    z.object({ from: z.unknown(), to: z.unknown(), sources: z.array(z.string()) }),
  ),
  conflicts: z.record(z.string(), z.record(z.string(), z.unknown())),
  /** Хто з адмінів позначив пісню перевіреною вручну (статус resolved). */
  resolvedBy: z.string().nullable(),
});
export type CatalogCheck = z.infer<typeof CatalogCheck>;
export const AdminTrackDetail = AdminTrackRow.extend({
  lyrics: z.string().nullable(),
  lyricsSynced: z.string().nullable(),
  check: CatalogCheck.nullable(),
});
export type AdminTrackDetail = z.infer<typeof AdminTrackDetail>;
/** Чого бракує пісні — фільтр для доведення каталогу до ладу. */
export const AdminTrackMissing = z.enum(["video", "genres", "duration", "lyrics", "release", "date"]);

/** Запуск автоматичної синхронізації: що перевірено й що додано. */
export const ReleaseSyncRun = z
  .object({
    id: Id,
    trigger: z.string(),
    status: z.enum(["running", "done", "failed"]),
    stats: z
      .object({
        artistsChecked: z.number().int(),
        releasesImported: z.number().int(),
        tracksImported: z.number().int(),
        artistsCreated: z.number().int(),
        announcementsCreated: z.number().int(),
        announcementsReleased: z.number().int(),
        notificationsSent: z.number().int(),
        errors: z.number().int(),
      })
      .nullable(),
    items: z.array(
      z.object({
        kind: z.enum(["release", "announcement", "released"]),
        id: Id,
        title: z.string(),
        artist: z.string(),
        date: IsoDate.nullable(),
      }),
    ),
    error: z.string().nullable(),
    startedAt: IsoDateTime,
    finishedAt: IsoDateTime.nullable(),
  })
  .meta({ id: "ReleaseSyncRun" });
export type ReleaseSyncRun = z.infer<typeof ReleaseSyncRun>;

/** Стан наповнення каталогу до цілі (адмінка). */
export const CatalogGrowth = z
  .object({
    tracks: z.number().int(),
    target: z.number().int(),
    databaseMb: z.number(),
    queued: z.number().int(),
    added: z.object({ tracks: z.number().int(), releases: z.number().int(), artists: z.number().int() }),
    /** Чому спинилися: ціль досягнуто, мало місця в базі, черга порожня, працює інша синхронізація. */
    stopped: z.enum(["target", "storage", "empty", "busy"]).nullable(),
  })
  .meta({ id: "CatalogGrowth" });
export type CatalogGrowth = z.infer<typeof CatalogGrowth>;

const GrowthTarget = z.object({ target: z.coerce.number().int().min(1000).max(1_000_000).default(500_000) });

const admin = {
  growth: endpoint({
    method: "GET",
    path: "/v1/admin/catalog-growth",
    summary: "Скільки пісень у каталозі й скільки лишилося до цілі",
    tag: "admin",
    auth: "admin",
    query: GrowthTarget,
    response: CatalogGrowth,
  }),
  grow: endpoint({
    method: "POST",
    path: "/v1/admin/catalog-growth",
    summary: "Наповнювати каталог популярними альбомами (один запуск — до хвилини)",
    tag: "admin",
    auth: "admin",
    body: GrowthTarget.extend({
      /** Конкретні альбоми Deezer поза чергою (приклади жанрів для «Жанру на слух»). */
      albums: z.array(z.number().int().positive()).max(120).optional(),
      /** Треки Deezer з цих альбомів, які не брати (без вокалу). */
      skip: z.array(z.number().int().positive()).max(4000).optional(),
    }),
    response: CatalogGrowth,
  }),
  hideInstrumentals: endpoint({
    method: "POST",
    path: "/v1/admin/catalog-growth/instrumentals",
    summary: "Приховати пісні без вокалу (крім тих, що хтось уподобав чи додав до плейлиста)",
    tag: "admin",
    auth: "admin",
    body: z.object({
      ids: z.array(z.string().max(40)).max(2000),
      /** Остання частина: перерахувати жанри. */
      finish: z.boolean().default(false),
    }),
    response: z.object({ hidden: z.number().int() }),
  }),
  stats: endpoint({
    method: "GET",
    path: "/v1/admin/stats",
    summary: "Зведення",
    tag: "admin",
    auth: "moderator",
    response: z.object({
      users: z.number().int(),
      tracks: z.number().int(),
      communityTracks: z.number().int(),
      artists: z.number().int(),
      playsToday: z.number().int(),
      pendingSubmissions: z.number().int(),
      openReports: z.number().int(),
      openBugReports: z.number().int(),
    }),
  }),
  submissions: endpoint({
    method: "GET",
    path: "/v1/admin/submissions",
    summary: "Черга заявок",
    tag: "admin",
    auth: "moderator",
    query: PageQuery.extend({ status: SubmissionStatus.default("pending") }),
    response: page(Submission),
  }),
  review: endpoint({
    method: "POST",
    path: "/v1/admin/submissions/:id/review",
    summary: "Схвалити чи відхилити заявку",
    tag: "admin",
    auth: "moderator",
    params: IdParam,
    body: z.object({
      decision: z.enum(["approve", "reject"]),
      note: z.string().trim().max(2000).optional(),
      /** Адмін може виправити поля пісні перед схваленням. */
      track: TrackDraftPatch.optional(),
    }),
    response: Submission,
  }),
  reports: endpoint({
    method: "GET",
    path: "/v1/admin/reports",
    summary: "Скарги",
    tag: "admin",
    auth: "moderator",
    query: PageQuery.extend({ status: z.enum(["open", "actioned", "dismissed"]).default("open") }),
    response: page(Report),
  }),
  resolveReport: endpoint({
    method: "POST",
    path: "/v1/admin/reports/:id/resolve",
    summary: "Розглянути скаргу",
    tag: "admin",
    auth: "moderator",
    params: IdParam,
    body: z.object({
      action: z.enum(["dismiss", "remove_content", "ban_user"]),
      note: z.string().trim().max(2000).optional(),
    }),
    response: Report,
  }),
  bugReports: endpoint({
    method: "GET",
    path: "/v1/admin/bug-reports",
    summary: "Баг-репорти",
    tag: "admin",
    auth: "moderator",
    query: PageQuery.extend({ status: z.enum(["open", "resolved"]).default("open") }),
    response: page(BugReport),
  }),
  setBugReportStatus: endpoint({
    method: "PATCH",
    path: "/v1/admin/bug-reports/:id",
    summary: "Статус баг-репорту",
    tag: "admin",
    auth: "moderator",
    params: IdParam,
    body: z.object({ status: z.enum(["open", "resolved"]) }),
  }),
  tracks: endpoint({
    method: "GET",
    path: "/v1/admin/tracks",
    summary: "Пісні для редагування",
    tag: "admin",
    auth: "admin",
    query: PageQuery.extend({
      q: z.string().trim().max(200).optional(),
      status: z.enum(["all", "published", "hidden"]).default("all"),
      source: z.enum(["all", "catalog", "community"]).default("all"),
      missing: AdminTrackMissing.optional(),
      /** Стан звірки з платформами. */
      check: z.enum(["conflict", "unchecked", "unmatched", "resolved"]).optional(),
      sort: z.enum(["recent", "popular", "title"]).default("recent"),
    }),
    response: page(AdminTrackRow).extend({ total: z.number().int() }),
  }),
  track: endpoint({
    method: "GET",
    path: "/v1/admin/tracks/:id",
    summary: "Пісня з усіма полями для редагування",
    tag: "admin",
    auth: "admin",
    params: IdParam,
    response: AdminTrackDetail,
  }),
  createTrack: endpoint({
    method: "POST",
    path: "/v1/admin/tracks",
    summary: "Додати трек",
    tag: "admin",
    auth: "admin",
    body: AdminTrackBody,
    response: TrackDetail,
    status: 201,
  }),
  updateTrack: endpoint({
    method: "PATCH",
    path: "/v1/admin/tracks/:id",
    summary: "Змінити трек",
    tag: "admin",
    auth: "admin",
    params: IdParam,
    body: TrackDraftPatch.extend({
      source: TrackSource.optional(),
      status: z.enum(["published", "hidden"]).optional(),
      lyricsSynced: z.string().max(40_000).nullable().optional(),
    }),
    response: AdminTrackDetail,
  }),
  resolveTrackCheck: endpoint({
    method: "POST",
    path: "/v1/admin/tracks/:id/check",
    summary: "Позначити звірку перевіреною вручну (або повернути попередній стан)",
    tag: "admin",
    auth: "admin",
    params: IdParam,
    body: z.object({ resolved: z.boolean() }),
    response: AdminTrackDetail,
  }),
  deleteTrack: endpoint({
    method: "DELETE",
    path: "/v1/admin/tracks/:id",
    summary: "Видалити трек",
    tag: "admin",
    auth: "admin",
    params: IdParam,
  }),
  updateArtist: endpoint({
    method: "PATCH",
    path: "/v1/admin/artists/:id",
    summary: "Змінити виконавця",
    tag: "admin",
    auth: "admin",
    params: IdParam,
    body: z.object({
      name: z.string().trim().min(1).max(200).optional(),
      bio: z
        .object({ uk: z.string().max(10_000).optional(), en: z.string().max(10_000).optional() })
        .optional(),
      imageUploadId: Id.nullable().optional(),
      verified: z.boolean().optional(),
    }),
    response: Artist,
  }),
  users: endpoint({
    method: "GET",
    path: "/v1/admin/users",
    summary: "Користувачі",
    tag: "admin",
    auth: "admin",
    query: PageQuery.extend({ q: z.string().trim().max(100).optional() }),
    response: page(
      UserRef.extend({
        email: z.string(),
        role: Role,
        owner: z.boolean(),
        banned: z.boolean(),
        createdAt: IsoDateTime,
      }),
    ),
  }),
  setUser: endpoint({
    method: "PATCH",
    path: "/v1/admin/users/:id",
    summary: "Роль, блокування, преміум вручну",
    tag: "admin",
    auth: "admin",
    params: IdParam,
    body: z.object({
      role: Role.optional(),
      banned: z.boolean().optional(),
      banReason: z.string().max(500).optional(),
      /** Видати преміум на N днів вручну; 0 — зняти. */
      premiumDays: z.number().int().min(0).max(3660).optional(),
    }),
  }),
  audit: endpoint({
    method: "GET",
    path: "/v1/admin/audit",
    summary: "Журнал дій",
    tag: "admin",
    auth: "moderator",
    query: PageQuery,
    response: page(AuditEntry),
  }),
  releaseSync: endpoint({
    method: "POST",
    path: "/v1/admin/release-sync",
    summary: "Запустити синхронізацію нових релізів і анонсів зараз",
    tag: "admin",
    auth: "admin",
    response: z.object({ run: ReleaseSyncRun.nullable() }),
  }),
  concertSync: endpoint({
    method: "POST",
    path: "/v1/admin/concert-sync",
    summary: "Оновити концерти зараз",
    tag: "admin",
    auth: "admin",
    response: z.object({
      created: z.number().int(),
      updated: z.number().int(),
      removed: z.number().int(),
      pages: z.number().int(),
      lists: z.number().int(),
      notified: z.number().int(),
      errors: z.array(z.string()),
    }),
  }),
  releaseSyncRuns: endpoint({
    method: "GET",
    path: "/v1/admin/release-sync/runs",
    summary: "Журнал автоматичної синхронізації релізів",
    tag: "admin",
    auth: "moderator",
    response: z.object({ items: z.array(ReleaseSyncRun) }),
  }),
};

const SubscriptionInfo = z
  .object({
    active: z.boolean(),
    plan: z.string().nullable(),
    provider: z.string().nullable(),
    until: IsoDateTime.nullable(),
    cancelAtPeriodEnd: z.boolean(),
  })
  .meta({ id: "SubscriptionInfo" });

const premium = {
  plans: endpoint({
    method: "GET",
    path: "/v1/premium/plans",
    summary: "Тарифи преміуму",
    tag: "premium",
    auth: "public",
    response: z.object({
      paymentsEnabled: z.boolean(),
      /** Як оплачується: telegram — Telegram Stars у боті (currency XTR), stub — тестова оплата. */
      provider: z.enum(["stub", "telegram"]).nullable(),
      plans: z.array(
        z.object({
          id: z.string(),
          amount: z.number(),
          currency: z.string(),
          periodDays: z.number().int(),
          test: z.boolean(),
        }),
      ),
    }),
  }),
  subscription: endpoint({
    method: "GET",
    path: "/v1/me/subscription",
    summary: "Моя підписка",
    tag: "premium",
    auth: "user",
    response: SubscriptionInfo,
  }),
  checkout: endpoint({
    method: "POST",
    path: "/v1/premium/checkout",
    summary: "Оформити преміум: посилання на Telegram-бота (Stars) або тестова оплата без списання",
    tag: "premium",
    auth: "user",
    body: z.object({ planId: z.string().max(40) }),
    response: z.discriminatedUnion("type", [
      z.object({ type: z.literal("activated"), subscription: SubscriptionInfo }),
      z.object({ type: z.literal("redirect"), url: z.string() }),
    ]),
  }),
  cancel: endpoint({
    method: "POST",
    path: "/v1/premium/cancel",
    summary: "Не продовжувати після поточного періоду",
    tag: "premium",
    auth: "user",
    response: SubscriptionInfo,
  }),
  resume: endpoint({
    method: "POST",
    path: "/v1/premium/resume",
    summary: "Знову продовжувати підписку (після скасування, до кінця періоду)",
    tag: "premium",
    auth: "user",
    response: SubscriptionInfo,
  }),
};

const legacy = {
  resolve: endpoint({
    method: "GET",
    path: "/v1/legacy/:kind/:id",
    summary: "Новий id за числовим id з v1 (редиректи старих посилань)",
    tag: "legacy",
    auth: "public",
    params: z.object({
      kind: z.enum(["track", "artist", "release", "playlist", "user", "thread"]),
      id: z.coerce.number().int().positive(),
    }),
    response: z.object({ id: Id, slug: z.string().nullable() }),
    cacheSeconds: 86400,
  }),
};

// ─── Батл рояль ───────────────────────────────────────────────────────────

/** Скільки разів пісня ставала чемпіоном батл роялю: усього на N'Owl і в цього користувача. */
const BattleWinStats = z.object({
  trackId: Id,
  wins: z.number().int(),
  mine: z.number().int(),
});

/** Батл, який склав користувач: його може зіграти будь-хто. */
export const Battle = z
  .object({
    id: Id,
    title: z.string(),
    author: UserRef,
    trackCount: z.number().int(),
    /** Скільки разів зіграно до кінця. */
    playCount: z.number().int(),
    /** До 8 обкладинок учасників. */
    covers: z.array(z.string()),
    /** Хто виграє найчастіше (null — ще не грали). */
    leader: z.object({ id: Id, title: z.string(), artists: z.string() }).nullable(),
    createdAt: IsoDateTime,
  })
  .meta({ id: "Battle" });
export type Battle = z.infer<typeof Battle>;

export const BattleEntry = z
  .object({
    track: Track,
    /** Виграні турніри, виграні пари, зіграні пари. */
    titles: z.number().int(),
    won: z.number().int(),
    played: z.number().int(),
  })
  .meta({ id: "BattleEntry" });
export type BattleEntry = z.infer<typeof BattleEntry>;

/** Батл з усіма учасниками: спершу найсильніші за статистикою. */
export const BattleDetail = Battle.extend({ entries: z.array(BattleEntry) }).meta({ id: "BattleDetail" });
export type BattleDetail = z.infer<typeof BattleDetail>;

const battle = {
  list: endpoint({
    method: "GET",
    path: "/v1/battles",
    summary: "Батли користувачів",
    tag: "battle",
    auth: "optional",
    query: PageQuery.extend({
      sort: z.enum(["popular", "recent"]).default("popular"),
      /** Лише мої. */
      mine: z.enum(["true", "false"]).optional(),
    }),
    response: page(Battle),
  }),
  get: endpoint({
    method: "GET",
    path: "/v1/battles/:id",
    summary: "Батл: учасники й статистика",
    tag: "battle",
    auth: "public",
    params: IdParam,
    response: BattleDetail,
  }),
  create: endpoint({
    method: "POST",
    path: "/v1/battles",
    summary: "Створити батл із плейлиста або вибраних пісень",
    tag: "battle",
    auth: "user",
    body: z.object({
      title: z.string().trim().min(1).max(80),
      trackIds: z.array(Id).min(BATTLE_MIN).max(BATTLE_MAX),
    }),
    response: Battle,
    rateLimit: { max: 20, windowSeconds: 3600 },
  }),
  remove: endpoint({
    method: "DELETE",
    path: "/v1/battles/:id",
    summary: "Видалити свій батл (модератор — будь-який)",
    tag: "battle",
    auth: "user",
    params: IdParam,
  }),
  finish: endpoint({
    method: "POST",
    path: "/v1/battles/:id/runs",
    summary: "Зарахувати зіграний турнір у статистику батлу",
    tag: "battle",
    auth: "optional",
    params: IdParam,
    body: z.object({
      runKey: z.string().regex(/^[a-zA-Z0-9-]{8,64}$/),
      /** Порядок пісень на початку й вибір у кожній парі: 0 — перша, 1 — друга. */
      order: z.array(Id).min(BATTLE_MIN).max(BATTLE_MAX),
      choices: z
        .string()
        .regex(/^[01]+$/)
        .max(BATTLE_MAX),
    }),
    response: BattleDetail,
    rateLimit: { max: 40, windowSeconds: 3600 },
  }),
  recordWin: endpoint({
    method: "POST",
    path: "/v1/battle/wins",
    summary: "Зарахувати перемогу пісні в батлі",
    tag: "battle",
    auth: "user",
    body: z.object({
      trackId: Id,
      /** Ключ турніру (хеш порядку й виборів) — один запис на турнір. */
      battleKey: z
        .string()
        .trim()
        .regex(/^[a-z0-9-]{8,64}$/i),
      poolSize: z.number().int().min(4).max(1024),
      poolTitle: z.string().trim().max(200).optional(),
    }),
    response: BattleWinStats,
  }),
  wins: endpoint({
    method: "GET",
    path: "/v1/tracks/:id/battle-wins",
    summary: "Перемоги пісні в батлах",
    tag: "battle",
    auth: "optional",
    params: IdParam,
    response: BattleWinStats,
  }),
};

/** Уривок пісні для тесту «Жанр на слух»: коротке посилання живе кілька хвилин. */
export const Excerpt = z
  .object({
    /** id треку Deezer — так пісню названо в тесті. */
    id: z.number().int(),
    url: z.string(),
    coverUrl: z.string().nullable(),
    /** Та сама пісня в каталозі, якщо вона там є. */
    track: Track.nullable(),
  })
  .meta({ id: "Excerpt" });
export type Excerpt = z.infer<typeof Excerpt>;

const lab = {
  excerpts: endpoint({
    method: "GET",
    path: "/v1/lab/excerpts",
    summary: "Уривки пісень-прикладів жанрів (30 с, Deezer) і ці пісні в каталозі",
    tag: "discover",
    auth: "public",
    rateLimit: { max: 240, windowSeconds: 60 },
    query: z.object({
      ids: z
        .string()
        .regex(/^\d{1,12}(,\d{1,12}){0,11}$/)
        .transform((s) => [...new Set(s.split(",").map(Number))]),
    }),
    response: z.object({ items: z.array(Excerpt) }),
  }),
};

export const DailyPuzzle = z
  .object({
    /** Номер гри: перший день — 1. */
    number: z.number().int().positive(),
    /** Уривок без назви; посилання діє близько чверті години. */
    url: z.string(),
    /** Коли з'явиться наступна пісня. */
    nextAt: IsoDateTime,
  })
  .meta({ id: "DailyPuzzle" });
export type DailyPuzzle = z.infer<typeof DailyPuzzle>;

export const DailyAnswer = z
  .object({
    songId: z.number().int(),
    artist: z.string(),
    title: z.string(),
    coverUrl: z.string().nullable(),
    /** Та сама пісня в каталозі, якщо вона там є. */
    track: Track.nullable(),
  })
  .meta({ id: "DailyAnswer" });
export type DailyAnswer = z.infer<typeof DailyAnswer>;

const DailyParam = z.object({ number: z.coerce.number().int().min(1).max(100_000) });
/** all — спільна пісня дня, ua — українська. */
const DailyQuery = z.object({ mode: z.enum(["all", "ua"]).default("all") });
/** Випадковий ключ браузера: рахує людину один раз, навіть якщо вона грає без входу. */
const PlayerKey = z.string().regex(/^[\w-]{16,40}$/);

export const DailyStats = z
  .object({
    /** Скільки людей дограли цей день. */
    players: z.number().int(),
    /** Скільки вгадали з 1-ї, 2-ї … 6-ї спроби. */
    solved: z.array(z.number().int()).length(6),
  })
  .meta({ id: "DailyStats" });
export type DailyStats = z.infer<typeof DailyStats>;

export const DailyBoardRow = z
  .object({
    user: UserRef,
    points: z.number().int(),
    /** Сім днів тижня: з якої спроби вгадано, 0 — не вгадано, null — не грали. */
    days: z.array(z.number().int().nullable()).length(7),
  })
  .meta({ id: "DailyBoardRow" });
export type DailyBoardRow = z.infer<typeof DailyBoardRow>;

const daily = {
  today: endpoint({
    method: "GET",
    path: "/v1/daily",
    summary: "«Пісня дня»: сьогоднішній уривок",
    tag: "games",
    auth: "public",
    query: DailyQuery,
    response: DailyPuzzle,
  }),
  board: endpoint({
    method: "GET",
    path: "/v1/daily/board",
    summary: "Рейтинг тижня: я й ті, на кого я підписаний",
    tag: "games",
    auth: "user",
    query: DailyQuery,
    response: z.object({ items: z.array(DailyBoardRow) }),
  }),
  guess: endpoint({
    method: "POST",
    path: "/v1/daily/:number/guess",
    rateLimit: { max: 120, windowSeconds: 3600 },
    summary: "Перевірити відповідь",
    tag: "games",
    auth: "public",
    params: DailyParam,
    query: DailyQuery,
    body: z.object({ songId: z.number().int().positive() }),
    response: z.object({ correct: z.boolean(), sameArtist: z.boolean(), sameGenre: z.boolean() }),
  }),
  answer: endpoint({
    method: "GET",
    path: "/v1/daily/:number/answer",
    summary: "Що це була за пісня",
    tag: "games",
    auth: "public",
    params: DailyParam,
    query: DailyQuery,
    response: DailyAnswer,
  }),
  stats: endpoint({
    method: "GET",
    path: "/v1/daily/:number/stats",
    summary: "Скільки людей вгадали",
    tag: "games",
    auth: "public",
    params: DailyParam,
    query: DailyQuery,
    response: DailyStats,
  }),
  result: endpoint({
    method: "POST",
    path: "/v1/daily/:number/result",
    rateLimit: { max: 30, windowSeconds: 3600 },
    summary: "Записати завершену гру (сервер сам рахує, чи вгадано)",
    tag: "games",
    auth: "optional",
    params: DailyParam,
    query: DailyQuery,
    body: z.object({
      player: PlayerKey,
      /** id названих пісень за порядком; 0 — пропуск. */
      tries: z.array(z.number().int().min(0)).min(1).max(6),
    }),
    response: DailyStats,
  }),
};

export const GameClip = z
  .object({ id: z.number().int(), url: z.string(), coverUrl: z.string().nullable() })
  .meta({ id: "GameClip" });
export type GameClip = z.infer<typeof GameClip>;

export const WeeklyBattle = z
  .object({
    week: z.number().int().positive(),
    theme: z.string(),
    /** 0 — чвертьфінал, 1 — півфінал, 2 — фінал. */
    stage: z.number().int().min(0).max(2),
    stageEndsAt: IsoDateTime,
    songs: z.array(z.object({ id: z.number().int(), artist: z.string(), title: z.string() })).length(8),
    matches: z
      .array(
        z.object({
          /** Номери пісень у songs; null — ще невідомо, хто пройде. */
          a: z.number().int().nullable(),
          b: z.number().int().nullable(),
          votes: z.tuple([z.number().int(), z.number().int()]),
          winner: z.number().int().nullable(),
          /** Мій голос: 0 або 1. */
          mine: z.number().int().nullable(),
        }),
      )
      .length(7),
    previous: z
      .object({ theme: z.string(), songId: z.number().int(), artist: z.string(), title: z.string() })
      .nullable(),
  })
  .meta({ id: "WeeklyBattle" });
export type WeeklyBattle = z.infer<typeof WeeklyBattle>;

const games = {
  clips: endpoint({
    method: "GET",
    path: "/v1/games/clips",
    summary: "Уривки й обкладинки пісень із квізів (30 с, Deezer)",
    tag: "games",
    auth: "public",
    // Посилання живе чверть години, а кеш віддає застаріле ще 5 × 90 с.
    cacheSeconds: 90,
    query: z.object({
      ids: z
        .string()
        .regex(/^\d{1,12}(,\d{1,12}){0,11}$/)
        .transform((s) => [...new Set(s.split(",").map(Number))]),
    }),
    response: z.object({ items: z.array(GameClip) }),
  }),
  track: endpoint({
    method: "GET",
    path: "/v1/games/songs/:id",
    summary: "Ця пісня в каталозі",
    tag: "games",
    auth: "public",
    params: z.object({ id: z.coerce.number().int().positive() }),
    response: z.object({ track: Track.nullable() }),
  }),
  weekly: endpoint({
    method: "GET",
    path: "/v1/games/weekly",
    summary: "«Батл тижня»: сітка й голоси",
    tag: "games",
    auth: "optional",
    query: z.object({ voter: PlayerKey.optional() }),
    response: WeeklyBattle,
  }),
  vote: endpoint({
    method: "POST",
    path: "/v1/games/weekly/vote",
    rateLimit: { max: 60, windowSeconds: 3600 },
    summary: "Проголосувати в парі (голос можна змінити, доки етап триває)",
    tag: "games",
    auth: "optional",
    body: z.object({
      match: z.number().int().min(0).max(6),
      choice: z.number().int().min(0).max(1),
      voter: PlayerKey,
    }),
    response: WeeklyBattle,
  }),
};

export const ImportSong = z.object({
  artist: z.string().trim().max(300),
  title: z.string().trim().min(1).max(300),
});
export type ImportSong = z.infer<typeof ImportSong>;

const imports = {
  read: endpoint({
    method: "POST",
    path: "/v1/import/read",
    rateLimit: { max: 20, windowSeconds: 3600 },
    summary: "Прочитати плейлист YouTube, YouTube Music чи Deezer за посиланням",
    tag: "playlists",
    auth: "user",
    body: z.object({ url: z.string().trim().min(5).max(500) }),
    response: z.object({ title: z.string(), items: z.array(ImportSong) }),
  }),
  match: endpoint({
    method: "POST",
    path: "/v1/import/match",
    rateLimit: { max: 90, windowSeconds: 3600 },
    summary: "Знайти ці пісні в каталозі",
    tag: "playlists",
    auth: "user",
    body: z.object({ items: z.array(ImportSong).min(1).max(100) }),
    response: z.object({ items: z.array(Track.nullable()) }),
  }),
};

const push = {
  key: endpoint({
    method: "GET",
    path: "/v1/push/key",
    summary: "Відкритий ключ сервера для підписки браузера",
    tag: "notifications",
    auth: "public",
    response: z.object({ key: z.string() }),
  }),
  subscribe: endpoint({
    method: "PUT",
    path: "/v1/me/push",
    summary: "Надсилати сповіщення в цей браузер",
    tag: "notifications",
    auth: "user",
    body: z.object({
      endpoint: z.string().url().max(1000),
      p256dh: z.string().regex(/^[\w-]{80,100}={0,2}$/),
      auth: z.string().regex(/^[\w-]{16,40}={0,2}$/),
      zone: z.string().max(64),
    }),
  }),
  unsubscribe: endpoint({
    method: "POST",
    path: "/v1/me/push/off",
    summary: "Більше не надсилати сповіщення в цей браузер",
    tag: "notifications",
    auth: "user",
    body: z.object({ endpoint: z.string().max(1000) }),
  }),
};

export const endpoints = {
  me,
  tracks,
  artists,
  releases,
  announcements,
  concerts,
  genres,
  discover,
  library,
  playlists,
  ratings,
  users,
  conversations,
  threads,
  notifications,
  uploads,
  submissions,
  reports,
  admin,
  premium,
  legacy,
  battle,
  lab,
  daily,
  games,
  imports,
  push,
} as const;

export type Endpoints = typeof endpoints;
