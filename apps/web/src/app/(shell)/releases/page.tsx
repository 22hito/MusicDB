import type { Metadata } from "next";
import { NewReleasesView } from "@/components/pages/releases";

export const metadata: Metadata = {
  title: "Нові релізи",
  description: "Свіжі альбоми, EP і сингли — N'Owl додає їх сам щодня.",
};

export default function ReleasesPage() {
  return <NewReleasesView />;
}
