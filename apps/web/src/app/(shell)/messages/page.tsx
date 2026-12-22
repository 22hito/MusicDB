import { MessagesView } from "@/components/pages/messages";
import { noIndex, pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("messages.title", undefined, noIndex);

export default function MessagesPage() {
  return <MessagesView />;
}
