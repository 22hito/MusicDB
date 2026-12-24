import { endpoints } from "@musicdb/contracts/client";
import { NewReleasesView } from "@/components/pages/releases";
import { pageMeta } from "@/lib/page-meta";
import { FirstScreen, want } from "@/lib/prefetch";

export const generateMetadata = pageMeta("releases.newTitle", "meta.releases");

export default function ReleasesPage() {
  return (
    <FirstScreen
      data={[want(endpoints.releases.newReleases, { query: { limit: 36, days: 30 } }, { infinite: true })]}
    >
      <NewReleasesView />
    </FirstScreen>
  );
}
