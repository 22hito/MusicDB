import { normalizeAccent, themeCss } from "@musicdb/tokens";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import { getLocale } from "@/lib/server";
import { indexable, siteUrl } from "@/lib/site";
import "./globals.css";

/** Fixel — український шрифт від MacPaw (OFL): Text для інтерфейсу, Display для заголовків. */
const fixelText = localFont({
  src: [
    { path: "./fonts/FixelText-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/FixelText-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/FixelText-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "./fonts/FixelText-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-fixel-text",
  display: "swap",
  fallback: ["system-ui", "Segoe UI", "Roboto", "sans-serif"],
});
const fixelDisplay = localFont({
  src: [
    { path: "./fonts/FixelDisplay-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "./fonts/FixelDisplay-Bold.woff2", weight: "700", style: "normal" },
    { path: "./fonts/FixelDisplay-ExtraBold.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-fixel-display",
  display: "swap",
  fallback: ["system-ui", "Segoe UI", "Roboto", "sans-serif"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "N'Owl", template: "%s · N'Owl" },
  description: "Слухайте музику, відкривайте незалежних артистів, оцінюйте й обговорюйте.",
  applicationName: "N'Owl",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon.png" }],
    apple: "/icon-512.png",
  },
  manifest: "/manifest.webmanifest",
  openGraph: { siteName: "N'Owl", type: "website", locale: "uk_UA", alternateLocale: ["en_US"] },
  // Велика картка в X/Telegram/Discord: обкладинка на всю ширину замість маленької іконки.
  twitter: { card: "summary_large_image" },
  // Preview-збірки й локальна розробка не індексуються (див. lib/site.ts).
  ...(indexable ? {} : { robots: { index: false, follow: false } }),
};

export const viewport: Viewport = {
  themeColor: "#181614",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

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
      className={`${fixelText.variable} ${fixelDisplay.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: статичні токени дизайну з нашого пакета */}
        <style id="nowl-tokens" dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>
        <Providers locale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
