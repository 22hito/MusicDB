"use client";
import { useEffect } from "react";
import { listenInstall } from "@/lib/install";

/** Офлайн-сторінка й можливість встановити сайт (лише веб: у програмі для Windows цього компонента немає). */
export function PwaHost() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return listenInstall();
  }, []);
  return null;
}
