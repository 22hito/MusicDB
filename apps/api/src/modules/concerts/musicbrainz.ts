/**
 * Світові тури з MusicBrainz (відкриті дані, CC0). Пошук віддає не більше 500 подій на запит, тож питаємо
 * невеликими відрізками часу.
 * Однойменних гуртів багато, тому виконавця впізнаємо за його сторінкою Deezer: MusicBrainz знає її адресу, а ми —
 * той самий номер.
 */
import { pace, wait } from "./pace";

const ROOT = "https://musicbrainz.org/ws/2";
const AGENT = "N-Owl/1.0 (https://nowl.pp.ua; nowl.support@gmail.com)";
/** Правило MusicBrainz: не частіше одного запиту на секунду. */
const PAUSE_MS = 1100;
const BUSY_MS = 2000;

/** Час запуску вийшов: решту дочитає наступний. */
export class OutOfTime extends Error {}

export type WorldEvent = {
  id: string;
  name: string;
  festival: boolean;
  cancelled: boolean;
  day: string;
  time: string | null;
  performers: { mbid: string; name: string }[];
  place: { id: string; name: string } | null;
  area: { id: string; name: string } | null;
};

type Relation = {
  type?: string;
  artist?: { id: string; name: string };
  place?: { id: string; name: string };
  area?: Area;
};
type Area = {
  id: string;
  name: string;
  type?: string;
  "iso-3166-1-codes"?: string[];
  "iso-3166-2-codes"?: string[];
  "relation-list"?: { relations: Relation[] }[];
};
type EventHit = {
  id: string;
  name: string;
  type?: string;
  time?: string;
  cancelled?: boolean;
  "life-span"?: { begin?: string };
  relations?: Relation[];
};

const PLAYS = /^(main performer|support act|guest performer|orchestra|supporting DJ)$/;

/** Клієнт на один запуск: тримає паузу й зупиняється, коли вийшов час. */
export function musicbrainz(deadline: number) {
  let next = 0;
  const get = async <T>(path: string): Promise<T> => {
    while (true) {
      const pauseLeft = pace.on ? Math.max(0, next - Date.now()) : 0;
      if (Date.now() + pauseLeft > deadline) throw new OutOfTime();
      await wait(pauseLeft);
      next = Date.now() + PAUSE_MS;
      const res = await fetch(`${ROOT}/${path}`, {
        headers: { "user-agent": AGENT, accept: "application/json" },
        signal: AbortSignal.timeout(8_000),
      }).catch(() => null);
      if (res?.ok) return (await res.json()) as T;
      // 503 — MusicBrainz зайнятий: ліміт спільний для всіх у світі, тож запит часто проходить з третього-п'ятого разу.
      if (res && res.status !== 503) throw new Error(`musicbrainz ${res.status}`);
      next = Date.now() + BUSY_MS;
    }
  };
  const search = <T>(entity: string, query: string, offset = 0) =>
    get<T>(`${entity}?query=${encodeURIComponent(query)}&fmt=json&limit=100&offset=${offset}`);
  const chunks = <T>(list: T[], size: number) =>
    Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

  return {
    async events(from: string, to: string): Promise<WorldEvent[]> {
      const out: WorldEvent[] = [];
      for (let offset = 0; offset < 500; offset += 100) {
        const page = await search<{ count: number; events: EventHit[] }>(
          "event",
          `(type:concert OR type:festival) AND begin:[${from} TO ${to}]`,
          offset,
        );
        for (const e of page.events) {
          const day = e["life-span"]?.begin;
          if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
          const rel = e.relations ?? [];
          const seen = new Set<string>();
          out.push({
            id: e.id,
            name: e.name,
            festival: e.type === "Festival",
            cancelled: !!e.cancelled,
            day,
            time: e.time?.slice(0, 5) ?? null,
            // Хто грає головним — першим.
            performers: [...rel]
              .sort((a, b) => Number(b.type === "main performer") - Number(a.type === "main performer"))
              .flatMap((r) => {
                if (!r.artist || !PLAYS.test(r.type ?? "") || seen.has(r.artist.id)) return [];
                seen.add(r.artist.id);
                return [{ mbid: r.artist.id, name: r.artist.name }];
              }),
            place: rel.find((r) => r.place)?.place ?? null,
            area: rel.find((r) => r.area)?.area ?? null,
          });
        }
        if (offset + 100 >= page.count) break;
      }
      return out;
    },

    /** MBID виконавця → номери його сторінок на Deezer. */
    async deezerIds(mbids: string[]): Promise<Map<string, string[]>> {
      const out = new Map<string, string[]>();
      for (const part of chunks(mbids, 45)) {
        const page = await search<{
          urls: { resource: string; "relation-list"?: { relations: Relation[] }[] }[];
        }>("url", `targetid:(${part.join(" OR ")}) AND url:*deezer.com*`);
        for (const u of page.urls) {
          const deezer = u.resource.match(/deezer\.com\/(?:[a-z]{2}\/)?artist\/(\d+)/)?.[1];
          if (!deezer) continue;
          for (const r of u["relation-list"]?.flatMap((l) => l.relations) ?? [])
            if (r.artist) out.set(r.artist.id, [...(out.get(r.artist.id) ?? []), deezer]);
        }
      }
      return out;
    },

    /** Виконавець → його сторінка з датами туру й квитками (Bandsintown, інакше Songkick). */
    async artistPages(mbids: string[]): Promise<Map<string, string>> {
      const out = new Map<string, string>();
      for (const part of chunks(mbids, 45)) {
        const page = await search<{
          urls: { resource: string; "relation-list"?: { relations: Relation[] }[] }[];
        }>("url", `targetid:(${part.join(" OR ")}) AND (url:*bandsintown.com* OR url:*songkick.com*)`);
        for (const u of page.urls) {
          if (!/^https:\/\/www\.(bandsintown\.com\/a|songkick\.com\/artists)\//.test(u.resource)) continue;
          for (const r of u["relation-list"]?.flatMap((l) => l.relations) ?? [])
            if (r.artist && (!out.has(r.artist.id) || u.resource.includes("bandsintown")))
              out.set(r.artist.id, u.resource);
        }
      }
      return out;
    },

    /** Місце → місто, у якому воно стоїть. */
    async placeAreas(ids: string[]): Promise<Map<string, { id: string; name: string }>> {
      const out = new Map<string, { id: string; name: string }>();
      for (const part of chunks(ids, 60)) {
        const page = await search<{ places: { id: string; area?: Area }[] }>(
          "place",
          `pid:(${part.join(" OR ")})`,
        );
        for (const p of page.places) if (p.area) out.set(p.id, { id: p.area.id, name: p.area.name });
      }
      return out;
    },

    /** Місто → країна: піднімаємось «частина чого» — район, область, країна. Дорогою замінюємо район на місто. */
    async countries(ids: string[]): Promise<Map<string, { country: string | null; city: string | null }>> {
      const known = new Map<
        string,
        { code: string | null; parent: string | null; name: string; type: string }
      >();
      let level = [...new Set(ids)];
      for (let hop = 0; hop < 6 && level.length; hop++) {
        const up = new Set<string>();
        for (const part of chunks(level, 60)) {
          const page = await search<{ areas: Area[] }>("area", `aid:(${part.join(" OR ")})`);
          for (const a of page.areas) {
            const code = a["iso-3166-1-codes"]?.[0] ?? a["iso-3166-2-codes"]?.[0]?.slice(0, 2) ?? null;
            const parent =
              a["relation-list"]?.flatMap((l) => l.relations).find((r) => r.type === "part of" && r.area)
                ?.area?.id ?? null;
            known.set(a.id, { code, parent, name: a.name, type: a.type ?? "" });
            if (parent && !known.has(parent) && (!code || /District|Municipality/.test(a.type ?? "")))
              up.add(parent);
          }
        }
        level = [...up];
      }
      const out = new Map<string, { country: string | null; city: string | null }>();
      for (const id of ids) {
        let country: string | null = null;
        let city: string | null = null;
        for (
          let at = known.get(id), i = 0;
          at && i < 8;
          at = at.parent ? known.get(at.parent) : undefined, i++
        ) {
          country ??= at.code;
          if (at.type === "City") city ??= at.name;
        }
        out.set(id, { country, city });
      }
      return out;
    },
  };
}
