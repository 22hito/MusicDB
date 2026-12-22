import { Suspense } from "react";
import { AuthForm } from "@/components/pages/auth";
import { pageMeta } from "@/lib/page-meta";

export const generateMetadata = pageMeta("common.signIn");

export default function LoginPage() {
  return (
    <Suspense>
      <AuthForm mode="login" />
    </Suspense>
  );
}
