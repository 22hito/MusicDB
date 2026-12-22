import type { Metadata } from "next";
import { BattleNewView } from "@/components/pages/battle-new";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("battle.newTitle") };
}

export default function Page() {
  return <BattleNewView />;
}
