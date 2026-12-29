import { PlayView } from "@/components/pages/play";
import { pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("meta.playTitle", "meta.playText");

export default function PlayPage() {
  return <PlayView />;
}
