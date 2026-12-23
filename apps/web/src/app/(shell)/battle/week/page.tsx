import type { Metadata } from "next";
import { WeeklyView } from "@/components/pages/weekly";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const title = t("weekly.title");
  const description = t("meta.weeklyText");
  return { title, description, openGraph: { title, description } };
}

export default function Page() {
  return <WeeklyView />;
}
