import { Suspense } from "react";
import { VerifyEmailForm } from "@/components/onboarding/VerifyEmailForm";
import { LoadingSpinnerState } from "@/components/common";

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface">
          <LoadingSpinnerState title="Loading email verification..." />
        </div>
      }
    >
      <VerifyEmailForm />
    </Suspense>
  );
}
