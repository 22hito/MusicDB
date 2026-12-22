import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AnnouncementView } from "@/components/pages/releases";
import { getLocale, getT } from "@/lib/server";
import { getAnnouncement } from "@/lib/server-data";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const a = await getAnnouncement(id);
  if (!a) return {};
  const t = await getT();
  const date = new Intl.DateTimeFormat((await getLocale()) === "uk" ? "uk-UA" : "en-GB", {
    ...(a.datePrecision === "day" ? { day: "numeric" as const } : {}),
    ...(a.datePrecision === "year" ? {} : { month: "long" as const }),
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${a.releaseDate}T00:00:00Z`));
  const title = `${a.title} — ${a.artistCredit}`;
  const description = `${t(`release.${a.type}`)} · ${date}`;
  const image = a.coverUrl ?? a.artistImage;
  return {
    title,
    description,
    openGraph: { title, description, ...(image ? { images: [{ url: image }] } : {}) },
  };
}

export default async function AnnouncementPage({ params }: Props) {
  const { id } = await params;
  if (!(await getAnnouncement(id))) notFound();
  return <AnnouncementView id={id} />;
}
