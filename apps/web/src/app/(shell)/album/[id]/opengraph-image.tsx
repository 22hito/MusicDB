import { OG_SIZE, ogImage } from "@/lib/og";
import { publicApi } from "@/lib/server";

export const alt = "Альбом на N'Owl";
export const size = OG_SIZE;
export const contentType = "image/png";

const kind: Record<string, string> = { album: "Альбом", single: "Сингл", ep: "EP", compilation: "Збірка" };

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await (await publicApi()).releases.get({ params: { id } }).catch(() => null);
  if (!r) return ogImage({ kicker: "Альбом", title: "N'Owl" });
  return ogImage({
    kicker: kind[r.type] ?? "Альбом",
    title: r.title,
    subtitle: r.artists.map((a) => a.name).join(", "),
    meta: [r.releaseDate?.slice(0, 4), `${r.tracks.length} пісень`].filter(Boolean).join(" · "),
    image: r.coverUrl,
  });
}
