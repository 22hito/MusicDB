/** Адреса сайту для абсолютних посилань (Open Graph, sitemap): PUBLIC_URL, на Vercel — продакшн-домен. */
export const siteUrl =
  process.env.PUBLIC_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");
