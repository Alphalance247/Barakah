import { ProtectedRoute } from "@/components/common/ProtectedRoute";
import { ModerationReviewQueue } from "@/components/moderation/ModerationReviewQueue";

export default function AdminModerationReviewPage() {
  return (
    <ProtectedRoute requiredRole="MODERATOR" fallbackMode="card">
      <ModerationReviewQueue />
    </ProtectedRoute>
  );
}
