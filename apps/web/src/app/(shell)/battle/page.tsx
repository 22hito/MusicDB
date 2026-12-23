import type { Metadata } from "next";
import { BattleView } from "@/components/pages/battle";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const title = t("nav.battle");
  const description = t("meta.battleText");
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: "/og/battle.jpg", width: 1200, height: 630 }] },
  };
}

export default function Page() {
  return <BattleView />;
}
