/**
 * Розміри панелей, які людина виставила перетягуванням. Живуть у CSS-змінних на <html> і в cookie: сервер одразу
 * малює сторінку з ними, тож після відкриття нічого не стрибає. Числа — у пікселях звичайного масштабу.
 */
export const PANELS = {
  sidebar: { css: "--sidebar-user", min: 208, max: 440 },
  right: { css: "--right-user", min: 280, max: 680 },
  library: { css: "--library-user", min: 96, max: 900 },
} as const;
export type Panel = keyof typeof PANELS;
export const PANELS_COOKIE = "nowl-panels";

const order = Object.keys(PANELS) as Panel[];

export const clampPanel = (panel: Panel, px: number) =>
  Math.round(Math.min(PANELS[panel].max, Math.max(PANELS[panel].min, px)));

/** «300..220» → змінні для <html>: порядок як у PANELS, порожнє місце — звичайний розмір. */
export function panelVars(saved: string | undefined): Record<string, string> {
  const vars: Record<string, string> = {};
  (saved ?? "").split(".").forEach((value, i) => {
    const panel = order[i];
    if (panel && /^\d{1,4}$/.test(value)) vars[PANELS[panel].css] = `${clampPanel(panel, +value) / 16}rem`;
  });
  return vars;
}

export const readPanels = (style: CSSStyleDeclaration) =>
  order.map((p) => Math.round(Number.parseFloat(style.getPropertyValue(PANELS[p].css)) * 16) || "").join(".");
