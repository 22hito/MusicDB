/** Текст family-list.generated.ts. Окремо від скрипта, щоб тест звіряв згенерований файл із атласом. */
import { families } from "./data";

export function familyListSource() {
  const rows = families.map((f) =>
    JSON.stringify({
      slug: f.slug,
      name: f.name,
      nameEn: f.nameEn,
      hue: f.hue,
      keywords: f.keywords,
      photos: f.photos,
      subs: f.subgenres.map((s) => s.slug),
    }),
  );
  return `// Згенеровано з data.ts (pnpm --filter @musicdb/web gen:families) — не редагувати.\nexport const FAMILY_ROWS = [\n${rows
    .map((r) => `  ${r},`)
    .join("\n")}\n] as const;\n`;
}
