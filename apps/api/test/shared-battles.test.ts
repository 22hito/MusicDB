import type { Battle, BattleDetail, Page } from "@musicdb/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, seedCatalog, type TestApp } from "./harness";

let t: TestApp;
let ids: string[];
let alice: { cookie: string; id: string };
let bob: { cookie: string; id: string };
let admin: { cookie: string; id: string };

beforeAll(async () => {
  t = await createTestApp();
  const s = await seedCatalog(t);
  ids = Object.values(s.tracks)
    .map((x) => x.id)
    .slice(0, 5);
  alice = await t.signUp("alice@test.dev", "Alice");
  bob = await t.signUp("bob@test.dev", "Bob");
  admin = await t.signUp("admin@test.dev", "Admin");
});
afterAll(() => t.close());

const create = (cookie: string | undefined, title: string, trackIds: string[]) =>
  t.request<Battle>("POST", "/v1/battles", { ...(cookie ? { cookie } : {}), body: { title, trackIds } });

describe("батли користувачів", () => {
  it("створити може лише той, хто увійшов, і щонайменше з чотирьох різних пісень", async () => {
    expect((await create(undefined, "Мій", ids)).status).toBe(401);
    expect((await create(alice.cookie, "Мало", ids.slice(0, 3))).status).toBe(422);
    const same = [ids[0]!, ids[0]!, ids[0]!, ids[1]!];
    expect((await create(alice.cookie, "Повтори", same)).status).toBe(400);
    const ok = await create(alice.cookie, "  Найкращі  ", [...ids, "nope_nope_nope00"]);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({
      title: "Найкращі",
      trackCount: 5,
      playCount: 0,
      leader: null,
      author: { name: "Alice" },
    });
  });

  it("грає будь-хто; статистика рахується раз на турнір і лише з чесних даних", async () => {
    const { body: battle } = await create(alice.cookie, "Статистика", ids);
    const order = ids.slice(0, 4);
    const run = (body: object, cookie?: string) =>
      t.request<BattleDetail>("POST", `/v1/battles/${battle.id}/runs`, {
        ...(cookie ? { cookie } : {}),
        body,
      });
    // 0 перемагає 1, 3 перемагає 2, у фіналі 0 перемагає 3.
    const first = await run({ runKey: "run-aaaa-1", order, choices: "010" });
    expect(first.status).toBe(200);
    expect(first.body.playCount).toBe(1);
    expect(first.body.leader?.id).toBe(order[0]);
    const entry = (d: BattleDetail, id: string) => d.entries.find((e) => e.track.id === id);
    expect(entry(first.body, order[0]!)).toMatchObject({ titles: 1, won: 2, played: 2 });
    expect(entry(first.body, order[3]!)).toMatchObject({ titles: 0, won: 1, played: 2 });
    expect(entry(first.body, order[1]!)).toMatchObject({ titles: 0, won: 0, played: 1 });
    expect(entry(first.body, ids[4]!)).toMatchObject({ played: 0 });

    expect((await run({ runKey: "run-aaaa-1", order, choices: "010" })).body.playCount).toBe(1);
    expect((await run({ runKey: "run-bbbb-2", order, choices: "111" }, bob.cookie)).body.playCount).toBe(2);

    const broken = [
      { runKey: "run-cccc-3", order, choices: "01" },
      { runKey: "run-cccc-3", order: [...order.slice(0, 3), order[0]], choices: "010" },
      { runKey: "run-cccc-3", order: ids, choices: "010" },
      { runKey: "run-cccc-3", order: [...order.slice(0, 3), "chuzha_pisnia_0"], choices: "010" },
    ];
    for (const body of broken) expect((await run(body)).status).toBe(400);
    const after = await t.request<BattleDetail>("GET", `/v1/battles/${battle.id}`);
    expect(after.body.playCount).toBe(2);

    // П'ять пісень: 0 обходить 1 у відборі, далі півфінал 0–2 і 3–4, фінал 0–4.
    const five = await run({ runKey: "run-dddd-4", order: ids, choices: "0010" });
    expect(five.body.playCount).toBe(3);
    expect(entry(five.body, ids[4]!)).toMatchObject({ titles: 0, won: 1, played: 2 });
  });

  it("список: спершу найпопулярніші; «мої»; видаляє автор або модерація", async () => {
    const list = await t.request<Page<Battle>>("GET", "/v1/battles");
    expect(list.body.items.map((b) => b.title)).toEqual(["Статистика", "Найкращі"]);
    const mine = await t.request<Page<Battle>>("GET", "/v1/battles?mine=true", { cookie: bob.cookie });
    expect(mine.body.items).toEqual([]);
    const [top, other] = list.body.items;
    expect((await t.request("DELETE", `/v1/battles/${top!.id}`, { cookie: bob.cookie })).status).toBe(403);
    expect(
      (await t.request("DELETE", `/v1/battles/${top!.id}`, { cookie: alice.cookie })).status,
    ).toBeLessThan(300);
    expect((await t.request("GET", `/v1/battles/${top!.id}`)).status).toBe(404);
    expect(
      (await t.request("DELETE", `/v1/battles/${other!.id}`, { cookie: admin.cookie })).status,
    ).toBeLessThan(300);
  });
});
