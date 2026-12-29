import { endpoints } from "@musicdb/contracts/client";
import { AfishaView } from "@/components/pages/afisha";
import { defaultCountry } from "@/lib/concert-country-default";
import { pageMeta } from "@/lib/page-meta";
import { FirstScreen, want } from "@/lib/prefetch";
import { getLocale } from "@/lib/server";
import { NEAREST, POSTERS } from "@/lib/zone-sizes";

export const generateMetadata = pageMeta("zones.events", "meta.eventsText");

export default async function AfishaPage() {
  const country = defaultCountry(await getLocale());
  const place = country ? { country } : {};
  return (
    <FirstScreen
      data={[
        want(endpoints.concerts.list, { query: { limit: NEAREST, known: "true", ...place } }),
        want(endpoints.concerts.tours, { query: { limit: POSTERS, ...place } }),
        want(endpoints.releases.newReleases, { query: { limit: 16, days: 21 } }),
      ]}
    >
      <AfishaView />
    </FirstScreen>
  );
}
