# UITS Event Raiders — Roles, Privileges & Website Features

This document provides a complete reference of user roles, access-control privileges (both UI and Supabase RLS/RPC), and all features of the **UITS Event Raiders** web application.

---

## 1. User Roles & Resolution

The application defines four access levels:

| Role | Identifier | Description |
| :--- | :--- | :--- |
| **Guest (Anonymous)** | *(unauthenticated)* | Public visitor without an active Supabase session. |
| **Member** | `user` | Authenticated community member (default role for any logged-in user). |
| **Moderator** | `mod` | Trusted staff reviewer who can moderate submissions and community writeups. |
| **Admin** | `admin` | Full guild administrator with all moderator privileges plus role and user management. |

### How Roles Are Resolved
1. **Database (`public.event_roles`):** On login (`app.js`, `writeups.js`), the client queries `public.event_roles` for the user's `role` (`'admin' | 'mod' | 'user'`).
2. **Profile Tag Fallback (`profiles.project_tags`):** If no row exists in `event_roles`, both the client (`app.js`, `writeups.js`) and PostgreSQL helper functions (`is_event_admin()`, `is_event_staff()` in `doc/db/event_raids_schema.sql`) fall back to `profiles.project_tags`:
   - `events_admin` or `admin` → `admin`
   - `events_mod` or `mod` → `mod`
   - Otherwise → `user`
3. **Initial Admin Assignment:** Admins cannot be promoted or demoted through the UI; initial admin roles are assigned directly in SQL (`public.event_roles`).

---

## 2. Role Privilege Matrix

### A. Frontend UI & Workflow Privileges

| Feature / Action | Guest | Member (`user`) | Moderator (`mod`) | Admin (`admin`) |
| :--- | :---: | :---: | :---: | :---: |
| Browse `#home`, `#raids`, `#notes`, `#join`, `#learn-more` | Yes | Yes | Yes | Yes |
| View Raid Details, Calendar, Type Filters, Past Raids Toggle | Yes | Yes | Yes | Yes |
| Read Markdown notes (`render.html`) & public writeups (`writeups.html`) | Yes | Yes | Yes | Yes |
| Sign in / Sign up (Email + Password or Google OAuth) | Yes | — | — | — |
| Open Guild Dashboard (`#dashboard-modal`) & view own submission history | No | Yes | Yes | Yes |
| Propose new events / suggest edits via Form or JSON (`#event-form-modal`) | No | Yes | Yes | Yes |
| Create, edit, and delete **own** event writeups (`#writeup-cms-modal`, `writeups.html`) | No | Yes | Yes | Yes |
| View pending review badge count (`updateStaffBadgeCount()`) | No | No | Yes | Yes |
| Open **Review Submissions** (`#dash-review-btn` / `#review-dashboard-modal`) | No | No | Yes | Yes |
| Approve / reject proposals & export `raids.json` from Review Dashboard | No | No | Yes | Yes |
| Edit or delete **any user's** event writeups (`writeups.html`) | No | No | Yes | Yes |
| Open **Manage Moderators** (`#dash-mods-btn` / `#mod-management-modal`) | No | No | No | Yes |
| Search all community members & appoint/revoke `mod` roles (`toggleModRole()`) | No | No | No | Yes |

### B. Backend Database (Supabase RLS & RPC) Privileges

Defined in `doc/db/event_raids_schema.sql`:

| Table / View / RPC | Guest (`anon`) | Member (`user`) | Moderator (`mod`) | Admin (`admin`) |
| :--- | :--- | :--- | :--- | :--- |
| `public_approved_submissions` (View) | `SELECT` (PII stripped) | `SELECT` (PII stripped) | `SELECT` (PII stripped) | `SELECT` (PII stripped) |
| `public_event_writeups` (View) | `SELECT` (PII stripped) | `SELECT` (PII stripped) | `SELECT` (PII stripped) | `SELECT` (PII stripped) |
| `event_submissions` (Table) | No access | `INSERT` own (`status = 'pending'`, no reviewer fields); `SELECT` own rows | `SELECT` & `UPDATE` **all** rows (via `is_event_staff`) | `SELECT` & `UPDATE` **all** rows (via `is_event_staff`) |
| `event_writeups` (Table) | No access | `INSERT` own; `SELECT`/`UPDATE`/`DELETE` **own** rows | `SELECT`/`UPDATE`/`DELETE` **all** rows (via `is_event_staff`) | `SELECT`/`UPDATE`/`DELETE` **all** rows (via `is_event_staff`) |
| `event_roles` (Table) | No access | `SELECT` **own** row only | `SELECT` **own** row only | `SELECT`/`INSERT`/`UPDATE`/`DELETE` **all** rows (via `is_event_admin`) |
| `get_event_community_users()` (RPC) | Revoked | Denied | Denied | Allowed (lists all community profiles) |

> **Note:** Sanitized public views (`public_approved_submissions` and `public_event_writeups`) omit contributor PII such as `user_email`, `reviewer_email`, `author_email`, and `author_student_id`.

---

## 3. Website Features

### 1. Single Page Application (SPA) & Routing (`index.html`, `app.js`, `pages.js`)
- **Hash Routing:** Supports `#home`, `#raids`, `#notes`, `#join`, and `#learn-more` (with legacy `#past-raids` normalized to `#raids`), preserving browser back/forward history.
- **Deep Linking:**
  - `#raid-<N>` routes to `#raids`, resets active category filters, automatically unhides past raids if needed, scrolls to the target card (`scroll-margin-top: 100px`), and plays a 2.1s highlight pulse animation.
  - `#note-<id>` routes to `#notes` and smooth-scrolls/highlights the target note card.
- **Responsive Navigation:** Desktop top navbar and mobile navigation controls, including dedicated desktop (`#desktop-auth-btn`) and mobile (`#mobile-auth-btn`) authentication buttons.

### 2. Raid Campaigns & Discovery (`pages.js`, `raids.json`)
- **Compact Raid Cards:** Displays date range, status badge, category type tag, selectable title (with drag/double-click guards), bottom-right venue badge, authenticated **Edit** shortcut, and a protruding top-right **Copy Link** button.
- **Expanded Raid Details Modal (`#raid-details-modal`):** Uses a FLIP expand/minimize animation from the clicked card to display full descriptions, venue, fees, dynamic registration deadlines (`RegEndDate` compared against the system clock, showing `(Closed)` or active countdown styling), collapsible multi-day schedule drawers (`<details class="schedule-dropdown">`), resource/`View Notes` links, **Add Writeup**, **Copy Link**, and **Copy Details** (formatted for WhatsApp/Discord).
- **Past Raids Toggle & Auto-Unhide:** Past campaigns are hidden by default (`showPastRaids = false`) and controlled via synchronized inline (`#toggle-past-raids-btn`) and floating (`#floating-past-raids-btn`) eye toggle buttons.
- **Type Filtering & JSON Export:** Custom dropdown (`#filter-type-btn`) filters across 8 categories (`Hackathons`, `Contests`, `Conferences / Webinars`, `Congress`, `Bug Bounties / CTF`, `Expos / Fairs`, `Idea & Bizcomps`, `Olympiad / Carnival`), paired with a direct **Download `raids.json`** button.
- **Interactive Campaign Calendar:** Opens to the current month, highlights raid start dates, shows overlap counts, grays out past-only dates, and provides a clickable day-event overlay that deep-links to `#raid-<N>`.
- **Venue Corner Badges & Maps:** Distinguishes `Online` pills, static Dhaka location pin icons (linking to Google Maps), and animated `OutsideDhaka` badges alternating between `~~Dhaka~~` and a location pin icon.

### 3. Shareable Link Previews (`raids/<N>.html`, `404.html`)
- **Static Open Graph & Twitter Cards:** `.github/scripts/generate-raid-previews.js` generates per-raid HTML pages (`raids/<N>.html`) with rich Open Graph / Twitter Card metadata and an instant redirect to `../#raid-<N>`.
- **Fallback Redirector:** Root `404.html` gracefully redirects `/raids/<N>.html` paths for newly approved database raids before CI static generation completes.

### 4. Event Notes Hub, Markdown Reader & Writeups CMS
- **Event Notes Hub (`#notes`):** Loads curated guides from `notes.json` (`doc/notes/*.md`), cross-references `public.event_writeups` to show **`View Writeups (N)`** buttons beside **`View Notes`** (or synthesizes **Community Writeups** cards), and provides protruding **Copy Link** buttons (`#note-<id>`).
- **Markdown Reader (`render.html`, `render.js`, `css/render.css`):** Renders local Markdown with `marked.js`, `DOMPurify`, `highlight.js` code highlighting, `KaTeX` math, strict-mode `Mermaid` diagrams, a slide-out Table of Contents (`h1`–`h4`), and YAML front matter tag search.
- **Writeup CMS Modal (`#writeup-cms-modal`):** Accessible from `#notes`, the Guild Dashboard, and `#raid-details-modal`. Enforces listed-event eligibility and provides debounced `localStorage` draft auto-saving (`ev_writeup_drafts_<uid>`).
- **Dedicated Writeups Compilation Page (`writeups.html`, `writeups.js`, `css/writeups.css`):** Displays community writeups in single-open accordion cards filterable by raid (`?raid=<N>`) and author, with auto-minimizing header banner, individual **Copy Text** buttons, inline edit/delete for authors and staff (with edit-draft auto-save), and **Copy Markdown Draft** / **Download Draft `.md`** export when filtered by event.

### 5. Guild Dashboard, Proposals & Staff Moderation (`app.js`, `index.html`)
- **Authentication:** Email/password and Google OAuth via central Supabase (`env-config.js`), plus a one-time dismissable first-visit login toast.
- **Sequential Single-Modal Stack:** Opening Proposal, Writeup CMS, Review Dashboard, or Moderator Management from `#dashboard-modal` hides the dashboard on a stack (`modalHistoryStack`) and restores it when the child modal closes; pressing `Escape`, clicking the backdrop, or closing `#dashboard-modal` exits all modals.
- **Event Proposal Modal (`#event-form-modal`):** Supports **Form Mode** (with sub-events and custom links repeaters) and **Paste JSON Block** mode with live syntax validation and bidirectional sync.
- **Review Dashboard (`#review-dashboard-modal`):** Staff can filter pending/approved/rejected proposals, inspect side-by-side diffs, approve/reject with review notes, and export canonical `raids.json`.
- **Moderator Management (`#mod-management-modal`):** Admin-only directory searchable by name, student ID, or email to appoint or revoke `mod` roles.

### 6. Theme, Caching, Alerts & Web Push
- **Unified Dual Theme:** Dark Mode (default) and Light Mode (`.light-theme`) persisted in `localStorage` and synchronized across `index.html`, `render.html`, and `writeups.html`.
- **Cache-First Sync (`tracker.json`):** Fetches `tracker.json` with `{ cache: 'no-cache' }` on load and invalidates/reloads `raids.json`, `notes.json`, and writeups whenever remote counts or timestamps change.
- **Deadline Alerts & Web Push:** Triggers glassmorphic toast notifications 1 day before `regEndDate` (deduplicated in `localStorage`) and integrates OneSignal Web Push (`OneSignalSDKWorker.js`).

### 7. Onboarding, GitOps Sync & RSS Syndication
- **Step-by-Step Onboarding (`#join`):** Guides students through guild registration, Student ID verification, and joining the official WhatsApp group.
- **RSS 2.0 Feed (`feed.xml`):** Compiled by `.github/scripts/generate-rss.js` with `<link rel="alternate" type="application/rss+xml">` auto-discovery in `index.html`.
- **Automated CI/CD & GitOps Pipelines:**
  - `sync-database-raids.yml`: Bidirectional sync between `public.event_submissions` and `raids.json` (triggered via `pg_net` + Supabase Vault webhooks, schedule, or manual dispatch).
  - `sync-writeups.yml`: Exports `public.event_writeups` to `doc/writeups/raid-<N>.md`.
  - `notify.yml`: Runs `sync-git-to-supabase.js`, `generate-rss.js`, and `send-push.js` on `raids.json` pushes and daily at `06:00 UTC`.
  - `deploy-pages.yml`: Generates raid preview pages and deploys to GitHub Pages.
