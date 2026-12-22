import { UpcomingView } from "@/components/pages/releases";
import { pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("releases.upcomingTitle", "meta.upcoming");

export default function UpcomingPage() {
  return <UpcomingView />;
}
