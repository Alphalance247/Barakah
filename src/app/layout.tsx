import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Inter, Amiri } from "next/font/google";
import { QueryProvider } from "@/providers/QueryProvider";
import { getSiteUrl } from "@/lib/shareMetadata";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const amiri = Amiri({
  variable: "--font-amiri",
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  display: "swap",
});

const SITE_URL = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Verinoor",
  title: {
    default: "Verinoor — Verified Islamic Short Videos & Reflections",
    template: "%s | Verinoor",
  },
  description:
    "Verified Islamic reminders, Qur'an reflections, and beneficial lectures — nothing else. A calm, finite short-video sanctuary built to leave your heart at peace.",
  keywords: [
    "Verinoor",
    "verified Islamic videos",
    "Islamic short videos",
    "Islamic reminders",
    "Quran reflections",
    "halal reels",
    "Islamic lectures",
    "daily duas",
    "tadabbur",
    "mindful Muslim app",
  ],
  authors: [{ name: "Verinoor", url: SITE_URL }],
  creator: "Verinoor",
  publisher: "Verinoor",
  category: "Education",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  manifest: "/manifest.json",
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Verinoor",
    url: SITE_URL,
    title: "Verinoor — Verified Islamic Short Videos & Reflections",
    description:
      "Verified Islamic reminders, Qur'an reflections, and beneficial lectures — calm, finite, and built to leave your heart at peace.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Verinoor — Verified Islamic reminders and reflections",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Verinoor — Verified Islamic Short Videos & Reflections",
    description:
      "Verified Islamic reminders, Qur'an reflections, and beneficial lectures — calm, finite, and built to leave your heart at peace.",
    images: ["/opengraph-image"],
  },
  appleWebApp: {
    capable: true,
    title: "Verinoor",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: "/favicon.ico" }],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#ecfdf7",
  width: "device-width",
  initialScale: 1,
};

// Keep existing theme storage key so returning users keep their light/dark preference seamlessly.
// Use `only light` when in Light Mode to opt out of Chromium / Samsung Internet Force-Dark inversion.
const THEME_INIT_SCRIPT = `(function(){try{var saved=localStorage.getItem("barakah-theme");var mode=saved==="dark"?"dark":"light";var scheme=mode==="dark"?"dark":"only light";document.documentElement.setAttribute("data-theme",mode);document.documentElement.style.colorScheme=scheme;var meta=document.querySelector('meta[name="color-scheme"]');if(meta)meta.setAttribute("content",scheme);var sup=document.querySelector('meta[name="supported-color-schemes"]');if(sup)sup.setAttribute("content",scheme);var tc=document.querySelector('meta[name="theme-color"]');if(tc)tc.setAttribute("content",mode==="dark"?"#0c1512":"#ecfdf7");}catch(e){document.documentElement.setAttribute("data-theme","light");document.documentElement.style.colorScheme="only light";}})();`;

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Verinoor",
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/icons/icon-512.png`,
        width: 512,
        height: 512,
      },
      description:
        "A calm, verified Islamic short-video and reflection platform built to leave you feeling benefited rather than drained.",
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Verinoor",
      url: SITE_URL,
      publisher: {
        "@id": `${SITE_URL}/#organization`,
      },
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_URL}/library?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      dir="ltr"
      data-theme="light"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${inter.variable} ${amiri.variable} h-full antialiased`}
    >
      <head>
        <meta name="color-scheme" content="only light" />
        <meta name="supported-color-schemes" content="only light" />
        <meta name="darkreader-lock" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-surface text-on-surface selection:bg-primary-fixed selection:text-on-primary-fixed">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
