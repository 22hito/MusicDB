import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { families, familyBySlug } from "@/atlas/data";
import { atlasFor } from "@/atlas/locale";
import { AtlasFamilyView } from "@/components/pages/atlas-family";
import { getLocale, getT } from "@/lib/server";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return families.map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { familyBySlug: find, photos } = atlasFor(await getLocale());
  const f = find(slug);
  if (!f) return {};
  const t = await getT();
  return {
    title: t("atlas.familyMeta", { family: f.name }),
    description: `${f.tagline}. ${f.levels[1]}`,
    openGraph: { images: [photos[f.photos[0]].src] },
  };
}

export default async function AtlasFamilyPage({ params }: Props) {
  const { slug } = await params;
  if (!familyBySlug(slug)) notFound();
  return <AtlasFamilyView slug={slug} />;
}
