import { Suspense } from "react";
import { ResetPassword } from "@/components/pages/password";
import { noIndex, pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("auth.forgotTitle", undefined, noIndex);

export default function Page() {
  return (
    <Suspense>
      <ResetPassword />
    </Suspense>
  );
}
