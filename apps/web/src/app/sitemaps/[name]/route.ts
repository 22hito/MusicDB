import { sitemapEntries, urlset, xml } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const entries = await sitemapEntries(name.replace(/\.xml$/, ""));
  if (!entries) return new Response("Not found", { status: 404 });
  return xml(urlset(entries));
}
