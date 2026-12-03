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
│   │   ├── generate-rss.js      # Automated RSS 2.0 feed generator script
│   │   └── send-push.js         # OneSignal REST API automated Node.js dispatch script
│   └── workflows/
│       └── notify.yml           # GHA event notification and alerting pipeline
├── feed.xml                     # Live RSS 2.0 XML syndication feed
├── index.html                   # Main SPA layout and templates (with OneSignal SDK injection & RSS discovery)
├── pages.js                     # Separated SPA page controllers & renderers (#raids, #notes, calendar, filters)
├── writeups.html                # Dedicated temporary event writeups & author compilation page
├── writeups.js                  # Writeups page controller, author filter & markdown draft compiler
├── style.css                    # Global stylesheet, design system, and custom toast notification CSS
├── app.js                       # Core SPA router, theme controller, caching validation, notifications & auth/CMS/dashboard
├── OneSignalSDKWorker.js         # OneSignal background push message registration service worker
├── tracker.json                 # Metadata synchronization tracking registry
├── learning.md                  # Comprehensive JS code learning guide
├── notes.json                   # Dynamic data file cataloging event delegation notes & guides
├── raids.json                   # Dynamic data file storing event lists
├── render.html                  # Local Markdown document rendering viewer
├── render.js                    # Markdown parser controller & theme syncing
├── LICENSE                      # Repository license
├── README.md                    # Quick-start project readme
├── css/
│   ├── render.css               # Markdown viewer stylesheet (KaTeX/Highlight/TOC)
│   └── writeups.css             # Dedicated event writeups compilation page stylesheet
└── doc/
    ├── idea/
    │   └── Website-Prompt-for-Event-Raiders.md   # Initial specs
    ├── notes/
    │   └── phoenix-summit-2026.md                # Delegate guidelines markdown
    └── prompts/
        ├── 1. Building Event Raiders SPA.md      # Development logs
        ├── 1.1 implementation_plan.md           # Implementation blueprint
        ├── 1.2 walkthrough.md                   # Initial release summary
        └── 1.3 walkthrough.md                   # Updated release summary
```

---

## 3. Core Feature Details

### A. SPA Hash Routing
* **How it works:** The application listens to `window.location.hash` changes. When a hash is modified (e.g. `#raids`), `app.js` runs `routePage()`.
* **State Sync:** It adds the `.active` class to the matching section and navbar link while hiding the others. If the hash is empty or invalid, it defaults to `#home`.
* **Benefits:** Natively supports browser history (back/forward buttons) and makes direct-linking to sections (e.g. sharing the onboarding guide via `#join`) fully bookmarkable.

### B. Dynamic JSON Fetching & Dropdown Parsing
* **Data Separation:** Event records are kept in `raids.json` and fetched asynchronously via the Fetch API.
* **Metadata Schema Expansion:** Objects in `raids.json` support standard metadata such as `"Type"` (representing categories like Hackathons, Programming, etc.), `"RegEndDate"` (the registration deadline date in YYYY-MM-DD format), `"OutsideDhaka"` (boolean flag for events hosted outside Dhaka), and `"IsOnline"` (boolean flag for virtual/online events).
* **Collapsible Dropdowns:** The `subEvents` property in `raids.json` is a reusable array of items. `app.js` parses this array and renders semantic HTML5 `<details>` and `<summary>` components inside the schedule card.
* **XSS Prevention:** Elements (titles, prices, descriptions) are rendered dynamically using `textContent` and basic HTML escaping to block malicious script injections.
* **Dynamic Registration Status:** `app.js` formats the registration deadline string and dynamically compares it against the local system time. It appends a colored status indicator to the metadata group inside the dropdown—closed deadlines are shown as gray/muted with a `(Closed)` label, and open deadlines are highlighted in green.

### C. Unified Theme Engine
* **Theme Switching:** Managed by toggling the `.light-theme` class on the `<body>` element.
* **CSS Custom Properties:** Both dark and light themes share identical variable tokens (e.g. `--bg-primary`, `--accent`) defined in HSL ranges for animations.
* **Preferences Sync:** The selected theme is stored in `localStorage` and synchronized automatically when loading markdown files in `render.html`. It defaults to the user's system preferences (`prefers-color-scheme`) on initial load.

### D. Markdown Notes Renderer
* **Libraries:** Uses `marked.js` for MD parsing, `DOMPurify` for sanitizing markup, `highlight.js` for syntax highlighting, and `KaTeX` for mathematical LaTeX equations.
* **Table of Contents (ToC):** Dynamically parses headers (`h1`, `h2`, `h3`, `h4`) and compiles a slide-out navigation panel with sticky header offsets.

### E. Raid Card Deep Linking & Highlight Animation
* **Deep Linking**: SPA hash routing intercepts hashes matching `#raid-<number>` (e.g. `#raid-1`), internally redirects the user to the `#raids` section, and identifies the target raid card.
* **Smooth Scrolling**: Once the dynamic raid data loads and renders, the page automatically performs a smooth scroll centering the targeted card in the viewport.
* **Highlight Animation**: Applies a brief pulse animation (`highlightPulse`) which scales the card slightly, updates the border to the accent color, and casts a glowing box shadow using the theme's accent color (gold for dark, blue for light).
* **Copy Link Button**: Each card features a highlighted copy button next to the status badge. Clicking it copies the absolute URL of the specific card to the clipboard and triggers a 2-second visual feedback (checkmark icon change).

### F. Campaign Calendar View
* **Campaign Calendar**: An interactive modal-based calendar view matching the `"startDate"` of each raid campaign. Enforces a perfectly square ratio and height of `50vh` (mobile) / `60vh` (desktop) at the body root level to bypass translation containment constraints.
* **Overlap & Redirection**: Displays event counts at the top-right corner of highlighted day cells when multiple events overlap. Clicking a highlighted cell slides up a vertical list overlay of event titles. Clicking a title closes the modal and deep-links directly to the card using `#raid-<number>`.
* **Past Date Cell Graying**: Date cells where all campaigns have `"Status": "Past"` are rendered with grayed-out muted styling (`.calendar-day.highlighted.past-only`). If a date cell has multiple overlapping events, it is only grayed out if every event on that date is past; dates with at least one active/future event retain full accent highlight colors. Grayed-out cells remain fully clickable.

### G. Event Type Dropdown Filtering & Row Wrapping
* **Category Filtering:** A custom dropdown button container is placed next to the "Calendar View" button. Selecting a type filters the cards displayed in the DOM dynamically, updating based on categories: Hackathons, Programming, Conferences / Webinars, Congress, Bug Bounties / CTF, Game Jams, Idea & Bizcomps, Olympiad / Carnival.
* **Deep Link Reset Integration:** Navigating directly to a card via a hash link automatically resets the category filter to "All Types", ensuring the targeted card is present in the DOM and accessible for highlighting and scrolling.

### H. Past Raids Toggle & Auto-Unhide Subsystem
* **Default Visibility State**: Past raids (events with `"Status": "Past"` or whose `"endDate"` precedes the current system date) are hidden by default (`showPastRaids = false`), presenting users with current and upcoming campaigns first.
* **Toggle Controls & Dual Sync**: An inline toggle button (`#toggle-past-raids-btn`) and stacked floating eye action button (`#floating-past-raids-btn`) allow users to unhide/hide past raids dynamically. Clicking either button synchronizes active styles, eye/eye-off icons, aria attributes, and triggers re-rendering.
* **Deep-Link Auto-Unhide**: Opening a past raid via deep-link URL (e.g. `#raid-1`) automatically sets `showPastRaids = true`, updates toggle UI states to "unhide", renders the target card, and scrolls to it.

### I. Raid Card Summary & Expanded Details Modal
* **Compact Summary Cards**: Each raid item in `#raids-container` is rendered as a `<div class="raid-card parent-raid-card">` inside `.raid-card-wrapper`, displaying `"dateRange"`, `"Type"` tag, `"Status"` badge, selectable `"title"`, protruding copy-link button, bottom-right venue location badge, and an explicit `.raid-expand-btn` button.
* **Expanded Details Modal (`#raid-details-modal`)**: Clicking the expand button (or card summary) opens `#raid-details-modal` instead of expanding the card downward at the bottom. The modal displays the full description, Venue, Fees, Registration Deadline, collapsible Schedule sub-events, resource links, and Copy Link / Copy Details / Edit actions.
* **FLIP Expand & Minimize Animation**: `openRaidDetailsModal()` measures the source card's viewport rect and animates the modal from the card's exact position and scale to center; `closeRaidDetailsModal()` reverses the transform to minimize the modal smoothly back to the initial raid card position.

### J. Venue Location Corner Badges & Map Link Integration
* **Corner Badge Placement**: Positioned at the bottom-right corner of each raid card summary header (`.parent-raid-summary`) using absolute positioning (`.raid-venue-corner-badge`).
* **Online Badge**: Renders a blue/cyan pill tag with text `"Online"` when `"IsOnline": true` in `raids.json`.
* **Dynamic OutsideDhaka Badge**: Renders an interactive `<a>` element linking directly to Google Maps (`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raid.venue)}`). Uses an automated 2-second interval (`setInterval`) with smooth fade transitions toggling between ~~Dhaka~~ (strikethrough text) and `📍` (borderless, backgroundless location pin SVG icon only). Prevents card collapse on click via `e.stopPropagation()`.
* **Static Dhaka Physical Venue Badge**: Renders a clean borderless & backgroundless location pin icon `📍` linked to Google Maps for in-person events in Dhaka (`"OutsideDhaka": false` & `"IsOnline": false`).
* **Protruding Copy Link Button**: Relocated `.copy-raid-link-btn` to hang protruded outside the top-right corner (`top: -10px; right: -10px`) attached to `.parent-raid-summary` (`<summary>`), ensuring the button remains permanently visible even when the parent card and all nested dropdowns are collapsed. Styled with a 32px circular shape, theme elevation shadows, and hover scale interactions.

### K. Caching, Web Push & Deadline Alerting Subsystem
* **Synchronization & Caching:** The static site loads `tracker.json` with `{ cache: 'no-cache' }` upon DOM load, comparing it against `localStorage` (key: `ev_tracker`). If new events exist (e.g. `eventsCount` is greater), it forces a cache-bypassing reload of `raids.json` using `{ cache: 'no-cache' }`.
* **On-Screen Toast alerts:** A premium glassmorphic toast notification slide-in warning is rendered dynamically if the client clock is exactly 1 day prior to any `RegEndDate` parsed from `tracker.json`'s `activeReminders` list. Commits a unique token to `localStorage` (e.g. `ev_alert_sent_[raidNum]`) to block duplicate triggers.
* **OneSignal Web Push Integration:** A pre-built `OneSignalSDKWorker.js` service worker and CDN SDK are loaded to facilitate native background push subscriptions across mobile and desktop devices.
* **Automated CI/CD Workflows:** When merges occur on `raids.json`, GitHub Actions launches a Node.js process `send-push.js` using repository credentials (`ONESIGNAL_APP_ID`, `ONESIGNAL_REST_API_KEY`) to push alerts. The same pipeline scans deadlines daily at `06:00 AM UTC`, sends alerts for tomorrow's deadlines, and pushes updated `tracker.json` states back to git.

### L. RSS 2.0 Syndication Feed Subsystem
* **RSS 2.0 Specification Compliance**: Generates a standard XML feed (`feed.xml`) from `raids.json` featuring active/upcoming campaigns with full metadata, sub-event breakdowns, dates, registration deadlines, and deep links.
* **Automated Feed Generation Script**: `.github/scripts/generate-rss.js` parses `raids.json`, evaluates event statuses dynamically against the system clock, escapes XML entities, formats RFC 822 timestamps, and compiles valid RSS 2.0 channels with `<atom:link rel="self" ...>` discovery.
* **Browser Auto-Discovery**: Added `<link rel="alternate" type="application/rss+xml" title="UITS Event Raiders RSS Feed" href="feed.xml">` in `index.html` `<head>` for native browser and RSS reader detection.
* **CI/CD Integration**: The GitHub Actions workflow (`.github/workflows/notify.yml`) runs `node .github/scripts/generate-rss.js` on every push to `raids.json` or daily cron run, automatically committing and pushing the updated `feed.xml` to GitHub Pages.
* **Cross-Platform Syndication**: Allows third-party platforms (e.g., Discord webhooks via Zapier/MonitoRSS, Telegram broadcast bots, RSS aggregators, or the sister project `b1t-Sched`) to consume active campaigns in real-time.

---

## 4. Version History & Changelog

### 🚀 v1.18.0 — Temporary Event Writeups CMS & Author Compilation Hub (Current)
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
