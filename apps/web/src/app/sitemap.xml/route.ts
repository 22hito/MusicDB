import { absoluteUrl } from "@/lib/site";
import { sitemapIndex, sitemapNames, xml } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

/** Індекс sitemap: посилання на файли розділів (/sitemaps/<розділ>-<n>.xml). */
export async function GET() {
  const names = await sitemapNames();
  return xml(sitemapIndex(names.map((n) => absoluteUrl(`/sitemaps/${n}.xml`))));
}
