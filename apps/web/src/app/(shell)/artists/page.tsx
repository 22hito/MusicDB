import { endpoints } from "@musicdb/contracts/client";
import type { Metadata } from "next";
import { ArtistsView } from "@/components/pages/discover";
import { FirstScreen, want } from "@/lib/prefetch";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("nav.artists") };
}

export default function Page() {
  return (
    <FirstScreen
      data={[want(endpoints.artists.list, { query: { sort: "popular", limit: 48 } }, { infinite: true })]}
    >
      <ArtistsView />
    </FirstScreen>
  );
}
