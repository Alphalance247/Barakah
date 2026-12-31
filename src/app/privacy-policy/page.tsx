import type { Metadata } from "next";
import { PrivacyPolicyContent } from "@/components/legal/PrivacyPolicyContent";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Verinoor collects, uses, shares, retains, and lets you delete your personal information — including Google Sign-In data (name, email, profile picture) — with zero ad tracking.",
  alternates: {
    canonical: "/privacy-policy",
  },
};

export default function PrivacyPolicyRoutePage() {
  return <PrivacyPolicyContent />;
}
