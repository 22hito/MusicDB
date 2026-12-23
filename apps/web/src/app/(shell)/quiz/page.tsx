import type { Metadata } from "next";
import { QuizHubView } from "@/components/pages/quiz";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const title = t("meta.quizTitle");
  const description = t("meta.quizText");
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: "/og/daily.jpg", width: 1200, height: 630 }] },
  };
}

export default function Page() {
  return <QuizHubView />;
}
