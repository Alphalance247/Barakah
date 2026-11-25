# Barakah — Product Specification & Knowledge Base

## 1. Product Summary & Name
A mobile-first short-video and lecture app where every piece of content is Islamic, verified before it appears, and built to leave you feeling benefited rather than drained. Muslims who currently save clips from Instagram, YouTube, and Facebook get one trusted place to watch, like, comment, save, and download them.

- **Working Name**: **Barakah** (*blessing and increase*). Matches the core promise that time spent here is rewarded.

### Shortlisted Names
| Name | Meaning | Why it fits | Watch out for |
| :--- | :--- | :--- | :--- |
| **Barakah** (recommended) | Blessing, increase in good | Matches the promise that your time is rewarded | Common word, check app stores |
| **Sakina** | Tranquility, calm | Matches the focused, distraction-free feel | Several Muslim brands already use it |
| **Falah** | Success, deliverance | Short, easy to say, aspirational | Pronunciation varies for non-Arabic speakers |
| **Sabeel** | The path | Suggests a guided journey of learning | Used by other organizations |
| **Rawdah** | A garden | Gentle, visual, suits a calm interface | Also a proper name and a place name |

---

## 2. Brand & Design Principles
The brand should feel calm, trustworthy, and warm: a quiet room, not a noisy feed. Modern enough to compete with Instagram without borrowing its urgency.

- **Personality**: Calm, sincere, welcoming, scholarly but not stiff.
- **Voice**: Short, kind sentences. Encourages and never shames. Use *"Welcome back"* and *"You're all caught up, alhamdulillah"* rather than *"You missed 12 posts"*.

### Core Design Principles
1. **Finite by design**: The feed ends. After a set number of clips (~20), show a gentle *"You're all caught up"* screen with options to revisit saved clips or come back later.
2. **Benefit first**: Every card shows a topic and a verified-source badge, so users know why a clip is there.
3. **No dark patterns**: No red notification badges, no autoplay chains, no streak-guilt, no "who's online".
4. **Trust is visible**: The verification badge and the scholar or source name are always on the clip.
5. **Warm, not austere**: Soft curves, generous spacing, subtle geometric patterns used sparingly.

### Logo Direction
- Simple mark combining an open book or crescent shape with a leaf or light motif (suggesting growth and light).
- Works as a single-color app icon on a deep green square (`#0F5C4D`) with a cream mark (`#FAF6EC`).
- Avoid literal mosque silhouettes and avoid copying the crescent-and-star cliché.
- Wordmark in lowercase or title case in a rounded geometric sans (`Plus Jakarta Sans`), with an optional Arabic calligraphy lockup later.

---

## 3. Color Palette
Deep emerald green as the main color, warm gold as the accent, and soft cream as the background. Avoid red and bright orange for anything except real errors.

| Role | CSS Token | Light Mode | Dark Mode | Use |
| :--- | :--- | :--- | :--- | :--- |
| **Primary (emerald)** | `--color-primary` | `#0F5C4D` | `#4FB596` | Buttons, active icons, links |
| **Primary dark** | `--color-primary-dark` | `#0A4439` | `#2F8A70` | Pressed states, headers |
| **Accent (gold)** | `--color-accent` | `#D4A843` | `#E2BE62` | Verified badge, highlights, saved state |
| **Background** | `--color-background` | `#FAF6EC` | `#0C1512` | App background |
| **Surface** | `--color-surface` | `#FFFFFF` | `#14211C` | Cards, sheets, inputs |
| **Soft tint** | `--color-soft-tint` | `#E3EFE9` | `#1B2E27` | Chips, selected topics, dividers |
| **Text** | `--color-text` | `#1B2A26` | `#EAF2EE` | Main text |
| **Muted text** | `--color-text-muted` | `#5E6B66` | `#9DB0A8` | Captions, timestamps |
| **Success** | `--color-success` | `#2E7D5B` | `#5CC49A` | Approved, downloaded |
| **Error** | `--color-error` | `#B3261E` | `#F2877F` | Errors and rejected submissions only |

### Color Rules
- Use gold sparingly, for no more than 1–2 elements per screen.
- Video screens use a dark overlay so white text stays readable over any clip.
- Ship light and dark mode from day one.
- Ensure text and button contrast meets at least 4.5:1 WCAG AA.

---

## 4. Typography & UI Style

### Fonts (Google Fonts)
| Use | Font | Notes |
| :--- | :--- | :--- |
| **Headings & Brand** | `Plus Jakarta Sans` (SemiBold 600 / Bold 700) | Rounded, modern, friendly |
| **Body & UI** | `Inter` (Regular 400 / Medium 500) | Very readable at small sizes |
| **Arabic (ayat, duas, titles)** | `Amiri` or `Noto Naskh Arabic` | Larger than Latin text, generous line height |

### UI Style Rules
- **Corner Radius**: `16px` (`rounded-2xl`) on cards; `24px` (`rounded-3xl`) on sheets and buttons.
- **Sizing**: Minimum `16px` body text and `48px` tap targets.
- **Hierarchy**: One main action per screen in emerald. Secondary actions are outlined or text-only.
- **Video Layout**: Full-screen vertical (`9:16`), with controls on the right edge: like, comment, save, download, share.
- **Icons**: Rounded line icons, `24px`, single stroke weight (e.g. `lucide-react`). Filled gold icon for "saved".
- **Motion**: Subtle motion only — short fades and slides under `250ms`. No bouncing or confetti.
- **RTL Ready**: Logical properties / RTL support from the start for future Arabic & Urdu interfaces.
- **Geometric Pattern**: Light geometric pattern used as a background accent **only** on empty states, welcome header, and the "All caught up" screen.

---

## 5. MVP Features & Priorities

| Feature | What it does | Priority |
| :--- | :--- | :--- |
| **Sign up and login** | Email or Google sign-in, then pick 3+ topics of interest | **Must** |
| **Finite home feed** | Vertical full-screen clips, ~20 per session, ending with "All caught up" | **Must** |
| **Topic library** | Browse by topic (Quran, Prayer, Seerah, Character, Family, Fiqh basics, Duas, Ramadan); grid of clips | **Must** |
| **Video & lecture player** | Short clips + longer lectures; speed control, captions, resume where you left off | **Must** |
| **Likes** | Tap heart to like; count shown on clip | **Must** |
| **Comments** | Threaded comments with profanity filter, report, delete-own; toggleable per clip | **Must** |
| **Save & collections** | Save clips into named collections (like phone folders) | **Must** |
| **Download** | Download video file through browser (when creator allows); carries app & creator name | **Must** |
| **Share** | Share link to clip; opens app or simple web preview | **Must** |
| **Submit content** | Submit clip/link + source; enters review queue (`Pending`, `Approved`, `Rejected`) | **Must** |
| **Verified badge** | Gold badge on approved creators/sources; source name always shown | **Must** |
| **Report** | Report a clip or comment with a reason | **Must** |
| **Admin review queue** | Web page for team to approve, reject, or request changes with reasons | **Must** |
| **Creator profile** | Page with bio, verified status, and their clips | **Should** |
| **Follow creators** | Follow button and a Following tab | **Should** |
| **Search** | Search by title, speaker, and topic | **Should** |
| **Gentle reminders** | Opt-in daily reminder via browser notifications; no guilt messages | **Should** |
| **DMs, live streams, groups** | Heavy moderation load — wait until core is proven | **Later** |
| **Prayer times, Arabic UI, creator earnings** | Post-MVP expansion | **Later** |

---

## 6. Screens & Key Flows

Mobile-first PWA with 9 core screens (+ desktop responsive layout):
- **Mobile navigation**: Bottom bar with 4 tabs (`Home`, `Library`, `Saved`, `Profile`) + centered `Submit` button.
- **Desktop navigation (`1280px+`)**: Left sidebar (`240px`), centered `9:16` video feed column (`~420px`), and right comments column (`320px`).

### Screen Breakdown
1. **Welcome & Sign-up (`/welcome`)**: Cream background, faint top geometric pattern, book+leaf emerald logo, headline *"Scroll with benefit."*, subtext *"Verified Islamic reminders and lectures, nothing else."*, *"Continue with Google"* (emerald filled) & *"Continue with email"* (outlined).
2. **Choose Interests (`/onboarding`)**: *"What would you like to learn?"*, *"Pick at least 3."* Topic chips: Quran, Prayer, Seerah, Character, Family, Duas, Fiqh basics, Ramadan, Tafsir, Hadith, History, Youth. Disabled *"Continue"* until 3 selected.
3. **Home Feed (`/`)**: Full-screen vertical clip with dark bottom gradient, top `"Home"` label + `"4 of 20"` counter + search icon. Right action rail (like, comment, save in gold when active, download, share). Bottom-left verified creator info, caption, topic chip, thin progress bar.
4. **Comments Sheet**: Slide-up bottom sheet on mobile / right panel on desktop (`Comments (128)`), pinned creator comment, replies, report action, *"Add a respectful comment"* input.
5. **All Caught Up**: End-of-feed screen with geometric pattern, lantern/book illustration, *"You're all caught up, alhamdulillah."*, *"Open saved clips"*, *"Browse library"*, and *"Watch 10 more"*.
6. **Library (`/library`)**: Rounded search bar, 2-column (mobile) / 4-column (desktop) topic grid with clip counts, plus *"Popular this week"* vertical clip thumbnails.
7. **Saved (`/saved`)**: Segmented tabs (`Collections` and `Downloaded`). Collections folder cards with 4 mini thumbnails + `"New collection"`. Downloaded list with green `"Downloaded"` tag and re-download action.
8. **Submit Content (`/submit`)**: *"Share a benefit"*, upload/link dropzone, original speaker/source input, topic dropdown, optional note, permission checkbox, 24–48h review notice, *"Submit for review"*.
9. **Profile (`/profile`)**: Avatar, name, username, stats row (`Saved`, `Downloads`, `Submissions`), `"My submissions"` with status chips (`Pending` gold, `Approved` green, `Rejected` muted red + `"See reason"`), and settings list (Notifications, Dark mode toggle, Language, Privacy, Help, Log out).
10. **Admin Review Queue (`/admin/review`)**: Team moderation queue to approve, reject, or request changes on submissions with reasons.

---

## 7. Stitch Prompts Reference

### Master Prompt
> Design a responsive web app, mobile-first (primary layout 390px wide, plus a desktop layout 1280px wide), called "Barakah": a calm, focused social video app where every clip and lecture is verified Islamic content. Users watch short vertical clips, like, comment, save into collections, and download clips. The feed is finite and ends with an "All caught up" screen.
>
> Style: calm, warm, modern, trustworthy. Soft rounded corners (16px cards, 24px buttons and sheets). Generous spacing. No red notification badges.
>
> Colors (light mode): primary deep emerald #0F5C4D, primary dark #0A4439, accent gold #D4A843 (use sparingly, for the verified badge and saved state), background cream #FAF6EC, surface white #FFFFFF, soft tint #E3EFE9, text #1B2A26, muted text #5E6B66. Dark mode: background #0C1512, surface #14211C, primary #4FB596, accent #E2BE62, text #EAF2EE.
>
> Fonts: Plus Jakarta Sans for headings, Inter for body, Amiri for Arabic text.
>
> Icons: rounded line icons, 24px. On mobile: bottom navigation with four tabs (Home, Library, Saved, Profile) plus a centered Submit button. On desktop: a left sidebar with the same items, and the video feed centered in a column about 420px wide.
>
> Use a subtle geometric pattern only on empty and end-of-feed screens. Keep the interface uncluttered, one main action per screen.

### Screen Prompts
- **Screen 1 (Welcome)**: Welcome screen for Barakah. Cream background with a faint geometric pattern at the top. Centered logo mark (open book with a leaf, in emerald) and the wordmark "Barakah". Headline: "Scroll with benefit." Subtext: "Verified Islamic reminders and lectures, nothing else." Two buttons: "Continue with Google" (emerald, filled) and "Continue with email" (outlined). Small text at the bottom: "By continuing you agree to our Terms and Privacy Policy."
- **Screen 2 (Choose interests)**: Onboarding screen "What would you like to learn?" with subtext "Pick at least 3." A wrap layout of selectable topic chips: Quran, Prayer, Seerah, Character, Family, Duas, Fiqh basics, Ramadan, Tafsir, Hadith, History, Youth. Selected chips use soft tint background with an emerald border and a check icon. A full-width emerald "Continue" button at the bottom that is disabled until 3 chips are selected. Progress dots at the top.
- **Screen 3 (Home feed)**: Full-screen vertical video feed screen showing a clip with a dark gradient overlay at the bottom. Top: small "Home" label and a search icon. Right edge action rail, stacked vertically: heart (like) with count, comment bubble with count, bookmark (save, gold when saved), download arrow, share arrow. Bottom left: creator avatar with a small gold verified badge, creator name, a one-line caption, and a topic chip (e.g. "Prayer"). A thin progress bar for the clip above the bottom navigation. A small counter at the top right: "4 of 20". Bottom navigation bar with Home active.
- **Screen 4 (Comments sheet)**: Bottom sheet over the video feed titled "Comments (128)", with a close button. List of comments: avatar, name, time, text, a small heart with count, and a "Reply" link. Pinned top comment from the creator with a verified badge. A text field at the bottom: "Add a respectful comment" with a send button in emerald. A small "Report" in each comment's overflow menu. Rounded top corners, white surface.
- **Screen 5 (All caught up)**: End-of-feed screen. Cream background with a soft geometric pattern. A calm illustration of a lantern or open book in emerald and gold. Headline: "You're all caught up, alhamdulillah." Subtext: "You've watched 20 clips today. Come back later, or revisit what you saved." Two buttons: "Open saved clips" (emerald, filled) and "Browse library" (outlined). A text link: "Watch 10 more".
- **Screen 6 (Library)**: Library screen. Title "Library" and a rounded search bar. A 2-column grid of topic cards, each with a soft tint background, a line icon, the topic name and the number of clips (Quran, Prayer, Seerah, Character, Family, Duas, Fiqh basics, Ramadan). Below it, a horizontal row "Popular this week" with 3 vertical clip thumbnails with titles and a gold verified badge. Bottom navigation with Library active.
- **Screen 7 (Saved)**: Saved screen with two segmented tabs: "Collections" and "Downloaded". Collections tab: a grid of folder cards each with 4 mini thumbnails, a name (e.g. "Reminders for Fajr", "Quran reflections") and the clip count; a "New collection" card with a plus. Downloaded tab: list of clips you downloaded with thumbnail, title, date, and a "Downloaded" tag in green, plus a re-download button. Bottom navigation with Saved active.
- **Screen 8 (Submit content)**: Submit screen titled "Share a benefit". Subtext: "Everything is reviewed by our team before it appears." Fields: a link or upload area with dashed border, "Original speaker or source" text field, topic dropdown, optional note, and a checkbox "I have permission to share this content". Info box in soft tint: "Review usually takes 24 to 48 hours." A full-width emerald "Submit for review" button.
- **Screen 9 (Profile)**: Profile screen. Avatar, name, username, and a small stats row (Saved, Downloads, Submissions). Section "My submissions" listing 3 items with status chips: Pending (soft gold), Approved (green), Rejected (muted red with a "See reason" link). Settings list below: Notifications, Dark mode toggle, Language, Privacy, Help, Log out. Bottom navigation with Profile active.
- **Screen 10 (Desktop home feed - 1280px)**: Desktop version of the Barakah home feed. Left sidebar (240px) with the logo, nav items Home, Library, Saved, Profile, and an emerald "Submit" button. Center: a vertical video clip in a 9:16 column about 420px wide with rounded corners, the creator name, verified gold badge, caption and topic chip overlaid at the bottom. Next to the video, a vertical action rail: like with count, comment with count, save, download, share. Right column (320px): the comments panel for the current clip, with an input field at the bottom. Cream background, a small "4 of 20" counter at the top of the feed.
- **Screen 11 (Desktop library - 1280px)**: Desktop version of the Barakah library. Same left sidebar with Library active. Main area: title "Library", a wide rounded search bar, then a 4-column grid of topic cards (soft tint background, line icon, topic name, clip count). Below, a section "Popular this week" with a row of 5 vertical clip thumbnails with titles and gold verified badges. Cream background, generous spacing.
