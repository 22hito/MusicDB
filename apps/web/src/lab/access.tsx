"use client";
/**
 * «Жанр на слух» і лабораторія біту ще в роботі: їх бачать лише адміни. Відкрити всім — прибрати цей файл і
 * його виклики, перевірку в app/(shell)/lab і повернути `auth: "public"` ендпоінту lab.excerpts.
 */
import { useMe } from "@musicdb/sdk/react";
import type { ReactNode } from "react";

export const useLabAccess = () => useMe().data?.role === "admin";

export function LabOnly({ children }: { children: ReactNode }) {
  return useLabAccess() ? children : null;
}
