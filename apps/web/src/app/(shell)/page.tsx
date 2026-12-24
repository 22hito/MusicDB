import { endpoints } from "@musicdb/contracts/client";
import { HomeView } from "@/components/pages/home";
import { FirstScreen, want } from "@/lib/prefetch";

export default function HomePage() {
  return (
    <FirstScreen
      data={[
        want(endpoints.releases.newReleases, { query: { limit: 16, days: 21 } }),
        want(endpoints.announcements.list, { query: { limit: 12 } }, { guestOnly: true }),
        want(endpoints.discover.home, undefined, { guestOnly: true }),
      ]}
    >
      <HomeView />
    </FirstScreen>
  );
}
