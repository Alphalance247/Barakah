import { ProtectedRoute } from "@/components/common";
import { SavedView } from "@/components/saved";

export default function SavedPage() {
  return (
    <ProtectedRoute
      allowGuest={false}
      fallbackMode="redirect"
      redirectTo="/auth?mode=login"
    >
      <SavedView />
    </ProtectedRoute>
  );
}
