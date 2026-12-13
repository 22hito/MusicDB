import type { MetadataRoute } from "next";
import { absoluteUrl, indexable } from "@/lib/site";

/** Пошуковим системам — публічні сторінки; особисте й службове закрито. Preview-збірки не індексуються взагалі. */
export default function robots(): MetadataRoute.Robots {
  if (!indexable) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/v1/",
        "/admin",
        "/settings",
        "/library",
        "/collection",
        "/queue",
        "/messages",
        "/notifications",
        "/upload",
        "/stats",
        "/taste",
        "/recommendations",
        "/premium",
        "/desktop-login",
        "/search",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
    host: absoluteUrl("/"),
  };
}
