"use client";
import { uk } from "@musicdb/i18n/uk";
import type { ReactNode } from "react";
import { MessagesContext } from "./i18n";

const messages = { uk };

/** Словник однієї мови окремим файлом: сервер ставить у сторінку той, що потрібен відвідувачу. */
export function MessagesUk({ children }: { children: ReactNode }) {
  return <MessagesContext.Provider value={messages}>{children}</MessagesContext.Provider>;
}
