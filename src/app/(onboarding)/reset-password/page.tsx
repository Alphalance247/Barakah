import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/onboarding/ResetPasswordForm";
import { LoadingSpinnerState } from "@/components/common";

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface">
          <LoadingSpinnerState title="Loading password reset..." />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
