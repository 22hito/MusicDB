import { NotificationsView } from "@/components/pages/notifications";
import { noIndex, pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("notifications.title", undefined, noIndex);

export default function NotificationsPage() {
  return <NotificationsView />;
}
