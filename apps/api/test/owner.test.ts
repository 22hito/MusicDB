import { users } from "@musicdb/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ADMIN_EMAIL, createTestApp, type TestApp } from "./harness";

let t: TestApp;
let owner: { cookie: string; id: string };
let admin: { cookie: string; id: string };
let fan: { cookie: string; id: string };

const promote = (id: string, set: Partial<typeof users.$inferInsert>) =>
  t.db.update(users).set(set).where(eq(users.id, id));
const set = (who: { cookie: string }, id: string, body: object) =>
  t.request<{ code?: string }>("PATCH", `/v1/admin/users/${id}`, { cookie: who.cookie, body });

beforeAll(async () => {
  t = await createTestApp({ OWNER_EMAILS: "Boss@test.dev" });
  owner = await t.signUp("boss@test.dev");
  admin = await t.signUp(ADMIN_EMAIL);
  fan = await t.signUp("fan@test.dev");
  await promote(admin.id, { role: "admin" });
});
afterAll(() => t.close());

describe("власник сайту", () => {
  it("лише з підтвердженою поштою: реєстрація з паролем на чужу адресу нічого не дає", async () => {
    const me = () => t.request<{ owner: boolean; role: string }>("GET", "/v1/me", { cookie: owner.cookie });
    expect((await me()).body).toMatchObject({ owner: false, role: "user" });
    await promote(owner.id, { emailVerified: true });
    expect((await me()).body).toMatchObject({ owner: true, role: "admin" });
  });

  it("інший адмін не може змінити йому роль, заблокувати чи дізнатися пошту", async () => {
    for (const body of [{ role: "user" }, { banned: true }, { premiumDays: 0 }]) {
      const r = await set(admin, owner.id, body);
      expect(r.status).toBe(403);
      expect(r.body.code).toBe("owner_protected");
    }
    type Row = { id: string; email: string; owner: boolean };
    const list = await t.request<{ items: Row[] }>("GET", "/v1/admin/users", { cookie: admin.cookie });
    expect(list.body.items.find((u) => u.id === owner.id)).toMatchObject({ owner: true, email: "" });
  });

  it("скаргою його теж не заблокувати", async () => {
    await t.request("POST", "/v1/reports", {
      cookie: fan.cookie,
      body: { targetType: "user", targetId: owner.id, reason: "spam" },
    });
    const { body } = await t.request<{ items: { id: string }[] }>("GET", "/v1/admin/reports", {
      cookie: admin.cookie,
    });
    const r = await t.request<{ code: string }>("POST", `/v1/admin/reports/${body.items[0]!.id}/resolve`, {
      cookie: admin.cookie,
      body: { action: "ban_user" },
    });
    expect(r.status).toBe(403);
    expect(r.body.code).toBe("owner_protected");
  });

  it("адмінів призначає і знімає лише він", async () => {
    expect((await set(admin, fan.id, { role: "admin" })).status).toBe(403);
    expect((await set(admin, fan.id, { role: "moderator" })).status).toBeLessThan(300);
    expect((await set(owner, fan.id, { role: "admin" })).status).toBeLessThan(300);
    expect((await set(admin, fan.id, { banned: true })).body.code).toBe("owner_only");
    expect((await set(owner, fan.id, { role: "user" })).status).toBeLessThan(300);
  });

  it("обхідних адрес плагіна автентифікації немає", async () => {
    for (const path of ["impersonate-user", "set-role", "set-user-password", "ban-user"]) {
      const r = await t.app.request(`/v1/auth/admin/${path}`, {
        method: "POST",
        headers: {
          cookie: admin.cookie,
          origin: "http://localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({ userId: owner.id, role: "user", newPassword: "hacked-pass-1" }),
      });
      expect(r.status).toBe(404);
    }
  });

  it("приватний плейлист власника закритий і для адміна", async () => {
    const p = await t.request<{ id: string }>("POST", "/v1/playlists", {
      cookie: owner.cookie,
      body: { title: "Моє", visibility: "private", trackIds: [] },
    });
    expect((await t.request("GET", `/v1/playlists/${p.body.id}`, { cookie: admin.cookie })).status).toBe(404);
    expect((await t.request("DELETE", `/v1/playlists/${p.body.id}`, { cookie: admin.cookie })).status).toBe(
      403,
    );
  });
});
