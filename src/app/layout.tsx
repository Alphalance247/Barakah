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
  applicationName: "Barakah",
  title: "Barakah — Scroll with benefit",
  description:
    "Verified Islamic reminders and lectures, nothing else. A calm, finite short-video and lecture app built to leave you feeling benefited.",
  manifest: "/manifest.json",
  openGraph: {
    type: "website",
    siteName: "Barakah",
    url: SITE_URL,
    title: "Barakah — Scroll with benefit",
    description:
      "Verified Islamic reminders and lectures, nothing else. A calm, finite short-video and lecture app built to leave you feeling benefited.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Barakah — Verified Islamic reminders and reflections",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Barakah — Scroll with benefit",
    description:
      "Verified Islamic reminders and lectures, nothing else. A calm, finite short-video and lecture app built to leave you feeling benefited.",
    images: ["/opengraph-image"],
  },
  appleWebApp: {
    capable: true,
    title: "Barakah",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png?v=3", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ecfdf7" },
    { media: "(prefers-color-scheme: dark)", color: "#0C1512" },
  ],
  width: "device-width",
  initialScale: 1,
};

const THEME_INIT_SCRIPT = `(function(){try{var saved=localStorage.getItem("barakah-theme");var meta=document.querySelector('meta[name="color-scheme"]');if(saved==="light"||saved==="dark"){document.documentElement.setAttribute("data-theme",saved);if(meta)meta.setAttribute("content",saved);}else{document.documentElement.removeAttribute("data-theme");if(meta)meta.setAttribute("content","light dark");}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      dir="ltr"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${inter.variable} ${amiri.variable} h-full antialiased`}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-surface text-on-surface selection:bg-primary-fixed selection:text-on-primary-fixed">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
