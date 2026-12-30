/**
 * Готовий список світових концертів: повна копія подій MusicBrainz (CC0) → майбутні концерти, а Wikidata (CC0) додає
 * номери виконавців на Deezer і сторінки турів. Запускає .github/workflows/world-concerts.yml раз на день.
 *
 *   npx tsx apps/api/scripts/world-concerts.ts <тека з event.tar.xz і area.tar.xz> <назва копії> <куди записати>
 */
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import {
  type AreaNode,
  areaNode,
  collect,
  type DumpEvent,
  isAhead,
  type WorldFile,
} from "../src/modules/concerts/world-file";

const AGENT = "N-Owl/1.0 (https://nowl.pp.ua; nowl.support@gmail.com)";
const [dir, dump, out] = process.argv.slice(2);
if (!dir || !dump || !out) throw new Error("world-concerts <тека> <копія> <файл>");

/**
 * Рядки файла з архіву по одному: у пам'яті весь він не потрібен. Ділимо самі, бо readline вважає кінцем рядка ще й
 * U+2028, а він трапляється всередині описів.
 */
async function* lines(entity: string) {
  const tar = spawn("tar", ["-xJOf", `${dir}/${entity}.tar.xz`, `mbdump/${entity}`], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  const done = new Promise<number | null>((resolve) => tar.on("close", resolve));
  tar.stdout.setEncoding("utf8");
  let rest = "";
  for await (const chunk of tar.stdout) {
    const parts = (rest + chunk).split("\n");
    rest = parts.pop()!;
    for (const line of parts) if (line) yield line;
  }
  if (rest) yield rest;
  if ((await done) !== 0) throw new Error(`${entity}: архів не прочитано`);
}

type Known = { deezer: Set<string>; page: string | null };

/** Номери Deezer і сторінки з датами туру; Wikidata знає їх майже для всіх, у кого є концерти. */
async function wikidata(mbids: string[]): Promise<Map<string, Known>> {
  const known = new Map<string, Known>();
  for (let i = 0; i < mbids.length; i += 400) {
    const values = mbids.slice(i, i + 400).map((id) => `"${id}"`);
    const query = `SELECT ?m ?d ?b ?s WHERE { VALUES ?m { ${values.join(" ")} } ?a wdt:P434 ?m .
      OPTIONAL { ?a wdt:P2722 ?d } OPTIONAL { ?a wdt:P7195 ?b } OPTIONAL { ?a wdt:P3478 ?s } }`;
    for (let attempt = 1; ; attempt++) {
      const res = await fetch("https://query.wikidata.org/sparql", {
        method: "POST",
        headers: { accept: "application/sparql-results+json", "user-agent": AGENT },
        body: new URLSearchParams({ query }),
        signal: AbortSignal.timeout(70_000),
      }).catch(() => null);
      if (res?.ok) {
        type Cell = { value: string };
        const { results } = (await res.json()) as {
          results: { bindings: { m: Cell; d?: Cell; b?: Cell; s?: Cell }[] };
        };
        for (const { m, d, b, s } of results.bindings) {
          const row = known.get(m.value) ?? { deezer: new Set(), page: null };
          if (d && /^\d+$/.test(d.value)) row.deezer.add(d.value);
          if (b && /^\d+$/.test(b.value)) row.page = `https://www.bandsintown.com/a/${b.value}`;
          else if (s && /^\d+$/.test(s.value)) row.page ??= `https://www.songkick.com/artists/${s.value}`;
          known.set(m.value, row);
        }
        break;
      }
      if (attempt === 4) throw new Error(`Wikidata не відповідає: ${res?.status ?? "немає зв'язку"}`);
      await new Promise((done) => setTimeout(done, attempt * 15_000));
    }
    await new Promise((done) => setTimeout(done, 1000));
  }
  return known;
}

const today = new Date().toISOString().slice(0, 10);
const events: DumpEvent[] = [];
for await (const line of lines("event")) {
  const e = JSON.parse(line) as DumpEvent;
  if (isAhead(e, today)) events.push(e);
}
const areas = new Map<string, AreaNode>();
for await (const line of lines("area")) {
  const a = JSON.parse(line) as Parameters<typeof areaNode>[0];
  areas.set(a.id, areaNode(a));
}
const { concerts, people } = collect(events, areas, today);
// Майже порожній список — радше збій копії, ніж світ без концертів: старий файл кращий.
if (concerts.length < 300) throw new Error(`лише ${concerts.length} концертів`);

const known = await wikidata([...people.keys()]);
const file: WorldFile = {
  dump,
  concerts: concerts.map((c) => ({
    ...c,
    url:
      c.url ||
      (!c.festival && known.get(c.who[0]!)?.page) ||
      `https://musicbrainz.org/event/${c.id.split("|")[0]}`,
  })),
  artists: Object.fromEntries(
    [...people].map(([id, a]) => [id, { ...a, deezer: [...(known.get(id)?.deezer ?? [])] }]),
  ),
};
writeFileSync(out, JSON.stringify(file));
console.log(
  `${dump}: ${concerts.length} концертів, ${people.size} виконавців, на Deezer — ${[...known.values()].filter((k) => k.deezer.size).length}`,
);
