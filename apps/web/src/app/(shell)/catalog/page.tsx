import { endpoints } from "@musicdb/contracts/client";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CatalogView } from "@/components/pages/catalog";
import { FirstScreen, want } from "@/lib/prefetch";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("nav.catalog") };
}

export default function Page() {
  // Каталог без фільтрів. Для адреси з фільтрами ці дані просто не знадобляться.
  return (
    <FirstScreen
      data={[
        want(
          endpoints.tracks.browse,
          { query: { source: "catalog", playable: "any", limit: 50, sort: "popular" } },
          { infinite: true },
        ),
        want(endpoints.discover.timeline, { query: {} }),
      ]}
    >
      <Suspense>
        <CatalogView />
      </Suspense>
    </FirstScreen>
  );
}
