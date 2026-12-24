/** Атлас мовою сайту: спільна структура з data.ts і photos.ts, англійські слова — з data.en.ts. */
import type { Locale } from "@musicdb/i18n/core";
import {
  allSubgenres as allSubgenresUk,
  type Family,
  families as familiesUk,
  levelInfo as levelInfoUk,
} from "./data";
import { familiesEn, latinNames, levelInfoEn, photoAltEn } from "./data.en";
import { type LineageLink, lineage } from "./lineage";
import { type PhotoId, photos as photosUk } from "./photos";

type Photo = (typeof photosUk)[PhotoId];
/** Зв'язок мовою сайту. */
export type AtlasLink = Omit<LineageLink, "took" | "proof"> & { took: string; proof: string };
export type Atlas = {
  families: Family[];
  allSubgenres: typeof allSubgenresUk;
  relations: AtlasLink[];
  levelInfo: typeof levelInfoUk;
  photos: Record<PhotoId, Omit<Photo, "alt"> & { alt: string }>;
  familyBySlug: (slug: string) => Family | undefined;
};

function translate(f: Family): Family {
  const en = familiesEn[f.slug];
  if (!en) return { ...f, name: f.nameEn };
  const { subgenres, examples, ...text } = en;
  return {
    ...f,
    ...text,
    name: f.nameEn,
    subgenres: f.subgenres.map((s) => {
      const [name, era, origin, line] = subgenres[s.slug] ?? [s.name, s.era, s.origin, s.text];
      return { ...s, name, era, origin, text: line };
    }),
    examples: f.examples.map((e, i) => ({
      ...e,
      artist: latinNames[e.artist] ?? e.artist,
      title: latinNames[e.title] ?? e.title,
      why: examples[i] ?? e.why,
    })),
  };
}

const linksIn = (locale: Locale): AtlasLink[] =>
  lineage.map((l) => ({ ...l, took: l.took[locale], proof: l.proof[locale] }));

const bySlug = (families: Family[]) => {
  const map = new Map(families.map((f) => [f.slug, f]));
  return (slug: string) => map.get(slug);
};

const uk: Atlas = {
  families: familiesUk,
  allSubgenres: allSubgenresUk,
  relations: linksIn("uk"),
  levelInfo: levelInfoUk,
  photos: photosUk,
  familyBySlug: bySlug(familiesUk),
};

const en: Atlas = (() => {
  const families = familiesUk.map(translate);
  const familyBySlug = bySlug(families);
  return {
    families,
    familyBySlug,
    allSubgenres: allSubgenresUk.map((s) => {
      const family = familyBySlug(s.family.slug)!;
      return { ...s, ...family.subgenres.find((x) => x.slug === s.slug)!, family };
    }),
    relations: linksIn("en"),
    levelInfo: levelInfoEn,
    photos: Object.fromEntries(
      Object.entries(photosUk).map(([id, p]) => [id, { ...p, alt: photoAltEn[id as PhotoId] }]),
    ) as Atlas["photos"],
  };
})();

export const atlasFor = (locale: Locale): Atlas => (locale === "uk" ? uk : en);
