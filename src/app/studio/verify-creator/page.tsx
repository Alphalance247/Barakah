import type { Metadata } from "next";
import { VerifiedCreatorStudio } from "@/components/studio/VerifiedCreatorStudio";

export const metadata: Metadata = {
  title: "Verified Creator Studio",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function VerifiedCreatorStudioPage() {
  return <VerifiedCreatorStudio />;
}
