/** Збирає src/atlas/family-list.generated.ts із повного атласу: `pnpm --filter @musicdb/web gen:families`. */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { familyListSource } from "../src/atlas/family-list-source";

writeFileSync(resolve(import.meta.dirname, "../src/atlas/family-list.generated.ts"), familyListSource());
