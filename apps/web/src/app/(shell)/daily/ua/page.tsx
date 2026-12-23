import type { Metadata } from "next";
import { DailyView } from "@/components/pages/daily";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const title = t("meta.dailyUaTitle");
  const description = t("meta.dailyUaText");
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: "/og/daily.jpg", width: 1200, height: 630 }] },
  };
}

export default function Page() {
  return <DailyView mode="ua" />;
}
