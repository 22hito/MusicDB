import { AtlasView } from "@/components/pages/atlas";
import { pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("atlas.title", "atlas.metaDescription", {
  openGraph: { images: ["/atlas/hero-1.webp"] },
});

export default function AtlasPage() {
  return <AtlasView />;
}
