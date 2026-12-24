import "server-only";
/**
 * Дані першого екрана — одразу в HTML. Інакше браузер спершу вантажить скрипти, потім питає API, і лише тоді
 * з'являється вміст (на телефоні це зайві півтори секунди, і сторінка стрибає).
 *
 * Лише для відповідей, однакових для всіх: їх раз на дві хвилини бере спільний кеш, тож сторінка не чекає базу.
 * Особисте для людини, що ввійшла, як і раніше, питає браузер. Під час переходів усередині сайту теж нічого
 * не готуємо: перехід має бути миттєвим, а скелет сторінка покаже сама.
 */
import { buildPath, buildQuery, type EndpointDef, type EndpointInput } from "@musicdb/contracts/client";
import { infiniteKey, queryKey } from "@musicdb/sdk";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { unstable_cache } from "next/cache";
import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { apiFetch, getLocale, getZone, hasSession } from "./server";

const FRESH_SECONDS = 120;
/** Довше сторінку не затримуємо: хай краще дані доповантажить браузер. */
const PATIENCE_MS = 700;

type Want = {
  endpoint: EndpointDef;
  input?: EndpointInput<EndpointDef>;
  /** Для списків, що гортаються (useInfiniteEndpoint). */
  infinite?: boolean;
  /** Відповідь для людини, що ввійшла, інша — готуємо лише гостям. */
  guestOnly?: boolean;
};

export const want = <E extends EndpointDef>(
  endpoint: E,
  input?: EndpointInput<E>,
  opts: { infinite?: boolean; guestOnly?: boolean } = {},
): Want => ({ endpoint, ...(input ? { input: input as EndpointInput<EndpointDef> } : {}), ...opts });

const publicJson = unstable_cache(
  async (path: string, locale: string, zone: string) => {
    const res = await apiFetch(path, {
      accept: "application/json",
      "accept-language": locale,
      "x-timezone": zone,
    });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return (await res.json()) as unknown;
  },
  ["first-screen"],
  { revalidate: FRESH_SECONDS },
);

export async function FirstScreen({ data, children }: { data: Want[]; children: ReactNode }) {
  // Перехід усередині сайту браузер позначає «empty», відкриття сторінки — «document»; у роботів позначки немає.
  if ((await headers()).get("sec-fetch-dest") === "empty") return children;
  const [locale, zone] = await Promise.all([getLocale(), getZone()]);
  const guest = !hasSession(await cookies());
  const client = new QueryClient();
  const load = Promise.all(
    data
      .filter((w) => guest || !w.guestOnly)
      .map(async ({ endpoint, input, infinite }) => {
        const path = `${buildPath(endpoint.path, input?.params)}${buildQuery(input?.query)}`;
        try {
          const json = await publicJson(path, locale, zone);
          if (infinite)
            client.setQueryData(infiniteKey(endpoint, input), { pages: [json], pageParams: [null] });
          else client.setQueryData(queryKey(endpoint, input), json);
        } catch {
          // Не вийшло — запитає браузер.
        }
      }),
  );
  await Promise.race([load, new Promise((done) => setTimeout(done, PATIENCE_MS))]);
  return <HydrationBoundary state={dehydrate(client)}>{children}</HydrationBoundary>;
}
