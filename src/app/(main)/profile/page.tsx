import { ProtectedRoute } from "@/components/common";
import { ProfileView } from "@/components/profile";

export default function ProfilePage() {
  return (
    <ProtectedRoute
      allowGuest={false}
      fallbackMode="redirect"
      redirectTo="/auth?mode=login"
    >
      <ProfileView />
    </ProtectedRoute>
  );
}
