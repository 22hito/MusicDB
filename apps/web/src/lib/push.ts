"use client";
/** Сповіщення цього браузера: дозвіл, підписка й відписка. Стан — спільний для всіх кнопок на сторінці. */
import { create } from "zustand";
import { api } from "./api";

/** install — iPhone дає сповіщення лише встановленому на екран «Додому» сайту. */
export type PushState = "unknown" | "unsupported" | "install" | "blocked" | "off" | "on";
export const usePush = create<{ state: PushState }>(() => ({ state: "unknown" }));
const set = (state: PushState) => usePush.setState({ state });

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installed = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;

/** Чиє ім'я записано в підписці: увійшов інший акаунт — перепідписуємо на нього. */
const OWNER = "nowl-push-owner";

async function current(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

async function send(sub: PushSubscription, userId: string) {
  const { endpoint, keys } = sub.toJSON();
  await api.push.subscribe({
    body: {
      endpoint: endpoint!,
      p256dh: keys!.p256dh!,
      auth: keys!.auth!,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
  });
  localStorage.setItem(OWNER, userId);
}

export async function checkPush(userId: string) {
  try {
    // У програмі для Windows сервера сповіщень немає.
    if (/electron/i.test(navigator.userAgent)) return set("unsupported");
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
      return set(isIos() && !installed() ? "install" : "unsupported");
    if (Notification.permission === "denied") return set("blocked");
    const sub = await current();
    if (!sub || Notification.permission !== "granted") return set("off");
    // Вийшли з акаунта — сповіщення вимкнено; повертаємо лише тому, хто їх вмикав.
    const owner = localStorage.getItem(OWNER);
    if (owner !== userId) return set("off");
    set("on");
  } catch {
    set("unsupported");
  }
}

const bytes = (key: string) => {
  const raw = atob(
    key
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(key.length / 4) * 4, "="),
  );
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** Викликати з натискання кнопки: інакше браузер не покаже запит на дозвіл. */
export async function enablePush(userId: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    set(permission === "denied" ? "blocked" : "off");
    return usePush.getState().state;
  }
  const reg =
    (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  const { key } = await api.push.key();
  const options = { userVisibleOnly: true, applicationServerKey: bytes(key) };
  let sub: PushSubscription;
  try {
    sub = await reg.pushManager.subscribe(options);
  } catch {
    // Стара підписка з іншим ключем сервера заважає новій.
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    sub = await reg.pushManager.subscribe(options);
  }
  await send(sub, userId);
  set("on");
  return "on";
}

export async function disablePush() {
  const sub = await current().catch(() => null);
  if (sub) {
    await api.push.unsubscribe({ body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  try {
    localStorage.removeItem(OWNER);
  } catch {
    // приватний режим
  }
  set("off");
}
