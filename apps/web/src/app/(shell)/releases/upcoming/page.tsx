import type { Metadata } from "next";
import { UpcomingView } from "@/components/pages/releases";

export const metadata: Metadata = {
  title: "Скоро вийде",
  description: "Анонси релізів: дата, відлік і нагадування в день виходу.",
};

export default function UpcomingPage() {
  return <UpcomingView />;
}
