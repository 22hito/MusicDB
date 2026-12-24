import { endpoints } from "@musicdb/contracts/client";
import type { Metadata } from "next";
import { TopView } from "@/components/pages/top";
import { FirstScreen, want } from "@/lib/prefetch";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("nav.top") };
}

export default function Page() {
  // Поки за тиждень тихо, вкладка показує весь час: готуємо обидва.
  const chart = (period: "week" | "all") =>
    want(endpoints.discover.charts, { query: { limit: 100, period } });
  return (
    <FirstScreen data={[chart("week"), chart("all")]}>
      <TopView />
    </FirstScreen>
  );
}
