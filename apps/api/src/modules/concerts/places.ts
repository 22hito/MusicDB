/** Міста й країни концертів: одна назва для українських афіш і MusicBrainz. */

/** Українська назва → латиниця за правилами 2010 року: «Кам'янець-Подільський» → «Kamianets-Podilskyi». */
const LETTERS: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "h",
  ґ: "g",
  д: "d",
  е: "e",
  є: "ie",
  ж: "zh",
  з: "z",
  и: "y",
  і: "i",
  ї: "i",
  й: "i",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ь: "",
  ю: "iu",
  я: "ia",
};
const FIRST: Record<string, string> = { є: "ye", ї: "yi", й: "y", ю: "yu", я: "ya" };

export function romanize(name: string): string {
  return name
    .replace(/['’ʼ`]/g, "")
    .replace(/зг/g, "zgh")
    .replace(/Зг/g, "Zgh")
    .replace(/[а-яіїєґ]/giu, (ch, at: number, all: string) => {
      const low = ch.toLowerCase();
      const start = at === 0 || /[\s-]/.test(all[at - 1]!);
      const out = (start ? FIRST[low] : undefined) ?? LETTERS[low] ?? ch;
      return ch === low ? out : out.charAt(0).toUpperCase() + out.slice(1);
    });
}

/** Міста, назви яких не вивести транслітерацією. Ключ — як у MusicBrainz. */
const CITIES: Record<string, string> = {
  Amsterdam: "Амстердам",
  Antwerp: "Антверпен",
  Athens: "Афіни",
  Barcelona: "Барселона",
  Basel: "Базель",
  Belgrade: "Белград",
  Berlin: "Берлін",
  Bern: "Берн",
  Birmingham: "Бірмінгем",
  Bologna: "Болонья",
  Bratislava: "Братислава",
  Bremen: "Бремен",
  Brno: "Брно",
  Brussels: "Брюссель",
  Bucharest: "Бухарест",
  Budapest: "Будапешт",
  Chișinău: "Кишинів",
  Cologne: "Кельн",
  Copenhagen: "Копенгаген",
  Dortmund: "Дортмунд",
  Dresden: "Дрезден",
  Dublin: "Дублін",
  Düsseldorf: "Дюссельдорф",
  Edinburgh: "Единбург",
  Florence: "Флоренція",
  "Frankfurt am Main": "Франкфурт",
  Gdańsk: "Гданськ",
  Gdynia: "Гдиня",
  Geneva: "Женева",
  Glasgow: "Глазго",
  Hamburg: "Гамбург",
  Hannover: "Ганновер",
  Helsinki: "Гельсінкі",
  Istanbul: "Стамбул",
  Katowice: "Катовиці",
  Kraków: "Краків",
  Leipzig: "Лейпциг",
  Limassol: "Лімасол",
  Larnaca: "Ларнака",
  Nicosia: "Нікосія",
  Paphos: "Пафос",
  Münster: "Мюнстер",
  Essen: "Ессен",
  Bochum: "Бохум",
  Osaka: "Осака",
  Boston: "Бостон",
  Chicago: "Чикаго",
  Vancouver: "Ванкувер",
  Leeds: "Лідс",
  Bristol: "Бристоль",
  Marseille: "Марсель",
  Toulouse: "Тулуза",
  Lille: "Лілль",
  Gothenburg: "Гетеборг",
  Malmö: "Мальме",
  Linz: "Лінц",
  Graz: "Грац",
  Salzburg: "Зальцбург",
  Košice: "Кошиці",
  Bydgoszcz: "Бидгощ",
  Szczecin: "Щецин",
  Tampere: "Тампере",
  Turku: "Турку",
  Lisbon: "Лісабон",
  Ljubljana: "Любляна",
  London: "Лондон",
  "Los Angeles": "Лос-Анджелес",
  Lublin: "Люблін",
  Lyon: "Ліон",
  Łódź: "Лодзь",
  Madrid: "Мадрид",
  Manchester: "Манчестер",
  Milan: "Мілан",
  Montreal: "Монреаль",
  Munich: "Мюнхен",
  "New York": "Нью-Йорк",
  Nuremberg: "Нюрнберг",
  Oslo: "Осло",
  Ostrava: "Острава",
  Paris: "Париж",
  Porto: "Порту",
  Poznań: "Познань",
  Prague: "Прага",
  Riga: "Рига",
  Rome: "Рим",
  Rotterdam: "Роттердам",
  Rzeszów: "Жешув",
  Sofia: "Софія",
  Stockholm: "Стокгольм",
  Stuttgart: "Штутгарт",
  Sydney: "Сідней",
  Tallinn: "Таллінн",
  Tokyo: "Токіо",
  Toronto: "Торонто",
  Turin: "Турин",
  Valencia: "Валенсія",
  Vienna: "Відень",
  Vilnius: "Вільнюс",
  Warsaw: "Варшава",
  Wrocław: "Вроцлав",
  Zagreb: "Загреб",
  Zurich: "Цюрих",
};
const BY_UK = new Map(Object.entries(CITIES).map(([en, uk]) => [uk, en]));

/** Місто з української афіші. */
export const ukrainianCity = (name: string) => {
  // «Козятин, Вінницька обл.» — область зайва.
  const city = name
    .replace(/^(?:м\.|місто|смт\.?|с\.)\s*/iu, "")
    .replace(/,.*$/, "")
    .trim();
  return { city, cityEn: BY_UK.get(city) ?? romanize(city) };
};
/** MusicBrainz часом називає місто місцевою мовою, часом англійською. */
const LOCAL: Record<string, string> = {
  Köln: "Cologne",
  München: "Munich",
  Nürnberg: "Nuremberg",
  Frankfurt: "Frankfurt am Main",
  Wien: "Vienna",
  Praha: "Prague",
  Warszawa: "Warsaw",
  Milano: "Milan",
  Roma: "Rome",
  Torino: "Turin",
  Firenze: "Florence",
  København: "Copenhagen",
  Göteborg: "Gothenburg",
  Genève: "Geneva",
  Zürich: "Zurich",
  Lisboa: "Lisbon",
  Bruxelles: "Brussels",
  Antwerpen: "Antwerp",
  "New York City": "New York",
  Duesseldorf: "Düsseldorf",
  Kishinev: "Chișinău",
  Chisinau: "Chișinău",
};
/** «krakow», «Lodz» → «Kraków», «Łódź»: частина афіш пише без діакритики. */
const plain = (name: string) =>
  name.normalize("NFKD").replace(/\p{M}/gu, "").replace(/ł/gi, "l").toLowerCase();
const BY_PLAIN = new Map(Object.keys(CITIES).map((en) => [plain(en), en]));

/** Місто за кордоном: одна латинська назва й українська, якщо знаємо. */
export function worldCity(name: string) {
  const cityEn = LOCAL[name] ?? BY_PLAIN.get(plain(name)) ?? name;
  return { city: CITIES[cityEn] ?? cityEn, cityEn };
}

const CODES =
  "AE AM AT AU AZ BE BG CA CH CY CZ DE DK EE ES FI FR GB GE GR HR HU IE IL IT JP KZ LI LT LU LV MD MC ME MK MT NL NO PL PT RO RS SE SI SK TH TR UA US".split(
    " ",
  );
const names = new Map(
  ["uk", "en", "ru"].flatMap((locale) => {
    const dn = new Intl.DisplayNames([locale], { type: "region" });
    return CODES.map((code) => [dn.of(code)?.toLowerCase() ?? code, code] as const);
  }),
);
/** «UA», «Україна», «Ukraine» → «UA». */
export function countryCode(value: string | null | undefined): string | null {
  const v = value?.trim();
  if (!v) return null;
  return /^[A-Z]{2}$/.test(v) ? v : (names.get(v.toLowerCase()) ?? null);
}

/** Країна за часовим поясом — для афіш, які називають лише місто. */
export const ZONE_COUNTRY: Record<string, string> = Object.fromEntries(
  (
    "Kyiv UA|Kiev UA|Warsaw PL|Berlin DE|Prague CZ|Bratislava SK|Vienna AT|Budapest HU|Bucharest RO|Chisinau MD|" +
    "Vilnius LT|Riga LV|Tallinn EE|Helsinki FI|Stockholm SE|Oslo NO|Copenhagen DK|Amsterdam NL|Brussels BE|" +
    "Luxembourg LU|Paris FR|London GB|Dublin IE|Madrid ES|Lisbon PT|Rome IT|Zurich CH|Vaduz LI|Ljubljana SI|" +
    "Zagreb HR|Belgrade RS|Sofia BG|Athens GR|Istanbul TR|Monaco MC|Malta MT"
  )
    .split("|")
    .map((x) => x.split(" "))
    .map(([city, code]) => [`Europe/${city}`, code!]),
);
