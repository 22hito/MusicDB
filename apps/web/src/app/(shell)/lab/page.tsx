import { decodeQuiz, earGenre, tasteOf } from "@musicdb/groove";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabView } from "@/components/pages/lab";
import { getLocale, getT, isAdmin } from "@/lib/server";

type Props = { searchParams: Promise<{ r?: string | string[] }> };

const readResult = async (props: Props) => {
  const { r } = await props.searchParams;
  return decodeQuiz(typeof r === "string" ? r : null);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  if (!(await isAdmin())) return {};
  const t = await getT();
  const played = await readResult(props);
  const description = t("lab.metaDescription");
  if (!played) return { title: t("lab.title"), description, alternates: { canonical: "/lab" } };
  const best = earGenre(tasteOf(played).genres[0]!.id)!;
  const title = t("lab.shareText", { genre: best.name[await getLocale()] });
  // Чужі результати — нескінченна кількість адрес: у пошук іде лише сам тест.
  return { title, description, openGraph: { title, description }, robots: { index: false } };
}

export default async function LabPage(props: Props) {
  if (!(await isAdmin())) notFound();
  return <LabView shared={await readResult(props)} />;
}
