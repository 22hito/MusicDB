import { WelcomeView } from "@/components/pages/welcome";
import { noIndex, pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("welcome.title", undefined, noIndex);

export default function Page() {
  return <WelcomeView />;
}
