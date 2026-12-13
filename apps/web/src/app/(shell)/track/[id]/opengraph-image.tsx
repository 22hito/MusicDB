import { OG_SIZE, ogImage } from "@/lib/og";
import { publicApi } from "@/lib/server";

export const alt = "Пісня на N'Owl";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await (await publicApi()).tracks.get({ params: { id } }).catch(() => null);
  if (!t) return ogImage({ kicker: "Пісня", title: "N'Owl" });
  return ogImage({
    kicker: "Пісня",
    title: t.title,
    subtitle: t.artists.map((a) => a.name).join(", "),
    meta: [
      t.release?.title !== t.title ? t.release?.title : null,
      t.releaseDate?.slice(0, 4),
      ...t.genres.slice(0, 2).map((g) => g.name),
    ]
      .filter(Boolean)
      .join(" · "),
    image: t.release?.coverUrl,
  });
}
