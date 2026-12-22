"use client";
/** Системне меню «Поділитися»; де його немає — посилання копіюється. true — скопійовано. */
export async function shareLink(data: { title: string; text?: string; url: string }): Promise<boolean> {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share(data);
      return false;
    } catch (err) {
      if ((err as Error).name === "AbortError") return false;
    }
  }
  await navigator.clipboard.writeText(data.url);
  return true;
}
