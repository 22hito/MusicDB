import { resolve } from "node:path";
import type { NextConfig } from "next";

const apiOrigin = process.env.API_INTERNAL_URL ?? "http://localhost:8787";
/** На Vercel API працює всередині сайту (app/v1/[...path]/route.ts), без окремого сервера. */
const embeddedApi = !!process.env.EMBEDDED_API;

const dev = process.env.NODE_ENV !== "production";

/**
 * Звідки сторінка може брати скрипти, вікна й дані. Скрипти — лише наші та програвач YouTube; картинки й
 * аудіо — з будь-якого https (обкладинки з Deezer/Apple, сховище файлів). 'unsafe-inline' потрібен скриптам
 * гідрації Next: nonce вимкнув би статичні сторінки. frame-ancestors — ніхто не вбудує сайт у свою сторінку.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""} https://www.youtube.com https://s.ytimg.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' data: blob: https:",
  `connect-src 'self' https: wss:${dev ? " http://localhost:* ws://localhost:*" : ""}`,
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  reactStrictMode: true,
  // Самодостатня збірка для Docker; корінь трасування — монорепо (спільні пакети).
  output: "standalone",
  outputFileTracingRoot: resolve(import.meta.dirname, "../.."),
  agentRules: false,
  poweredByHeader: false,
  transpilePackages: [
    "@musicdb/api",
    "@musicdb/db",
    "@musicdb/contracts",
    "@musicdb/sdk",
    "@musicdb/player",
    "@musicdb/tokens",
    "@musicdb/i18n",
    "@musicdb/groove",
  ],
  // Пакети API з нативними файлами чи воркерами — не бандлити (ffmpeg-static — бінарник, pino — потоки).
  serverExternalPackages: ["ffmpeg-static", "pino", "thread-stream", "pino-pretty"],
  outputFileTracingIncludes: {
    "/v1/[...path]": ["../../node_modules/.pnpm/ffmpeg-static@*/node_modules/ffmpeg-static/ffmpeg*"],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "radix-ui"],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cdn-images.dzcdn.net" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "http", hostname: "localhost" },
    ],
  },
  // Один origin для сайту й API: cookie-сесія, OAuth-колбеки й підписані посилання без CORS.
  async rewrites() {
    if (embeddedApi) return [];
    // beforeFiles — щоб проксі мав пріоритет над вбудованим маршрутом app/v1 у розробці й Docker.
    return {
      beforeFiles: [{ source: "/v1/:path*", destination: `${apiOrigin}/v1/:path*` }],
      afterFiles: [],
      fallback: [],
    };
  },
  // Сторінки v1 → відповідники v2 (старі закладки й посилання не ламаються).
  async redirects() {
    return [
      // /top, /wheel, /battle, /taste, /artists, /recommendations — є й у v2.
      // «Цікаве» розійшлося по зонах сайту.
      { source: "/explore", destination: "/", permanent: true },
      { source: "/charts", destination: "/top", permanent: false },
      { source: "/graph", destination: "/time-machine", permanent: false },
      { source: "/background", destination: "/catalog?source=background", permanent: true },
      { source: "/request", destination: "/upload", permanent: true },
      { source: "/profile", destination: "/library", permanent: true },
      { source: "/profile/settings", destination: "/settings", permanent: true },
      { source: "/friends", destination: "/community", permanent: true },
      { source: "/chat", destination: "/community", permanent: true },
      { source: "/chat/threads", destination: "/community", permanent: true },
      { source: "/chat/friends", destination: "/community", permanent: true },
      { source: "/chat/dm", destination: "/messages", permanent: true },
      { source: "/chat/requests", destination: "/messages", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      // Карта сайту — тисячі адрес і десятки запитів до бази: досить складати її раз на добу на CDN.
      {
        source: "/sitemap.xml",
        headers: [{ key: "Vercel-CDN-Cache-Control", value: "max-age=86400, stale-while-revalidate=604800" }],
      },
      // Інакше браузер міг би днями тримати стару версію воркера.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default config;
