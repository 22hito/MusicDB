"use client";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { useSettings } from "@/lib/settings";

/**
 * Налаштування «рух» для анімацій бібліотеки motion. Вона важить 60 КБ, тож не в загальній оболонці сайту:
 * обгортку ставить кожен компонент, якому бібліотека справді потрібна.
 */
export function MotionScope({ children }: { children: ReactNode }) {
  const motion = useSettings((s) => s.motion);
  return (
    <MotionConfig reducedMotion={motion === "full" ? "never" : motion === "reduced" ? "always" : "user"}>
      {children}
    </MotionConfig>
  );
}
