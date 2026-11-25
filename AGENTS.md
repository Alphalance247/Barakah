# Barakah — Workspace Agent Rules & Knowledge Base Pointer

Always consult [KNOWLEDGE_BASE.md](./KNOWLEDGE_BASE.md) for the authoritative product, brand, color, typography, and feature specification of **Barakah** (a calm, verified Islamic short-video and lecture PWA).

## Key Design & Architecture Constraints
1. **Frontend Location**: `frontend/` (Next.js App Router, TypeScript, Tailwind CSS).
2. **Design Philosophy**:
   - **Finite by design**: The home feed ends after ~20 clips with a calm *"You're all caught up, alhamdulillah"* screen.
   - **No dark patterns**: Never use red notification badges, streak-guilt, autoplay chains, or "who's online" indicators.
   - **Trust is visible**: Every clip displays its topic chip, source/scholar name, and gold verified badge (`#D4A843` light / `#E2BE62` dark).
3. **Color Tokens**:
   - Light mode: Primary emerald `#0F5C4D`, Primary dark `#0A4439`, Accent gold `#D4A843` (sparingly, max 1-2 elements per screen), Background cream `#FAF6EC`, Surface `#FFFFFF`, Soft tint `#E3EFE9`, Text `#1B2A26`, Muted text `#5E6B66`, Success `#2E7D5B`, Error `#B3261E`.
   - Dark mode: Primary `#4FB596`, Primary dark `#2F8A70`, Accent gold `#E2BE62`, Background `#0C1512`, Surface `#14211C`, Soft tint `#1B2E27`, Text `#EAF2EE`, Muted text `#9DB0A8`, Success `#5CC49A`, Error `#F2877F`.
4. **Typography & Geometry**:
   - Headings/Brand: `Plus Jakarta Sans` (SemiBold/Bold).
   - Body/UI: `Inter` (Regular/Medium), minimum `16px` body text.
   - Arabic: `Amiri` or `Noto Naskh Arabic` with generous line-height.
   - Radii: `16px` on cards, `24px` on buttons and bottom sheets. Minimum `48px` tap targets.
   - Subtle motion only (`< 250ms` fade/slide). Built RTL-ready from the start.
