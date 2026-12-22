/** Регресійні тести на вразливості, знайдені аудитом: кожен відтворює сам напад. */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assets, catalogSyncRuns, rateLimits, reports, users } from "@musicdb/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runReleaseSync } from "../src/modules/releases-feed/sync";
import { MEDIA_INPUT, runFfmpeg } from "../src/services/audio";
import { runMaintenance } from "../src/services/maintenance";
import { S3Storage } from "../src/services/storage";
import { createTestApp, type TestApp } from "./harness";

let t: TestApp;
let alice: { cookie: string; id: string };
let bob: { cookie: string; id: string };

beforeAll(async () => {
  t = await createTestApp();
  alice = await t.signUp("alice@test.dev", "Alice");
  bob = await t.signUp("bob@test.dev", "Bob");
});
afterAll(() => t.close());

const roleOf = async (id: string) =>
  (await t.db.select({ role: users.role }).from(users).where(eq(users.id, id)))[0]!.role;

async function upload(cookie: string, purpose: string, fileName: string, mimeType: string, content: string) {
  const ticket = await t.request<{ uploadId: string; url: string }>("POST", "/v1/uploads", {
    cookie,
    body: { purpose, fileName, mimeType, sizeBytes: Buffer.byteLength(content) },
  });
  expect(ticket.status).toBeLessThan(300);
  const put = await t.app.request(new URL(ticket.body.url).pathname, { method: "PUT", body: content });
  expect(put.status).toBe(200);
  await t.request("POST", `/v1/uploads/${ticket.body.uploadId}/complete`, { cookie });
  return ticket.body.uploadId;
}

describe("ролі", () => {
  it("реєстрація з паролем на адресу адміна не робить адміном", async () => {
    const thief = await t.signUp("owner@test.dev", "Thief");
    expect(await roleOf(thief.id)).toBe("user");
    expect((await t.request("GET", "/v1/admin/users", { cookie: thief.cookie })).status).toBe(403);
  });

  it("підтверджена Google адреса адміна роль отримує", async () => {
    const ctx = await t.deps.auth.$context;
    await t.db.delete(users).where(eq(users.email, "owner@test.dev"));
    const u = await ctx.internalAdapter.createUser(
      {
        email: "owner@test.dev",
        name: "Owner",
        emailVerified: true,
      },
      undefined as never,
    );
    expect(await roleOf(u.id)).toBe("admin");
  });

  it("модератор не може заблокувати адміна через скаргу", async () => {
    const admin = await t.signUp("boss@test.dev", "Boss");
    const mod = await t.signUp("mod@test.dev", "Mod");
    await t.db.update(users).set({ role: "admin" }).where(eq(users.id, admin.id));
    await t.db.update(users).set({ role: "moderator" }).where(eq(users.id, mod.id));
    const [r] = await t.db
      .insert(reports)
      .values({ reporterId: bob.id, targetType: "user", targetId: admin.id, reason: "spam" })
      .returning();
    const res = await t.request("POST", `/v1/admin/reports/${r!.id}/resolve`, {
      cookie: mod.cookie,
      body: { action: "ban_user" },
    });
    expect(res.status).toBe(403);
    const [a] = await t.db.select({ banned: users.banned }).from(users).where(eq(users.id, admin.id));
    expect(a!.banned).toBeFalsy();
  });
});

describe("файли", () => {
  it("HTML і SVG у чаті лише завантажуються, картинка — показується", async () => {
    const conv = await t.request<{ id: string }>("POST", "/v1/conversations", {
      cookie: alice.cookie,
      body: { userId: bob.id },
    });
    const send = async (name: string, mime: string, body: string) => {
      const id = await upload(alice.cookie, "attachment", name, mime, body);
      const m = await t.request<{ attachment: { url: string } }>(
        "POST",
        `/v1/conversations/${conv.body.id}/messages`,
        { cookie: alice.cookie, body: { body: "", attachmentUploadId: id } },
      );
      expect(m.status).toBeLessThan(300);
      return t.app.request(new URL(m.body.attachment.url).pathname);
    };
    for (const [name, mime] of [
      ["x.html", "text/html"],
      ["x.svg", "image/svg+xml"],
    ] as const) {
      const got = await send(name, mime, "<script>alert(1)</script>");
      expect(got.headers.get("content-disposition")).toMatch(/^attachment/);
      expect(got.headers.get("content-type")).toBe("application/octet-stream");
      expect(got.headers.get("content-security-policy")).toContain("sandbox");
    }
    const png = await send("x.png", "image/png", "not really a png");
    expect(png.headers.get("content-type")).toBe("image/png");
    expect(png.headers.get("content-disposition")).toBeNull();
  });

  it("повідомлення з неіснуючою піснею — 404, а не помилка сервера", async () => {
    const conv = await t.request<{ id: string }>("POST", "/v1/conversations", {
      cookie: alice.cookie,
      body: { userId: bob.id },
    });
    const res = await t.request("POST", `/v1/conversations/${conv.body.id}/messages`, {
      cookie: alice.cookie,
      body: { body: "", trackId: "doesNotExist123" },
    });
    expect(res.status).toBe(404);
  });

  it("локальне сховище не приймає більше, ніж заявлено", async () => {
    const ticket = await t.request<{ url: string }>("POST", "/v1/uploads", {
      cookie: alice.cookie,
      body: { purpose: "avatar", fileName: "a.png", mimeType: "image/png", sizeBytes: 10 },
    });
    const put = await t.app.request(new URL(ticket.body.url).pathname, {
      method: "PUT",
      body: "x".repeat(5000),
    });
    expect(put.status).toBe(413);
  });

  it("підпис S3 охоплює тип і розмір файлу", async () => {
    const s3 = new S3Storage("bucket", {
      endpoint: "https://example.r2.cloudflarestorage.com",
      region: "auto",
      accessKeyId: "key",
      secretAccessKey: "secret",
    });
    const { url } = await s3.presignPut("k", { contentType: "image/png", expiresIn: 60, sizeBytes: 123 });
    expect(new URL(url).searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
  });

  it("ffmpeg не читає чужі файли через плейлист, а справжнє аудіо обробляє", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nowl-ff-"));
    const wav = join(dir, "real");
    await runFfmpeg(["-f", "lavfi", "-i", "sine=duration=0.3", "-f", "wav", wav]);
    await expect(runFfmpeg([...MEDIA_INPUT, "-i", wav, "-f", "null", "-"])).resolves.toBeTruthy();

    const evil = join(dir, "evil");
    writeFileSync(evil, "ffconcat version 1.0\nfile real\n");
    // Без захисту такий «файл» відкривається й читає сусідній — напад справжній.
    await expect(runFfmpeg(["-i", evil, "-f", "null", "-"])).resolves.toBeTruthy();
    await expect(runFfmpeg([...MEDIA_INPUT, "-i", evil, "-f", "null", "-"])).rejects.toThrow();
  });

  it("усі формати, які приймає сайт, проходять білий список", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nowl-fmt-"));
    const cases: [string, string[]][] = [
      ["mp3", ["-f", "lavfi", "-i", "sine=duration=0.3", "-c:a", "libmp3lame", "-f", "mp3"]],
      ["m4a", ["-f", "lavfi", "-i", "sine=duration=0.3", "-c:a", "aac", "-f", "mp4"]],
      ["aac", ["-f", "lavfi", "-i", "sine=duration=0.3", "-c:a", "aac", "-f", "adts"]],
      ["flac", ["-f", "lavfi", "-i", "sine=duration=0.3", "-f", "flac"]],
      ["ogg", ["-f", "lavfi", "-i", "sine=duration=0.3", "-c:a", "libopus", "-f", "ogg"]],
      ["webm", ["-f", "lavfi", "-i", "sine=duration=0.3", "-c:a", "libopus", "-f", "webm"]],
      ["aiff", ["-f", "lavfi", "-i", "sine=duration=0.3", "-f", "aiff"]],
      ["gif", ["-f", "lavfi", "-i", "testsrc=s=32x32:d=0.3", "-f", "gif"]],
      ["png", ["-f", "lavfi", "-i", "testsrc=s=32x32", "-frames:v", "1", "-c:v", "png", "-f", "image2pipe"]],
      [
        "jpg",
        ["-f", "lavfi", "-i", "testsrc=s=32x32", "-frames:v", "1", "-c:v", "mjpeg", "-f", "image2pipe"],
      ],
      ["webp", ["-f", "lavfi", "-i", "testsrc=s=32x32", "-frames:v", "1", "-c:v", "libwebp", "-f", "webp"]],
    ];
    for (const [name, args] of cases) {
      const file = join(dir, `input-${name}`);
      await runFfmpeg([...args, file]);
      await expect(runFfmpeg([...MEDIA_INPUT, "-i", file, "-f", "null", "-"]), name).resolves.toBeTruthy();
    }
  });

  it("видалення акаунта стирає файли, а покинуті завантаження прибирає обслуговування", async () => {
    const eve = await t.signUp("eve@test.dev", "Eve");
    const id = await upload(eve.cookie, "avatar", "a.png", "image/png", "picture");
    const [a] = await t.db.select().from(assets).where(eq(assets.id, id));
    expect(await t.storage.head(a!.storageKey)).not.toBeNull();
    const del = await t.request("DELETE", "/v1/me", { cookie: eve.cookie, body: { confirm: "DELETE" } });
    expect(del.status).toBe(204);
    expect(await t.storage.head(a!.storageKey)).toBeNull();
    expect(await t.db.select().from(assets).where(eq(assets.id, id))).toHaveLength(0);

    await t.request("POST", "/v1/uploads", {
      cookie: alice.cookie,
      body: { purpose: "avatar", fileName: "b.png", mimeType: "image/png", sizeBytes: 10 },
    });
    expect((await runMaintenance(t.deps)).files).toBe(0);
    await t.db
      .update(assets)
      .set({ createdAt: new Date(Date.now() - 3 * 86400_000) })
      .where(eq(assets.status, "pending"));
    expect((await runMaintenance(t.deps)).files).toBeGreaterThan(0);
    expect(await t.db.select().from(assets).where(eq(assets.status, "pending"))).toHaveLength(0);
  });
});

describe("приватний профіль", () => {
  it("схожість смаків видно лише друзям", async () => {
    await t.db.update(users).set({ isPrivate: true }).where(eq(users.id, bob.id));
    const res = await t.request<{ viewer: { tasteMatch: number | null } }>("GET", `/v1/users/${bob.id}`, {
      cookie: alice.cookie,
    });
    expect(res.body.viewer.tasteMatch).toBeNull();
    await t.db.update(users).set({ isPrivate: false }).where(eq(users.id, bob.id));
  });
});

describe("обмеження частоти", () => {
  let l: TestApp;
  beforeAll(async () => {
    l = await createTestApp({ RATE_LIMIT: "on" });
  });
  afterAll(() => l.close());

  it("скарги на помилки: шоста за годину з однієї адреси — 429, з іншої — проходить", async () => {
    const send = (ip: string) =>
      l.request("POST", "/v1/bug-reports", {
        headers: { "x-forwarded-for": ip },
        body: { description: "Щось зламалося на головній", screenshotUploadIds: [] },
      });
    for (let i = 0; i < 5; i++) expect((await send("1.1.1.1")).status).toBeLessThan(300);
    const blocked = await send("1.1.1.1");
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await send("2.2.2.2")).status).toBeLessThan(300);
  });

  it("перебір пароля одного акаунта з різних адрес зупиняється", async () => {
    await l.signUp("victim@test.dev");
    let last = 0;
    for (let i = 0; i < 31; i++) {
      const r = await l.request("POST", "/v1/auth/sign-in/email", {
        headers: { "x-forwarded-for": `10.0.0.${i}` },
        body: { email: "victim@test.dev", password: `wrong-${i}` },
      });
      last = r.status;
    }
    expect(last).toBe(429);
  });

  it("вікно минуло — лічильник починається спочатку; без таблиці сайт працює", async () => {
    await l.db.update(rateLimits).set({ resetAt: new Date(Date.now() - 1000) });
    const ok = await l.request("POST", "/v1/bug-reports", {
      headers: { "x-forwarded-for": "1.1.1.1" },
      body: { description: "Щось зламалося на головній", screenshotUploadIds: [] },
    });
    expect(ok.status).toBeLessThan(300);
    await l.db.execute(sql`drop table rate_limits`);
    const still = await l.request("POST", "/v1/bug-reports", {
      headers: { "x-forwarded-for": "1.1.1.1" },
      body: { description: "Щось зламалося на головній", screenshotUploadIds: [] },
    });
    expect(still.status).toBeLessThan(300);
  });
});

describe("журнал синхронізації", () => {
  it("обірваний запуск позначається невдалим", async () => {
    const [run] = await t.db
      .insert(catalogSyncRuns)
      .values({ trigger: "cron", startedAt: new Date(Date.now() - 3600_000) })
      .returning();
    await runReleaseSync(t.deps, { trigger: "test", budgetMs: 1, artistsOnly: true });
    const [after] = await t.db.select().from(catalogSyncRuns).where(eq(catalogSyncRuns.id, run!.id));
    expect(after!.status).toBe("failed");
  });
});
