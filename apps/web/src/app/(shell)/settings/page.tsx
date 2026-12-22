import { SettingsView } from "@/components/pages/settings";
import { noIndex, pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("settings.title", undefined, noIndex);

export default function SettingsPage() {
  return <SettingsView />;
}
