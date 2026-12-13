import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/pages/auth";

export const metadata = { title: "Новий пароль", robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}
