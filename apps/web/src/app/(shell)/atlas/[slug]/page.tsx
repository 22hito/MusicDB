import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { families, familyBySlug } from "@/atlas/data";
import { photos } from "@/atlas/photos";
import { AtlasFamilyView } from "@/components/pages/atlas-family";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return families.map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const f = familyBySlug(slug);
  if (!f) return {};
  return {
    title: `${f.name} — атлас жанрів`,
    description: `${f.tagline}. ${f.levels[1]}`,
    openGraph: { images: [photos[f.photos[0]].src] },
  };
}

export default async function AtlasFamilyPage({ params }: Props) {
  const { slug } = await params;
  if (!familyBySlug(slug)) notFound();
  return <AtlasFamilyView slug={slug} />;
}
