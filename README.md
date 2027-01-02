
<img width="1093" height="511" alt="Screenshot 2026-07-18 154053" src="https://github.com/user-attachments/assets/831860df-9bd4-49c9-ba89-1cb7a9e3f378" />

# UITS Event Raiders

A clean, modern, and highly responsive Single Page Application (SPA) built for the **UITS Event Raiders** initiative. 

The core purpose of this initiative is to share updates about academic, tech, and cultural events (e.g., hackathons, coding contests, symposiums) and to coordinate groups of interested students to prepare for, travel to, and compete in these events together.

👉 **Read the full [Technical Documentation & Version History](doc/documentation.md)** for detailed structural blueprints, SPA routing mechanisms, and code designs.
👉 **Read the [JavaScript Code Learning Guide](doc/learning.md)** for an in-depth code architecture walkthrough of the app's dynamic scripts.

---

## Wish to Contribute? Contribute via Website or PR!

> [!TIP]
> **New Website-Based Contribution (No Git / PR Required!):**
> You can now contribute directly from the **[UITS Event Raiders Web Portal](https://ou1ts.github.io/events)** without forking the repository or creating a Pull Request manually:
> 1. Click **Login / Dashboard** in the top navigation bar and sign in with **Email/Password** or **Google OAuth**.
> 2. **Propose or Edit Events:** Open **Propose Event** from your Guild Dashboard (or click **Edit** on an existing raid card) to submit campaigns via **Form Mode** or **Paste JSON Block** mode. Once reviewed by staff in the Review Dashboard, approved events automatically sync to `raids.json` via our GitOps pipeline.
> 3. **Submit Event Writeups:** Share your experiences, tips, and takeaways for any listed event using **Add Writeup** (from `#notes`, the Guild Dashboard, or any Raid Details modal) with automatic local draft saving and compilation on [`writeups.html`](writeups.html).
> 4. **Official Event Notes (Admins & Mods):** Staff can publish or update canonical `doc/notes/*.md` guides directly from `#notes` using the **Official Event Notes CMS**, automatically syncing to `notes.json`.

### Traditional GitHub Pull Request Guide

If you prefer contributing via Git/GitHub PRs, make sure to use one of the **9 supported event types** currently in the filter (`Hackathons`, `Contests`, `Conferences / Webinars`, `Congress`, `Bug Bounties / CTF`, `Expos / Fairs`, `Idea & Bizcomps`, `Olympiad / Carnival`, `MUN / Diplomacy`). <mark>If you wish to add more, reach out to me.</mark>

<img width="228" height="457" alt="Screenshot 2026-07-18 144934" src="https://github.com/user-attachments/assets/c222dca6-b012-4b60-8327-d92173caadbe" />

Then follow these steps:

[<img width="1488" height="837" alt="OmniPotato23 - UITS Event Raiders contribution guide  chNWVMZQI2w - 1488x837 - 0m03s" src="https://github.com/user-attachments/assets/6d61ad45-1e4b-48e8-b977-2d86f4772bce" />
](https://youtu.be/chNWVMZQI2w)


---

## 🌟 Key Features

1. **Single Page Application (SPA) & Modular Architecture:** Seamless navigation using URL hash routing (`#home`, `#raids`, `#notes`, `#teams`, `#join`, `#learn-more`, plus `#raid-<N>` and `#note-<id>` deep links) allowing full browser back/forward history and direct bookmarking. Page-specific `#raids`, `#notes`, and `#teams` controllers live in [`pages.js`](pages.js), isolated from the core router, caching, and auth engine in [`app.js`](app.js).
2. **Compact Raid Cards, Details Modal, Link Previews & FLIP Animation:** Event cards render as compact summary cards with selectable titles (`user-select: text` with drag/double-click guards), dates, category tags, status badges, venue corner badges, authenticated **Edit** shortcuts, and protruding top-right copy buttons generating shareable `raids/<N>.html` Open Graph preview links (redirecting visitors to `#raid-<N>`). Clicking a card or its expand button opens `#raid-details-modal` with a smooth FLIP expand/minimize animation revealing the full description, venue, fees, registration deadline, collapsible multi-day schedule drawers, resource/`View Notes` links, **Add Writeup**, and a **Copy Details** formatter for instant sharing on WhatsApp or Discord.
3. **Past Raids Toggle & Auto-Unhide:** Past campaigns are hidden by default (`showPastRaids = false`) to emphasize active events. Features inline and stacked floating eye toggle buttons to reveal/hide past campaigns on demand. Direct navigation to past raid URLs (`#raid-<N>`) automatically unhides past campaigns and updates toggle states.
4. **Dynamic Event Notes Hub, Official Notes CMS & Writeups Compilation:** The `#notes` tab loads curated reports from `notes.json` (`doc/notes/*.md`) sorted **newest-first** by latest note/writeup timestamp, cross-references `public.event_writeups` in Supabase to show **`View Writeups (N)`** buttons beside **`View Notes`** (or synthesized **Community Writeups** cards), and provides protruding **Copy Link** buttons (`#note-<id>`). Logged-in contributors can compose writeups for listed events in `#writeup-cms-modal` with debounced `localStorage` draft auto-saving or compile author writeups into YAML-front-mattered Markdown drafts on [`writeups.html`](writeups.html). Admins/Moderators can also publish or edit canonical `doc/notes/*.md` files directly via the **Official Event Notes CMS** (`#note-cms-modal`), and every main section includes an interactive **FAQ** button (`#section-faq-modal`).
5. **Interactive Campaign Calendar:** Visual month-by-month calendar modal opening dynamically to the current system month, with overlap count badges, day events overlay list, past-only date cell graying, and scroll viewport-tracking floating activation button.
6. **Type Filtering Dropdown:** Custom filter dropdown next to the calendar button to narrow down campaigns across 9 categories (`Hackathons`, `Contests`, `Conferences / Webinars`, `Congress`, `Bug Bounties / CTF`, `Expos / Fairs`, `Idea & Bizcomps`, `Olympiad / Carnival`, `MUN / Diplomacy`), plus a direct **Download raids.json** button.
7. **Registration Deadlines Engine:** Computes remaining time or `(Closed)` warning states dynamically on modal badges based on the user's system clock.
8. **Dual Theme Engine:** Stylized tactile toggle switch that flips between:
   * **Dark Mode (Default):** Tech-noir style featuring black/charcoal backgrounds and gold accents.
   * **Light Mode:** Fresh vibrant style featuring white, sky-blue, and emerald-green highlights.
   * Theme choices automatically persist via `localStorage` and synchronize across `index.html`, `render.html`, and `writeups.html`.
9. **Central Supabase Auth, Sequential Dashboard, Event Proposals & Staff Review Console:** Connects to the central oU1TS Supabase database (`env-config.js`) for email/password and Google OAuth login, sequential single-modal Guild Dashboard navigation (`#desktop-auth-btn` / `#mobile-auth-btn` where closing Proposal/Writeup/Note/Review/Mod modals returns to the User Dashboard, and Escape/backdrop/Dashboard close exits all), and a one-time dismissable first-time visitor login toast. Authenticated members can propose new raids or edit existing ones via **Form Mode** or **Paste JSON Block** mode (`#event-form-modal`), while Admins/Moderators review side-by-side diffs, manage role-sorted community members (`admin`, `mod`, `user`) in `#mod-management-modal`, and inspect the automated repository update audit log (`doc/automation-updates.md`) inside `#dashboard-modal`.
10. **Step-by-Step Onboarding:** Clear onboarding checklist inside `#join` to help students link up with maintainers, complete Student ID verification, and join the official WhatsApp group directly.
11. **Markdown Notes Integration:** A built-in local Markdown reader (`render.html` + `render.js`) to view delegation guidelines, preparation lists, and checklists directly on the website with theme sync, code highlighting, KaTeX math support, slide-out TOC, and YAML front matter tag search.
12. **Local Cache-First Sync:** Aggressively fetches `tracker.json` using `{ cache: 'no-cache' }` on page load to compare remote counts/timestamps against `localStorage` (`ev_tracker`), flushing local caches and reloading `raids.json`, `notes.json`, and writeups when updates exist.
13. **On-Screen Glassmorphic Alerts & Web Push:** Warns users 1 day prior to any registration end date using system web push messages and custom on-screen glassmorphic toast slides (deduplicated via `localStorage`), alongside OneSignal Web Push SDK and `OneSignalSDKWorker.js` background alerts.
14. **GitOps Bidirectional Database Sync & Audit Pipeline:** Complete two-way synchronization between Supabase PostgreSQL (`public.event_submissions`, `public.event_writeups`, `public.event_notes`) and the Git repository (`raids.json`, `doc/writeups/`, `doc/notes/`, `notes.json`). Database approvals trigger real-time GitHub Actions (`sync-database-raids.yml`) via native `pg_net` triggers backed by **Supabase Vault**, while scheduled/dispatched workflows (`sync-writeups.yml`, `sync-notes.yml`, `document-repo-updates.yml`) sync writeups/notes, update `tracker.json`, compile `feed.xml`, and log staff-attributed changes in [`doc/automation-updates.md`](doc/automation-updates.md). Public reads use `SECURITY DEFINER` RPCs (`get_public_approved_submissions()`, `get_public_event_writeups()`) that strip contributor emails/student IDs. Full setup guide in [`doc/db/gitops_two_way_sync_guide.md`](doc/db/gitops_two_way_sync_guide.md).
15. **Automated CI/CD, Static SEO Articles & GitHub Pages Deployment:** Automated GitHub Actions pipelines for push notifications and daily active-raid preview pruning (`notify.yml`), database sync (`sync-database-raids.yml`, `sync-notes.yml`, `sync-writeups.yml`), and GitHub Pages deployment (`deploy-pages.yml`) that pre-renders `doc/notes/*.md` and `doc/writeups/*.md` into search-indexed static HTML pages (`notes/*.html`, `writeups/*.html`, `notes/index.html`) alongside `sitemap.xml` and `robots.txt`.
16. **RSS 2.0 Syndication Feed:** Live automated RSS 2.0 XML feed (`feed.xml`) generated via `.github/scripts/generate-rss.js` on every update, allowing external platforms (Discord, Telegram, RSS readers, or `b1t-Sched`) to syndicate active campaigns.

---

## 📂 Project Structure

```
events/
├── .github/
│   ├── scripts/
│   │   ├── generate-article-pages.js # Static SEO HTML generator for notes/, writeups/ & sitemap.xml
│   │   ├── generate-raid-previews.js # Static Open Graph & Twitter link preview page generator (active raids/*.html)
│   │   ├── generate-rss.js          # Automated RSS 2.0 feed generator script
│   │   ├── record-action-update.js  # Appends automated/tracked-path commit logs to doc/automation-updates.md
│   │   ├── resolve-staff-actors.js  # Resolves reviewing Admin/Mod or author names from Supabase for commits
│   │   ├── send-push.js             # OneSignal REST API automated Node.js dispatch script
│   │   ├── sync-git-to-supabase.js  # Seeds git commits on raids.json into Supabase submissions table
│   │   ├── sync-notes-to-git.js     # Saves Admin/Mod Supabase event_notes into doc/notes/ and notes.json
│   │   ├── sync-supabase-to-git.js  # Fetches approved proposals from Supabase & updates raids.json
│   │   └── sync-writeups-to-git.js  # Saves Supabase event_writeups as Markdown files in doc/writeups/ & notes.json
│   └── workflows/
│       ├── deploy-pages.yml         # Automated GitHub Pages build & deployment pipeline
│       ├── document-repo-updates.yml # Records tracked-path commits into doc/automation-updates.md
│       ├── notify.yml               # GHA event notification and alerting pipeline
│       ├── sync-database-raids.yml  # Bidirectional GitOps sync pipeline (cron, dispatch, manual)
│       ├── sync-notes.yml           # Automated Supabase event_notes -> doc/notes/ & notes.json sync pipeline
│       └── sync-writeups.yml        # Automated Supabase event_writeups -> doc/writeups/ & notes.json sync pipeline
├── .nojekyll                     # Disables Jekyll processing on GitHub Pages
├── 404.html                     # Fallback redirector for unsynced /raids/<N>.html paths
├── env-config.js                # Central Supabase project URL & public anon key configuration
├── feed.xml                     # Live RSS 2.0 XML syndication feed
├── index.html                   # Main SPA layout skeleton (with OneSignal SDK integration & RSS discovery)
├── pages.js                     # Page-specific controllers & renderers (#raids, #notes, calendar, filters)
├── writeups.html                # Dedicated contributor event writeups & author compilation page
├── writeups.js                  # Writeups compilation controller, author filtering, draft auto-save & MD export
├── style.css                    # Custom CSS variables, transitions, modals, responsive grids, and toast styles
├── app.js                       # Core route controller, caching verification, local alerts & auth/CMS/dashboard
├── OneSignalSDKWorker.js        # OneSignal background push message registration service worker
├── tracker.json                 # Metadata synchronization tracking registry
├── doc/
│   ├── learning.md              # Comprehensive JS code architecture & learning guide
│   └── documentation.md         # Detailed project documentation and architecture specs
├── notes.json                   # Dynamic data file cataloging event delegation notes & guides
├── raids.json                   # Dynamic data file containing past and upcoming raid campaigns
├── raids/                       # Auto-generated static Open Graph preview & redirect pages (active raids/<N>.html)
├── robots.txt                   # Search engine crawler rules & sitemap pointer
├── render.html                  # Local Markdown document rendering viewer
├── render.js                    # Markdown viewer controller, tag search, and theme synchronization
├── css/
│   ├── render.css               # Markdown renderer theme styling
│   └── writeups.css             # Dedicated event writeups compilation page stylesheet
└── doc/
    ├── automation-updates.md    # Automated & tracked-path repository update audit log
    ├── event_glossary.md        # Synchronized glossary of event types, counts, and campaign summaries
    ├── db/                      # Database schema, RLS policies, and GitOps setup guides
    │   ├── event_raids_schema.sql
    │   └── gitops_two_way_sync_guide.md
    ├── files/                   # Event PDFs, certificates, proposals & community assets
    ├── idea/                    # Initiative brainstorming and mock requirements
    ├── logic/                   # Date & schema design notes
    ├── notes/                   # Curated Markdown event delegation notes, handnotes & transcripts
    ├── writeups/                # Compiled community event writeups synced from Supabase
    └── prompts/                 # Historical prompts, logs, transcripts, and development walkthroughs
```

---

## ⚡ How to Run Locally

Because the application fetches `raids.json` and local markdown notes asynchronously using the standard Fetch API, modern browsers will block these requests with a CORS policy if you open the `index.html` file directly using `file://`.

To run the project locally, serve the directory using a local web server:

### Option A: VS Code Live Server
1. Open the project folder in VS Code.
2. Install the **Live Server** extension.
3. Click **Go Live** in the status bar at the bottom-right of the window.

### Option B: Node.js (npx)
If you have Node.js installed, run:
```bash
npx http-server
```
Then navigate to the URL provided (usually `http://localhost:8080`).

### Option C: Python
If you have Python installed, run:
```bash
python -m http.server 8080
```
Then navigate to `http://localhost:8080` in your browser.

---

## 🤝 Community & Links
* **Official Facebook Guild:** [UITS Event Raiders Page](https://tinyurl.com/bdhsf7b4)
* **Main Open-Source Collective:** [oU1TS Community Project](https://ou1ts.netlify.app/)
* **Project Web Portal:** [oU1TS Events App](https://ou1ts.github.io/events)
* **Live RSS 2.0 Feed:** [feed.xml](https://ou1ts.github.io/events/feed.xml)

<br>
