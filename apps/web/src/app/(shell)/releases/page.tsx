import { NewReleasesView } from "@/components/pages/releases";
import { pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("releases.newTitle", "meta.releases");

export default function ReleasesPage() {
  return <NewReleasesView />;
}
