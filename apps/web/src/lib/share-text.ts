"use client";
/** Поділитися готовим текстом: на телефоні — системне меню, на комп'ютері — у буфер. true — скопійовано. */
export async function shareTextOut(text: string): Promise<boolean> {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ text });
      return false;
    } catch (err) {
      if ((err as Error).name === "AbortError") return false;
    }
  }
  await navigator.clipboard.writeText(text);
  return true;
}
