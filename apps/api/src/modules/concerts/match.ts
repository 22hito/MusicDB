/**
 * Чий це концерт. В афіші пишуть «Kozak System. «При свічках»», «Концерт гурту Скрябін», «Тіна Кароль / Tina Karol» —
 * і поруч «Queen Tribute», «Sting при свічках», ««Queen». Kyiv Mozart Orchestra». Помилково приписати артистові чужий
 * концерт гірше, ніж пропустити справжній, тож сумнівне лишаємо без виконавця.
 */
import { normalizeName, slugify } from "@musicdb/db";

/** Грають чужі пісні: концерт точно не того, чиє ім'я в назві. */
const TRIBUTE =
  /триб.{0,2}ют|tribute|кавер|cover|пісні гурту|у виконанні|хіти у|хіти при|mozart orchestra|при свічках|candlelight|балет|ballet|дизель шоу|музика .+ при|в стилі|пам.яті|dance party|disco party/iu;
const LEAD =
  /^(?:(?:великий|сольний|святковий|новорічний|різдвяний|благодійний)\s+)?(?:концерт\s+)?(?:гурту?|співак|співачк[аи]|віа|дует|група)\s+/iu;
/** Слова, з яких складаються назви програм, а не імена. */
const GENERIC =
  /^(?:концерт\p{L}*|хор|різдв\p{L}*|новорічн\p{L}*|рок|джаз\p{L}*|музика|прем\p{P}?єра|пори|року|зим\p{L}*|christmas|new|year|party|show|шоу|gala|гала|grand|гранд|dance|disco|jazz|rock|orchestra|симфон\p{L}*|органн?\p{L}*|віа|та|і|й|з|в|у|при|свічках|вечір|казка|лускунчик|щедрик|коляд\p{L}*|фестиваль|festival|бал|маскарад|concert|night|love|кохання|любов|весна|весняний|мрія|весілля)$/iu;

const quoted = /^[«"“„]/u;

/** Початок назви до крапки, лапок, тире чи дужки: «ТІК. Найкраще» → «ТІК». «Hell:On» і «AC/DC» лишаються цілими. */
function head(title: string): string {
  return title
    .split(/\s*[«"“„([|]|[.:!]\s|\s[-–—]\s|\s(?:у супроводі|та оркестр|і оркестр|з оркестром)(?=\s|$)/iu)[0]!
    .trim();
}

const generic = (s: string) => s.split(/[\s,.]+/).every((w) => !w || GENERIC.test(w));
const usable = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "").length >= 2 && !generic(s);

/**
 * Імена, які можуть бути виконавцями концерту. Кожен елемент — варіанти написання одного імені; перший — назва цілком,
 * далі частини «A & B». Порожньо — ясно, що це програма, а не артист.
 */
export function billing(rawTitle: string): string[][] {
  const title = rawTitle.replace(/\s+/g, " ").trim();
  if (TRIBUTE.test(title) || quoted.test(title)) return [];
  const lead = head(title.replace(LEAD, ""));
  if (!usable(lead)) return [];
  const names: string[][] = [[lead]];
  // «KADNAY з великим концертом», «Наталія Могилевська у Feels Garden».
  const short = lead.split(/\s(?:у|в|на|з (?:великим|новим|сольним|концертом|програмою))\s/iu)[0]!.trim();
  if (short !== lead && usable(short)) names.push([short]);
  // «Тіна Кароль / Tina Karol» — одна людина двома написаннями.
  const spellings = lead.split(/\s+\/\s+/);
  if (spellings.length === 2 && /\p{Script=Cyrillic}/u.test(lead) && /\p{Script=Latin}/u.test(lead))
    names.push(spellings);
  else {
    const parts = lead.split(/\s+[&/+]\s+|,\s+|\s+(?:та|і|й|and|x)\s+/iu).filter(usable);
    if (parts.length > 1) for (const p of parts.slice(0, 6)) names.push([p]);
  }
  return names;
}

/** Ключ концерту без виконавця з каталогу: початок назви без «гурт», лапок і приміток. */
export const titleKey = (title: string) => slugify(head(title.replace(LEAD, "")) || title);

/** Під якими ключами шукати ім'я: як написано і як воно виглядало б в адресі («ТІК» → «tik»). */
export const nameKeys = (name: string) => ({ name: normalizeName(name), slug: slugify(name) });
