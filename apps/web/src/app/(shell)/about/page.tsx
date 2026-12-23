import { AboutView } from "@/components/pages/about";
import { pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("nav.about", "meta.aboutText");

export default function Page() {
  return <AboutView />;
}
