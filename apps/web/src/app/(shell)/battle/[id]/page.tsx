import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BattleSharedView } from "@/components/pages/battle-shared";
import { getBattle } from "@/lib/server-data";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const battle = await getBattle((await params).id);
  if (!battle) return {};
  const image = battle.covers[0];
  return {
    title: battle.title,
    description: `${battle.author.name} · ${battle.trackCount}`,
    openGraph: { title: battle.title, ...(image ? { images: [{ url: image }] } : {}) },
  };
}

export default async function BattlePage({ params }: Props) {
  const { id } = await params;
  const battle = await getBattle(id);
  if (!battle) notFound();
  return <BattleSharedView id={id} initial={battle} />;
}
