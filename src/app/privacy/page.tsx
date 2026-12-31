import Link from "next/link";
import type { Metadata } from "next";
import { MaterialIcon } from "@/components/common/MaterialIcon";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Verinoor collects, uses, protects, and lets you delete your personal information — with zero ad tracking or data brokers.",
  alternates: {
    canonical: "/privacy",
  },
};

interface PrivacySection {
  id: string;
  title: string;
  paragraphs: string[];
}

const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    id: "commitment",
    title: "1. Our Privacy Promise",
    paragraphs: [
      "Verinoor is built as a calm, ad-free Islamic sanctuary. We do not sell your personal information, we do not run third-party advertising trackers, and we collect only the information reasonably necessary to run your account, personalize your finite daily feed, and keep uploaded content safe and verified.",
    ],
  },
  {
    id: "data-collected",
    title: "2. Information We Collect",
    paragraphs: [
      "Account & Profile Information: When you create an account, we collect your name, email address, country/region, and encrypted password (hashed using Argon2id). If you sign in with Google, we receive your basic Google profile details (name, verified email, profile photo, and Google account identifier). You may optionally add a bio or avatar.",
      "Preferences & Activity: We store your chosen learning topics, daily watch limit setting, Fajr-cycle daily watch progress, likes, comments, follows, saved collections, and content reports so the app remembers your sanctuary across devices.",
      "Uploaded Media: When you submit a video or image, we temporarily store it in private quarantine storage for safety review, strip EXIF/GPS camera metadata from uploaded images, and publish approved files to our content delivery network.",
      "Technical & Security Data: Our servers receive standard request metadata (such as IP address and browser user agent) to protect against abuse, enforce rate limits, and troubleshoot errors.",
    ],
  },
  {
    id: "how-used",
    title: "3. How We Use Your Information",
    paragraphs: [
      "We use your information strictly to: (a) authenticate your account and verify your email address; (b) personalize your finite daily feed and save your collections; (c) review submitted clips and comments for safety and Community Guidelines compliance; (d) send essential transactional emails such as 6-digit verification and password-reset codes; and (e) maintain platform security and reliability.",
    ],
  },
  {
    id: "cookies",
    title: "4. Cookies & Local Storage",
    paragraphs: [
      "Verinoor uses strictly necessary first-party cookies — including an HttpOnly, Secure session cookie for authentication and lightweight cookies/local storage for guest browsing, theme preference, and dismissing optional prompts.",
      "We do not use cross-site advertising cookies, behavioral ad pixels, or invasive social tracking scripts.",
    ],
  },
  {
    id: "service-providers",
    title: "5. Infrastructure & Trusted Service Providers",
    paragraphs: [
      "To operate Verinoor reliably, we rely on vetted infrastructure providers for cloud hosting, managed PostgreSQL databases, object storage and CDN delivery, transactional email delivery (verification & password-reset codes), Google Sign-In authentication (if you choose it), and paid-tier automated AI content moderation for uploaded clips.",
      "These providers process data solely on our behalf to deliver the Service and are not permitted to sell your personal information.",
    ],
  },
  {
    id: "retention",
    title: "6. Data Retention & Permanent Account Deletion",
    paragraphs: [
      "We retain your account and saved content for as long as your account remains active. Rejected or abandoned upload files in private quarantine are automatically purged on a regular schedule.",
      "You can permanently delete your account at any time from Profile → Delete Account. Deleting your account immediately revokes active sessions and removes your profile, preferences, interactions, and private media from our active systems.",
    ],
  },
  {
    id: "security",
    title: "7. Security Safeguards",
    paragraphs: [
      "We protect your data using HTTPS/TLS encryption in transit, Argon2id password hashing, HttpOnly secure session cookies, private S3 quarantine for unverified uploads, and role-based access controls for moderation tools.",
      "While no online service can guarantee absolute security, we continually monitor and harden our systems to safeguard your trust.",
    ],
  },
  {
    id: "rights",
    title: "8. Your Rights & Choices",
    paragraphs: [
      "Depending on where you live, you have the right to access, correct, update, or delete your personal data, update your topic preferences, or withdraw consent for optional features. Most of these controls are available directly inside your Profile settings.",
      "You may also browse Verinoor's public feed and topic library as a guest without providing an email address.",
    ],
  },
  {
    id: "children",
    title: "9. Children's Privacy",
    paragraphs: [
      "Verinoor is not intended for children under 13 without parental consent, and we do not knowingly collect personal data from children under 13. If you believe a child has created an account without consent, please contact us so we can promptly remove the account.",
    ],
  },
  {
    id: "updates",
    title: "10. Updates to This Policy & Contact",
    paragraphs: [
      "We may update this Privacy Policy as Verinoor evolves. Material changes will be reflected by updating the effective date at the top of this page.",
      "If you have any privacy questions or data removal requests, please reach out through our support contact channels in the app.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-surface text-on-surface antialiased">
      <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-xl border-b border-surface-container-high">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Link
            href="/welcome"
            className="min-h-12 px-3 inline-flex items-center gap-2 rounded-full text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <MaterialIcon name="arrow_back" className="text-xl" />
            <span className="text-base font-medium">Back</span>
          </Link>
          <span className="text-base font-bold text-primary-dark truncate">
            Privacy Policy
          </span>
          <Link
            href="/feed"
            className="min-h-12 px-3 inline-flex items-center rounded-full text-sm font-semibold text-primary-container hover:text-primary-dark transition-colors"
          >
            Open Feed
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8 flex flex-col gap-6 pb-20">
        <section className="rounded-2xl bg-surface-container-lowest p-6 border border-surface-container-high shadow-[0_4px_20px_-2px_rgba(27,42,38,0.04)] flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="w-12 h-12 rounded-full bg-primary-fixed/50 text-primary-dark flex items-center justify-center">
              <MaterialIcon name="shield" filled className="text-2xl" />
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-surface-container text-on-surface-variant">
              Effective: December 2026
            </span>
          </div>
          <h1 className="text-2xl font-bold text-on-surface">
            Verinoor Privacy Policy
          </h1>
          <p className="text-base leading-7 text-on-surface-variant">
            Your privacy is an amanah (trust). Here is a plain-language
            explanation of what we collect, why we collect it, and how you stay
            in control of your data.
          </p>
        </section>

        <div className="flex flex-col gap-4">
          {PRIVACY_SECTIONS.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
            >
              <h2 className="text-lg font-bold text-primary-dark">
                {section.title}
              </h2>
              {section.paragraphs.map((text, idx) => (
                <p
                  key={idx}
                  className="text-base leading-7 text-on-surface-variant"
                >
                  {text}
                </p>
              ))}
            </section>
          ))}
        </div>

        <footer className="rounded-2xl bg-surface-container-low p-5 border border-surface-container-high flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-on-surface-variant">
            Also review our{" "}
            <Link
              href="/terms"
              className="font-semibold text-primary-dark underline underline-offset-2"
            >
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link
              href="/guidelines"
              className="font-semibold text-primary-dark underline underline-offset-2"
            >
              Community Guidelines
            </Link>
            .
          </p>
          <Link
            href="/feed"
            className="min-h-12 px-5 rounded-full bg-primary-container hover:bg-primary-dark text-on-primary text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Return to Feed</span>
            <MaterialIcon name="arrow_forward" className="text-base" />
          </Link>
        </footer>
      </main>
    </div>
  );
}
