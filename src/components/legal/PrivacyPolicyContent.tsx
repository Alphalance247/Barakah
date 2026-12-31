import Link from "next/link";
import { MaterialIcon } from "@/components/common/MaterialIcon";

const CONTACT_EMAIL = "al.moshood017@gmail.com";

export function PrivacyPolicyContent() {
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
        {/* Hero Overview */}
        <section className="rounded-2xl bg-surface-container-lowest p-6 border border-surface-container-high shadow-[0_4px_20px_-2px_rgba(27,42,38,0.04)] flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="w-12 h-12 rounded-full bg-primary-fixed/50 text-primary-dark flex items-center justify-center">
              <MaterialIcon name="shield" filled className="text-2xl" />
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-surface-container text-on-surface-variant">
              Last Updated: December 31, 2026
            </span>
          </div>
          <h1 className="text-2xl font-bold text-on-surface">
            Verinoor Privacy Policy
          </h1>
          <p className="text-base leading-7 text-on-surface-variant">
            Your privacy is an <em>amanah</em> (trust). This Privacy Policy
            explains what personal information <strong>Verinoor</strong> (
            <a
              href="https://verinoor.com"
              className="font-semibold text-primary-dark underline underline-offset-2"
            >
              https://verinoor.com
            </a>
            ) collects — including data received when you use{" "}
            <strong>Sign in with Google</strong> — how we use it, who we share
            it with, how long we retain it, and how you can delete your account
            and personal data at any time.
          </p>
          <p className="text-sm leading-6 text-on-surface-variant pt-1">
            Privacy inquiries &amp; data deletion requests:{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="font-semibold text-primary-dark underline underline-offset-2"
            >
              {CONTACT_EMAIL}
            </a>
          </p>
        </section>

        {/* 1. Privacy Promise */}
        <section
          id="commitment"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            1. Our Privacy Promise
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            Verinoor is a calm, ad-free Islamic short-video and lecture
            sanctuary. We do <strong>not</strong> sell or rent your personal
            information, we do <strong>not</strong> display third-party targeted
            advertisements, and we collect only the minimum information required
            to authenticate your account, personalize your finite daily feed,
            and keep community uploads safe and verified.
          </p>
        </section>

        {/* 2. Data Collected (with explicit Google Sign-In breakdown) */}
        <section
          id="data-collected"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-3"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            2. Information We Collect (Including Google Sign-In Data)
          </h2>

          <div className="rounded-xl bg-surface-container-low p-4 border border-surface-container-high flex flex-col gap-2">
            <h3 className="text-base font-bold text-on-surface">
              2.1 Information Collected from Google Sign-In (Google OAuth 2.0)
            </h3>
            <p className="text-base leading-7 text-on-surface-variant">
              If you choose to sign up or log in using{" "}
              <strong>Continue with Google</strong>, we request only the basic
              standard identity scopes (<code>openid</code>, <code>email</code>,
              and <code>profile</code>) and receive the following Google user
              data:
            </p>
            <ul className="list-disc pl-5 flex flex-col gap-1.5 text-base leading-7 text-on-surface-variant">
              <li>
                <strong>Full name:</strong> Your Google display name, used to
                pre-fill your Verinoor profile name and generate a default
                username.
              </li>
              <li>
                <strong>Email address (and verification status):</strong> Your
                Google email address, used to uniquely identify your Verinoor
                account, verify ownership, and send essential security or
                account notices.
              </li>
              <li>
                <strong>Profile picture URL:</strong> Your Google avatar image
                URL, used to display your profile picture on Verinoor (unless
                you upload or change it in Profile settings).
              </li>
              <li>
                <strong>Google account identifier (sub):</strong> A unique,
                non-public Google user ID used solely to link your future Google
                sign-ins to the same Verinoor account.
              </li>
            </ul>
            <p className="text-base leading-7 text-on-surface-variant">
              We do <strong>not</strong> request or access your Gmail messages,
              Google Drive files, Google Contacts, Google Calendar, YouTube
              history, or any other sensitive or restricted Google Workspace
              data. We do not store Google OAuth refresh tokens for background
              access.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-base font-bold text-on-surface">
              2.2 Information You Provide Directly
            </h3>
            <ul className="list-disc pl-5 flex flex-col gap-1.5 text-base leading-7 text-on-surface-variant">
              <li>
                <strong>Email &amp; Password Registration:</strong> Full name,
                email address, country/region, and password (securely hashed
                with Argon2id; we never store plain-text passwords).
              </li>
              <li>
                <strong>Optional Profile Details:</strong> Username, bio,
                uploaded profile photo, learning specialty, or institution name.
              </li>
              <li>
                <strong>Preferences &amp; Activity:</strong> Selected learning
                topics, daily mindful watch limit, Fajr-cycle daily watch
                progress, likes, comments, creator follows, saved collections,
                and content reports.
              </li>
              <li>
                <strong>Uploaded Media:</strong> Videos, images, captions, and
                topic tags you submit. Uploaded files are placed in private
                quarantine for automated and/or human safety review, and
                EXIF/GPS camera metadata is stripped from uploaded images before
                publishing.
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-base font-bold text-on-surface">
              2.3 Technical &amp; Security Information
            </h3>
            <p className="text-base leading-7 text-on-surface-variant">
              When you access Verinoor, our servers process standard request
              metadata such as your IP address, browser user agent, and API
              request timestamps strictly to prevent abuse, enforce rate limits,
              keep sessions secure, and diagnose technical errors.
            </p>
          </div>
        </section>

        {/* 3. How We Use Information */}
        <section
          id="how-used"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            3. How We Use Your Information &amp; Google User Data
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            We use the information we collect — including your Google name,
            email address, profile picture, and Google account identifier —
            strictly for the following purposes:
          </p>
          <ul className="list-disc pl-5 flex flex-col gap-1.5 text-base leading-7 text-on-surface-variant">
            <li>
              <strong>Account creation &amp; authentication:</strong> To create
              your Verinoor account, verify your identity, sign you in securely,
              and maintain your login session.
            </li>
            <li>
              <strong>Profile display:</strong> To show your chosen display name
              and profile picture on your profile, comments, and published
              reflections.
            </li>
            <li>
              <strong>Personalization &amp; mindful limits:</strong> To remember
              your topic interests, saved collections, followed creators, and
              daily Fajr-cycle watch limit across devices.
            </li>
            <li>
              <strong>Content safety &amp; moderation:</strong> To verify
              submitted videos, images, and comments against our Community
              Guidelines before they appear publicly.
            </li>
            <li>
              <strong>Essential transactional communications:</strong> To send
              6-digit email verification codes, password reset codes, and
              important security or account deletion notices. We do not send
              spam or unsolicited marketing blasts.
            </li>
            <li>
              <strong>Security &amp; reliability:</strong> To detect fraud,
              block automated abuse, enforce rate limits, and troubleshoot
              service issues.
            </li>
          </ul>
          <p className="text-base leading-7 text-on-surface-variant">
            We <strong>never</strong> use Google user data for targeted
            advertising, ad retargeting, user profiling for third-party
            marketing, data brokerage, or training third-party machine learning
            or AI models.
          </p>
        </section>

        {/* 4. Google API Services User Data Policy Limited Use Disclosure */}
        <section
          id="google-limited-use"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            4. Google API Services User Data Policy (Limited Use)
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            Verinoor&apos;s use and transfer to any other app of information
            received from Google APIs strictly adheres to the{" "}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary-dark underline underline-offset-2"
            >
              Google API Services User Data Policy
            </a>
            , including the Limited Use requirements. Human access to your
            Google account data is prohibited except where necessary for
            security, legal compliance, or with your explicit consent when you
            contact support for help with your account.
          </p>
        </section>

        {/* 5. Who We Share Data With */}
        <section
          id="sharing"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            5. Who We Share Your Information With
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            We do <strong>not</strong> sell, lease, or trade your personal
            information or Google user data to any third party. We share data
            only in the following narrow, strictly necessary circumstances:
          </p>
          <ul className="list-disc pl-5 flex flex-col gap-1.5 text-base leading-7 text-on-surface-variant">
            <li>
              <strong>
                Essential Infrastructure &amp; Service Providers (Processors):
              </strong>{" "}
              We rely on vetted third-party infrastructure providers strictly to
              operate Verinoor on our behalf:
              <ul className="list-disc pl-5 mt-1.5 flex flex-col gap-1">
                <li>
                  <strong>Vercel &amp; Railway:</strong> Web application and API
                  hosting infrastructure.
                </li>
                <li>
                  <strong>Neon (PostgreSQL):</strong> Managed database hosting
                  where encrypted/protected account and app records are stored.
                </li>
                <li>
                  <strong>Amazon Web Services (S3 &amp; CloudFront):</strong>{" "}
                  Private quarantine storage, published media hosting, and
                  content delivery.
                </li>
                <li>
                  <strong>Brevo:</strong> Transactional email delivery (receives
                  your email address solely to deliver verification and
                  password-reset codes).
                </li>
                <li>
                  <strong>Google Cloud / Vertex AI (Moderation):</strong> Used
                  solely to review uploaded videos and images for safety and
                  Community Guidelines compliance; your Google Sign-In
                  credentials and private account profile are never shared for
                  ad or AI training purposes.
                </li>
              </ul>
              All service providers process data strictly on our instructions to
              provide the Service and are prohibited from selling your data.
            </li>
            <li>
              <strong>Public Profile &amp; Community Content:</strong> Your
              public display name, username, profile picture, bio, and approved
              public uploads or comments are visible to other Verinoor visitors.
              Your email address, Google ID, password hash, and private saved
              bookmarks are <strong>never</strong> displayed publicly.
            </li>
            <li>
              <strong>Legal Compliance &amp; Safety:</strong> We may disclose
              limited information if required by applicable law, subpoena, or
              valid court order, or to protect the safety and rights of our
              users and the platform.
            </li>
          </ul>
        </section>

        {/* 6. Data Retention */}
        <section
          id="retention"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            6. How Long We Keep Your Information (Data Retention)
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            We keep your personal information only for as long as needed to
            provide the Service or comply with legal obligations:
          </p>
          <ul className="list-disc pl-5 flex flex-col gap-1.5 text-base leading-7 text-on-surface-variant">
            <li>
              <strong>Account &amp; Google Sign-In Profile Data:</strong> Your
              name, email address, profile picture URL, Google account ID, and
              account preferences are retained while your Verinoor account
              remains active.
            </li>
            <li>
              <strong>Deleted Accounts:</strong> When you delete your account
              (in-app or by email request), your active sessions are revoked
              immediately and your personal profile data, Google linkage,
              preferences, interactions, and private media are permanently
              deleted from active systems right away. Encrypted automated
              database backups expire and are overwritten within{" "}
              <strong>30 days</strong>.
            </li>
            <li>
              <strong>Quarantined, Rejected &amp; Soft-Deleted Media:</strong>{" "}
              Rejected or abandoned upload files in private quarantine are
              automatically purged within <strong>30 days</strong>. Clips you
              choose to remove are kept in a 30-day undo window and then
              permanently deleted.
            </li>
            <li>
              <strong>Server &amp; Security Logs:</strong> Rate-limiting and
              operational error logs are automatically rotated and deleted
              within <strong>30 days</strong>.
            </li>
          </ul>
        </section>

        {/* 7. How to Delete Data & Revoke Google Access */}
        <section
          id="data-deletion"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            7. How to Request Deletion of Your Data &amp; Revoke Google Access
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            You stay in full control of your personal data and can permanently
            delete it at any time in three ways:
          </p>
          <ol className="list-decimal pl-5 flex flex-col gap-2 text-base leading-7 text-on-surface-variant">
            <li>
              <strong>Instant Self-Service Deletion in the App:</strong> Sign in
              to Verinoor, open <strong>Profile</strong>, and select{" "}
              <strong>Delete Account</strong>. This immediately revokes your
              session and permanently deletes your account, Google-linked
              identity data (name, email, avatar, Google ID), saved collections,
              and uploads.
            </li>
            <li>
              <strong>Email Deletion Request:</strong> If you cannot access your
              account or prefer manual assistance, email{" "}
              <a
                href={`mailto:${CONTACT_EMAIL}?subject=Verinoor%20Data%20Deletion%20Request`}
                className="font-semibold text-primary-dark underline underline-offset-2"
              >
                {CONTACT_EMAIL}
              </a>{" "}
              from the email address associated with your account (with the
              subject line <em>&ldquo;Data Deletion Request&rdquo;</em>). We
              will verify your request, permanently delete your personal data
              within <strong>7 business days</strong>, and send you a
              confirmation email.
            </li>
            <li>
              <strong>Revoke Google Sign-In Access:</strong> You can disconnect
              Verinoor from your Google account at any time on Google&apos;s
              Third-Party Apps &amp; Services page at{" "}
              <a
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-primary-dark underline underline-offset-2"
              >
                https://myaccount.google.com/permissions
              </a>
              . Note that revoking Google access stops future Google sign-ins
              but does not automatically delete your existing Verinoor account
              unless you also delete your account via Step 1 or Step 2 above.
            </li>
          </ol>
        </section>

        {/* 8. Cookies & Local Storage */}
        <section
          id="cookies"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            8. Cookies &amp; Local Storage
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            Verinoor uses strictly necessary first-party cookies — including an{" "}
            <code>HttpOnly</code>, <code>Secure</code> session cookie for
            authentication — along with browser local storage for lightweight
            preferences such as light/dark theme, guest browsing state, and
            dismissed prompts.
          </p>
          <p className="text-base leading-7 text-on-surface-variant">
            We do not use cross-site advertising cookies, third-party ad pixels,
            or behavioral tracking scripts.
          </p>
        </section>

        {/* 9. Security Safeguards */}
        <section
          id="security"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            9. Security Safeguards
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            We protect your data using HTTPS/TLS encryption in transit, Argon2id
            password hashing, <code>HttpOnly</code> and <code>Secure</code>{" "}
            session cookies, OAuth 2.0 PKCE &amp; state verification for Google
            Sign-In, private S3 quarantine for unverified uploads, automatic
            EXIF/GPS metadata removal, and role-based access controls for
            moderation tools.
          </p>
          <p className="text-base leading-7 text-on-surface-variant">
            While no online service can guarantee absolute security, we
            continuously monitor and harden our systems to safeguard your trust.
          </p>
        </section>

        {/* 10. Your Privacy Rights */}
        <section
          id="rights"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            10. Your Privacy Rights &amp; Choices
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            Depending on your jurisdiction (including GDPR, UK GDPR, CCPA/CPRA,
            and NDPR), you have the right to access, correct, update, export, or
            delete your personal information, as well as withdraw consent for
            optional notifications or Google Sign-In. You can manage most
            settings directly in your Profile or email{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="font-semibold text-primary-dark underline underline-offset-2"
            >
              {CONTACT_EMAIL}
            </a>{" "}
            for assistance.
          </p>
          <p className="text-base leading-7 text-on-surface-variant">
            You may also browse Verinoor&apos;s public feed and library as a
            guest without creating an account or providing an email address.
          </p>
        </section>

        {/* 11. Children's Privacy */}
        <section
          id="children"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            11. Children&apos;s Privacy
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            Verinoor is not directed to children under 13 (or the minimum
            digital consent age in your country) without verifiable parental
            consent, and we do not knowingly collect personal data from children
            under 13. If you believe a child has created an account without
            consent, please email{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="font-semibold text-primary-dark underline underline-offset-2"
            >
              {CONTACT_EMAIL}
            </a>{" "}
            so we can promptly remove the account and associated data.
          </p>
        </section>

        {/* 12. Updates & Contact */}
        <section
          id="contact"
          className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2.5"
        >
          <h2 className="text-lg font-bold text-primary-dark">
            12. Changes to This Policy &amp; Contact Us
          </h2>
          <p className="text-base leading-7 text-on-surface-variant">
            We may update this Privacy Policy as Verinoor evolves. When we make
            material changes, we will update the &ldquo;Last Updated&rdquo; date
            at the top of this page and, where appropriate, notify active users
            in the app or by email.
          </p>
          <div className="rounded-xl bg-surface-container-low p-4 border border-surface-container-high flex flex-col gap-1 text-base leading-7 text-on-surface-variant">
            <p className="font-semibold text-on-surface">
              Verinoor Privacy &amp; Support Contact
            </p>
            <p>
              Email:{" "}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="font-semibold text-primary-dark underline underline-offset-2"
              >
                {CONTACT_EMAIL}
              </a>
            </p>
            <p>
              Website:{" "}
              <a
                href="https://verinoor.com"
                className="font-semibold text-primary-dark underline underline-offset-2"
              >
                https://verinoor.com
              </a>
            </p>
          </div>
        </section>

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
