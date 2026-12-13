import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecapView } from "@/components/pages/recap";
import { recapYears } from "@/lib/recap";

type Props = { params: Promise<{ year: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { year } = await params;
  return {
    title: `Мій ${year} у N'Owl`,
    description: "Підсумки року: хвилини музики, виконавець року, топ пісень і ваш характер слухача.",
    // Сторінка особиста — у пошук не потрапляє, але посиланням можна ділитися (кожен бачить свій рік).
    robots: { index: false },
  };
}

export default async function RecapPage({ params }: Props) {
  const { year } = await params;
  const y = Number(year);
  if (!recapYears().includes(y)) notFound();
  return <RecapView year={y} />;
}
