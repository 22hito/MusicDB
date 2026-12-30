/**
 * Світові концерти з відкритої бази MusicBrainz (CC0). Їхній сервер пошуку перевантажений і майже не відповідає, тому
 * раз на день GitHub Actions бере повну копію подій, лишає майбутні й кладе готовий файл поруч із кодом
 * (scripts/world-concerts.ts, .github/workflows/world-concerts.yml), а сайт читає вже його.
 *
 * Тут — формат файлу й розбір копії; без залежностей, бо скрипт запускається без встановлення проєкту.
 */

export type WorldArtist = {
  name: string;
  country: string | null;
  /** Номери його сторінок на Deezer (з Wikidata): за ними відрізняємо однойменних. */
  deezer: string[];
};
export type WorldConcert = {
  id: string;
  name: string;
  festival: boolean;
  day: string;
  time: string | null;
  venue: string | null;
  city: string;
  country: string | null;
  url: string;
  /** За адресою продають квитки саме на цю подію. */
  tickets: boolean;
  /** MBID виконавців, головні — першими. */
  who: string[];
};
export type WorldFile = { dump: string; concerts: WorldConcert[]; artists: Record<string, WorldArtist> };

type DumpArea = {
  id: string;
  name: string;
  type?: string | null;
  "iso-3166-1-codes"?: string[];
  "iso-3166-2-codes"?: string[];
};
type DumpRelation = {
  type: string;
  direction: string;
  ended?: boolean;
  artist?: { id: string; name: string; country?: string | null };
  place?: { id: string; name: string; area?: DumpArea | null };
  area?: DumpArea;
  event?: { id: string };
  url?: { resource: string };
};
export type DumpEvent = {
  id: string;
  name: string;
  type?: string | null;
  time?: string | null;
  cancelled?: boolean;
  "life-span"?: { begin?: string | null; end?: string | null };
  relations: DumpRelation[];
};

/** Де знайти місто й країну: область → її тип, код і та, частиною якої вона є. */
export type AreaNode = { name: string; type: string; code: string | null; parent: string | null };

const codeOf = (a: DumpArea) => a["iso-3166-1-codes"]?.[0] ?? a["iso-3166-2-codes"]?.[0]?.slice(0, 2) ?? null;

export const areaNode = (a: DumpArea & { relations: DumpRelation[] }): AreaNode => {
  const up = a.relations.filter((r) => r.type === "part of" && r.direction === "backward" && r.area);
  const parent = (up.find((r) => !r.ended) ?? up[0])?.area;
  return {
    name: a.name,
    type: a.type ?? "",
    code: codeOf(a) ?? (parent ? codeOf(parent) : null),
    parent: parent?.id ?? null,
  };
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PLAYS = ["main performer", "orchestra", "guest performer", "supporting DJ", "support act"];

/** Чи подія ще попереду (фестиваль, який триває, теж рахується — його дні окремо). */
export const isAhead = (e: DumpEvent, today: string) => {
  const span = e["life-span"];
  return (
    (e.type === "Concert" || e.type === "Festival") &&
    ((DAY.test(span?.begin ?? "") && span!.begin! >= today) ||
      (DAY.test(span?.end ?? "") && span!.end! >= today))
  );
};

const performers = (e: DumpEvent) =>
  e.relations
    .filter((r) => r.artist && PLAYS.includes(r.type))
    .sort((a, b) => PLAYS.indexOf(a.type) - PLAYS.indexOf(b.type))
    .map((r) => r.artist!);

/** «4–6.06», «30.06–3.07». */
const dates = (from: string, to: string) => {
  const [d1, m1] = [Number(from.slice(8)), from.slice(5, 7)];
  const [d2, m2] = [Number(to.slice(8)), to.slice(5, 7)];
  return m1 === m2 ? `${d1}–${d2}.${m2}` : `${d1}.${m1}–${d2}.${m2}`;
};

/** Перша адреса такого виду; незахищені й дивні адреси не беремо. */
const link = (e: DumpEvent, type: string) =>
  e.relations.find((r) => r.type === type && r.url?.resource.startsWith("https://"))?.url?.resource;

/**
 * Майбутні концерти. Великий фестиваль у MusicBrainz поділений на дні, а дні — на сцени: складаємо його назад так, щоб
 * на кожен день був один запис із тими, хто грає саме того дня. Кого ще не розписали по днях, — в окремому записі, де в
 * назві видно всі дні: «Rock am Ring 2027, 4–6.06».
 */
export function collect(events: DumpEvent[], areas: Map<string, AreaNode>, today: string) {
  const byId = new Map(events.map((e) => [e.id, e]));
  const parentOf = (e: DumpEvent) =>
    e.relations.flatMap((r) =>
      r.type === "parts" && r.direction === "backward" && r.event ? (byId.get(r.event.id) ?? []) : [],
    )[0];
  /** Від події до всього фестивалю; останній — він сам. */
  const chain = (e: DumpEvent) => {
    const out = [e];
    for (let up = parentOf(e); up && !out.includes(up) && up.type === "Festival"; up = parentOf(up))
      out.push(up);
    return out;
  };
  const spotOf = (list: DumpEvent[]) => {
    for (const e of list) {
      const place = e.relations.find((r) => r.place)?.place;
      const area = place?.area ?? e.relations.find((r) => r.area && r.type === "held in")?.area;
      if (!area) continue;
      let city: string | null = null;
      let country: string | null = codeOf(area);
      for (
        let at = areas.get(area.id), i = 0;
        at && i < 10;
        at = at.parent ? areas.get(at.parent) : undefined, i++
      ) {
        country ??= at.code;
        if (at.type === "City") city ??= at.name;
      }
      // «Десь у Німеччині» — ще не місце.
      if (!city && /^(?:Country|Subdivision)$/.test(area.type ?? "")) continue;
      return { city: city ?? area.name, country, venue: place?.name ?? null };
    }
    return null;
  };

  const concerts = new Map<string, WorldConcert>();
  const people = new Map<string, { name: string; country: string | null }>();
  // Хто вже розписаний по днях фестивалю.
  const placed = new Set<string>();
  // Спершу найглибші частини — сцени й дні, тоді фестивалі цілком.
  const queue = events
    .filter((e) => isAhead(e, today))
    .map((e) => ({ e, up: chain(e) }))
    .sort((a, b) => b.up.length - a.up.length);
  for (const { e, up } of queue) {
    const root = up.at(-1)!;
    const day = e["life-span"]?.begin ?? "";
    if (up.some((x) => x.cancelled) || !DAY.test(day) || day < today) continue;
    const who = performers(e).filter((a) => !placed.has(`${root.id}|${a.id}`));
    if (!who.length) continue;
    // Місце — всього фестивалю, а не окремої сцени.
    const spot = spotOf([...up].reverse());
    if (!spot) continue;
    for (const a of who) {
      placed.add(`${root.id}|${a.id}`);
      people.set(a.id, { name: a.name, country: a.country ?? null });
    }
    const festival = root.type === "Festival";
    const last = e["life-span"]?.end ?? "";
    const long = festival && e === root && DAY.test(last) && last > day;
    const id = festival && !long ? `${root.id}|${day}` : e.id;
    // Сцени одного дня — один запис.
    const same = concerts.get(id);
    if (same) {
      same.who = [...new Set([...same.who, ...who.map((a) => a.id)])];
      continue;
    }
    const shop = up.map((x) => link(x, "ticketing")).find(Boolean);
    const page = up
      .map((x) => link(x, "official homepage") ?? link(x, "bandsintown") ?? link(x, "songkick"))
      .find(Boolean);
    concerts.set(id, {
      id,
      name: root.name.slice(0, 180) + (long ? `, ${dates(day, last)}` : ""),
      festival,
      day,
      time: !festival && /^\d{2}:\d{2}/.test(e.time ?? "") ? e.time!.slice(0, 5) : null,
      venue: spot.venue?.slice(0, 160) ?? null,
      city: spot.city,
      country: spot.country,
      url: shop ?? page ?? "",
      tickets: !!shop,
      who: [...new Set(who.map((a) => a.id))],
    });
  }
  return {
    concerts: [...concerts.values()].sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id)),
    people,
  };
}
