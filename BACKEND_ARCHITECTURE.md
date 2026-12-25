# Barakah — Python (Django) Backend Architecture & Engineering Guide

This document defines the production backend architecture, domain rules, security standards, and API contracts for **Barakah** (`backend/`), paired with our Next.js 16 frontend (`frontend/`).

---

## 1. Core Domain & Product Rules Enforced by the Backend
1. **Finite Daily Feed & Fajr Reset (`apps/feed/`)**:
   - Every user has a `daily_watch_limit` (`20`, `30`, or `50` clips/day; default `20`).
   - A `DailyWatchSession` record tracks how many clips a user has watched during the current Fajr-to-Fajr cycle.
   - Once `watched_count >= daily_watch_limit` (plus any explicit `+10` extension), the feed endpoint returns `is_caught_up: true`, prompting the frontend's *"You're all caught up, alhamdulillah"* screen.
2. **Strict 2-Minute (120-Second) Clip Cap (`apps/content/`)**:
   - Short vertical clips (`format = "REEL"`) are validated so `duration_seconds <= 120` (`02:00`), with client-side automatic trimming on uploads exceeding 2 minutes.
3. **Sacred Content Verification State Machine (`apps/content/`)**:
   - Every uploaded clip, photo post, or lecture link enters a moderation pipeline:
     - `DRAFT` → `PENDING` (Automated Sacred Verification & Scholar Review Queue) → `APPROVED` or `REJECTED` (with `rejection_reason`).
   - Only `APPROVED` content is served on public `Explore` feeds and the `Topic Library`.
4. **Respectful Discourse & Sanctity (`apps/interactions/`)**:
   - Creators can toggle `allow_tadabbur` (comments) per clip.
   - Verified scholars can pin an opening reflection comment (`is_pinned = True`).
   - All comments run through server-side profanity and adab validation and can be reported via `CommentReport`.

---

## 2. Technology Stack
- **Language & Framework**: Python 3.12+ & Django 5.1+
- **API Layer**: **Django Ninja** (`django-ninja`) — Pydantic v2 schemas, async-ready, automatic OpenAPI/Swagger docs at `/api/v1/docs`, and strict type validation that maps 1:1 to TypeScript interfaces in `frontend/src/types/`.
- **Database**: PostgreSQL 16 in production (`psycopg[binary]`), with zero-config SQLite fallback in local development (`config.settings.local`).
- **Security & Auth**:
  - **Argon2id** password hashing (`Argon2PasswordHasher` as default).
  - **HttpOnly + Secure + SameSite=Lax** session/JWT cookies + CSRF protection for browser requests.
  - Strict CORS allowlist (`django-cors-headers`) locked to `http://localhost:3000` in dev and the production PWA domain.
  - Role-Based Access Control (`USER`, `SCHOLAR`, `MODERATOR`).
- **Media Storage**:
  - Local `media/` serving in development.
  - S3 / Cloudflare R2 pre-signed direct upload URLs (`django-storages` + `boto3`) in production so large video uploads never block API workers.

---

## 3. Directory Structure (`backend/`)

```text
backend/
├── manage.py
├── requirements.txt
├── .env.example
├── .gitignore
├── config/                         # Project configuration & root routing
│   ├── __init__.py
│   ├── asgi.py
│   ├── wsgi.py
│   ├── urls.py                     # Mounts /admin/ and /api/v1/
│   ├── api.py                      # Root Django Ninja API v1 instance & routers
│   └── settings/
│       ├── __init__.py
│       ├── base.py                 # Shared settings, Argon2, apps, middleware
│       ├── local.py                # Local dev settings (DEBUG=True, SQLite/Postgres, CORS)
│       └── production.py           # Hardened production settings (HSTS, SSL, S3/R2)
└── apps/
    ├── __init__.py
    ├── common/                     # Shared base models (UUIDModel, TimeStampedModel), permissions, validators
    │   ├── __init__.py
    │   ├── models.py
    │   └── validators.py           # Profanity & 120s clip duration validators
    ├── accounts/                   # Custom User, Scholar profiles, Follows, Daily Watch Limit
    │   ├── __init__.py
    │   ├── apps.py
    │   ├── models.py               # User, CreatorFollow
    │   ├── admin.py
    │   ├── schemas.py
    │   └── api.py                  # /api/v1/auth/* & /api/v1/profiles/*
    ├── content/                    # Topics, Clips/Posts/Lectures, 2-step Upload & Verification Queue
    │   ├── __init__.py
    │   ├── apps.py
    │   ├── models.py               # Topic, Clip, ClipMediaAsset
    │   ├── admin.py                # Sacred Verification Queue Admin (Approve/Reject actions)
    │   ├── schemas.py
    │   └── api.py                  # /api/v1/content/* & /api/v1/library/*
    ├── feed/                       # Finite Daily Feed (Explore & Following) + Fajr Session Quota
    │   ├── __init__.py
    │   ├── apps.py
    │   ├── models.py               # DailyWatchSession
    │   ├── schemas.py
    │   └── api.py                  # /api/v1/feed/*
    └── interactions/               # Likes, Threaded Comments, Reports, Saved Collections & Reminders
        ├── __init__.py
        ├── apps.py
        ├── models.py               # ClipLike, Comment, CommentLike, CommentReport, Collection, SavedClip
        ├── admin.py
        ├── schemas.py
        └── api.py                  # /api/v1/interactions/* & /api/v1/saved/*
```

---

## 4. API Endpoints Map (`/api/v1/`)

| Area | Endpoint | Method | Purpose | Frontend Consumer |
| :--- | :--- | :--- | :--- | :--- |
| **Health** | `/api/v1/health` | `GET` | Health & Fajr reset cycle status | System check |
| **Auth** | `/api/v1/auth/signup` | `POST` | Register (`full_name`, `email`, `password`, `country`) | `/auth` (`AuthForm.tsx`) |
| **Auth** | `/api/v1/auth/login` | `POST` | Email/password login (`HttpOnly` cookie / token) | `/auth` (`AuthForm.tsx`) |
| **Auth** | `/api/v1/auth/onboarding-topics` | `PUT` | Save selected topic slugs ($\ge 3$ topics) | `/onboarding` (`InterestSelector.tsx`) |
| **Profiles** | `/api/v1/profiles/me` | `GET/PATCH` | Current user profile, stats, & `daily_watch_limit` (`20`/`30`/`50`) | `/profile` (`ProfileView.tsx`) |
| **Profiles** | `/api/v1/profiles/creators/{username}` | `GET` | Public Creator Profile, bento stats, & filtered media grid | `/creator/[username]` (`PublicProfileView.tsx`) |
| **Profiles** | `/api/v1/profiles/creators/{username}/follow` | `POST` | Toggle follow & lecture notification bell | `HomeFeedView.tsx`, `PublicProfileView.tsx` |
| **Feed** | `/api/v1/feed/` | `GET` | Finite daily feed (`tab=explore\|following`), quota & `is_caught_up` | `/feed` (`HomeFeedView.tsx`) |
| **Feed** | `/api/v1/feed/watch` | `POST` | Record watched clip & increment daily Fajr counter | `/feed` (`HomeFeedView.tsx`) |
| **Feed** | `/api/v1/feed/extend` | `POST` | Extend today's watch limit by `+10` clips | `/caught-up` (`AllCaughtUpView.tsx`) |
| **Content** | `/api/v1/content/submit` | `POST` | 2-Step Upload submission (Media + Islamic references + toggles) | `/submit` (`SubmitClipForm.tsx`) |
| **Library** | `/api/v1/library/` | `GET` | Search & filter popular clips, 3-col explore reels, & Adhkar audio | `/library` (`LibraryView.tsx`) |
| **Interactions** | `/api/v1/interactions/clips/{id}/like` | `POST` | Toggle clip heart like | `/feed` (`HomeFeedView.tsx`) |
| **Interactions** | `/api/v1/interactions/clips/{id}/comments` | `GET/POST` | List/post comments (pinned scholar comment first, profanity check) | `/feed` (`CommentsSheet.tsx`) |
| **Saved** | `/api/v1/saved/` | `GET/POST` | Collections carousel, Fajr reflection reminders, & saved reels grid | `/saved` (`SavedView.tsx`) |

---

## 5. Quick Start Commands (For Next Session)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py makemigrations accounts content feed interactions
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 8000
```
- **Interactive Swagger / OpenAPI Docs**: `http://localhost:8000/api/v1/docs`
- **Sacred Verification Admin Portal**: `http://localhost:8000/admin/`
