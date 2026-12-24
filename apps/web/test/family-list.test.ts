import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { familyListSource } from "@/atlas/family-list-source";

const squash = (s: string) => s.replace(/[\s,"]+/g, "");

it("короткий перелік родин збігається з атласом (інакше — pnpm --filter @musicdb/web gen:families)", () => {
  const file = readFileSync(resolve(import.meta.dirname, "../src/atlas/family-list.generated.ts"), "utf8");
  expect(squash(file)).toBe(squash(familyListSource()));
});
