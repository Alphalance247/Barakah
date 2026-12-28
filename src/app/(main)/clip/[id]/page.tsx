import type { Metadata } from "next";
import { HomeFeedView } from "@/components/feed";
import { buildClipMetadata } from "@/lib/shareMetadata";

interface ClipSharePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: ClipSharePageProps): Promise<Metadata> {
  const { id } = await params;
  return buildClipMetadata(id);
}

export default async function ClipSharePreviewPage({
  params,
}: ClipSharePageProps) {
  const { id } = await params;
  return <HomeFeedView focusClipId={id} />;
}
