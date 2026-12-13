/**
 * Публічна адреса сайту — для Open Graph, канонічних посилань, sitemap і robots.
 * PUBLIC_URL має пріоритет; на Vercel — продакшн-домен (nowl.pp.ua).
 */
export const siteUrl = (
  process.env.PUBLIC_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000")
).replace(/\/+$/, "");

/**
 * Чи можна індексувати цей розгортання. Preview-збірки Vercel і локальна розробка — ні, інакше в пошуку
 * з'являться дублікати сайту на *.vercel.app.
 */
export const indexable = process.env.VERCEL_ENV
  ? process.env.VERCEL_ENV === "production"
  : process.env.NODE_ENV === "production";

export const absoluteUrl = (path: string) => `${siteUrl}${path.startsWith("/") ? path : `/${path}`}`;
