<!--
  tags: documentation, architecture, spa, routing, theme-engine, changelog, events
  -->

# UITS Event Raiders - Project Documentation

Welcome to the technical documentation of the **UITS Event Raiders** Single Page Application (SPA). This document outlines the initiative's context, the project's technical architecture, component design, and its version change history.

> [!IMPORTANT]
> **JavaScript Code Learning Guide:**
> A comprehensive walkthrough of the portal's client-side JavaScript engine is available in **[learning.md](render.html?file=learning.md)** / **[github/learning.md](learning.md)**. This guide details each module's execution flow and its direct front-end user experience (UX) impact.

Repository: https://github.com/oU1TS/events

---

## 1. Initiative Context
The **UITS Event Raiders** is a community-driven initiative organized by the **oU1TS Community**. 
* **Core Purpose:** Share news about academic, tech, and cultural events (hackathons, programming contests, workshops) and gather groups of interested students to attend and compete together.
* **Official Pages:** 
  * [Facebook Guild Page](https://tinyurl.com/bdhsf7b4)
  * [oU1TS Community Project](https://ou1ts.github.io/)
  * [Events Web Portal](https://ou1ts.github.io/events)

---

## 2. Technical Architecture & File Structure
The project is built entirely on raw, lightweight, and modern web standards: **HTML5, CSS3, and Vanilla JavaScript (ES6+)**. It is structured for zero build-time overhead and rapid loading.

```
events/
├── .github/
│   ├── scripts/
│   │   ├── generate-article-pages.js # Static SEO HTML generator for notes/*.html, writeups/*.html, notes/index.html & sitemap.xml
│   │   ├── generate-raid-previews.js # Static Open Graph & Twitter link preview page generator (active raids/*.html)
│   │   ├── generate-rss.js          # Automated RSS 2.0 feed generator script
│   │   ├── send-push.js             # OneSignal REST API automated Node.js dispatch script
│   │   ├── sync-git-to-supabase.js  # Seeds Git raids.json updates into Supabase submissions table
│   │   ├── sync-notes-to-git.js     # Saves Admin/Mod Supabase event_notes into doc/notes/ and notes.json
│   │   ├── sync-supabase-to-git.js  # Fetches approved Supabase proposals & merges into raids.json
│   │   └── sync-writeups-to-git.js  # Saves Supabase event_writeups into doc/writeups/ and notes.json
│   └── workflows/
│       ├── deploy-pages.yml         # Automated GitHub Pages build & deployment pipeline
│       ├── notify.yml               # GHA event notification, RSS compilation & deadline alert pipeline
│       ├── sync-database-raids.yml  # Bidirectional GitOps sync pipeline (cron, dispatch, manual)
│       ├── sync-notes.yml           # Automated Supabase event_notes -> doc/notes/ & notes.json sync pipeline
│       └── sync-writeups.yml        # Automated Supabase event_writeups -> doc/writeups/ & notes.json sync pipeline
├── .nojekyll                     # Disables Jekyll processing on GitHub Pages
├── 404.html                     # Fallback SPA redirector for unsynced /raids/<N>.html paths
├── env-config.js                # Central Supabase project URL & public anon key configuration
├── feed.xml                     # Live RSS 2.0 XML syndication feed
├── index.html                   # Main SPA layout and templates (with OneSignal SDK injection & RSS discovery)
├── pages.js                     # Separated SPA page controllers & renderers (#raids, #notes, calendar, filters)
├── writeups.html                # Dedicated temporary event writeups & author compilation page
├── writeups.js                  # Writeups page controller, author filter, local draft auto-save & MD compiler
├── style.css                    # Global stylesheet, design system, modals, and custom toast notification CSS
├── app.js                       # Core SPA router, theme controller, caching validation, notifications & auth/CMS/dashboard
├── OneSignalSDKWorker.js        # OneSignal background push message registration service worker
├── tracker.json                 # Metadata synchronization tracking registry
├── learning.md                  # Comprehensive JS code learning guide
├── notes.json                   # Dynamic data file cataloging event delegation notes & guides
├── raids.json                   # Dynamic data file storing past and upcoming event lists
├── raids/                       # Auto-generated static Open Graph preview & redirect pages (active raids/<N>.html only)
├── robots.txt                   # Search engine crawler policy & sitemap discovery pointer
├── render.html                  # Local Markdown document rendering viewer
├── render.js                    # Markdown parser controller, YAML front matter tag search & theme syncing
├── documentation.md             # Detailed project documentation and architecture specs
├── LICENSE                      # Repository license
├── README.md                    # Quick-start project readme
├── css/
│   ├── render.css               # Markdown viewer stylesheet (KaTeX/Highlight/TOC)
│   └── writeups.css             # Dedicated event writeups compilation page stylesheet
└── doc/
    ├── db/
    │   ├── event_raids_schema.sql       # Supabase schema & RLS policies (roles, submissions, writeups)
    │   └── gitops_two_way_sync_guide.md # PostgreSQL pg_net webhook & GitOps sync setup guide
    ├── files/                   # Event PDFs, certificates, proposals & community assets
    ├── idea/
    │   └── Website-Prompt-for-Event-Raiders.md   # Initial specs
    ├── logic/
    │   └── 1. endDate in raids.json.md           # Date evaluation logic notes
    ├── notes/                   # Curated Markdown event delegation notes & directories
    │   ├── MarXcellence-2026.md
    │   ├── amd-dev-hackathon-2026.md
    │   ├── competitions.md
    │   ├── event_trackers_directory.md
    │   ├── numo26.md
    │   ├── phoenix-summit-2026.md
    │   ├── touchGrass26.md
    │   └── transcripts/
    └── prompts/                 # Serialized AI session logs, plans, walkthroughs & transcripts
```

---

## 3. Core Feature Details

### A. SPA Hash Routing & Modular Page Architecture
* **Modular Separation:** `app.js` serves as the core SPA controller (theme engine, hash routing, mobile navigation, cache validation & toast alerts, Supabase authentication, event proposals, review dashboard, and writeup CMS) and initializes `window.EventRaidersPages` from [`pages.js`](pages.js), which owns `#raids` and `#notes` data loading, filtering, rendering, the calendar modal, and the raid details modal.
* **How Routing Works:** The application listens to `window.location.hash` changes via `routePage()` in `app.js`. Supported top-level routes are `#home`, `#raids`, `#notes`, `#join`, and `#learn-more` (with legacy `#past-raids` normalized to `#raids`). Invalid or empty hashes default to `#home`.
* **Deep-Link Prefixes:** Hashes matching `#raid-<number>` route to `#raids`, reset category filters, unhide past raids if necessary, and highlight the target raid card. Hashes matching `#note-<id>` route to `#notes` and smooth-scroll/highlight the target Event Note card (`scrollToNote()`).
* **Benefits:** Natively supports browser history (back/forward buttons) and makes direct-linking to sections, specific raids, or individual notes fully bookmarkable.

### B. Dynamic JSON Fetching & Raid Details Parsing
* **Data Separation:** Event records are stored in `raids.json` (with community-approved database proposals merged in via `app.js`) and fetched asynchronously via `loadPastRaids()` in `pages.js`.
* **Metadata Schema Expansion:** Objects in `raids.json` support metadata such as `"Type"`, `"RegEndDate"` (`YYYY-MM-DD` or `"TBA"`), `"OutsideDhaka"` (boolean), `"IsOnline"` (boolean), `"city"`, `"subEvents"`, and `"links"`.
* **Collapsible Schedules & XSS Prevention:** Inside `#raid-details-modal`, `subEvents` arrays are rendered as semantic HTML5 `<details class="schedule-dropdown">` items, while all strings (titles, fees, descriptions, links) are escaped via `escapeHTML()` and assigned safely via `textContent`.
* **Dynamic Registration Status:** `openRaidDetailsModal()` formats `"RegEndDate"` with `formatLocalDate()` and compares it against the local system clock—closed deadlines render muted with `(Closed)` while active deadlines are highlighted in green (`--success-color`).

### C. Unified Theme Engine
* **Theme Switching:** Managed by toggling the `.light-theme` class on the `<body>` element.
* **CSS Custom Properties:** Both dark and light themes share identical variable tokens (e.g. `--bg-primary`, `--accent`) defined in HSL ranges for animations.
* **Preferences Sync:** The selected theme is stored in `localStorage` and synchronized automatically across `index.html`, `render.html`, and `writeups.html`. It defaults to the user's system preferences (`prefers-color-scheme`) on initial load.

### D. Markdown Notes Renderer
* **Libraries:** Uses `marked.js` for MD parsing, `DOMPurify` for sanitizing markup, `highlight.js` for syntax highlighting, and `KaTeX` for mathematical LaTeX equations.
* **YAML Front Matter & Search:** `render.js` strips YAML front matter blocks from the rendered reading pane while parsing `tags` into interactive search pills inside the floating search modal.
* **Table of Contents (ToC):** Dynamically parses headings (`h1`–`h4`) and compiles a slide-out navigation panel (`#nav-pane` / `#toc-list`) with flex-shrink guards preventing bookmark overlap.

### E. Raid & Note Card Deep Linking & Highlight Animation
* **Deep Linking:** `#raid-<number>` deep links route to `#raids`, unhide past campaigns if needed, and center/scroll the target card (`scrollToRaid()` with `scroll-margin-top: 100px` for fixed navbar clearance). Similarly, `#note-<id>` deep links route to `#notes` and trigger `scrollToNote()`.
* **Highlight Animation:** Applies a 2.1s luminous box-shadow glow (`@keyframes highlightPulse` / `.highlighted`) with `animationend` target/name guards (`e.target !== card || e.animationName !== 'highlightPulse'`) and automatic cancellation when a user interacts with the card.
* **Protruding Copy Link Buttons:** Both `.raid-card-wrapper` and `.note-card-wrapper` attach a protruding top-right `.copy-raid-link-btn` outside the card body via `createCopyLinkButton()`, copying shareable `raids/<N>.html` Open Graph preview URLs (for static raids, falling back to `#raid-<N>` for unsynced DB-only entries) or `#note-<id>` URLs with a 2-second checkmark confirmation.
* **Static Link Preview Pages (`raids/<N>.html` & `404.html`):** `.github/scripts/generate-raid-previews.js` compiles per-raid static HTML pages from `raids.json` featuring Open Graph (`og:title`, `og:description`, `og:url`) and Twitter Card tags with full event metadata (type, status, dates, venue, fee, registration deadline, details, sub-events, and links) plus an immediate JS redirect to `../#raid-<N>` for human visitors. `404.html` gracefully redirects `/raids/<N>.html` paths for newly approved DB entries before CI sync completes.

### F. Campaign Calendar View
* **Campaign Calendar:** An interactive modal-based calendar (`initCalendar()` in `pages.js`) matching the `"startDate"` of each raid campaign, opening dynamically to the current system month (`new Date()`).
* **Overlap & Redirection:** Displays event counts at the top-right corner of highlighted day cells when multiple events overlap. Clicking a highlighted cell slides up a vertical list overlay of event titles; clicking a title closes the modal and deep-links directly to `#raid-<number>`.
* **Past Date Cell Graying:** Date cells where every campaign is past (`isPastRaid(raid)`) are rendered with grayed-out muted styling (`.calendar-day.highlighted.past-only`), while dates with at least one active/future event retain full accent highlight colors. Grayed-out cells remain clickable.

### G. Event Type Dropdown Filtering & Row Wrapping
* **Category Filtering:** A custom dropdown button (`#filter-type-btn`) next to the Calendar button dynamically filters displayed cards across 8 categories: `Hackathons`, `Contests`, `Conferences / Webinars`, `Congress`, `Bug Bounties / CTF`, `Expos / Fairs`, `Idea & Bizcomps`, and `Olympiad / Carnival`.
* **Deep Link Reset Integration:** Navigating directly to a raid card via `#raid-<number>` calls `pages.resetTypeFilter()` to restore `"All Types"` so the target card is always visible.

### H. Past Raids Toggle & Auto-Unhide Subsystem
* **Default Visibility State:** Past raids (`"Status": "Past"` or `"endDate"` earlier than today) are hidden by default (`showPastRaids = false`) to prioritize current and upcoming campaigns.
* **Toggle Controls & Dual Sync:** An inline toggle button (`#toggle-past-raids-btn`) and stacked floating eye button (`#floating-past-raids-btn`) synchronize active states, eye/eye-off icons, and `aria-pressed` attributes while triggering re-renders.
* **Deep-Link Auto-Unhide:** Opening a past raid via `#raid-<number>` automatically sets `showPastRaids = true`, updates toggle UI states, renders the target card, and scrolls to it.

### I. Raid Card Summary & Expanded Details Modal
* **Compact Summary Cards:** Each raid item in `#raids-container` is rendered inside `.raid-card-wrapper` as a `<div class="raid-card parent-raid-card">` displaying `"dateRange"`, `"Status"` badge, authenticated `"Edit"` button, selectable `"title"`, `.raid-expand-btn`, `"Type"` tag, and bottom-right venue badge, with `.copy-raid-link-btn` layered outside on `.raid-card-wrapper`.
* **Expanded Details Modal (`#raid-details-modal`):** Clicking the card summary, title (when not dragging/selecting text), or `.raid-expand-btn` opens `#raid-details-modal`, displaying the full description, Venue, Fees, Registration Deadline, collapsible `.schedule-dropdown` items, resource/`View Notes` links, **Add Writeup**, **Copy Link**, **Copy Details** (`formatRaidCardText()`), and authenticated **Edit** actions.
* **FLIP Expand & Minimize Animation:** `openRaidDetailsModal()` measures the source card's viewport bounding box and animates the modal from the card's position/scale to center; `closeRaidDetailsModal()` reverses the transform to minimize the modal back to the card.

### J. Venue Location Corner Badges & Map Link Integration
* **Corner Badge Placement:** Positioned at the bottom-right corner of each raid card summary (`.parent-raid-summary`) via `.raid-venue-corner-badge` (and mirrored in `#raid-modal-badges`).
* **Online Badge:** Renders a pill tag with `"Online"` when `"IsOnline": true`.
* **Dynamic OutsideDhaka Badge:** Renders an accessible `<span>` element (`createVenueBadge()`) that opens Google Maps (`https://www.google.com/maps/search/?api=1&query=...`) on click while cycling every 2 seconds (`setInterval`) with smooth fade transitions between `~~Dhaka~~` and a borderless location pin SVG icon.
* **Static Dhaka Physical Venue Badge:** Renders a static borderless location pin SVG icon linked to Google Maps for in-person events in Dhaka (`"OutsideDhaka": false` & `"IsOnline": false`).

### K. Caching, Web Push & Deadline Alerting Subsystem
* **Synchronization & Caching:** `initCacheAndNotifications()` fetches `tracker.json` with `{ cache: 'no-cache' }` upon DOM load, comparing `eventsCount` and `lastUpdated` against `localStorage` (`ev_tracker`). When remote updates are detected, it forces `{ cache: 'no-cache' }` reloads of `raids.json`, `notes.json`, and `event_writeups`.
* **Toast Notifications & Deadline Alerts:** `createToastNotification()` powers both registration deadline alerts (triggered 1 day prior to any `regEndDate` in `tracker.json`'s `activeReminders`, guarded by `ev_alert_sent_<raidNum>`) and the one-time dismissable **First-Time Visitor Login Prompt** (`maybeShowFirstVisitLoginPrompt()`, persisted via `ev_first_visit_login_prompt_dismissed` in `safeStorage`).
* **OneSignal Web Push Integration:** Loads `OneSignalSDK.page.js` (with ad-blocker `onerror` and `try...catch` guards) alongside `OneSignalSDKWorker.js` for native push subscriptions.
* **Automated CI/CD Workflows:** `.github/workflows/notify.yml` runs on pushes to `raids.json` and daily at `06:00 AM UTC`, executing `sync-git-to-supabase.js`, `generate-rss.js`, and `send-push.js`. `.github/workflows/sync-database-raids.yml` handles bidirectional Supabase approvals sync, and `.github/workflows/deploy-pages.yml` deploys the site to GitHub Pages on `main` pushes and completed database sync runs.

### L. RSS 2.0 Syndication Feed Subsystem
* **RSS 2.0 Specification Compliance:** Generates `feed.xml` from `raids.json` featuring active/upcoming campaigns with metadata, sub-event breakdowns, dates, registration deadlines, and deep links.
* **Automated Feed Generation Script:** `.github/scripts/generate-rss.js` evaluates event statuses dynamically, escapes XML entities, formats RFC 822 timestamps, and compiles valid RSS 2.0 channels with `<atom:link rel="self" ...>` discovery.
* **Browser Auto-Discovery:** `<link rel="alternate" type="application/rss+xml" title="UITS Event Raiders RSS Feed" href="feed.xml">` in `index.html` enables native reader detection.

### M. Central Supabase Auth, Event Proposals & GitOps Two-Way Sync
* **Authentication & Roles (`env-config.js`, `app.js`):** Connects to the central oU1TS Supabase instance (`@supabase/supabase-js@2` with `safeStorage` fallback) supporting email/password and Google OAuth, role lookup in `public.event_roles` (`admin`, `mod`, `user`), desktop/mobile auth buttons (`#desktop-auth-btn`, `#mobile-auth-btn`), and Guild Dashboard / Moderator Management modals (`#mod-management-modal`).
* **Sequential Dashboard Modal Stack (`app.js`):** Dashboard navigation uses `modalHistoryStack` (`openModal()`, `closeModal()`, `closeAllModals()`) so only one modal is shown at a time: opening Proposal (`#event-form-modal`), Writeup CMS (`#writeup-cms-modal`), Review (`#review-dashboard-modal`), or Moderator Management (`#mod-management-modal`) from `#dashboard-modal` pushes `#dashboard-modal` onto the stack and hides it; closing the child modal via `&times;`, `Cancel`, `Close`, or post-submission restores `#dashboard-modal` (refreshing submissions), while closing `#dashboard-modal`, clicking the backdrop outside, or pressing `Escape` closes all modals.
* **Event Proposals & Gemini JSON Mode (`#event-form-modal`):** Logged-in members can propose new raids or edit existing ones using either **Form Mode** (with sub-events and custom links repeaters) or **Paste JSON Block** mode (with live syntax validation and bidirectional form sync), persisted to `public.event_submissions`.
* **Review Dashboard & Live Persistence (`#review-dashboard-modal`):** Staff view pending/approved/rejected submissions with side-by-side diffs, approve/reject with notes, and export canonical-key-ordered `raids.json`. Approved submissions are cached in `localStorage` (`event_raids_approved_cache`) and synced from Supabase on load.
* **Database & RLS Hardening (`doc/db/event_raids_schema.sql`, `doc/db/gitops_two_way_sync_guide.md`):**
  * Public read traffic queries sanitized PostgreSQL views (`public_approved_submissions`, `public_event_writeups`) that strip PII (`user_email`, `reviewer_email`, `author_email`, `author_student_id`), while base-table `INSERT` enforces `status = 'pending'`, `SECURITY DEFINER` helpers pin `SET search_path = public, pg_temp`, and the `pg_net` GitOps dispatch trigger fetches its GitHub PAT from **Supabase Vault**.

### N. Event Notes Hub & Temporary Writeups CMS (`#notes` & `writeups.html`)
* **Catalog & Cross-Referencing (`pages.js`):** `renderEventNotes()` combines `notes.json`, custom `links.notes` paths from raids, and `public.event_writeups` records from Supabase—adding **`View Writeups (N)`** buttons beside **`View Notes`** or synthesizing **Community Writeups** cards for raids without canonical Markdown notes yet.
* **Writeup CMS Modal (`#writeup-cms-modal`) & Local Auto-Save:** Accessible from `#notes`, the Guild Dashboard, and `#raid-details-modal`. Enforces listed-event eligibility (`isRaidEligibleForWriteup()`), provides debounced `localStorage` draft auto-saving (`ev_writeup_drafts_<uid>`), live draft status badges, and **Discard Draft** controls.
* **Dedicated Author Compilation Page (`writeups.html`, `writeups.js`, `css/writeups.css`):** Displays contributor writeups in minimized, single-open accordion cards filterable by raid (`?raid=<N>`) and author, supports inline edit/delete with edit-draft auto-save (`ev_writeup_edit_draft_<id>`), and compiles all displayed writeups into a YAML-front-mattered Markdown draft via **Copy Markdown Draft** or **Download Draft `.md`**.

---

## 4. Version History & Changelog

### 📝 v1.21.7 — Canonical BMUPR 2026 Note & Official Note File Rendering Fix (Current)
* **Fixes & Updates:**
  * Promoted the Raid #26 (`BMUPR 2026`) entry in [`notes.json`](notes.json) from a temporary `source: "writeups"` placeholder to a canonical official note (`id: "bmupr-2026"`, `file: "doc/notes/BDUPR2026.md"`), preserving its 4 linked handnotes and community writeups count so [`sync-writeups-to-git.js`](.github/scripts/sync-writeups-to-git.js) does not overwrite it.
  * Updated `renderEventNotes` in [`pages.js`](pages.js) so any note entry with an explicit non-writeup `file` (`doc/notes/*.md`) renders its **View Notes** button and is not suppressed even if `source: "writeups"` is present.

### 🤖 v1.21.6 — `raids.json` AI Template Guide & Download Modal
* **Template Guide Modal (`index.html`, `pages.js`, `style.css`):**
  * Updated `#download-raids-json-section-btn` to open `#raids-json-guide-modal` instead of triggering an immediate file download.
  * Included step-by-step instructions explaining how to use `raids.json` as an AI template, a ready-to-copy sample AI prompt (`#copy-raids-ai-prompt-btn` / `#raids-ai-prompt-text`), an **Open Paste JSON Block** button (`#open-paste-json-proposal-btn`, calling `openEventFormModal('create', null, 'json')`), a **Create PR for raids.json** GitHub edit link (`https://github.com/oU1TS/events/edit/main/raids.json`), and the primary **Download raids.json** (`#confirm-download-raids-json-btn`) button.

### ✍️ v1.21.5 — Event Notes Author & Updater Attribution
* **YAML Front Matter (`doc/notes/*.md`):**
  * Added `added_by` and `added_by_role` (`Gaus Saraf Murady` / `Admin`) to all 7 active Markdown notes in `doc/notes/` (leaving `doc/notes/trash/` untouched), keeping initial notes free of `updated_by` fields until edited.
* **Sticky Bottom-Left Attribution Box (`render.html`, `render.js`, `css/render.css`):**
  * Kept `.render-footer` clean and centered, and added a fixed glassmorphic `#doc-author-meta` box at the bottom-left corner of the viewport floating above the footer.
  * Added `parseAuthorMeta()`, `createAuthorEntry()`, and `renderAuthorMeta()` in `render.js` using safe DOM APIs: displays **Authored by** on initial note addition, **Authored & Updated by** when the same person added and updated, and both **Authored by** and **Updated by** with role badges when different.
* **Official Event Notes CMS & Sync Script (`app.js`, `.github/scripts/sync-notes-to-git.js`):**
  * Added `upsertNoteAuthorFrontMatter()` and `activeNoteCmsMeta` in `app.js` so new notes stamp only `added_by` / `added_by_role`, while edits preserve the original author and stamp `updated_by` / `updated_by_role` directly in YAML front matter.
  * Updated `buildNoteMarkdown()` in `.github/scripts/sync-notes-to-git.js` to emit only `added_by` fallback metadata when generating front matter for new notes.

### 📄 v1.21.4 — Teams Section Organized by Event Type
* **Teams Directory (`teams.json`, `index.html`, `style.css`, `pages.js`, `app.js`):**
  * Added root `teams.json` storing 10 interest/event categories (`Hackathons`, `Conferences / Seminars`, `Programming Contests`, `MUN / Diplomacy`, `Machine Learning`, `CTF and Bug Bounty`, `Robotics`, `Olympiad`, `Expo`, `Game Jams`) with `category`, `description`, and populated `members` arrays to organize interested raiders for update sharing and coordination.
  * Added the **Teams** navigation link and `<section id="teams">` SPA view in `index.html` with a live search bar (`#teams-search-input`), category filter dropdown (`#teams-filter-btn`), **Download teams.json** export button, FAQ modal trigger (`data-faq-section="teams"`), and responsive `#teams-container` grid.
  * Implemented `loadTeams()`, `populateTeamsCategoryMenu()`, `renderTeams()`, `initTeamsControls()`, and `downloadTeamsJsonFile()` in `pages.js`, wired `#teams` routing and cache-sync loading in `app.js`, and added dark/light glassmorphic styling in `style.css`.

### 📄 v1.21.3 — Multiple Handnotes List Modal
* **Event Notes Multi-Handnote Support (`index.html`, `style.css`, `pages.js`, `app.js`):**
  * Added `#handnotes-modal` (`.handnotes-modal-content`, `.handnotes-modal-list`, `.handnote-list-item`) to display a compact vertical list of linked handnote documents when `notes.json` specifies `handnote` as an array of multiple paths or entries.
  * Added `normalizeHandnoteEntries()` and `openHandnotesModal()` in `pages.js` (wired with `openModal` via `app.js`) so single-string or 1-item `handnote` values keep opening directly in a new tab, while 2+ items render a `Handnotes (N)` button that opens the vertical list modal with sanitized links, file extension badges, and `Escape`/backdrop close support.

### 🚀 v1.21.2 — Business Competition Bangladesh Resource Card
* **Knowledge & Links Section (`index.html`, `style.css`):**
  * Added a dedicated `.resource-card` for **Business Competition Bangladesh** (`https://businesscompetitionbd.com/`) in `#learn-more`, highlighting deadline tracking, campus teammate matching, flagship cases, and practical guides.
  * Added `.resource-quote` and `.resource-quote cite` styling in `style.css` to render an attributed quote from post author **Raiyaan Ehab Shams** (Admin, Business Competition Bangladesh) with theme-consistent accent borders.

### 📝 v1.21.1 — Dedicated Writeup Reader Modal & Simple Markdown Rendering
* **Dedicated Writeup Reader Window (`writeups.html`, `css/writeups.css`, `writeups.js`):**
  * Replaced inline accordion expansion on writeup cards with a dedicated in-page reader modal (`#writeup-view-modal`, `openWriteupModal`, `closeWriteupModal`) triggered by clicking any writeup card.
  * Added client-side Markdown rendering via `marked` (`gfm: true, breaks: true`) and `DOMPurify` (`renderSimpleMarkdown`) directly inside `writeups.html` (independent of `render.html`), with theme-synchronized `.writeup-markdown-body` styling for headings, lists, blockquotes, code blocks, tables, images, and safe external links.
  * Preserved tags, **Copy Text**, and role-gated **Edit** / **Delete** actions inside the reader modal footer, with `Escape` key and backdrop close support.
  * Updated mobile (`<= 768px`) to default the "Event Writeups & Authors" banner to its minimized state and hide `.writeups-toolbar` and `.writeups-banner-links` when minimized; arranged writeup listings in a responsive multi-column CSS grid (`minmax(320px, 1fr)`) on desktop (`>= 769px`).

### 🔍 v1.21.0 — Static SEO Article Pages, `sitemap.xml`, `robots.txt` & Active-Only Raid Previews
* **Static SEO Article Pre-Rendering & Sitemap (`.github/scripts/generate-article-pages.js`, `.github/workflows/deploy-pages.yml`, `robots.txt`, `.gitignore`):**
  * Added `.github/scripts/generate-article-pages.js` (zero external dependencies) to pre-render all `doc/notes/*.md` and `doc/writeups/*.md` files into crawlable static HTML pages (`notes/<slug>.html`, `notes/index.html`, and `writeups/<slug>.html`) with full `<article>` body markup, `<link rel="canonical">`, Open Graph tags, `Article` JSON-LD structured data, KaTeX math auto-rendering, and synced Dark/Light theme support.
  * Generated `sitemap.xml` listing the portal root, `writeups.html`, `notes/`, all generated note/writeup articles, and active `raids/<N>.html` previews, paired with root [`robots.txt`](robots.txt).
  * Added `/notes/`, `/writeups/`, and `/sitemap.xml` to `.gitignore` so SEO artifacts are generated fresh at deploy time in `.github/workflows/deploy-pages.yml` (triggered on `main` pushes, daily at `06:15 UTC`, and after `Sync Database Approved Raids to Git`, `Sync Event Notes to Git`, and `Sync User Writeups to Git`).
  * Added **Article Archive** (`notes/`) links in `index.html` (`#notes`) and `writeups.html`, per-card **Article** links in `pages.js`, and smart fallbacks in `404.html` for `/notes/*` and `/writeups/raid-*`.
* **Active-Only Raid Link Previews (`.github/scripts/generate-raid-previews.js`, `.github/workflows/notify.yml`, `pages.js`):**
  * Updated `generate-raid-previews.js` with `Asia/Dhaka` (`UTC+6`) date evaluation (`getDhakaTodayIso()`, `isIsoDatePassed()`) to skip past campaigns and automatically prune stale/past `raids/<N>.html` files.
  * Wired `generate-raid-previews.js` + `git add -A raids` into `.github/workflows/notify.yml`'s daily schedule so expired raid previews are pruned automatically, while `404.html` continues redirecting legacy `/raids/<N>.html` links to `/#raid-<N>` and `pages.js` restricts `staticRaidNums` to active raids.

### 📝 v1.20.0 — Official Event Notes CMS, `notes.json` Writeup Merge, MUN Type & Sync Hardening
* **Official Event Notes CMS for Admins & Mods (`doc/db/event_raids_schema.sql`, `index.html`, `pages.js`, `app.js`, `render.html`, `render.js`, `.github/scripts/sync-notes-to-git.js`, `.github/workflows/sync-notes.yml`):**
  * Added `public.event_notes` table with public `SELECT` access and staff-only (`public.is_event_staff(auth.uid())`) `INSERT`/`UPDATE`/`DELETE` RLS policies in `doc/db/event_raids_schema.sql`, and replaced `public_approved_submissions` / `public_event_writeups` views with `SECURITY DEFINER` RPCs (`get_public_approved_submissions()`, `get_public_event_writeups()`) to satisfy Supabase's Security Advisor without exposing PII.
  * Added `#note-cms-modal` in `index.html` and `openNoteCmsModal()` / `initNoteCmsForm()` in `app.js` with immediate modal opening, Raid auto-fill, `doc/notes/*.md` path validation, existing-file loading, and a manual **Add Writeups at the Bottom** (`#append-writeups-to-note-btn`) button so admins/mods decide when to append writeups.
  * Added staff-only **Edit Note** / **Add Official Note** buttons on Event Notes cards (`pages.js`) and **Add Event Note** (`#open-note-cms-btn`) in `#notes`, ensured temporary `doc/writeups/` files never render redundant **View Notes** links, and wired live Supabase fallback in `render.js` (`render.html`).
  * Added `.github/scripts/sync-notes-to-git.js` and `.github/workflows/sync-notes.yml` to commit `doc/notes/*.md` files and merge note metadata into `notes.json` and `tracker.json`.
* **Newest-First Writeup Ordering & `notes.json` Merge (`pages.js`, `.github/scripts/sync-writeups-to-git.js`, `.github/workflows/sync-writeups.yml`):**
  * Updated `renderEventNotes()` in `pages.js` to sort cards by latest writeup/note timestamp (`created_at` / `updated_at` / `lastWriteupAt` / `lastUpdated`) descending so newly added writeups appear at the top of `#notes`.
  * Updated `sync-writeups-to-git.js` and `sync-writeups.yml` to merge `event_writeups` groups into `notes.json` (`source: "writeups"`, pointing to `doc/writeups/raid-<N>.md`) alongside `doc/writeups/` commits, and added a `public_event_writeups` fallback via `env-config.js`.
* **`"MUN / Diplomacy"` Category, Wrapped JSON Block & Sync Fallback (`index.html`, `style.css`, `.github/scripts/sync-supabase-to-git.js`, `doc/event_glossary.md`, `AGENTS.md`):**
  * Added `"MUN / Diplomacy"` to the `#raids` filter dropdown and proposal `#form-type` select in `index.html`.
  * Added top-right **FAQ** buttons (`.section-faq-btn`) and `#section-faq-modal` across `#raids`, `#notes`, `#join`, and `#learn-more` (`index.html`, `style.css`, `app.js`) explaining each page's purpose, proposal/approval rules, and Notes vs. Writeups permissions.
  * Updated `.json-code-editor` in `style.css` (`white-space: pre-wrap; overflow-wrap: anywhere;`) so overflowing Raid JSON Block lines wrap cleanly.
  * Added a `public_approved_submissions` fallback via `env-config.js` in `sync-supabase-to-git.js`, synced raids #26–#29 into `raids.json` (29 total), updated `doc/event_glossary.md` to 9 categories / 29 events, and added Section 5 (Event Realizations & Delegation Playbook) to `AGENTS.md`.

### 🛡️ v1.19.2 — Moderator Management Role Sorting & Automated Repo Update Audit Log
* **Admin & Moderator Prioritization (`app.js`):**
  * Updated `renderCommunityUsersList()` to sort the `#mod-users-list` directory in `#mod-management-modal` by role priority (`admin` / current admin user first, `mod` second, regular `user` members third) before rendering, preserving relative order within each role group across both initial load and search filtering.
* **Automated Repository Update Documentation & Admin Dashboard Log (`.github/scripts/record-action-update.js`, `.github/scripts/resolve-staff-actors.js`, `.github/scripts/sync-supabase-to-git.js`, `.github/scripts/sync-writeups-to-git.js`, `.github/workflows/*.yml`, `doc/automation-updates.md`, `index.html`, `app.js`, `style.css`):**
  * Added `.github/scripts/record-action-update.js` and `doc/automation-updates.md` to maintain a Markdown table of automated and tracked-path repository updates (`raids.json`, `doc/writeups/`, `doc/notes/`, and generated assets) with UTC timestamps, triggering Admin/Mod/source attribution, modified file lists, and direct GitHub commit links.
  * Added `.github/scripts/resolve-staff-actors.js` so `sync-supabase-to-git.js` and `sync-writeups-to-git.js` resolve the reviewing Admin/Mod (or author) from Supabase `profiles` & `event_roles` for commits that modify files, and wired `.github/workflows/sync-database-raids.yml`, `.github/workflows/sync-writeups.yml`, and `.github/workflows/document-repo-updates.yml` to append rows to `doc/automation-updates.md`.
  * Added the admin-only `#dash-repo-updates-section` in `#dashboard-modal` (`index.html`, `app.js`, `style.css`) to fetch and render `doc/automation-updates.md` with tracked-file pills, staff attribution, and clickable GitHub commit links.

### 🔒 v1.19.1 — Repository Security Hardening & Credential Redaction
* **Supabase RLS & PII Isolation (`doc/db/event_raids_schema.sql`, `uits-poets-society/schema.sql`, `app.js`, `pages.js`, `writeups.js`, `uits-poets-society/app.js`):**
  * Fixed an `event_submissions` `INSERT` RLS bypass by requiring `status = 'pending'`, `reviewer_id IS NULL`, `reviewer_email IS NULL`, and `reviewed_at IS NULL`.
  * Restricted raw `SELECT` access on `event_submissions`, `event_writeups`, and `poets_bulletin_entries` to owners/staff and introduced sanitized public views (`public_approved_submissions`, `public_event_writeups`, `public_poets_bulletin_entries`) that omit `user_email`, `reviewer_email`, `author_email`, and `author_student_id`.
  * Scoped `event_roles` `SELECT` to `auth.uid() = user_id OR public.is_event_admin(auth.uid())`, pinned `SET search_path = public, pg_temp` on all `SECURITY DEFINER` RPCs/helpers, revoked `PUBLIC`/`anon` execution, and prevented non-admin/non-staff UUID enumeration via `lookup_user_id`.
* **GitOps & CI/CD Hardening (`doc/db/gitops_two_way_sync_guide.md`, `.github/workflows/*.yml`, `.github/scripts/*.js`):**
  * Updated `dispatch_github_sync()` to pin `SET search_path = public, net, vault, pg_temp` and load the Fine-Grained GitHub PAT from `vault.decrypted_secrets` instead of embedding tokens in SQL source code.
  * Removed hardcoded `anon` JWT fallbacks from CI sync scripts (`sync-git-to-supabase.js`, `sync-supabase-to-git.js`, `sync-writeups-to-git.js`) and workflows (`notify.yml`, `sync-database-raids.yml`, `sync-writeups.yml`), stopped `sync-writeups-to-git.js` from writing `author_email` into `doc/writeups/*.md`, and scoped `contents: write` permissions strictly to the job level.
* **Client XSS, URL Sanitization, CSP, Onboarding & Prompt Redaction (`pages.js`, `app.js`, `render.js`, `render.html`, `index.html`, `style.css`, `writeups.html`, `.github/scripts/generate-raid-previews.js`):**
  * Added the direct [WhatsApp](https://chat.whatsapp.com/GWtWidJqEkA8Ak8k8q7JkL) group invite button (`.wa-btn`) to `#join` Step 3 in `index.html` / `style.css` and removed the obsolete "Save Contact" critical note box.
  * Replaced unsafe `dashAvatar.innerHTML` + inline `onerror` interpolation in `app.js` with `document.createElement('img')` + `addEventListener('error', ...)`.
  * Added `sanitizeUrl()` in `pages.js` (and `resolvePreviewLinkUrl()` hardening in `generate-raid-previews.js`) to block `javascript:`, `data:`, and `vbscript:` links across raid cards, modal links, and the Staff Review Dashboard.
  * Tightened `render.js` (`securityLevel: 'strict'` for Mermaid, allowlisted remote Markdown hosts) and replaced `javascript:history.back()` in `render.html` with a progressive-enhancement JS handler.
  * Added `<meta http-equiv="Content-Security-Policy">` and `<meta name="referrer" content="strict-origin-when-cross-origin">` across `index.html`, `render.html`, `writeups.html`, and `uits-poets-society/index.html`, and redacted raw `anon` JWTs in `doc/prompts/19...` and `doc/prompts/23...` transcripts.

### 🚀 v1.19.0 — Raid Card Link Previews & Sequential Dashboard Modals
* **Static Raid Link Preview Pages (`.github/scripts/generate-raid-previews.js`, `raids/*.html`, `404.html`):**
  * Added `.github/scripts/generate-raid-previews.js` to generate static HTML preview pages (`raids/<Raid_Num>.html`) for every event in `raids.json` (and clean up stale numeric HTML files).
  * Embedded Open Graph (`og:type`, `og:site_name`, `og:title`, `og:description`, `og:url`) and Twitter Card (`twitter:card`, `twitter:title`, `twitter:description`) metadata summarizing `raids.json` fields (type, status, date range, venue, fee, registration deadline, and details) alongside a styled fallback card displaying sub-events and resource links, plus an immediate JS redirect (`window.location.replace("../#raid-<N>")`) for human visitors.
  * Added base Open Graph & Twitter Card tags to `index.html`, added root `404.html` fallback redirection for unsynced `/raids/<N>.html` paths, updated `pages.js` (`getRaidShareUrl()`) and `.github/scripts/generate-rss.js` to reference `raids/<N>.html` for static raids, and wired the generator into `.github/workflows/deploy-pages.yml` and `.github/workflows/sync-database-raids.yml`.
* **Sequential Single-Modal Stack for Guild Dashboard (`app.js`):**
  * Introduced `STACKABLE_MODAL_IDS`, `modalHistoryStack`, and `closeAllModals()` in `app.js` so dashboard-launched modals (`#event-form-modal`, `#writeup-cms-modal`, `#review-dashboard-modal`, `#mod-management-modal`) render one at a time in sequence.
  * Closing a child modal via `&times;`, `Cancel`, `Close`, or proposal submission pops `#dashboard-modal` back into view and refreshes user submission history / staff counts.
  * Clicking outside on `.custom-modal-backdrop`, pressing `Escape`, logging out, or closing `#dashboard-modal` clears the modal stack and closes all modals.
* **Raid Card Deep-Link Highlight Glow Anti-Flicker Fix (`pages.js`, `style.css`):**
  * Added `rawRaidsJsonSnapshot` comparison in `loadPastRaids({ forceFresh: true })` before in-memory mutations (`isPastRaid` status updates and cached approved submission merges) to eliminate redundant grid re-renders during deep-link pulse animations.
  * Added `activeHighlightState` elapsed-time tracking in `scrollToRaid()` and `renderRaids()` using negative CSS `animationDelay` (`-${elapsed}ms`) so any legitimate re-render (e.g. auth state resolving `Edit` buttons) continues the glow seamlessly without restarting from `0%`.
  * Removed `border-color: var(--accent) !important;` from `.raid-card.highlighted` and `#notes-container .resource-card.highlighted` in `style.css` so `@keyframes highlightPulse` smoothly fades the border color back to `var(--border-color)` at `100%` without snapping when `.highlighted` is removed.
* **Writeups Page Mobile Responsiveness, Auto-Minimizing Header & Streamlined Filters (`writeups.html`, `css/writeups.css`, `writeups.js`):**
  * Added responsive breakpoints (`@media (max-width: 768px)`, `640px`, `440px`) in `css/writeups.css` for header navigation wrapping, full-width filter selects (`min-width: 0`), flexible action buttons, text wrapping on raid pills/URLs, and natural sticky-header top spacing.
  * Added automatic minimizing of the top overview banner (`#writeups-hero-banner.minimized`) after 3.5 seconds via `scheduleBannerAutoMinimize()` (pausing if focused inside the banner, with a manual `#toggle-banner-btn` expand/collapse toggle).
  * Removed the redundant separate `#authors-panel` ("Contributing Authors" chip strip), keeping `#writeups-author-filter` as the single author filter control.
  * Scoped **Copy Markdown Draft** and **Download Draft .md** actions strictly to event-filtered views (`selectedRaidNum !== null`), hiding `.writeups-compile-actions` when no event filter is selected.
  * Added a **Copy Text** button (`[data-copy-id]`) to every writeup card footer in `writeups.js` for copying individual writeup text with 2-second confirmation feedback.
  * Added `profiles.project_tags` admin/mod role fallback in `writeups.js` (`loadSessionAndRole()`) and `doc/db/event_raids_schema.sql` (`is_event_admin()`, `is_event_staff()`) so admins can edit any contributor's writeup.
* **Automated Writeups-to-Git Sync (`.github/scripts/sync-writeups-to-git.js`, `.github/workflows/sync-writeups.yml`):**
  * Added a GitHub Actions workflow (`sync-writeups.yml`, running every 6 hours, on `repository_dispatch`, or manually via `workflow_dispatch`) and Node script (`sync-writeups-to-git.js`) that fetches `public.event_writeups` from Supabase, groups entries by `raid_num`, and saves compiled YAML-front-mattered Markdown files under `doc/writeups/raid-<N>.md` (matching the `doc/notes/` structure).
* **Moderator Management User Directory & Scrollable Guild Dashboard (`doc/db/event_raids_schema.sql`, `app.js`, `index.html`, `style.css`):**
  * Added `public.get_event_community_users()` (`SECURITY DEFINER` RPC) in `doc/db/event_raids_schema.sql` and wired `fetchCommunityUsers()` in `app.js` to use it (with contributor merge fallback from `event_submissions`/`event_writeups`) so Admins see all registered students instead of only their own `profiles` RLS row.
  * Wrapped `#dashboard-modal` body sections in `.dashboard-scroll-body` (`flex: 1; min-height: 0; overflow-y: auto;`) and removed the 160px `max-height` cap on `.user-submissions-list` so the Guild Dashboard scrolls vertically as a whole.

### 🚀 v1.18.0 — Temporary Event Writeups CMS & Author Compilation Hub
* **Event Writeup CMS (`#writeup-cms-modal`):**
  * Added an authenticated CMS modal accessible from the `#notes` section toolbar (`#open-writeup-cms-btn`), Guild Dashboard (`#dash-add-writeup-btn`), and Raid Details Modal (`#raid-modal-add-writeup-btn`).
  * Enforced listed-event eligibility (`isRaidEligibleForWriteup()`): logged-in users can only publish writeups for raids listed in `raids.json` or approved in Supabase `event_submissions`.
  * Added debounced `localStorage` draft auto-saving (`ev_writeup_drafts_<uid>` in `app.js` and `ev_writeup_edit_draft_<id>` in `writeups.js`) scoped per raid/edit target, with automatic restoration on reopen, live status badge (`#writeup-draft-status`), `beforeunload`/modal-close flushing, **Discard Draft** controls, and automatic cleanup upon publishing.
  * Stored temporary writeups in a new `public.event_writeups` Supabase table (`doc/db/event_raids_schema.sql`) with public read access, authenticated author inserts, and author/staff edit & delete RLS policies.
* **Event Notes Card Integration (`#notes`):**
  * Updated `renderEventNotes()` in `pages.js` to cross-reference `public.event_writeups` by `raid_num`.
  * Existing `notes.json` / `doc/notes/*.md` cards automatically display a **`View Writeups (N)`** button beside **`View Notes`** whenever temporary writeups exist for that raid, preserving both buttons even after canonical notes are published.
  * Raids that have temporary writeups without an official `doc/notes/*.md` file yet receive synthesized **Community Writeups** cards in `#notes` with a **`View Writeups (N)`** button.
  * Wrapped every Event Note card in `.note-card-wrapper` with a protruding top-right **Copy Link** button (`createCopyLinkButton()`) generating `#note-<id>` URLs, and added `#note-<id>` SPA hash routing + `scrollToNote()` highlight pulse support in `app.js` / `pages.js`.
* **First-Time Visitor Login Prompt (`app.js`):**
  * Added a one-time dismissable glassmorphic toast prompt (`maybeShowFirstVisitLoginPrompt()`) for unauthenticated first-time visitors inviting them to log in if they want to propose events or contribute writeups.
  * Clicking **Log In** opens `#auth-modal` and marks `ev_first_visit_login_prompt_dismissed` in `safeStorage`; clicking **Dismiss** or `&times;` hides it permanently across visits.
  * Extracted a reusable `createToastNotification()` helper shared by deadline alerts and the first-time visitor prompt.
* **Dedicated Writeups & Author Compilation Page (`writeups.html`, `writeups.js`, `css/writeups.css`):**
  * Created a standalone page (distinct from `render.html`) displaying all contributing authors and their temporary writeups together, filterable by event (`?raid=<N>`) and author.
  * Writeup cards render **minimized by default** (showing author, timestamp, title, and raid tag) and operate as a **single-open accordion**—expanding one writeup automatically collapses any previously expanded entry to keep long lists compact and fast to scan.
  * Added **Copy Markdown Draft** and **Download Draft `.md`** tools to compile all author writeups for an event into a YAML-front-mattered Markdown draft ready for `doc/notes/`.

### 🚀 v1.17.1 — Separated Page-Specific JS Logic (`pages.js`)
* **Modular JS Separation:**
  * Extracted all page-specific JavaScript logic for `#raids` and `#notes` out of `app.js` into a dedicated [`pages.js`](pages.js) module (`window.EventRaidersPages`), keeping `index.html` SPA sections inline as before.
  * Moved Raid Campaigns data loading/filtering/rendering (`loadPastRaids`, `filterAndRenderRaids`, `renderRaids`, `scrollToRaid`, `createVenueBadge`, `openRaidDetailsModal`, `closeRaidDetailsModal`), Campaign Calendar (`initCalendar`), Event Type Dropdown Filter (`initDropdownFilter`, `resetTypeFilter`), Past Raids Toggle (`initPastRaidsToggle`, `updatePastRaidsToggleUI`), Event Notes (`loadEventNotes`, `renderEventNotes`), and dataset export helpers (`downloadRaidsJsonFile`, `downloadNotesJsonFile`) into `pages.js`.
  * Refactored `app.js` to serve as the core SPA controller (theme management, hash routing, mobile navigation, cache validation & deadline alerts, Supabase auth/proposals/review dashboard) and initialize `window.EventRaidersPages.init(...)` with clean state/callback hooks.
  * Added `<script src="pages.js"></script>` before `<script src="app.js"></script>` in `index.html`, and consolidated duplicate `escapeHTML` helpers across both scripts.

### 🚀 v1.17.0 — Raid Details Modal & FLIP Expand-Minimize Animation
* **Expanded Raid Details Modal (`#raid-details-modal`):**
  * Replaced inline bottom-expanding `<details>` bodies on raid cards with a dedicated glassmorphic `#raid-details-modal` dialog (`index.html`, `style.css`, `app.js`).
  * Added an explicit `.raid-expand-btn` on each raid card's title row (while preserving selectable titles, protruding copy-link buttons, and venue map badges).
  * Implemented FLIP-based `openRaidDetailsModal()` and `closeRaidDetailsModal()` animations so clicking expand zooms the modal out from the clicked card's viewport bounding box and dismissing it (via close button, backdrop click, or `Escape`) animates it minimizing back to the initial raid card position.
  * Preserved all card features inside the modal: full event description, Venue, Fees, Registration Deadline, collapsible `.schedule-dropdown` items, resource/`View Notes` links, formatted text copy (`Copy Details`), link copy, and authenticated `Edit` proposal trigger.

### 🚀 v1.16.4 — Markdown Reader TOC Bookmark Overlap & Flexbox Layout Fix
* **Markdown Viewer Layout Polish:**
  * **TOC Bookmark Overlap Resolution**: Fixed flexbox shrink collapsing in `#nav-pane`'s `#toc-list` (`css/render.css`) where documents with numerous headings squeezed `.toc-link` elements below their line-height and padding, causing bottom bookmarks to overlap top ones. Added `flex-shrink: 0; min-height: 2.2rem; display: flex; align-items: center; box-sizing: border-box;` and `min-height: 0;` on `#toc-list`, guaranteeing that bookmarks maintain their full readable height and scroll smoothly via `overflow-y: auto`.
  * **H4 Heading Indentation**: Added explicit `.toc-link.h4` styling (`padding-left: 3rem; font-size: 0.75rem; color: var(--text-muted);`) to support 4th-level document outlines.
  * **Reader Container Flex Protection**: Added `flex: 1 0 auto; box-sizing: border-box;` to `.viewer-container` ensuring the main reader container never shrinks under flex column body constraints.
  * **Markdown Syntax & Whitespace Formatting**: Cleaned up `doc/notes/MarXcellence-2026.md` by stripping extraneous leading spaces on headings and lists to ensure consistent CommonMark/GFM rendering.
  * **Search Results Flex-Shrink Guard**: Added `flex-shrink: 0;` to `.search-result-item` inside `#search-container` to prevent vertical compression in search result lists.

### 🚀 v1.16.3 — Accessibility Hardening, Card Wrapper Architecture & Dropdown Freedom
* **Accessibility & Interactive Polish:**
  * **Card Wrapper Architecture & Permanent Copy Button Visibility**: Wrapped all raid cards inside `.raid-card-wrapper` (`position: relative; overflow: visible;`) with `copyBtn` layered on top at `z-index: 20;`. This eliminates the issue where non-summary children inside `<details>` were hidden when cards were collapsed, ensuring `.copy-raid-link-btn` is permanently visible at the top-right corner of the card in both collapsed and expanded states while strictly remaining outside `<summary>` to preserve W3C HTML5 compliance.
  * **Unrestricted Dropdown & Category Filter Interactions**: Completely removed the artificial DOM lock (`pendingReRender`) inside `filterAndRenderRaids`. User category dropdown filters and card accordion toggles now respond instantly without being queued or blocked during the 2.1s pulse animation. Also added state retention in `renderRaids` for inner Details dropdowns (`details.details-dropdown[open]`) and Schedule dropdowns (`details.schedule-dropdown[open]`).
  * **Elimination of Disallowed Interactive `<summary>` Descendants**: Resolved all 13 DevTools Issues tab violations (`Interactive element inside of a <summary> element`) by restructuring raid card elements according to W3C HTML5 & WCAG standards:
    * Relocated `.copy-raid-link-btn` from `<summary>` to `.raid-card-wrapper`, positioned symmetrically at `top: -10px; right: -10px;`.
    * Converted `.raid-edit-suggest-btn` and `.raid-venue-corner-badge` (both `outside-dhaka-tag` and `static-location-tag` map links) from interactive `<a>` / `<button>` tags into accessible phrasing `<span>` elements with click handlers and `cursor: pointer;`, eliminating disallowed interactive nesting inside the parent summary button while preserving Google Maps navigation.
  * **Form Field Labeling Compliance**: Resolved all 2 DevTools violations (`No label associated with a form field`) by adding accessible `.visually-hidden` `<label>` elements and explicit `aria-label` attributes to `#mod-user-search-input` in `index.html` and `#search-input` in `render.html`. Also added `aria-label` to dynamically generated sub-event and custom link repeater fields in `app.js`.
  * **Defensive OneSignal Script Guard**: Added `onerror="window.__onesignal_blocked=true;"` and defensive `try...catch` wrapper around `OneSignalDeferred.push` initialization, gracefully handling ad-blocker blocks (`net::ERR_BLOCKED_BY_CLIENT`) without uncaught promise rejection warnings.
  * **Documented Permissions-Policy Headers**: Clarified and isolated GitHub Pages CDN HTTP response headers (`attribution-reporting`, `private-aggregation`, `join-ad-interest-group`, `run-ad-auction`) as harmless server-level Privacy Sandbox headers that do not impede client execution.

### 🚀 v1.16.2 — Highlight Pulse Animation Bubble Guard, Sticky Navbar Clearance & Storage Protection
* **Bugfixes & UI Polish:**
  * **2.1s Highlight Pulse & Manual Toggle Stoppage**: Reduced highlight animation duration to 2.1s (0.6x of previous 3.5s) for a snappier, responsive visual pulse. Added immediate highlight cancellation on manual card expansion/retraction (`toggle`, `<summary>` click, title click) and guarded `renderRaids` with `hasRenderedBefore` so user-initiated card collapses are strictly preserved and never reverted by background Supabase data updates.
  * **YAML Front Matter & In-Document Search Context**: Standardized structured YAML front matter across all notes in `doc/notes/` (`numo26.md`, `phoenix-summit-2026.md`, `amd-dev-hackathon-2026.md`, `MarXcellence-2026.md`, `competitions.md`, `event_trackers_directory.md`). Upgraded `render.js` to parse bracketed, bulleted, and comma-delimited YAML `tags` for interactive tag-pill searching while cleanly stripping front matter blocks from the rendered reader view.
  * **NUMO 2026 Delegation Notes Integration**: Added `doc/notes/numo26.md` to `notes.json` and linked it directly to Raid #22 in `raids.json`. Features bi-directional cross-referencing between `#notes` and `#raid-22`, deep-merged link resilience during Supabase proposal merges, and local markdown rendering with YouTube audio logs and Olympiad problem breakdowns.
  * **Event Bubbling Guard in `animationend`**: Fixed critical timing glitch where child animations (`parentFadeIn` inside `.parent-raid-body` lasting ~190ms) bubbled up the DOM to `.raid-card`, causing the un-guarded listener to mistake it for the completion of `highlightPulse`. This previously stripped `.highlighted` after only 190ms and fired the queued background re-render, wiping out the DOM. Guarded listeners with `if (e.target !== card || e.animationName !== 'highlightPulse') return;`.
  * **Sticky Navbar Scroll Clearance**: Switched `card.scrollIntoView` from `block: 'center'` to `block: 'start'` and added `scroll-margin-top: 100px;` to `.raid-card` in `style.css`. Cards now settle with ~30px of breathing room under the fixed navbar (`top: 99.5px`), preventing card titles, badges, and copy buttons from being hidden above the viewport.
  * **Pure Luminous Glow (Zero Subpixel Scaling)**: Replaced `transform: scale(...)` in `@keyframes highlightPulse` with pure box-shadow luminosity transitions, eliminating 1px border strobing and text re-rasterization on high-DPI displays.
  * **DOM Lock During Animation**: Configured `filterAndRenderRaids` to lock DOM mutations while any card is actively undergoing its highlight pulse, cleanly queuing background Supabase sync updates until the 3.5s pulse completes.
  * **Safe Storage Adapter**: Implemented safe in-memory fallback adapter for Supabase client, preventing Tracking Prevention warnings and storage access DOMExceptions across Edge, Brave, and Safari.
  * **Inline SVG Favicon**: Added embedded SVG favicon in `<head>` to prevent root domain `404 (Not Found)` errors.

### 🚀 v1.16.1 — Raid Card Deep Link Stability & Highlight Pulse Bugfix
* **Bugfixes & UI Polish:**
  * **Deep Link State Preservation & Retraction Fix**: Resolved race condition where accessing direct raid card URLs (`#raid-<num>`) caused the targeted card to flicker, abort its highlight pulse halfway through, and retract to collapsed default view.
  * **Background Auth Re-Render Guard**: Guarded `syncAuthState` in `app.js` to only re-render the card grid if the user's role or identity actually changed, preventing asynchronous initial auth queries from tearing down and rebuilding active DOM cards.
  * **Accordion & Highlight State Retention**: Updated `renderRaids` to capture currently open cards and active `.highlighted` state before clearing container, keeping targeted and previously opened cards open across re-renders.
  * **Smart Deep-Link Routing**: Optimized `routePage` to directly scroll to already rendered cards rather than wiping the container, with debounce protection and clean CSS animation reflow in `scrollToRaid`.

### 🚀 v1.16.0 — Selectable Raid Titles, Expanded Formatted Card Copy & GitOps Setup
* **Features & Architectural Polish:**
  * **Selectable Card Titles**: Enabled text selection on raid card titles (`user-select: text`) with intelligent pointer drag, selection, and double-click handling in `app.js` so users can freely highlight, double-click, and copy event titles without triggering unintended accordion card collapse or expansion.
  * **Expanded Formatted Text Copy Button**: Added a dedicated 32px circular copy button positioned at the bottom-right corner of individual raid cards (displayed strictly when expanded). Clicking formats all event metadata, dates, venue, fees, deadline, description, multi-day schedules, external links, and deep links into an emoji-bulleted summary optimized for instant sharing across WhatsApp, Discord, Telegram, and markdown notes.
  * **GitOps Two-Way Sync Setup Guide**: Authored comprehensive database and workflow setup documentation in [`doc/db/gitops_two_way_sync_guide.md`](doc/db/gitops_two_way_sync_guide.md). Contains ready-to-run PostgreSQL trigger queries utilizing `pg_net` (`net.http_post`) to automatically dispatch GitHub Actions on proposal approvals, RLS policies for anonymous public reads, and personal access token configurations for organization repositories.
  * **Home Benefits Section & Card Buttons**: Added a dedicated "Benefits" grid directly beneath the home hero banner. Features 3 interactive, glassmorphic card buttons linking directly to **Event Notes** (`#notes`), **Community Onboarding** (`#join`), and **Knowledge & Resources** (`#learn-more`) with hover elevation, badge chips, and smooth SPA hash navigation.

### 🚀 v1.15.0 — Calendar Initial Month Alignment, Database Approved Raid Sync & Raid #21
* **Features & Bugfixes:**
  - **Dynamic Calendar Initial Month Alignment**: Fixed the Campaign Calendar modal opening to a hardcoded July 2026 month. `calendarYear` and `calendarMonth` are now dynamically initialized with `new Date()` and reset to the current month/year each time the calendar is opened via `#open-calendar-btn` or `#floating-calendar-btn`.
  - **Database Approved Raid Live Sync & Persistence**: Addressed an issue where approving a submission in the Review Dashboard only updated volatile browser RAM, reverting the catalog after a page refresh. Added `applyApprovedSubmissionsToDataset()`, `applyCachedApprovedSubmissions()`, and `syncApprovedSubmissionsFromDatabase()` in `app.js`. Approved database records are now immediately cached in `localStorage` (`event_raids_approved_cache`) and queried live from Supabase `event_submissions` on page load, keeping approved community submissions visible across reloads.
  - **GitOps Two-Way Synchronization Pipeline**: Added bidirectional synchronization between the GitHub repository (`raids.json`) and the Supabase database (`event_submissions`). Created `.github/scripts/sync-supabase-to-git.js` and `.github/workflows/sync-database-raids.yml` (automated via database webhook `repository_dispatch`, schedule, and `workflow_dispatch`) to merge approved database proposals into `raids.json` in canonical key order and commit them back to Git. Created `.github/scripts/sync-git-to-supabase.js` to seed Git commits into Supabase automatically on push.
  - **Canonical JSON Key Order Normalization**: Implemented `normalizeRaidKeyOrder(raid)` in `app.js` and sync scripts to enforce standard property ordering (`Raid_Num`, `title`, `Status`, `Type`, `dateRange`, `startDate`, `endDate`, `RegEndDate`, `venue`, `fee`, `details`, `subEvents`, `links`, `OutsideDhaka`, `IsOnline`, `city`) across all exports and downloads.
  - **TBA Date Safety Guard**: Protected `app.js` date parsing against non-date strings (`RegEndDate: "TBA"`).
  - **Pre-Compiled Raid #22 & Clean #21**: Added Raid #22 ("17th National Undergraduate Mathematics Olympiad 2026") into `raids.json` and updated `tracker.json` (`eventsCount: 22`). Verified Raid #21 links.
  - **Event Types Synchronization**: Aligned the `#form-type` dropdown in `#event-form-modal` to include all 8 categories present in the Roadmap filter menu (`Hackathons`, `Contests`, `Conferences / Webinars`, `Congress`, `Bug Bounties / CTF`, `Expos / Fairs`, `Idea & Bizcomps`, `Olympiad / Carnival`), while automatically generating options dynamically for any custom types from JSON or database.
  - **Custom Links & Documents Repeater**: Added `#custom-links-repeater` and "+ Add Custom Link / Document" controls with preset suggestions (`<datalist>`) in `#event-form-modal`, enabling members and staff to attach arbitrary banner/poster image links, PDF brochures, rulebooks, slide decks, and cloud folders, fully synchronized across Form Mode, JSON Mode, and Review Dashboard diffs.
  - **Public RLS Policy for Approved Submissions**: Updated `doc/db/event_raids_schema.sql` with a public SELECT policy (`status = 'approved'`) ensuring anonymous site visitors and search engines can also fetch database-approved events directly from Supabase.

### 🚀 v1.14.0 — Mobile Viewport Spacing, Safe-Area Insets & Elevated Navigation Controls
* **Features:**
  - **Elevated Mobile Navigation Auth Button**: Lifted `.nav-mobile-auth-wrapper` and `#mobile-auth-btn` inside the mobile sidebar drawer with `padding-bottom: calc(2.5rem + env(safe-area-inset-bottom, 24px))` and `margin-bottom: 1.5rem`, preventing overlap from mobile browser dynamic bottom address bars and home indicator bars.
  - **Dynamic Viewport Height (`100dvh`) Integration**: Upgraded the mobile `.nav` sidebar drawer to use `height: calc(100dvh - 68px)` with fallback `calc(100vh - 68px)`, preventing bottom overflow clipping when mobile browser chrome retracts or expands.
  - **Mobile Sidebar Scrolling & Safe-Area Padding**: Added `overflow-y: auto`, `-webkit-overflow-scrolling: touch`, `overscroll-behavior-y: contain`, and `justify-content: flex-start` to `.nav` so all navigation links and the auth button remain comfortably reachable on small screens and landscape orientations.
  - **Safe-Area Inset Support (`viewport-fit=cover`)**: Enhanced `<meta name="viewport">` in `index.html` and `render.html` with `viewport-fit=cover` to unlock accurate `env(safe-area-inset-bottom)` values across iOS Safari and mobile Chromium browsers.
  - **Floating Action Stack & Modal Clearance**: Added mobile clearance padding across `.floating-calendar-btn`, `.floating-past-raids-btn`, `.custom-modal`, `.calendar-modal`, `.toast-container`, `.main-content`, and `.footer` to eliminate touch target occlusion by mobile browser toolbars.

### 🚀 v1.13.0 — Gemini JSON Proposal Block Mode & Raids Section Download Tool
* **Features:**
  - **Gemini JSON Block Paste Mode**: Added an interactive segmented mode switcher in `#event-form-modal` ("Form Mode" vs "Paste JSON Block"). Enables community members and staff to paste Gemini-generated raid JSON blocks directly (with auto-incremented `"Raid_Num"`), restoring the popular pre-database workflow without filling out manual form fields.
  - **Bidirectional Mode Synchronization**: Switching between Form Mode and JSON Mode seamlessly synchronizes fields in real time. Features dedicated "Insert Starter Template", "Format / Beautify", and "Sync to Form Fields" quick-action tools.
  - **Real-Time JSON Syntax Validator**: Added live syntax verification with dynamic indicator badges (`✓ Valid JSON: Raid #...` vs `⚠ Syntax Error`), preventing malformed payloads before submission.
  - **Direct Download raids.json in #raids Section**: Added a prominent "Download raids.json" button in the `#raids` section toolbar (`.calendar-btn-container`), mirroring the Review Dashboard export tool for direct local dataset downloads anytime.

### 🚀 v1.12.0 — Central Supabase Authentication, Event Proposals & Review Dashboard
* **Features:**
  - **Central Database User Management**: Connected the portal to the central Supabase database (`ou1ts.github.io`). Integrated `@supabase/supabase-js@2` and `env-config.js` to handle user registration, logins, persistent session tracking, password reset, and profile management (with Student ID, Department, and Blood Group attributes).
  - **Floating Desktop & Mobile Sidebar Auth Buttons**: Added a floating action button for desktop viewports (`#desktop-auth-btn`) and a dedicated button at the bottom of the mobile sidebar drawer (`#mobile-auth-btn`). Both dynamically toggle from "Login" to "Dashboard" with member avatar and role badges upon authentication.
  - **Form Modal for Proposing & Updating Events**: Implemented `#event-form-modal` for authenticated members to submit new events or propose updates to existing `raids.json` entries (supporting title, dates, deadlines, venues, fee, descriptions, dynamic sub-events repeaters, and links).
  - **In-Card Suggest Edit Controls**: Dynamically injected a "✏️ Edit" button onto each raid card summary for logged-in users, pre-populating the proposal modal with the clicked raid's full dataset for instant editing.
  - **Staff Review Dashboard Console**: Built `#review-dashboard-modal` restricted to Admins and Moderators. Displays pending submissions with submitter metadata, side-by-side visual diff comparisons, and one-click Approve/Reject actions with optional feedback notes.
  - **Raids JSON Export & Sync Engine**: Integrated single-click "Download raids.json" and "Copy JSON" tools in the Review Dashboard to compile and export approved proposals ready for git commit.
  - **Admin Moderator Management**: Developed `#mod-management-modal` allowing Guild Admins to query registered community members and appoint or revoke Moderator roles (`event_roles`).
  - **Database Migration Schema**: Created `doc/db/event_raids_schema.sql` defining `public.event_roles` and `public.event_submissions` tables with Row Level Security (RLS) policies and security-definer helper functions.

### 🚀 v1.11.0 — Automated RSS 2.0 Syndication Feed & Cross-Platform Integration
* **Features:**
  - **Live RSS 2.0 Syndication Feed**: Generated `feed.xml` adhering to RSS 2.0 and Atom standards to broadcast active campaigns across external platforms.
  - **Automated Generator Script**: Built `.github/scripts/generate-rss.js` to dynamically filter active events, build CDATA-encapsulated HTML descriptions (sub-events, fees, venues, deadlines), and compile RFC 822 publication dates.
  - **HTML Auto-Discovery Tag**: Integrated `<link rel="alternate" type="application/rss+xml" ...>` into `index.html` header for seamless reader client detection.
  - **Automated Workflow Synchronization**: Extended `.github/workflows/notify.yml` to automatically execute `generate-rss.js` and commit `feed.xml` on data changes and daily cron cycles.
  - **b1t-Sched Integration Architecture**: Documented step-by-step native JSON and RSS parsing guides for integrating Raider events into the `b1t-Sched` dashboard sidebar.

### 🚀 v1.10.0 — Venue Location Metadata & Bottom-Right Badges
* **Features:**
  - **Venue Location Metadata Schema**: Introduced `"OutsideDhaka"`, `"IsOnline"`, and `"city"` fields in `raids.json` to classify physical venue locations and online events.
  - **Dynamic OutsideDhaka Map Badge**: Created an interactive location badge for outside-Dhaka events cycling every 2 seconds between ~~Dhaka~~ and borderless/backgroundless `📍` (icon only), opening the venue on Google Maps in a new tab when clicked.
  - **Static Borderless Location Badge for Dhaka Venues**: Rendered a static borderless/backgroundless `📍` location pin icon linked to Google Maps for physical Dhaka events (`"OutsideDhaka": false`).
  - **Protruding Copy Button**: Relocated copy raid link button to `<summary>` protruding outside top-right corner (`top: -10px; right: -10px`) for permanent visibility regardless of card collapse state.

### 🚀 v1.9.0 — Past Raids Toggle, Parent Collapsible Cards & Floating Controls
* **Features:**
  - **Past Raids Visibility Toggle**: Past campaigns are hidden by default (`showPastRaids = false`). Added `#toggle-past-raids-btn` and viewport-tracking `#floating-past-raids-btn` to toggle past campaigns visibility on demand.
  - **Deep-Link Auto-Unhide**: Direct navigation to past raid URLs (e.g. `#raid-1`) automatically unhides past raids and updates toggle button states.
  - **Parent Collapsible Raid Cards**: Refactored raid cards into native `<details class="raid-card parent-raid-card">` structures. Summary view displays `"dateRange"`, `"Type"`, `"Status"`, `"title"`, copy button, and chevron; expanding reveals full event specifications, schedule drawers, and resources. Auto-expands (`open = true`) upon deep-link navigation.
  - **Past Calendar Date Cell Graying**: Date cells in the calendar view containing past-only campaigns are rendered in grayed-out muted tones (`.past-only`), while multi-event dates with active events preserve vibrant highlight styles. All click interactions remain active.
  - **Floating Action Stack**: Stacked `#floating-past-raids-btn` above `#floating-calendar-btn` at the bottom-right corner with `IntersectionObserver` scroll visibility and dual-button state synchronization.
  - **Mobile Icon-Only Past Raids Button**: Configured `#toggle-past-raids-btn` to display as a compact centered icon button on mobile viewports while preserving text labels for Calendar and Event Type controls.

### 🚀 v1.9.0 — Central Supabase Auth, Google OAuth, Review Dashboard & Role Governance
* **Features:**
  - **Central Database Integration**: Connected `events` to the centralized Supabase instance (`ou1ts.github.io`) using `env-config.js` and `@supabase/supabase-js`.
  - **Google OAuth Sign-In**: Integrated one-click Google OAuth via `supabaseClient.auth.signInWithOAuth({ provider: 'google' })` with automatic token/code URL cleanup, profile picture rendering in dashboard, and file protocol guard.
  - **Responsive Auth Controls**: Desktop floating pill button (`#desktop-auth-btn`) positioned bottom-left; Mobile sidebar button (`#mobile-auth-btn`) pinned at the very bottom of `#main-nav`. State automatically switches between "Login" and "Dashboard" upon sign-in/out.
  - **Event Proposal & Edit Form**: Modal `#event-form-modal` allows logged-in members to propose new events or click the in-card "✏️ Edit" button on any raid card to submit proposed updates with custom sub-events and links.
  - **Review Dashboard Modal (`#review-dashboard-modal`)**: Accessible exclusively by guild Admins and Moderators. Features side-by-side diff viewers showing proposed vs current values, status filtering tabs (Pending, Approved, Rejected), one-click approval/rejection with reviewer notes, and export tools (`Download raids.json` & `Copy JSON`).
  - **Moderator Management Console (`#mod-management-modal`)**: Admin-only modal to search all logged-in community members and appoint or revoke moderator roles dynamically in `public.event_roles`.
  - **Database Schema & RLS**: Created `doc/db/event_raids_schema.sql` defining `public.event_roles` and `public.event_submissions` with Row Level Security policies and helper functions (`is_event_admin()`, `is_event_staff()`).

### 🚀 v1.8.0 — Client-Side Caching, Web Push & Automated CI/CD Dispatch
* **Features:**
  - **Local Caching Registry**: Added `tracker.json` to monitor total event count and tracking deadlines. `app.js` runs a cache-first validation engine checking remote state using `{ cache: 'no-cache' }` and flushing stale `raids.json` cache parameters asynchronously when new events are pushed.
  - **Registration Deadline Alerts**: Added check logic exactly 1 day prior to upcoming registration end dates, displaying system push notifications and custom on-screen glassmorphic UI toast alerts. Prevents redundant notifications via `localStorage` token flags.
  - **OneSignal Web Push Integration**: Configured OneSignal page SDK block in `index.html` and service worker `OneSignalSDKWorker.js` at root.
  - **Automated GHA Workflows**: Added a Node.js dispatch script (`.github/scripts/send-push.js`) executing on pushes (new raid dispatches) or cron schedule (`0 6 * * *` daily deadline checks), making POST requests to OneSignal REST API and committing tracker sync updates back to git.

### 🚀 v1.7.1 — Mobile Scrolling & Responsive Polish
* **Features & Bugfixes:**
  * **Optimized Mobile Button Sizing**: Reduced padding, font size, and gap on the Calendar and Event Type filter buttons on mobile viewports to prevent layout overflow.
  * **Hiding Mobile Descriptions**: Hidden the `#raids` section description on mobile viewports to maximize vertical scrolling area.
  * **Restored Native Momentum Scrolling**: Removed the custom JS swipe/scroll multiplier (`initMobileScrollMultiplier`) to eliminate scrolling lag and stutter on mobile touch screens, returning scroll control fully to native browser momentum engines.

### 🚀 v1.7.0 — Event Type Filtering & Registration Deadlines
* **Features:**
  * **Event Type Metadata & Tags**: Added a `"Type"` field to the JSON schema. Renders a category pill tag (`.raid-type-tag`) at the top of each campaign card.
  * **Registration Deadline Display**: Introduced a `"RegEndDate"` field. Uses a dynamic formatter to display readable deadlines. Compares against system time to display red/gray `(Closed)` tags or green active deadlines inside details drawers.
  * **Custom Dropdown Filter**: Built a custom filter dropdown menu containing preset event categories next to the calendar button. Selecting a type instantly filters visible campaigns.
  * **Narrow Breakpoint Row Wrapping**: Standardized styling so both buttons align on a single row down to a very narrow mobile screen size of `380px`, where they stack vertically.
  * **Routing Resets**: Programmed SPA hash routing to reset active filters to "All Types" whenever deep links (e.g. `#raid-3`) are resolved, preventing target element resolution failures.
  * **Event Notes Section**: Added a new SPA page section (`#notes`) that dynamically queries all event notes listings from `raids.json` and renders interactive cards, linking them to local markdown pages and deep-linking back to their Campaign Roadmap cards.
  * **Same-Tab Note Links**: Configured all local `"notes"` links to open in the same tab so that the back button inside the markdown renderer correctly returns the user to the portal without leaving residual tabs open.

### 🚀 v1.6.0 — Campaign Calendar, Floating Controls & Swipe Boost
* **Features:**
  * **Interactive Campaign Calendar**: Built a month-by-month square calendar view that retrieves event `"startDate"` values. Highlights active days and features previous/next navigation.
  * **Event Overlap Counter**: Renders a badge indicating event counts on days where multiple events start simultaneously (e.g. July 10).
  * **Direct Redirection Overlay**: Implemented a slide-up vertical list overlay within the calendar. Clicking event items automatically redirects the user to the corresponding card layout with highlights.
  * **Body-Root Modal Positioning**: Fixed scroll viewport-centering by positioning the modal at the root level of `<body>`, isolating it from layout translations.
  * **Dedicated Floating Button**: Added an icon-only circular floating calendar button at the viewport corner that is controlled by an `IntersectionObserver` tracking the inline button's scroll state.
  * **Mobile Spacing Optimization**: Compressed card padding (`1.15rem`), grid gaps (`1rem`), and header typography on mobile to fit more cards and reduce vertical scrolling height.
  * **Velo-Boost Scroll Multiplier**: Added flick gesture recognition on touchscreens that adds smooth, velocity-proportional scrolling offsets to enhance mobile traversal speed.

### 🚀 v1.5.0 — Deep Linking, Copy-to-Clipboard Buttons & Highlight Animations
* **Features:**
  * **Deep Linking to Raids**: Extended SPA hash routing to support `#raid-<number>` paths. The portal auto-routes to "Raid Campaigns", smooth-scrolls to the target card, and triggers a highlight effect.
  * **Copy Link Button**: Added a dedicated copy icon button next to the status badge on each card. Clicking copies the direct deep link (e.g. `index.html#raid-1`) to the user's clipboard.
  * **Interactive Feedback**: Implemented visual success state where the copy icon turns into a checkmark for 2 seconds.
  * **Highlight Pulse Animation**: Created `@keyframes highlightPulse` to animate the border-color and box-shadow with the theme-specific accent color glow upon deep-link activation.
  * **Data Layer Variables**: Added sequential `"Raid_Num"` properties to all objects in `raids.json` matching card positions.

### 🚀 v1.4.0 — Details Dropdown, Mobile Clamp & Future Roadmap Context
* **Features:**
  * **Collapsible Details**: Wrapped Venue, Fee, and subEvents (Schedule) inside a single premium-styled, collapsible `<details>` element labeled "Details". Styled it with dynamic theme-accented borders, custom carets, left-side indicator bars, and hover scaling.
  * **Raid Roadmap Context**: Updated the main portal context from "Past Raids" to "Raid Campaigns" and changed the hero CTA button to "View Raid Plans".
  * **Dynamic Status Badges**: Added `"Status"` and `"endDate"` tags to `raids.json`. Implemented dynamic status checks in `app.js` that automatically shift status from `"Future"` to `"Past"` once the current date passes `endDate`, rendering matching badge chips.
  * **Mobile Layout Polish**: Decreased title size on mobile viewports to `1.3rem`, placed the main description above the Details dropdown, and added a line-clamped description box with a highlighted **See More** toggle button for screens `< 768px`.
  * **Tab Behaviors**: Standardized target attributes so all links in `raids.json` (including the local `"notes"` markdown rendering link) open in a new browser tab.

### 🚀 v1.3.0 — Notes Renderer & Theme Sync Integration
* **Features:**
  * Integrated a local Markdown reader (`render.html`, `render.js`, and `css/render.css`) into the workspace to view campaign reports locally.
  * Added a `syncTheme` method to `render.js` to automatically match the viewer's theme with the homepage choice saved in `localStorage`.
  * Created `doc/notes/phoenix-summit-2026.md` containing safety guidelines, session advice, and delegation schedules.
  * Integrated `"notes"` key under `raids.json` link listings, mapping to local documents and rendering them inside `render.html` with a sheet document icon.

### 🛠️ v1.2.0 — Reusable Dropdowns & CSS pre-line Bugfix
* **Features:**
  * Refactored `subEvents` in `raids.json` from a flat string into a reusable array of collapsible summary/detail items.
  * Added HTML `<details>` rendering template in `app.js` to support multi-day schedule drawers.
  * Styled details drawers in `style.css` with transition controls and custom rotation arrows.
  * Fixed line breaks not rendering in `"fee"` metadata values by mapping `.raid-info-value` to `white-space: pre-line` in CSS.

### 📅 v1.1.0 — Real-World Data Scrape (Phoenix Summit)
* **Features:**
  * Updated `raids.json` to feature the **Phoenix Summit 2026** as the flagship event.
  * Populated the file with detailed pricing data (Student Conference/Workshop rates, Regular Passes, and Early Birds) and schedules.

### 🎉 v1.0.0 — Initial SPA Release
* **Features:**
  * Established index.html markup featuring Home, Past Raids, Join Us, and Learn More tabs.
  * Implemented responsive mobile-first grids, custom navigation animations, and slide-in hamburger headers.
  * Created theme toggle controls with a Gold/Silver dark mode palette and sky-blue light mode palette.
  * Separated data into a mock list inside `raids.json`.
