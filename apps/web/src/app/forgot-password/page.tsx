import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/pages/auth";

export const metadata = { title: "Відновлення пароля", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <ForgotPasswordForm />
    </Suspense>
  );
}
