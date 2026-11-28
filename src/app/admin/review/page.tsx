import { ProtectedRoute } from "@/components/common";

export default function AdminReviewQueuePage() {
  return (
    <ProtectedRoute requiredRole="MODERATOR" fallbackMode="card">
      <section className="p-6 max-w-120 mx-auto">
        <h1 className="text-2xl font-bold text-on-surface">
          Admin Review Queue
        </h1>
        <p className="text-on-surface-variant text-sm mt-1">
          Approve, reject, or request changes on community submissions with
          reasons.
        </p>
      </section>
    </ProtectedRoute>
  );
}
