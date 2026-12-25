import { normalizeAccent, palette, themeCss } from "@musicdb/tokens";
import type { Metadata, Viewport } from "next";
import { Inter, Oswald, Playfair_Display } from "next/font/google";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import { PwaHost } from "@/components/pwa";
import { Messages } from "@/lib/messages";
import { PANELS_COOKIE, panelVars } from "@/lib/panels";
import { getLocale, getT, getZone, hasSession } from "@/lib/server";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter", display: "swap" });
/**
 * Літери на кшталт ă, š, ğ, ł в іменах виконавців. Готовий набір Inter для них — 85 КБ на всю розширену латиницю з
 * фонетикою; тут лише європейські літери (pyftsubset, ліцензія OFL). Стоїть у --font-sans перед Inter.
 */
const interExt = localFont({
  src: "./fonts/inter-ext.woff2",
  weight: "100 900",
  variable: "--font-inter-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+100-17F, U+192, U+218-21B, U+1E9E" }],
});
const playfair = Playfair_Display({
  subsets: ["latin", "cyrillic"],
  weight: ["500", "600", "700"],
  variable: "--font-playfair",
  display: "swap",
});

/** Вузький гротеск «Нічного ефіру»: дати, відліки, підписи-кікери (як афіші й ефірні табло). */
const oswald = Oswald({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-oswald",
  display: "swap",
  // Дрібні підписи й афіші: завантажиться, коли трапиться на сторінці, і не затримає основний текст.
  preload: false,
});

const base: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "N'Owl", template: "%s · N'Owl" },
  applicationName: "N'Owl",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon.png" }],
    apple: "/icon-512.png",
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    siteName: "N'Owl",
    type: "website",
    images: [{ url: "/og/nowl.jpg", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image" },
  appleWebApp: { capable: true, title: "N'Owl", statusBarStyle: "black-translucent" },
};

export async function generateMetadata(): Promise<Metadata> {
  return { ...base, description: (await getT())("meta.description") };
}

/** Смуга стану телефона — у тон фону обраної теми. */
export async function generateViewport(): Promise<Viewport> {
  const theme = (await cookies()).get("nowl-theme")?.value;
  const dark = palette("dark").bg;
  const light = palette("light").bg;
  return {
    themeColor:
      theme === "system"
        ? [
            { media: "(prefers-color-scheme: light)", color: light },
            { media: "(prefers-color-scheme: dark)", color: dark },
          ]
        : theme === "light" || theme === "gray"
          ? palette(theme).bg
          : dark,
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
  };
}

const css = themeCss();

export default async function RootLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const locale = await getLocale();
  const theme = jar.get("nowl-theme")?.value;
  const accent = jar.get("nowl-accent")?.value;
  const motion = jar.get("nowl-motion")?.value;
  return (
    <html
      lang={locale}
      data-theme={theme === "gray" || theme === "light" || theme === "system" ? theme : "dark"}
      data-accent={normalizeAccent(accent)}
      data-motion={motion === "full" || motion === "reduced" ? motion : "system"}
      className={`${inter.variable} ${interExt.variable} ${playfair.variable} ${oswald.variable}`}
      style={panelVars(jar.get(PANELS_COOKIE)?.value)}
      suppressHydrationWarning
    >
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: статичні токени дизайну з нашого пакета */}
        <style id="nowl-tokens" dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>
        <Messages locale={locale}>
          <Providers locale={locale} zone={await getZone()} guest={!hasSession(jar)}>
            {children}
            <PwaHost />
          </Providers>
        </Messages>
      </body>
    </html>
  );
}
