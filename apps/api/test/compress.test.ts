import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { createTestApp, type TestApp } from "./harness";

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

const get = (app: TestApp["app"]) =>
  app.request("/v1/openapi.json", { headers: { "accept-encoding": "gzip, br" } });

describe("стиснення відповідей", () => {
  it("окремий сервер стискає сам", async () => {
    expect((await get(t.app)).headers.get("content-encoding")).toBe("gzip");
  });

  it("на Vercel — звичайний JSON: стискає мережа платформи, інакше стиснення було б подвійним", async () => {
    const res = await get(createApp(t.deps, { compress: false }));
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(await res.json()).toHaveProperty("openapi");
  });
});
