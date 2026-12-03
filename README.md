
<img width="1093" height="511" alt="Screenshot 2026-07-18 154053" src="https://github.com/user-attachments/assets/831860df-9bd4-49c9-ba89-1cb7a9e3f378" />

# UITS Event Raiders

A clean, modern, and highly responsive Single Page Application (SPA) built for the **UITS Event Raiders** initiative. 

The core purpose of this initiative is to share updates about academic, tech, and cultural events (e.g., hackathons, coding contests, symposiums) and to coordinate groups of interested students to prepare for, travel to, and compete in these events together.

👉 **Read the full [Technical Documentation & Version History](documentation.md)** for detailed structural blueprints, SPA routing mechanisms, and code designs.
👉 **Read the [JavaScript Code Learning Guide](learning.md)** for an in-depth code architecture walkthrough of the app's dynamic scripts.

---

## Wish to Contribute? Make a PR!

Make sure of these Types of events currently added to the filter. <mark>If you wish to add more, reach out to me.</mark>

<img width="228" height="457" alt="Screenshot 2026-07-18 144934" src="https://github.com/user-attachments/assets/c222dca6-b012-4b60-8327-d92173caadbe" />

Then follow these steps:

[<img width="1488" height="837" alt="OmniPotato23 - UITS Event Raiders contribution guide  chNWVMZQI2w - 1488x837 - 0m03s" src="https://github.com/user-attachments/assets/6d61ad45-1e4b-48e8-b977-2d86f4772bce" />
](https://youtu.be/chNWVMZQI2w)


---

## 🌟 Key Features

1. **Single Page Application (SPA):** Seamless navigation using URL hash routing (`#home`, `#raids`, `#notes`, `#join`, `#learn-more`) which allows full browser back/forward history and direct bookmarking.
2. **Parent Collapsible Raid Cards & Selectable Titles:** Event cards are rendered as native parent `<details class="raid-card parent-raid-card">` components with selectable titles (`user-select: text` with smart drag/double-click debounce to prevent accidental toggling). Summary headers display dates, category tags, status, venue corner badges, and deep-link copy buttons; expanding reveals complete event specifications, multi-day schedules, external links, and a bottom-right **Formatted Text Copy Button** for instant sharing on WhatsApp, Discord, or notes.
3. **Past Raids Toggle & Auto-Unhide:** Past campaigns are hidden by default (`showPastRaids = false`) to emphasize active events. Features inline and stacked floating eye toggle buttons to reveal/hide past campaigns on demand. Direct navigation to past raid URLs automatically unhides past campaigns and updates toggle states.
4. **Dynamic Event Notes Section & JSON Dataset:** Dedicated reports/writeups tab (`#notes`) dynamically queried from `notes.json`, featuring category badges, event tags, delegation notes, directories, and guides from `doc/notes/`. Includes action links to the markdown viewer (`render.html`), deep links to corresponding campaign cards (`#raid-<N>`), skeleton shimmer loaders, and a direct "Download notes.json" export button mirroring the `raids.json` workflow.
5. **Interactive Campaign Calendar:** Visual month-by-month calendar modal opening dynamically to the current system month, with overlap count badges, day events overlay list, past-only date cell graying, and scroll viewport-tracking floating activation button.
6. **Type Filtering Dropdown:** Custom filter dropdown next to the calendar button to narrow down campaigns by event category. Keeps buttons aligned on a single row down to small mobile breakpoints (`380px`).
7. **Registration Deadlines Engine:** Computes remaining time or `(Closed)` warning states dynamically on card badges based on the user's system clock.
8. **Dual Theme Engine:** Stylized tactile toggle switch that flips between:
   * **Dark Mode (Default):** Tech-noir style featuring black/charcoal backgrounds and gold accents.
   * **Light Mode:** Fresh vibrant style featuring white, sky-blue, and emerald-green highlights.
   * Theme choices automatically persist via `localStorage` and honor system settings.
9. **Step-by-Step Onboarding:** Clear onboarding checklist inside `#join` to help students link up with maintainers, submit their Student ID verification, and synchronize their WhatsApp chat histories.
10. **Markdown Notes Integration:** A built-in local Markdown reader (`render.html` + `render.js`) to view delegation guidelines, preparation lists, and checklists directly on the website with theme sync, code highlighting, and LaTeX support.
11. **Local Cache-First Sync:** Aggressively fetches `tracker.json` using cache-bypassing fetch controls on page load to check remote state parameters against `localStorage` (key: `ev_tracker`), flushing local caches and downloading fresh event roadmap sheets when required.
12. **On-Screen Glassmorphic Alerts:** Warns users exactly 1 day prior to any registration end date using system web push messages and custom on-screen UI slides, saving token keys locally to avoid duplication.
13. **Background Push Notification Support:** Integrated OneSignal Web Push SDK page interfaces and globally hosted background service worker execution modules.
14. **GitOps Bidirectional Database Sync Pipeline:** Complete two-way synchronization between Supabase PostgreSQL (`public.event_submissions`) and the Git repository (`raids.json`). Database approvals trigger real-time GitHub Actions (`sync-database-raids.yml`) via native `pg_net` triggers, merging submissions into `raids.json` in canonical key order, updating `tracker.json`, and compiling `feed.xml`. Full setup guide in [`doc/db/gitops_two_way_sync_guide.md`](doc/db/gitops_two_way_sync_guide.md).
15. **Automated CI/CD Workflows:** Automated GitHub Actions pipelines for push notifications (`notify.yml`) and database sync (`sync-database-raids.yml`) triggered via repository dispatch, scheduled cron fallback (every 6 hours), and manual execution.
16. **RSS 2.0 Syndication Feed:** Live automated RSS 2.0 XML feed (`feed.xml`) generated via `.github/scripts/generate-rss.js` on every update, allowing external platforms (Discord, Telegram, RSS readers, or `b1t-Sched`) to syndicate active campaigns.

---

## 📂 Project Structure

```
events/
├── .github/
│   ├── scripts/
│   │   ├── generate-rss.js          # Automated RSS 2.0 feed generator script
│   │   ├── send-push.js             # OneSignal REST API automated Node.js dispatch script
│   │   ├── sync-supabase-to-git.js  # Fetches approved proposals from Supabase & updates raids.json
│   │   └── sync-git-to-supabase.js  # Seeds git commits on raids.json into Supabase submissions table
│   └── workflows/
│       ├── notify.yml               # GHA event notification and alerting pipeline
│       └── sync-database-raids.yml  # Bidirectional GitOps sync pipeline (cron, dispatch, manual)
├── feed.xml                 # Live RSS 2.0 XML syndication feed
├── index.html               # Main SPA layout skeleton (with OneSignal SDK integration & RSS discovery)
├── pages.js                 # Page-specific controllers & renderers (#raids, #notes, calendar, filters)
├── writeups.html            # Dedicated contributor event writeups & author compilation page
├── writeups.js              # Writeups compilation controller, author filtering & Markdown draft export
├── style.css                # Custom CSS variables, transitions, responsive grids, and toast styles
├── app.js                   # Core route controller, caching verification, local alerts & auth/CMS/dashboard
├── OneSignalSDKWorker.js     # OneSignal background push message registration service worker
├── tracker.json             # Metadata synchronization tracking registry
├── learning.md              # Comprehensive JS code architecture & learning guide
├── raids.json               # Data file containing event lists (scraped from Phoenix Summit 2026)
├── render.html              # Local Markdown document rendering viewer
├── render.js                # Markdown viewer controller and theme synchronization
├── documentation.md         # Detailed project documentation and architecture specs
├── css/
│   ├── render.css           # Markdown renderer theme styling
│   └── writeups.css         # Dedicated event writeups compilation page stylesheet
└── doc/
    ├── db/                  # Database schema, RLS policies, and GitOps setup guides
    │   ├── event_raids_schema.sql
    │   └── gitops_two_way_sync_guide.md
    ├── idea/                # Initiative brainstorming and mock requirements
    ├── notes/               # Custom markdown notes linked from event cards
    └── prompts/             # Historical prompts, logs, and development walkthroughs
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
