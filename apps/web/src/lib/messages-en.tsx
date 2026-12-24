"use client";
import { en } from "@musicdb/i18n/en";
import type { ReactNode } from "react";
import { MessagesContext } from "./i18n";

const messages = { en };

/** Словник однієї мови окремим файлом: сервер ставить у сторінку той, що потрібен відвідувачу. */
export function MessagesEn({ children }: { children: ReactNode }) {
  return <MessagesContext.Provider value={messages}>{children}</MessagesContext.Provider>;
}
