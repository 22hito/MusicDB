/** Зони сайту: меню, адреси й «жанр дня». */
import { readdirSync } from "node:fs";
import { dictionaries } from "@musicdb/i18n";
import { describe, expect, it } from "vitest";
import { allSubgenres } from "@/atlas/data";
import { dayIndex, genreOfDay } from "@/atlas/today";
import { zoneItems, type zoneNav } from "@/lib/nav";
import { ZONE_HOME, ZONES, zoneOf } from "@/lib/site-zones";

const t = ((key: string) => key) as Parameters<typeof zoneNav>[0];
const SHARED = ["/search"];

describe("зони", () => {
  it("кожен розділ меню лежить у своїй зоні, і світиться завжди рівно один", () => {
    for (const zone of ZONES) {
      const items = zoneItems(t, zone);
      expect(items[0]!.href).toBe(ZONE_HOME[zone]);
      for (const { href } of items) {
        if (!SHARED.includes(href)) expect(zoneOf(href), href).toBe(zone);
        expect(items.filter((x) => x.match(href)).map((x) => x.href)).toEqual([href]);
      }
    }
  });

  it("усі розділи меню мають сторінку", () => {
    const pages = new Set(readdirSync(new URL("../src/app/(shell)", import.meta.url)));
    for (const zone of ZONES)
      for (const { href } of zoneItems(t, zone))
        if (href !== "/") expect(pages.has(href.split("/")[1]!), href).toBe(true);
  });

  it("сторінки виконавця, пошуку й налаштувань — спільні", () => {
    for (const path of ["/artist/monatik", "/artists-of-the-year", "/search", "/settings", "/track/1"])
      expect(zoneOf(path), path).toBeNull();
    expect(zoneOf("/artists")).toBe("listen");
    expect(zoneOf("/quiz/song")).toBe("play");
  });

  it("назви зон є обома мовами", () => {
    for (const d of Object.values(dictionaries)) for (const zone of ZONES) expect(d.zones[zone]).toBeTruthy();
  });
});

describe("жанр дня", () => {
  const days = (n: number) =>
    Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 11, 29 + i)).toISOString().slice(0, 10));

  it("за коло випадає кожен піджанр рівно раз", () => {
    const n = allSubgenres.length;
    expect(new Set(days(n).map((d) => dayIndex(d, n))).size).toBe(n);
  });

  it("сусідні дні майже завжди з різних родин", () => {
    const list = days(allSubgenres.length + 1).map((d) => genreOfDay(d, "uk").family);
    expect(list.filter((f, i) => f === list[i - 1]).length).toBeLessThanOrEqual(1);
  });

  it("в англійській версії немає кирилиці", () => {
    for (const d of days(allSubgenres.length))
      expect(JSON.stringify(genreOfDay(d, "en"))).not.toMatch(/[А-Яа-яІіЇїЄєҐґ]/);
  });
});
