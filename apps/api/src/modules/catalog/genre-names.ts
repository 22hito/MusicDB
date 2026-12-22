/**
 * Єдині назви жанрів. Deezer називає жанр мовою країни сервера (з Франкфурта — німецькою: «Klassik»,
 * «Filmmusik»), а різні джерела пишуть одне й те саме по-різному («rnb», «contemporary r&b»). Тут усе
 * зводиться до однієї англійської назви; українську показує сам сайт (packages/i18n, genreName).
 */

/** Назва з джерела (малими літерами, без діакритики) → назва в каталозі. */
export const GENRE_ALIASES: Record<string, string> = {
  klassik: "classical",
  barock: "baroque",
  oper: "opera",
  "latin musik": "latin",
  "latin music": "latin",
  "filme/videospiele": "soundtracks",
  "films/games": "soundtracks",
  filmmusik: "soundtracks",
  "tv soundtracks": "soundtracks",
  "asiatische musik": "asian music",
  "brasilianische musik": "brazilian music",
  "afrikanische musik": "african music",
  "indische musik": "indian music",
  "deutsche musik": "german music",
  "deutsch-rap": "german hip-hop",
  "christliche musik": "christian",
  "traditionell mexikanische musik": "traditional mexicano",
  "schlager & volksmusik": "schlager",
  "akustik-blues": "acoustic blues",
  horbucher: "audiobooks",
  "horbucher auf deutsch": "audiobooks",
  "rap/hip hop": "hip-hop",
  "hip hop": "hip-hop",
  rap: "hip-hop",
  electro: "electronic",
  electronica: "electronic",
  "heavy metal": "metal",
  "dancehall/ragga": "dancehall",
  "dance music": "dance",
  "indie rock/rock pop": "indie rock",
  "indie pop/folk": "indie pop",
  "rock & roll/rockabilly": "rock and roll",
  "electro pop/electro rock": "electropop",
  "chill out/trip-hop/lounge": "chill out",
  "singer & songwriter": "singer-songwriter",
  "contemporary r&b": "r&b",
  rnb: "r&b",
  "pop-rap": "pop rap",
  "children's music": "kids",
  "show tune": "musicals",
  "drum & bass": "drum and bass",
  "trip-hop": "trip hop",
};

/** Аудіокниги, імпортовані раніше, лишаються в каталозі, але не серед нових релізів. */
export const AUDIOBOOKS = "audiobooks";

export const canonicalGenre = (name: string) => GENRE_ALIASES[name] ?? name;

/** Аудіокниги й радіовистави — не пісні: такі альбоми імпорт пропускає. */
export const isAudiobook = (names: string[]) =>
  names.length > 0 &&
  names.every((n) => /^(h[oö]rb[uü]cher|audiobooks?|hörspiele?|comedy\/hörspiel)/i.test(n));
