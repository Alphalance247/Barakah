import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/shareMetadata";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/welcome",
          "/feed",
          "/library",
          "/clip/",
          "/creator/",
          "/guidelines",
          "/terms",
          "/terms-of-service",
          "/privacy",
          "/privacy-policy",
        ],
        disallow: [
          "/api/",
          "/admin/",
          "/studio/",
          "/auth",
          "/verify-email",
          "/forgot-password",
          "/reset-password",
          "/onboarding",
          "/profile",
          "/saved",
          "/submit",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
