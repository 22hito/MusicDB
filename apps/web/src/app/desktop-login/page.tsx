import { Suspense } from "react";
import { DesktopLogin } from "@/components/pages/desktop-login";
import { noIndex, pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("meta.desktopLogin", undefined, noIndex);

export default function DesktopLoginPage() {
  return (
    <Suspense>
      <DesktopLogin />
    </Suspense>
  );
}
