import Link from "next/link";
import type { Metadata } from "next";
import { MaterialIcon } from "@/components/common/MaterialIcon";

export const metadata: Metadata = {
  title: "Community Guidelines",
  description:
    "How Verinoor keeps every Islamic short video, photo post, and reflection calm, verified, and respectful.",
  alternates: {
    canonical: "/guidelines",
  },
};

interface GuidelineRule {
  id: string;
  title: string;
  summary: string;
  tip: string;
}

const GUIDELINES: GuidelineRule[] = [
  {
    id: "not_islamic",
    title: "Strictly Islamic-Integrated Content",
    summary:
      "Verinoor exclusively hosts beneficial Islamic reminders, Quran & Hadith reflections, lectures, and Islamic graphics. Generic secular motivation, non-beneficial speech, or unrelated images are not permitted.",
    tip: "Ensure every video and every image in a carousel clearly connects to Islamic knowledge, remembrance, or worship — not just the caption.",
  },
  {
    id: "music",
    title: "No Songs or Musical Instruments",
    summary:
      "Songs (whether secular or religious/musical videos) and audible musical instruments—including beats, synths, or strings—are not allowed on Verinoor.",
    tip: "Beneficial spoken Islamic reminders, Quran recitation, natural ambient sound, and gentle wordless background humming under speech are welcome.",
  },
  {
    id: "immodest",
    title: "Modesty & Awrah",
    summary:
      "Visuals should uphold Islamic modesty and dignity so families and seekers can watch with peace of mind.",
    tip: "Trim or replace frames showing immodest clothing, or use calligraphy, nature, or text graphics.",
  },
  {
    id: "profanity",
    title: "Respectful Language",
    summary:
      "Spoken audio, on-screen text, and captions must stay free of swearing, slurs, or abusive language.",
    tip: "Edit out harsh wording from your caption or clip before uploading again.",
  },
  {
    id: "nudity",
    title: "No Explicit or Adult Content",
    summary:
      "Nudity or sexually suggestive imagery is strictly prohibited on Verinoor and may result in an account strike.",
    tip: "Ensure every frame and thumbnail is completely appropriate for a family-friendly Islamic platform.",
  },
  {
    id: "gore",
    title: "No Graphic Violence or Gore",
    summary:
      "Graphic injury, blood, or disturbing violent footage is not permitted, even in news or commentary clips.",
    tip: "Discuss sensitive events with respectful narration or text graphics rather than graphic footage.",
  },
  {
    id: "hate",
    title: "No Hate Speech or Dehumanization",
    summary:
      "Content that attacks, demeans, or incites hatred against people or groups goes against Islamic adab and is not allowed.",
    tip: "Keep reminders focused on beneficial guidance, wisdom, and good character.",
  },
  {
    id: "mockery",
    title: "Respect for Sacred Symbols & Faith",
    summary:
      "Mockery or disrespect toward Allah, the Prophets, the Quran, or sacred Islamic symbols is strictly prohibited.",
    tip: "Present all religious topics with sincerity and reverence.",
  },
  {
    id: "extremism",
    title: "No Extremism or Violence Promotion",
    summary:
      "Promoting violent extremism, terrorist groups, or harm to others is strictly prohibited and carries an account strike.",
    tip: "Share peaceful, mainstream Islamic guidance rooted in mercy and knowledge.",
  },
  {
    id: "takfir",
    title: "No Takfir or Sectarian Attacks",
    summary:
      "Declaring other Muslims outside of Islam or stirring sectarian hostility divides the community and is not permitted.",
    tip: "Focus on constructive Islamic education and respectful scholarly discussion.",
  },
  {
    id: "haram_promo",
    title: "No Promotion of Prohibited Products",
    summary:
      "We do not allow content promoting alcohol, gambling, interest-based (riba) lending schemes, or intoxicants.",
    tip: "Remove promotional overlays, sponsorships, or links to prohibited goods or services.",
  },
  {
    id: "spam",
    title: "No Commercial Ads, Scams, or Spam",
    summary:
      "Clips and captions should focus on beneficial Islamic content rather than commercial advertisements, scams, or unsolicited sales links.",
    tip: "Normal Islamic creator handles, channel watermarks, and reminders to share are completely fine — just avoid commercial sales links or phone numbers.",
  },
  {
    id: "duplicate_rejected",
    title: "Previously Rejected Files",
    summary:
      "Re-uploading an identical file that a reviewer has already rejected is automatically flagged.",
    tip: "Edit the media to address the feedback before uploading a new version, or request a second review on the original submission.",
  },
  {
    id: "technical",
    title: "File Format & Length",
    summary:
      "Clips must be valid video or image files up to 100 MB. Videos longer than 3 minutes (03:00) are automatically trimmed.",
    tip: "Export as MP4 (H.264) for video or JPG/PNG/WebP for images and try uploading again.",
  },
];

export default function CommunityGuidelinesPage() {
  return (
    <div className="min-h-screen bg-surface text-on-surface antialiased">
      <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-xl border-b border-surface-container-high">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link
            href="/feed"
            className="min-h-12 px-3 inline-flex items-center gap-2 rounded-full text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <MaterialIcon name="arrow_back" className="text-xl" />
            <span className="text-base font-medium">Back to Verinoor</span>
          </Link>
          <span className="text-base font-bold text-primary-dark">
            Community Guidelines
          </span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8 flex flex-col gap-6 pb-20">
        <section className="rounded-2xl bg-surface-container-lowest p-6 border border-surface-container-high shadow-[0_4px_20px_-2px_rgba(27,42,38,0.04)] flex flex-col gap-3">
          <div className="w-12 h-12 rounded-full bg-primary-fixed/50 text-primary-dark flex items-center justify-center">
            <MaterialIcon name="verified_user" filled className="text-2xl" />
          </div>
          <h1 className="text-2xl font-bold text-on-surface">
            Verinoor Community Guidelines
          </h1>
          <p className="text-base leading-7 text-on-surface-variant">
            Every upload on Verinoor goes through an automated safety and
            guidelines check before going live. Whenever a possible issue is
            found, a human reviewer always confirms the decision before a
            submission is rejected or any strike is issued — and you can always
            request a one-time second review by a different team member.
          </p>
        </section>

        <div className="flex flex-col gap-4">
          {GUIDELINES.map((rule) => (
            <section
              key={rule.id}
              id={rule.id}
              className="scroll-mt-20 rounded-2xl bg-surface-container-lowest p-5 border border-surface-container-high flex flex-col gap-2"
            >
              <h2 className="text-lg font-bold text-primary-dark">
                {rule.title}
              </h2>
              <p className="text-base leading-6 text-on-surface">
                {rule.summary}
              </p>
              <p className="text-base leading-6 text-on-surface-variant bg-surface-container-low rounded-xl p-3 mt-1">
                <strong className="text-on-surface">How to pass:</strong>{" "}
                {rule.tip}
              </p>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
