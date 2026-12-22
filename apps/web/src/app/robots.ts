import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// Адреса сайту в Docker відома лише під час запуску, а не збірки.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/v1/",
        "/admin",
        "/lab",
        "/settings",
        "/messages",
        "/notifications",
        "/desktop-login",
        "/queue",
      ],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
