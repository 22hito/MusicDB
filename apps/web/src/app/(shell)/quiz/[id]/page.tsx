import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuizView } from "@/components/pages/quiz-play";
import { isQuiz } from "@/lib/quiz";
import { getT } from "@/lib/server";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!isQuiz(id)) return {};
  const t = await getT();
  const title = t(`quiz.${id}` as "quiz.who");
  const description = t("meta.quizText");
  return { title, description, openGraph: { title, description, images: [{ url: "/og/daily.jpg" }] } };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!isQuiz(id)) notFound();
  return <QuizView id={id} />;
}
