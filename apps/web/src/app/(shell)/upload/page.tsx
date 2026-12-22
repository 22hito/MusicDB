import { UploadView } from "@/components/pages/upload";
import { noIndex, pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("upload.title", undefined, noIndex);

export default function UploadPage() {
  return <UploadView />;
}
