import { AnnouncementView } from "@/components/pages/releases";

export default async function AnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AnnouncementView id={id} />;
}
