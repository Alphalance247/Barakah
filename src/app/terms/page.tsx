import Link from "next/link";
import type { Metadata } from "next";
import { MaterialIcon } from "@/components/common/MaterialIcon";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms of Service governing your use of Verinoor, a calm and verified Islamic short-video and lecture sanctuary.",
  alternates: {
    canonical: "/terms",
  },
};

interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
}

const TERMS_SECTIONS: LegalSection[] = [
  {
    id: "acceptance",
    title: "1. Acceptance of Terms",
    paragraphs: [
      "Welcome to Verinoor. By accessing, browsing, or creating an account on our website, Progressive Web App (PWA), or related services (collectively, the \"Service\"), you agree to be bound by these Terms of Service and our Privacy Policy.",
      "If you do not agree to these Terms, please do not use the Service. You must be at least 13 years old (or the minimum digital consent age in your jurisdiction) to create an account. If you are under 18, you represent that you have permission from a parent or legal guardian.",
    ],
  },
  {
    id: "service",
    title: "2. About Verinoor & Intentional Use",
    paragraphs: [
      "Verinoor is an Islamic short-video, lecture, and reflection platform designed to help users spend time with verified, beneficial reminders rather than endless algorithmic feeds.",
      "Certain features — such as our finite daily watch limit (which resets daily at Fajr), automated content safety checks, and human scholar/moderator reviews — are core parts of the Service and may evolve as we improve the platform.",
    ],
  },
  {
    id: "accounts",
    title: "3. Accounts, Verification & Guest Access",
    paragraphs: [
      "You may browse public content as a guest without creating an account. To save collections, post comments, follow creators, customize your daily watch limit, or upload content, you must create an account and verify your email address (or sign in via Google).",
      "You are responsible for keeping your login credentials secure and for all activity that occurs under your account. Please notify us promptly if you suspect unauthorized access.",
    ],
  },
  {
    id: "user-content",
    title: "4. User Uploads, Licensing & Moderation",
    paragraphs: [
      "You retain ownership of any original video, audio, image, caption, or comment (\"User Content\") you submit to Verinoor. By uploading User Content, you grant Verinoor a worldwide, non-exclusive, royalty-free license to host, store, transcode, trim (for clips exceeding our maximum duration cap), display, and distribute your content solely to operate and promote the Service.",
      "You represent that you own or have all necessary permissions and rights to share any content you upload, including proper attribution to the original speaker, reciter, or source.",
      "All uploads enter private quarantine and undergo automated AI safety review and/or human moderation before becoming public. We may reject, remove, or limit content that violates our Community Guidelines, and repeated or severe violations may result in account strikes or suspension.",
    ],
  },
  {
    id: "conduct",
    title: "5. Acceptable Use & Community Conduct",
    paragraphs: [
      "You agree to uphold Islamic adab (respectful etiquette) and refrain from posting profanity, hate speech, harassment, mockery of sacred symbols, takfir, spam, commercial advertisements, musical instruments, immodest visuals, or illegal material.",
      "You also agree not to scrape, reverse-engineer, overload, bypass rate limits, interfere with security controls, or impersonate scholars, organizations, or other users.",
    ],
  },
  {
    id: "ip",
    title: "6. Intellectual Property & Copyright",
    paragraphs: [
      "The Verinoor brand, interface design, logos, software, and curated platform assets are owned by Verinoor or its licensors and protected by applicable intellectual property laws.",
      "We respect the intellectual property rights of speakers, scholars, publishers, and creators. If you believe content on Verinoor infringes your copyright, please contact us with the specific clip link and proof of ownership so we can promptly review and remove it.",
    ],
  },
  {
    id: "disclaimers",
    title: "7. Educational Purpose & Disclaimers",
    paragraphs: [
      "Content on Verinoor is provided for general spiritual reflection and Islamic educational benefit. It does not constitute a formal personal religious ruling (fatwa), legal advice, medical advice, or professional counseling. For personal rulings or sensitive matters, always consult a qualified local scholar or licensed professional.",
      "The Service is provided on an \"as is\" and \"as available\" basis without warranties of any kind, whether express or implied, including uninterrupted availability or error-free operation.",
    ],
  },
  {
    id: "liability",
    title: "8. Limitation of Liability",
    paragraphs: [
      "To the maximum extent permitted by applicable law, Verinoor and its team, contributors, and service providers shall not be liable for any indirect, incidental, special, consequential, or punitive damages, or any loss of data, revenue, or goodwill arising out of your use of or inability to use the Service.",
    ],
  },
  {
    id: "termination",
    title: "9. Account Deletion & Termination",
    paragraphs: [
      "You may permanently delete your account at any time from Profile → Delete Account. We may also suspend or terminate accounts that violate these Terms or our Community Guidelines, or that pose a safety risk to the community.",
    ],
  },
  {
    id: "changes",
    title: "10. Changes to These Terms & Contact",
    paragraphs: [
      "We may update these Terms of Service from time to time. When we make material changes, we will update the effective date at the top of this page. Continued use of Verinoor after updates take effect constitutes acceptance of the revised Terms.",
      "Questions about these Terms, copyright notices, or moderation appeals can be directed to our support team via the contact options provided in the app.",
    ],
  },
];

export default function TermsOfServicePage() {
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
            Terms of Service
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
              <MaterialIcon name="gavel" filled className="text-2xl" />
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-surface-container text-on-surface-variant">
              Effective: December 2026
            </span>
          </div>
          <h1 className="text-2xl font-bold text-on-surface">
            Verinoor Terms of Service
          </h1>
          <p className="text-base leading-7 text-on-surface-variant">
            These terms outline the rules for using Verinoor, sharing beneficial
            Islamic reminders, and keeping our sanctuary calm, verified, and
            respectful for everyone.
          </p>
        </section>

        <div className="flex flex-col gap-4">
          {TERMS_SECTIONS.map((section) => (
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
              href="/privacy"
              className="font-semibold text-primary-dark underline underline-offset-2"
            >
              Privacy Policy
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
