import { AdminView } from "@/components/pages/admin";
import { noIndex, pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("admin.title", undefined, noIndex);

export default function AdminPage() {
  return <AdminView />;
}
