import type { Metadata } from "next";
import { PublicProfileView } from "@/components/profile";
import { buildCreatorMetadata } from "@/lib/shareMetadata";

interface CreatorProfilePageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({
  params,
}: CreatorProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  return buildCreatorMetadata(username);
}

export default async function CreatorProfilePage({
  params,
}: CreatorProfilePageProps) {
  const { username } = await params;
  return <PublicProfileView handle={username} />;
}
