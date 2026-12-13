import { OG_SIZE, ogImage } from "@/lib/og";
import { publicApi } from "@/lib/server";

export const alt = "Виконавець на N'Owl";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await (await publicApi()).artists.get({ params: { id } }).catch(() => null);
  if (!a) return ogImage({ kicker: "Виконавець", title: "N'Owl", round: true });
  return ogImage({
    kicker: "Виконавець",
    title: a.name,
    subtitle: a.genres
      .slice(0, 3)
      .map((g) => g.name)
      .join(" · "),
    meta: [a.country, a.beginYear ? `з ${a.beginYear}` : null].filter(Boolean).join(" · "),
    image: a.imageUrl,
    round: true,
  });
}
