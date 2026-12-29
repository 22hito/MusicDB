import { endpoints } from "@musicdb/contracts/client";
import { ConcertsView } from "@/components/pages/concerts";
import { defaultCountry } from "@/lib/concert-country-default";
import { pageMeta } from "@/lib/page-meta";
import { FirstScreen, want } from "@/lib/prefetch";
import { getLocale } from "@/lib/server";

export const generateMetadata = pageMeta("concerts.title", "meta.concerts");

export default async function ConcertsPage({
  searchParams,
}: {
  searchParams: Promise<{ country?: string; city?: string }>;
}) {
  const params = await searchParams;
  const country = params.country ?? defaultCountry(await getLocale());
  const place = country ? { country } : {};
  return (
    <FirstScreen
      data={[
        want(endpoints.concerts.places),
        want(endpoints.concerts.tours, { query: { limit: 24, ...place } }),
        want(
          endpoints.concerts.list,
          { query: { limit: 40, ...place, ...(params.city ? { city: params.city } : {}) } },
          { infinite: true },
        ),
      ]}
    >
      <ConcertsView />
    </FirstScreen>
  );
}
