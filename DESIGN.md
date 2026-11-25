---
name: Barakah
colors:
  surface: '#ecfdf7'
  surface-dim: '#cdded7'
  surface-bright: '#ecfdf7'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#e6f8f1'
  surface-container: '#e0f2eb'
  surface-container-high: '#dbece5'
  surface-container-highest: '#d5e6e0'
  on-surface: '#0f1e1b'
  on-surface-variant: '#3f4945'
  inverse-surface: '#24332f'
  inverse-on-surface: '#e3f5ee'
  outline: '#6f7975'
  outline-variant: '#bfc9c4'
  surface-tint: '#22695a'
  primary: '#004337'
  on-primary: '#ffffff'
  primary-container: '#0f5c4d'
  on-primary-container: '#8ed2bf'
  inverse-primary: '#8fd4c1'
  secondary: '#795900'
  on-secondary: '#ffffff'
  secondary-container: '#fece65'
  on-secondary-container: '#755700'
  tertiary: '#00442c'
  on-tertiary: '#ffffff'
  tertiary-container: '#005e3f'
  on-tertiary-container: '#87d5ad'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#abf0dc'
  primary-fixed-dim: '#8fd4c1'
  on-primary-fixed: '#002019'
  on-primary-fixed-variant: '#005143'
  secondary-fixed: '#ffdf9f'
  secondary-fixed-dim: '#eec058'
  on-secondary-fixed: '#261a00'
  on-secondary-fixed-variant: '#5b4300'
  tertiary-fixed: '#a4f3ca'
  tertiary-fixed-dim: '#88d6af'
  on-tertiary-fixed: '#002113'
  on-tertiary-fixed-variant: '#005236'
  background: '#ecfdf7'
  on-background: '#0f1e1b'
  surface-variant: '#d5e6e0'
typography:
  headline-xl:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 26px
    fontWeight: '700'
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
    letterSpacing: 0.02em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-mobile: 0.75rem
  margin: 1.25rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system establishes an intentional sanctuary within the digital space. Built for a contemporary Islamic short-form video and scholarly lecture platform, the visual language balances the fluid dynamism of top-tier mobile media feeds with the contemplative stillness of sacred study.

The aesthetic fuses **Warm Contemporary Minimalism** with refined heritage accents. It directly opposes the overstimulating, dopamine-fueled mechanics of modern short-video platforms:
- **No engineered urgency:** Timers, streak alerts, and aggressive red notification badges are eliminated.
- **Organic Serenity:** Natural parchment-like warmth over sterile laboratory grays.
- **Scholarly Dignity:** Generous spatial margins, high typographic clarity, and restrained embellishments allow lectures, recitation clips, and reflections to command deep attention without visual static.

## Colors

The palette is rooted in botanical and classical architectural notes: deep evergreen groves, warm antique paper, and subtle leaf-gilded gold accents.

### Color Tokens & Roles
- **Primary (`#0F5C4D` - Deep Emerald):** Foundational anchor for primary action buttons, selected tab icons, navigational active states, and emphasis rules.
- **Primary Pressed/Dark (`#0A4439`):** Interactive tap states, dark-theme headers, and high-contrast video scrims.
- **Secondary / Accent (`#D4A843` - Warm Gold):** Reserved strictly for moments of honor and distinction—scholar verification checks, saved/bookmarked active indicators, and active playback scrub highlights. Never overused for general brand fills.
- **Tertiary / Success (`#2E7D5B` - Islamic Forest Green):** Positive affirmations, downloaded states, and completion milestones.
- **Canvas / Background (`#ECFDF7` Stitch Mint Canvas / `#FAF6EC` Soft Cream):** Application background.
- **Surface (`#FFFFFF` - Clean White):** Elevated media cards, bottom sheets, search overlays, and text inputs.
- **Soft Tint (`#E3EFE9` / `#E0F2EB` - Mint Mist):** Pill tag backgrounds, active topic chips, unread track backdrops, and soft contextual highlights.
- **Text Primary (`#0F1E1B` / `#1B2A26` - Deep Forest Charcoal):** Maximum contrast reading token, providing softer visual fatigue than `#000000`.
- **Text Muted (`#3F4945` / `#5E6B66` - Sage Slate):** Secondary labels, metadata timestamps, category descriptors, and inactive tab labels.
- **Destructive / Error (`#BA1A1A` / `#B3261E` - Muted Brick):** Deletion alerts, reporting flags, and form validation alerts.
