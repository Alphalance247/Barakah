import { ProtectedRoute } from "@/components/common";
import { SubmitClipForm } from "@/components/submit";

export default function SubmitContentPage() {
  return (
    <ProtectedRoute
      allowGuest={false}
      fallbackMode="redirect"
      redirectTo="/auth?mode=login"
    >
      <SubmitClipForm />
    </ProtectedRoute>
  );
}
