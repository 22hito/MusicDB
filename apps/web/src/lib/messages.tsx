"use client";
import dynamic from "next/dynamic";
import type { ReactNode } from "react";

/** Сторінка отримує словник лише своєї мови; сервер одразу ставить його у чергу завантаження. */
const Uk = dynamic(() => import("./messages-uk").then((m) => m.MessagesUk));
const En = dynamic(() => import("./messages-en").then((m) => m.MessagesEn));

export function Messages({ locale, children }: { locale: string; children: ReactNode }) {
  return locale === "en" ? <En>{children}</En> : <Uk>{children}</Uk>;
}
