import type { Metadata } from "next";
import { AtlasView } from "@/components/pages/atlas";

export const metadata: Metadata = {
  title: "Атлас музичних жанрів",
  description:
    "Жанри, піджанри й приклади для прослуховування — з поясненнями на чотирьох рівнях: від новачка до музикознавця.",
  openGraph: { images: ["/atlas/hero-1.webp"] },
};

export default function AtlasPage() {
  return <AtlasView />;
}
