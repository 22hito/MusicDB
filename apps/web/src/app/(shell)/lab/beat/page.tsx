import { decodeGroove, presetById } from "@musicdb/groove";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabBeatView } from "@/components/pages/lab-beat";
import { getT, isAdmin } from "@/lib/server";

type Props = { searchParams: Promise<{ b?: string | string[]; s?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  if (!(await isAdmin())) return {};
  const t = await getT();
  return {
    title: t("lab.beatTitle"),
    description: t("lab.beatSub"),
    alternates: { canonical: "/lab/beat" },
  };
}

export default async function LabBeatPage({ searchParams }: Props) {
  if (!(await isAdmin())) notFound();
  const { b, s } = await searchParams;
  const sound = presetById(typeof s === "string" ? s : null);
  // Лише жанр без біту (/lab/beat?s=house) — відкривається його еталон.
  const initial = decodeGroove(typeof b === "string" ? b : null) ?? sound?.groove ?? null;
  return <LabBeatView initial={initial} sound={sound?.id ?? null} />;
}
