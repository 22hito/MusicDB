import { OG_SIZE, ogImage } from "@/lib/og";
import { publicApi } from "@/lib/server";

export const alt = "Плейлист на N'Owl";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Без cookie: приватний плейлист API не віддасть — буде нейтральна картка.
  const p = await (await publicApi()).playlists.get({ params: { id } }).catch(() => null);
  if (!p) return ogImage({ kicker: "Плейлист", title: "N'Owl" });
  return ogImage({
    kicker: "Плейлист",
    title: p.title,
    subtitle: p.owner.name,
    meta: `${p.trackCount} пісень`,
    image: p.coverUrl ?? p.mosaic[0],
  });
}
