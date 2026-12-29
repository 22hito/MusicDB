"use client";
import type { Locale } from "@musicdb/i18n/core";
import { useApi, useMe } from "@musicdb/sdk/react";
import { useRouter } from "next/navigation";
import { useSettings } from "./settings";

/** Зміна мови: одразу на сторінці, у cookie — і в профілі, якщо людина увійшла. */
export function useChangeLocale() {
  const router = useRouter();
  const setLocale = useSettings((s) => s.setLocale);
  const api = useApi();
  const me = useMe().data;
  return async (locale: Locale) => {
    setLocale(locale);
    if (me) await api.me.update({ body: { locale } }).catch(() => {});
    router.refresh();
  };
}
