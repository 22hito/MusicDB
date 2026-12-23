import { endpoints } from "@musicdb/contracts";
import { pushSubscriptions } from "@musicdb/db";
import { and, eq } from "drizzle-orm";
import { implement } from "../../http/endpoint";
import { badRequest } from "../../http/errors";
import { DEFAULT_ZONE, validZone } from "../../http/zone";
import { knownPushHost, vapidKeys } from "../../services/push";

export const pushRoutes = [
  implement(endpoints.push.key, async ({ deps }) => ({ key: vapidKeys(deps.env).publicKey })),

  implement(endpoints.push.subscribe, async ({ deps, user, body }) => {
    if (!knownPushHost(body.endpoint)) throw badRequest("bad_endpoint", "Невідомий сервер сповіщень");
    const values = {
      userId: user.id,
      p256dh: body.p256dh,
      auth: body.auth,
      zone: validZone(body.zone) ? body.zone : DEFAULT_ZONE,
    };
    // Один браузер — одна підписка: хто увійшов останнім, того й сповіщення.
    await deps.db
      .insert(pushSubscriptions)
      .values({ endpoint: body.endpoint, ...values })
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values });
  }),

  implement(endpoints.push.unsubscribe, async ({ deps, user, body }) => {
    await deps.db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.endpoint, body.endpoint), eq(pushSubscriptions.userId, user.id)));
  }),
];
