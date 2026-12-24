/** Налаштування колеса, що пам'ятаються в браузері. */
export const MIN_SONGS = 5;
export const MIN_ON_WHEEL = 2;
/** Скільки жанрів пропонуємо: небагато, вдосталь, повне колесо. */
export const COUNTS = [6, 10, 16];
const STORE_KEY = "nowl-wheel";

export type WheelSettings = {
  /** Звідки жанри: з усіх, з однієї родини атласу чи обрані вручну. */
  mode: "random" | "family" | "custom";
  family: string;
  count: number;
  custom: string[];
  sound: boolean;
  eliminate: boolean;
};

export const wheelDefaults: WheelSettings = {
  mode: "random",
  family: "rock",
  count: 10,
  custom: [],
  sound: true,
  eliminate: false,
};

export function loadWheelSettings(): WheelSettings {
  try {
    return {
      ...wheelDefaults,
      ...(JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}") as Partial<WheelSettings>),
    };
  } catch {
    return wheelDefaults;
  }
}

export function saveWheelSettings(settings: WheelSettings) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(settings));
  } catch {
    // приватний режим
  }
}
