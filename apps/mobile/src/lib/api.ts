import { createClient } from "@musicdb/sdk";
import { sessionCookie } from "./auth";
import { API_URL } from "./config";
import { getLocale } from "./locale";

export const client = createClient({
  baseUrl: API_URL,
  headers: async () => {
    const cookie = await sessionCookie();
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return { "accept-language": getLocale(), "x-timezone": zone, ...(cookie ? { cookie } : {}) };
  },
});

export const api = client.api;
