import { endpoints } from "@musicdb/contracts/client";
import { genreOfDay } from "@/atlas/today";
import { HomeView } from "@/components/pages/home";
import { defaultCountry } from "@/lib/concert-country-default";
import { FirstScreen, want } from "@/lib/prefetch";
import { getLocale } from "@/lib/server";
import { DEFAULT_ZONE, dayIn } from "@/lib/zone";
import { NEAREST } from "@/lib/zone-sizes";

export default async function HomePage() {
  const locale = await getLocale();
  const country = defaultCountry(locale);
  return (
    <FirstScreen
      data={[
        want(endpoints.releases.newReleases, { query: { limit: 16, days: 21 } }),
        want(endpoints.announcements.list, { query: { limit: 12 } }, { guestOnly: true }),
        want(endpoints.concerts.list, {
          query: { limit: NEAREST, known: "true", ...(country ? { country } : {}) },
        }),
        want(endpoints.discover.home, undefined, { guestOnly: true }),
      ]}
    >
      <HomeView genre={genreOfDay(dayIn(DEFAULT_ZONE), locale)} />
    </FirstScreen>
  );
}
