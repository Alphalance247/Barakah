import { PublicProfileView } from "@/components/profile";

interface CreatorProfilePageProps {
  params: Promise<{ username: string }>;
}

export default async function CreatorProfilePage({
  params,
}: CreatorProfilePageProps) {
  const { username } = await params;
  return <PublicProfileView handle={username} />;
}
