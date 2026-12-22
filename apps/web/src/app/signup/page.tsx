import { Suspense } from "react";
import { AuthForm } from "@/components/pages/auth";
import { pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("common.signUp");

export default function SignupPage() {
  return (
    <Suspense>
      <AuthForm mode="signup" />
    </Suspense>
  );
}
