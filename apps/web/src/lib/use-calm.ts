"use client";
import { useEffect, useState } from "react";
import { useSettings } from "./settings";

/** «Спокійний режим»: налаштування сайту + системне «зменшити рух». */
export function useCalm(): boolean {
  const setting = useSettings((s) => s.motion);
  const [system, setSystem] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setSystem(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return setting === "reduced" || (setting === "system" && system);
}
