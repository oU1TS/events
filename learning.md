# UITS Event Raiders - JavaScript Code Architecture & Learning Guide

Welcome to the technical learning guide for the **UITS Event Raiders** portal. This guide explores the architecture of [app.js](app.js)—the main client-side JavaScript engine. 

The application is built entirely on raw, vanilla web standards (**HTML5, CSS3, and ES6+ JavaScript**) with zero build steps or framework overhead. This document details how each module works under the hood and how it affects the user experience (UX) and front-end interface.

---

## Table of Contents
1. [Architectural Paradigm: Client-Side SPA](#1-architectural-paradigm-client-side-spa)
2. [Module Breakdown](#2-module-breakdown)
   * [Theme Management (Dark/Light Syncing)](#theme-management-darklight-syncing)
   * [SPA Hash Router & Deep Linking](#spa-hash-router--deep-linking)
   * [Asynchronous Data Layer & Card Renderers](#asynchronous-data-layer--card-renderers)
   * [Interactive Campaign Calendar Controller](#interactive-campaign-calendar-controller)
   * [Custom Category Dropdown Filter](#custom-category-dropdown-filter)
   * [Mobile Velocity Scroll Multiplier](#mobile-velocity-scroll-multiplier)
   * [Client-Side Caching & Local Storage Engine](#client-side-caching--local-storage-engine)
   * [OneSignal Web Push Integration & Background Workers](#onesignal-web-push-integration--background-workers)
   * [GitHub Actions Automated Pipeline](#github-actions-automated-pipeline)
   * [RSS 2.0 Feed Generator & Syndication Subsystem](#rss-20-feed-generator--syndication-subsystem)
3. [User Experience (UX) Impact Matrix](#3-user-experience-ux-impact-matrix)

---

## 1. Architectural Paradigm: Client-Side SPA
The portal operates as a **Single Page Application (SPA)** where all page sections are loaded into the DOM statically on the first request and visibility is toggled dynamically. Page-specific controllers and renderers (`#raids` and `#notes`) are modularized in [pages.js](pages.js) (`window.EventRaidersPages`), while core routing, theme management, caching/alerts, and authentication reside in [app.js](app.js). Heavy resources—such as event logs, calendar configurations, and technical writeups—are queried asynchronously using the Fetch API only when needed.

This approach delivers:
* **Sub-millisecond navigation transitions** without browser reloads.
* **Compact bandwidth profile**, downloading only the core framework layout first, then loading raw event lists on demand.
* **Offline-friendly rendering capabilities** once initial page assets are cached by the browser.

---

## 2. Module Breakdown

### Theme Management (Dark/Light Syncing)
* **Target Elements:** `body.light-theme`, `#theme-toggle`.
* **State Keys:** `localStorage.getItem('theme')`, `window.matchMedia('(prefers-color-scheme: light)')`.

#### How it works:
1. `initializeTheme()` inspects the local storage for an explicit user preference. If none exists, it falls back to the user's system preferences using standard CSS media queries (`matchMedia`).
2. When the user clicks the theme toggle button, `toggleTheme()` toggles the `.light-theme` class on the `<body>` element and saves the state.
3. Accessibility properties (`aria-label`) are updated dynamically via `updateThemeToggleAccessibility()` to describe the toggling outcome.

#### UX/Frontend Impact:
* Saves the selected theme persistently so the website loads in the user's preferred layout on subsequent visits.
* Seamless transition between themes using CSS color variables.
* Integrates with the Markdown notes renderer (`render.html`) by synchronizing the local storage theme value.

---

### SPA Hash Router & Deep Linking
* **Methods:** `routePage()`, `scrollToRaid()`.
* **Listener:** `window.addEventListener('hashchange', routePage)`.

#### How it works:
1. The script registers a listener on the `hashchange` browser event. Clicking navigation links (e.g., `<a href="#raids">`) updates the URL hash, firing `routePage()`.
2. The router validates the new hash against `validRoutes`. If an invalid or empty hash is detected, it falls back to `#home` and updates the URL silently via `history.replaceState()`.
3. It iterates over all sections and nav links, adding the `.active` class to matching elements and removing it from others. 
4. **Deep Linking Hooks:** If the hash starts with `#raid-`, it extracts the numeric ID (e.g., `#raid-3`), resets the active category filter, updates section visibility to `#raids`, and calls `scrollToRaid()` to smooth-scroll directly to the target card and pulse its borders using a CSS animation (`.highlighted`).

#### UX/Frontend Impact:
* Natively supports the browser's native **Back / Forward** navigation buttons.
* Allows users to bookmark or share direct URLs to specific events (e.g., `index.html#raid-2`), which automatically focuses and highlights the corresponding card layout.
* Handles note redirects gracefully in the same browser tab, facilitating seamless back-and-forth reading of documentation.

---

### Asynchronous Data Layer & Card Renderers
* **Methods:** `loadPastRaids()`, `filterAndRenderRaids()`, `renderRaids()`, `renderEventNotes()`, `getShortTitle()`, `formatLocalDate()`.
* **Data Origin:** [raids.json](raids.json).

#### How it works:
1. When visiting `#raids`, the app triggers `loadPastRaids()` to fetch `raids.json`. When visiting `#notes`, the app triggers `loadEventNotes()` to fetch `notes.json`.
2. Dedicated flags (`isDataLoading` and `isNotesLoading`) prevent redundant concurrent network queries from running simultaneously.
3. **Dedicated Notes Loading Engine (`notes.json`):** `loadEventNotes()` asynchronously fetches `notes.json`, caching entries in memory (`eventNotesData`). `renderEventNotes()` builds rich resource cards with category badges, raid number indicators, descriptions, tag pills, markdown viewer links (`render.html?file=...`), and campaign deep links (`#raid-<N>`).
4. **Resilient Notes Cross-Referencing:** If an event in `raids.json` or an approved database proposal contains a custom `links.notes` markdown path not already indexed in `notes.json`, `renderEventNotes()` automatically synthesizes and appends a card dynamically, preventing note omissions.
3. **Shortening Utility:** `getShortTitle()` programmatically extracts clean event titles (e.g. splitting at colons or brackets) to keep text blocks concise.
4. **Dates Engine:** `formatLocalDate()` translates raw ISO date values (e.g. `2026-07-08`) into formatted local dates (e.g. `8 July 2026`).
5. **Deadlines Checker:** Renders deadlines dynamically. It compares system time against `"RegEndDate"`. If the current time is past the deadline, it appends a red/gray `(Closed)` pill; otherwise, it computes remaining days and styles it in green.
6. **Parent Collapsible Card Builder:** `renderRaids()` structures each event as a parent collapsible `<details class="raid-card parent-raid-card">` element.
   - The `<summary class="parent-raid-summary">` header displays `"dateRange"`, `"Type"` tag, `"Status"` badge, `"title"`, copy button, bottom-right venue location badge (`IsOnline` / `OutsideDhaka`), and rotating chevron.
   - The `.parent-raid-body` contains full descriptions, mobile "See More" toggle, venue/fee/schedule details dropdown, and external links.
   - Deep-linking (`scrollToRaid()`) automatically sets `card.open = true` when navigating to a card.
7. **Venue Location Corner Badges & Map Link Engine:** Evaluates `"IsOnline"` and `"OutsideDhaka"` attributes in `raids.json`. Appends `.raid-venue-corner-badge` positioned absolutely at the bottom-right corner of the summary header (`bottom: 0.25rem; right: 0;`). When `"OutsideDhaka": true`, renders an interactive Google Maps anchor link that cycles every 2 seconds (`setInterval`) between ~~Dhaka~~ (strikethrough text) and `📍` (location pin SVG icon only, no text) with smooth `.fade-transition` keyframes. For physical Dhaka events (`"OutsideDhaka": false` & `"IsOnline": false`), renders a static location pin `📍` linked to Google Maps.
8. **Protruding Top-Right Copy Button:** Appended `.copy-raid-link-btn` directly to `summaryEl` (`<summary>`) with absolute coordinates `top: -10px; right: -10px` on `.parent-raid-summary` (`overflow: visible`), creating an elevated circular button that protrudes past the card boundary and remains permanently visible even when the parent card and all nested dropdowns are collapsed.

```mermaid
graph TD
    A[User visits #raids / #notes] --> B{pastRaidsData loaded?}
    B -- Yes --> C[Render matching view instantly]
    B -- No --> D[Fetch raids.json asynchronously]
    D --> E[Parse JSON contents]
    E --> F[Cache data globally in memory]
    F --> G[Render Parent Collapsible Card Grid]
```

#### UX/Frontend Impact:
* Loading skeleton placeholders (`.raid-card.skeleton`) are displayed during retrieval to reduce perceived load time.
* Cards collapse by default to provide a clean roadmap dashboard, expanding on demand or upon deep-link navigation.
* Prevents unwanted card toggling when copying links via `e.stopPropagation()` and `e.preventDefault()`.

---

### Past Raids Toggle & Floating Controls
* **Methods:** `initPastRaidsToggle()`, `updatePastRaidsToggleUI()`, `isPastRaid()`.
* **State Variables:** `showPastRaids` (default: `false`), `currentFilterType`.

#### How it works:
1. `isPastRaid(raid)` evaluates if a campaign is in the past based on `"Status": "Past"` or by comparing system time against `"endDate"`.
2. When `showPastRaids` is `false`, `filterAndRenderRaids()` filters out past campaigns.
3. Clicking the inline toggle (`#toggle-past-raids-btn`) or floating eye button (`#floating-past-raids-btn`) toggles `showPastRaids` between `false` and `true`, updating icons (eye vs eye-off), active glow states, and re-rendering visible cards.
4. Viewport `IntersectionObserver` fades in both `#floating-calendar-btn` and `#floating-past-raids-btn` stacked in the bottom-right corner when scrolled past the top controls container while on `#raids`.
5. Mobile CSS `@media (max-width: 640px)` displays `#toggle-past-raids-btn` as a centered icon button while keeping text labels for Calendar and Event Type controls.

#### UX/Frontend Impact:
* Hides past events by default to prioritize active upcoming campaigns.
* Allows instant unhiding/hiding of past campaigns from anywhere on the page via the floating action stack.
* Deep-linking to past raid URLs (e.g. `#raid-1`) automatically unhides past campaigns and expands the target card.

---

### Interactive Campaign Calendar Controller
* **Methods:** `initCalendar()`, `renderCalendarGrid()`, `openModal()`, `closeModal()`, `openOverlay()`.

#### How it works:
1. `initCalendar()` hooks events up to month traversal controls, modal drawers, and interactive day overlays.
2. Calendar days are mapped into a grid based on month start offsets and total day counts.
3. The engine parses `"startDate"` keys in the cached events database. If campaigns fall on a given day, it overlays visual indicators.
4. **Overlap Algorithm:** Calculates if multiple events overlap on a single date, rendering a counter badge (`+2`) when necessary.
5. **Past Date Cell Evaluation:** Executes `dayEvents.every(raid => isPastRaid(raid))` for each day cell. If true, appends `.past-only` to style the cell in grayed-out muted tones while retaining full clickability.
6. **IntersectionObserver Hook:** Attaches an observer to the static calendar button. Once scrolled past the hero view, it slides in floating action buttons (`.floating-calendar-btn.show`) at the bottom corner for quick access.

#### UX/Frontend Impact:
* Provides a visual timeline of active vs past events directly on calendar cells.
* Allows users to click on highlighted or grayed-out calendar dates to display a sliding list overlay of that day's events, which deep-links directly to their detail cards.

---

### Custom Category Dropdown Filter
* **Methods:** `initDropdownFilter()`, `resetTypeFilter()`.
* **State Variable:** `currentFilterType`.

#### How it works:
1. Tracks clicking on custom dropdown options. When a category tag (e.g. "Hackathons") is clicked, it sets `currentFilterType` and calls `filterAndRenderRaids()`.
2. Accessible layout updates (`aria-expanded="true/false"`, `aria-selected="true/false"`) are dispatched on structural triggers.
3. Automatically shuts the active container dropdown menu if the user clicks anywhere else outside the bounds of the container element.
4. `resetTypeFilter()` restores the selector to "All Types" whenever deep links are resolved.

#### UX/Frontend Impact:
* Allows students to narrow down the roadmap based on their specific technical disciplines (e.g., filtering out Business Competitions to focus entirely on CTFs).

---

### Mobile Velocity Scroll Multiplier
* **Methods:** `initMobileScrollMultiplier()`.

#### How it works:
1. Checks viewport sizing (`window.innerWidth <= 768`).
2. Listens to `touchstart` and `touchend` events to track scroll directions (`diffY`) and touch interaction duration.
3. Calculates speed: if a touch interaction is completed in under 300 milliseconds and spans a distance greater than 30 pixels, it recognizes it as a velocity flick.
4. Programmatically scrolls the window via `window.scrollBy()` with a scaled multiplier factor (`diffY * 1.2`) using smooth scrolling options.

#### UX/Frontend Impact:
* Counters the default mobile browser drag friction on long lists.
* Delivers fluid, bouncy navigation physics that feel modern and premium.

---

### Client-Side Caching & Local Storage Engine
* **Methods:** `initCacheAndNotifications()`, `checkRegistrationDeadlines()`, `triggerDeadlineNotification()`, `showUiToastNotification()`.
* **State Keys:** `localStorage.getItem('ev_tracker')`, `localStorage.getItem('ev_alert_sent_[raidNum]')`.
* **Data Origin:** [tracker.json](tracker.json).

#### How it works:
1. **Aggressive Cache Bypass:** During initialization, `initCacheAndNotifications()` performs an explicit `fetch('tracker.json', { cache: 'no-cache' })` to download the synchronization registry state directly from the server.
2. **State Validation:** Checks the local storage key `ev_tracker`. If the remote `eventsCount` is greater than the cached count, it immediately invalidates the local cache parameters.
3. **Forced Refresh:** Triggered asynchronously, the app re-fetches `raids.json` using `{ cache: 'no-cache' }` to pull the new event data immediately, updating the local storage parameters and rendering fresh cards.
4. **Deadline Check:** Iterates over the tracker's `activeReminders`. If the client's current date is exactly 1 day prior to a raid's `regEndDate`, it checks if a token flag has been set in `localStorage`. If not, it dispatches notifications and sets the token.

#### UX/Frontend Impact:
* **Immediate Content Availability:** Guarantees that users receive newly deployed campaigns without waiting for browser asset cache expiry (e.g. up to 24 hours).
* **Double-layered Alerting:** Shows a premium glassmorphic toast notification on-screen alongside system notifications so the user is guaranteed to see it.
* **Redundancy Protection:** Commits flags to local storage to block duplicate alerts.

---

### OneSignal Web Push Integration & Background Workers
* **Files:** [index.html](index.html), [OneSignalSDKWorker.js](OneSignalSDKWorker.js).
* **SDK:** `OneSignalSDK.page.js`.

#### How it works:
1. **Page Integration:** `index.html` loads the official CDN-hosted page SDK and runs `OneSignal.init()` with custom theme parameters.
2. **Background Worker:** A service worker file `OneSignalSDKWorker.js` at the root directory level imports the worker engine script from OneSignal to support background push notifications.
3. **Localhost Support:** Includes `allowLocalhostAsSecureOrigin: true` to support developers testing local setups.

#### UX/Frontend Impact:
* Integrates a stylish native-themed opt-in bell button at the bottom-left of the viewport.
* Enables background message delivery even when the user does not have the website active in any browser tab.

---

### GitHub Actions Automated Pipeline
* **Files:** [.github/workflows/notify.yml](.github/workflows/notify.yml), [.github/scripts/send-push.js](.github/scripts/send-push.js).
* **Data Sources:** [raids.json](raids.json), [tracker.json](tracker.json).

#### How it works:
1. **Push Trigger:** Whenever a new raid is merged into `raids.json`, GHA starts the workflow, runs `send-push.js`, reads the newest entry at index `0`, and sends a OneSignal Push message with credentials read from repository secrets.
2. **Cron Trigger:** Every morning at `06:00 AM UTC`, a cron schedule triggers the workflow with a `--deadline-check` flag. The script identifies campaigns closing tomorrow and sends reminders.
3. **State Pushback:** Updates the `activeReminders` and `reminderSent` states inside `tracker.json` and automatically commits/pushes the file back to the repository.

#### UX/Frontend Impact:
* Automates notification dispatches, removing human error.
* Synchronizes tracking registries seamlessly.

---

### RSS 2.0 Feed Generator & Syndication Subsystem
* **Files:** [.github/scripts/generate-rss.js](.github/scripts/generate-rss.js), [feed.xml](feed.xml), [index.html](index.html).
* **Data Sources:** [raids.json](raids.json).

#### How it works:
1. **Dynamic Active Filtering:** Reads `raids.json` and evaluates each raid item with `isPastRaid(raid)`. Only active or future campaigns are included in the feed channel.
2. **XML Escaping & Schema Mapping:** Escapes unsafe XML characters (`<`, `>`, `&`, `'`, `"`) and converts dates to standardized RFC 822 format (`date.toUTCString()`).
3. **Rich HTML Payloads:** Compiles comprehensive CDATA-encapsulated descriptions including date ranges, categories, venues, fees, registration deadlines, nested sub-events, and resource links.
4. **Auto-Discovery:** Injects `<link rel="alternate" type="application/rss+xml" ...>` into `index.html` allowing browsers and feed aggregators to automatically discover the feed.
5. **CI/CD Integration:** Triggered inside `.github/workflows/notify.yml` to automatically recompile `feed.xml` on any push to `raids.json` or daily cron execution.

#### UX/Frontend Impact:
* **Decoupled Cross-Platform Syndication:** Allows users to receive event notifications via their preferred platforms (Discord channels, Telegram broadcast bots, Feedly/NetNewsWire RSS apps) without visiting the website.
* **Seamless Ecosystem Integration:** Provides a lightweight standard feed for external web apps (like `b1t-Sched`) to embed active campaigns in their sidebars.

---

### Central Supabase Authentication & Role-Based Access Subsystem
* **Files:** [app.js](app.js), [index.html](index.html), [style.css](style.css), [env-config.js](env-config.js), [doc/db/event_raids_schema.sql](doc/db/event_raids_schema.sql).
* **Database Tables:** `public.profiles` (central), `public.event_roles` (project-scoped).

#### How it works:
1. **Central Database Connection:** Bootstraps `@supabase/supabase-js@2` using credentials configured in `env-config.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`), sharing identical user profiles across `ou1ts.github.io` sub-projects.
2. **Google OAuth Sign-In:** Leverages `supabaseClient.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })`. Handles redirect callbacks cleanly by stripping OAuth hashes/query strings from the browser URL bar via `window.history.replaceState`. Automatically retrieves the user's avatar from OAuth metadata and displays it in the dashboard.
3. **Session Persistence & Role Sync:** Evaluates `supabaseClient.auth.getSession()` on DOM load and tracks changes via `onAuthStateChange`. Resolves user profile information and queries `public.event_roles` to determine access tier (`admin`, `mod`, or `user`).
4. **Adaptive Desktop & Mobile UI Buttons:** Desktop viewports render a floating action button (`#desktop-auth-btn`), while mobile viewports position the button at the bottom of the navigation sidebar (`#mobile-auth-btn`). Both dynamically convert from "Login" to "Dashboard" (displaying user initials or avatar, plus role badge) when authenticated.
5. **Guild Dashboard Console:** Renders account specifications, member ID, department, recent submission status history, and securely places the application's Log Out action inside the dashboard modal.

---

### Event Proposals & Community Review Workflow Subsystem
* **Files:** [app.js](app.js), [index.html](index.html), [style.css](style.css), [raids.json](raids.json).
* **Database Tables:** `public.event_submissions`.

#### How it works:
1. **Member Proposal Modal:** Authenticated users can propose new raids or suggest edits to existing events through `#event-form-modal`. Clicking "✏️ Edit" directly on any raid card pre-populates all existing parameters (dates, categories, fees, venues, sub-events repeater, links). Submissions are recorded in `public.event_submissions` with `status: 'pending'`.
2. **Staff Review Dashboard:** Admins and Moderators access `#review-dashboard-modal` featuring real-time tabbed status views (Pending, Approved, Rejected). For event edits, a visual side-by-side diff table highlights modified parameters against the active `raids.json` data.
3. **Approval, Live Sync & Reload Persistence:** Approving a submission updates its database record to `status = 'approved'`, saves the approved item in `localStorage` (`event_raids_approved_cache`), and patches the in-memory `pastRaidsData`. On subsequent page loads, `loadPastRaids()` immediately applies cached approved submissions and queries `public.event_submissions` from Supabase to merge any approved additions or updates, guaranteeing database additions persist seamlessly across page reloads.
4. **JSON Export Engine:** The review dashboard features one-click "Download raids.json" and "Copy JSON" tools, merging approved submissions into a clean, formatted JSON payload ready for direct git commit.
5. **Moderator Management Console:** Admins can open `#mod-management-modal` to search all registered community profiles and toggle/assign Moderator permissions in `public.event_roles`.

---

## 3. User Experience (UX) Impact Matrix

| Component | Code Implementation | Front-end Visual Effect | UX Benefit |
| :--- | :--- | :--- | :--- |
| **Theme Switcher** | `initializeTheme`, `toggleTheme` | Syncs variables (`--bg-primary`, etc.) | Prevents late-night eye strain; honors OS presets. |
| **SPA Router** | `routePage`, `scrollToRaid` | Active menu states, cards pulse highlight | No reload delays; bookmarkable event states. |
| **Notes View** | `renderEventNotes`, `getShortTitle` | Compact card items, same-tab loading | Clean visual dashboard; back button returns safely. |
| **Parent Collapsible Cards** | `renderRaids`, `scrollToRaid` | `<details>` summary cards, rotating chevrons | Keeps roadmap clean; auto-expands details on click or deep link. |
| **Past Raids Toggle** | `initPastRaidsToggle`, `isPastRaid` | Inline button & stacked floating eye button | Hides past campaigns by default; auto-unhides past raids on URL deep links. |
| **Interactive Calendar** | `initCalendar`, `IntersectionObserver` | Month grids, overlay lists, floating buttons | Combines roadmap timeline overview with single-click card access. |
| **Category Filter** | `initDropdownFilter` | Dynamic grid updates | Filters out noise to show relevant competitions. |
| **Local Cache Sync** | `initCacheAndNotifications` | Compares counts/dates with remote | Flushes stale cache data on new raid releases instantly. |
| **Deadline Alerts** | `checkRegistrationDeadlines` | Premium glassmorphic toasts & system push warnings | Alerts user exactly 1 day before registration closes; prevents duplicate alerts. |
| **GHA Pipeline** | `send-push.js` & `notify.yml` | Automatic OneSignal API trigger | Sends automated, credentials-secured notifications on new raids or upcoming deadlines. |
| **RSS Feed Syndication** | `generate-rss.js` & `feed.xml` | Public RSS 2.0 XML endpoint & HTML discovery | Enables cross-platform alerts (Discord, Telegram, b1t-Sched) with zero manual overhead. |
| **Central Database Auth** | `initSupabaseAuth`, `syncAuthState` | Floating desktop & mobile bottom sidebar auth buttons | Unified account management across oU1TS initiatives with persistent session memory. |
| **Google OAuth Sign-In** | `signInWithOAuth`, `syncAuthState` | One-click Google button in modal with brand icon & avatar rendering | Frictionless onboarding; auto-extracts name and profile image with zero typing. |
| **Raid Proposal & In-Card Edit** | `openEventFormModal`, `renderRaids` | "✏️ Edit" button on cards & modal proposal form | Empowers guild members to crowdsource new events and suggest corrections. |
| **Gemini JSON Paste Mode** | `switchProposalInputMode`, `updateJsonSyntaxBadge` | Segmented pill toggle, monospace JSON block editor & live syntax badge | Restores fast direct-pasting of Gemini event updates without manual form entry. |
| **Direct raids.json Download** | `downloadRaidsJsonFile` | Secondary button in `#raids` toolbar (`.calendar-btn-container`) | Allows instant 1-click export of the active event database directly from the roadmap. |
| **Staff Review Dashboard** | `openReviewDashboardModal`, `fetchSubmissions` | Visual side-by-side diff cards, Approve/Reject tools | Enables staff to verify community submissions before publishing updates. |
| **Moderator Management** | `openModManagementModal`, `renderCommunityUsersList`, `toggleModRole` | Searchable user list sorted by role priority (`Admin` → `Mod` → `Member`) with Mod assign toggles | Surfaces existing Admins and Moderators at the top so admins can immediately review or revoke mod access. |
| **Automated Repo Updates Log** | `record-action-update.js`, `resolve-staff-actors.js`, `loadAdminRepoUpdates` | Admin-only Guild Dashboard feed & `doc/automation-updates.md` Markdown table with commit links | Gives admins instant visibility into which automated workflows or staff actions modified `raids.json`, `doc/writeups/`, or `doc/notes/`. |
| **Mobile Viewport & Auth Spacing** | `viewport-fit=cover`, `100dvh`, `.nav-mobile-auth-wrapper` | Elevated sidebar auth button & safe-area clearances | Prevents button overlap from mobile browser bottom address bars and OS home bars. |
| **Calendar Dynamic Month Init** | `openModalWithData`, `initCalendar` | Sets active month/year on modal open | Opens directly to current system month instead of defaulting to July. |
| **Approved Raid Persistence** | `syncApprovedSubmissionsFromDatabase`, `applyApprovedSubmissionsToDataset` | Merges DB-approved submissions on load & caches to `localStorage` | Guarantees approved community submissions remain visible on the portal across page reloads. |
| **Proposal Event Types Sync** | `#form-type` options & dynamic generation | Full 8 category parity with Roadmap filter | Eliminates category mismatches between proposed events and page filter dropdowns. |
| **Custom Links Repeater** | `addCustomLinkRow`, `collectLinksFromForm` | Repeater rows with datalist suggestions | Enables attaching poster image links, PDF brochures, rulebooks, and slide decks to raids. |
| **GitOps Two-Way Sync** | `sync-supabase-to-git.js`, `sync-git-to-supabase.js` | Automated GitHub Action commits on DB approvals & DB sync on git pushes | Maintains perfect two-way consistency between git repository (`raids.json`) and Supabase database. |
| **Canonical JSON Key Order** | `normalizeRaidKeyOrder` | Enforces standard property sequence | Prevents disorganized JSON keys in downloads and git diffs. |
| **Selectable Card Titles** | `renderRaids` pointer & click debounce | Smooth cursor selection without card toggle | Allows users to freely highlight and copy event titles without accidental card collapsing. |
| **Formatted Card Copy** | `formatRaidCardText`, `copyContentBtn` | Protruding circular copy button at bottom-right corner | Copies clean, formatted emoji-bulleted summary with event details, schedules, and links for instant sharing. |
| **Home Benefits Cards** | `.benefits-grid`, `.benefit-card` | Glassmorphic interactive action cards on Home page | Streamlines direct discovery of Event Notes, WhatsApp Community, and Knowledge Resources from hero. |
| **Deep Link Stability** | `scrollToRaid`, `renderRaids`, `syncAuthState` | Stable glowing pulse without retraction or glitch | Direct raid links expand and showcase the target event cleanly without mid-animation collapse. |
| **Highlight Pulse De-Jank** | `scrollToRaid`, `filterAndRenderRaids`, `style.css` | 2.1s luminous breathing glow, manual toggle stoppage, & sticky navbar clearance | Snappy 2.1s duration (0.6x), stops immediately on user toggle, strictly preserves manual collapse across background syncs, and provides 30px clear view under navbar. |
| **Storage Tracking Guard** | `safeStorage` in `app.js` | In-memory fallback adapter for Supabase client | Eliminates Tracking Prevention console warnings and storage access DOMExceptions across Edge, Brave, and Safari. |
| **YAML Front Matter Search Context** | `parseTags` in `render.js`, notes front matter | Clickable tag pills in floating search modal & clean rendered reading pane | Allows reader to explore key concepts (e.g. `wazuh`, `rocm`, `kaykobad`, `combinatorics`) and highlights matching sentences instantly. |
| **Summary Accessibility & Clean DOM** | `renderRaids` in `app.js`, `style.css` | Phrasing `<span>` venue badges, `.raid-card-wrapper` | Eliminates 13 disallowed interactive descendant warnings in `<summary>`, ensuring full compliance with W3C HTML5 and screen-reader standards. |
| **Permanent Copy Button Visibility** | `.raid-card-wrapper`, `copyBtn` in `app.js`, `style.css` | `.copy-raid-link-btn` on `.raid-card-wrapper` at `z-index: 20` | Guarantees the copy link button is permanently visible on top of the card in both collapsed and expanded states without being nested in `<summary>`. |
| **Unrestricted Dropdown & Filter Actions** | `filterAndRenderRaids`, `stopHighlightAnimation` | Instant category filtering & inner dropdown preservation | Eliminates highlight-based DOM locks; category dropdown filter and card toggles operate instantly without being blocked or reset during animation. |
| **Form Field Label Compliance** | `index.html`, `render.html`, `app.js` | `.visually-hidden` `<label>` tags & explicit `aria-label`s | Eliminates 2 unlabeled input violations in DevTools Issues tab, ensuring full accessibility for assistive tech and keyboard navigation. |
| **Client-Side AdBlocker Guard** | `index.html` inline OneSignal init | Defensive `try...catch` & `onerror` | Prevents uncaught promise rejections when `OneSignalSDK.page.js` is blocked by uBlock Origin or Brave Shields (`net::ERR_BLOCKED_BY_CLIENT`). |
| **Reader TOC Bookmark Flex-Shrink Fix** | `#toc-list`, `.toc-link` in `css/render.css` | `flex-shrink: 0; min-height: 2.2rem;` & container `min-height: 0;` | Prevents vertical compression and overlapping of document outline bookmarks when reading notes with extensive headings. |
| **Raid Details Modal & FLIP Animation** | `openRaidDetailsModal`, `closeRaidDetailsModal`, `#raid-details-modal` | Compact cards + centered modal with card-to-modal expand & minimize-to-card animation | Eliminates grid layout shifts from inline card expansion while preserving spatial continuity back to the source card. |
| **Separated Page JS Module** | `window.EventRaidersPages` in `pages.js`, initialized by `app.js` | Decouples `#raids` & `#notes` logic from core router, alerts & auth | Improves maintainability and keeps page-specific rendering, calendar, and filtering isolated from `app.js`. |
| **Event Writeups CMS & Hub** | `#writeup-cms-modal`, `public.event_writeups`, `writeups.html`, `writeups.js` | Authenticated writeup editor for listed raids, `View Writeups` card buttons, & single-open accordion hub | Lets attendees submit temporary field writeups for listed raids and lets maintainers scan compact minimized cards (one expanded at a time) before compiling `doc/notes/*.md`. |
| **Event Note Deep Links** | `createCopyLinkButton`, `scrollToNote`, `#note-<id>` routing | Protruding top-right Copy Link button on each note card + 2.1s highlight pulse on visit | Enables one-click sharing and direct highlighting of individual Event Notes and Community Writeups cards. |
| **First-Time Login Prompt** | `maybeShowFirstVisitLoginPrompt`, `createToastNotification`, `safeStorage` | One-time dismissable toast inviting new visitors to log in for event/writeup contributions | Gently introduces contribution features without blocking initial browsing or repeating once dismissed. |
| **Teams by Event Type** | `loadTeams`, `renderTeams`, `populateTeamsCategoryMenu`, `teams.json` | Responsive category cards with live search, dropdown filter, member count badges, & `teams.json` export | Helps raiders discover interested teammates by event category and streamlines update sharing and coordination. |
| **Note Author & Updater Attribution** | `parseAuthorMeta`, `renderAuthorMeta`, `upsertNoteAuthorFrontMatter` | Bottom-left `#doc-author-meta` footer with name & role badges on `render.html` | Tracks both original author and latest updater (`Admin`/`Moderator`) from YAML front matter automatically via the Notes CMS. |
| **raids.json AI Template Guide Modal** | `openRaidsJsonGuideModal`, `#raids-json-guide-modal`, `#copy-raids-ai-prompt-btn` | Opens an instruction modal with a one-click copyable AI prompt before downloading `raids.json` | Guides contributors to generate valid event JSON blocks via AI for **Paste JSON Block** proposals instead of triggering a bare file download. |
| **Writeup Draft Auto-Save** | `scheduleWriteupDraftSave`, `applyWriteupDraftToForm`, `safeStorage` (`app.js`, `writeups.js`) | Live `✓ Draft saved locally` badge, **Discard Draft** button, & automatic form restoration | Prevents accidental loss of in-progress event writeups across refreshes, tab closes, or modal dismissals. |
| **Security & PII Hardening** | `sanitizeUrl`, DOM-based avatar rendering, CSP meta tags, & sanitized public SQL views | Safe link handling, blocked `javascript:` URLs, strict Mermaid rendering, & zero public email/ID exposure | Protects contributors and staff from XSS, moderation bypass, and PII scraping without altering UX. |
| **Static Raid Link Previews** | `.github/scripts/generate-raid-previews.js`, `getRaidShareUrl` (`pages.js`), `404.html` | Per-raid `raids/<N>.html` pages with Open Graph & Twitter Card tags from `raids.json` + JS redirect to `#raid-<N>` | Sharing raid links in Discord, WhatsApp, Messenger, or Telegram renders rich event previews while opening the link routes users straight to the highlighted raid card. |
| **Sequential Dashboard Modals** | `openModal`, `closeModal`, `closeAllModals`, `modalHistoryStack` (`app.js`) | Single-modal stack: child modals hide Dashboard while open and restore it on close; backdrop/Escape/Dashboard close exits all | Keeps screen uncluttered with 1 modal at a time and naturally returns users to the Guild Dashboard when closing Proposal, Writeup, Review, or Mod modals. |
| **Deep-Link Highlight Glow Stability** | `rawRaidsJsonSnapshot`, `activeHighlightState` (`pages.js`), `style.css` | Eliminates false `forceFresh` re-renders, preserves pulse progress via negative `animationDelay`, and drops `!important` border lock | Prevents raid card border glow flickering and end-of-pulse border snapping when opening `#raid-<N>` or `raids/<N>.html` deep links. |
| **Writeups Mobile & Auto-Minimize Banner** | `writeups.html`, `css/writeups.css`, `scheduleBannerAutoMinimize` (`writeups.js`) | Responsive mobile header/filters/cards, auto-minimizing overview banner after 3.5s with toggle, event-scoped export buttons, and single author filter dropdown | Eliminates horizontal overflow on mobile, frees vertical space automatically, and restricts Markdown compilation to event-wise selections. |
| **Admin Writeup Edit & Mod User RPC** | `get_event_community_users` (`event_raids_schema.sql`), `fetchCommunityUsers` (`app.js`), `loadSessionAndRole` (`writeups.js`) | `SECURITY DEFINER` admin user listing RPC + `project_tags` staff fallback + scrollable `.dashboard-scroll-body` | Allows admins to edit any user's writeup, lists all registered students in Moderator Management despite `profiles` RLS, and makes Guild Dashboard vertically scrollable. |
| **Automated Writeups-to-Git Sync** | `.github/scripts/sync-writeups-to-git.js`, `.github/workflows/sync-writeups.yml` | Scheduled/dispatched GHA workflow compiling `event_writeups` by raid into `doc/writeups/raid-<N>.md` and `notes.json` | Preserves contributor writeups in Git and merges them newest-first into `notes.json`. |
| **Event Notes Ordering & `MUN / Diplomacy`** | `renderEventNotes` (`pages.js`), `index.html`, `.json-code-editor` (`style.css`) | Newest-first note/writeup sorting, `"MUN / Diplomacy"` type option, & wrapped Raid JSON editor | Surfaces recently added writeups at the top of `#notes`, enables filtering/proposing MUN events, and eliminates horizontal overflow in raw JSON paste mode. |
| **Official Event Note CMS & Git Sync** | `#note-cms-modal`, `openNoteCmsModal` (`app.js`), `loadEventNotesFromDb` (`pages.js`), `render.js`, `sync-notes-to-git.js` | Staff-only **Edit Note** / **Add Official Note** buttons on Event Notes cards, Markdown editor with manual **Add Writeups at the Bottom** append button, & `sync-notes.yml` | Empowers Admins and Mods to author or update canonical `doc/notes/*.md` files and `notes.json` without duplicating auto-compiled writeups as notes. |
| **Public RPC Security Boundary** | `get_public_approved_submissions`, `get_public_event_writeups` (`event_raids_schema.sql`), `pages.js`, `app.js`, `writeups.js` | Replaces `SECURITY DEFINER` views with `SECURITY DEFINER` `STABLE` RPCs (`SET search_path = public, pg_temp`) | Eliminates Supabase `security_definer_view` linter warnings while keeping `author_email`, `author_student_id`, and reviewer PII strictly protected. |
| **Per-Page Section FAQ Modals** | `.section-faq-btn`, `#section-faq-modal`, `openSectionFaqModal` (`index.html`, `style.css`, `app.js`) | Top-right FAQ pill button in `#raids`, `#notes`, `#join`, and `#learn-more` opening a tailored FAQ modal | Clarifies page purpose, logged-in proposal/approval workflow, and Admin/Mod Notes vs. user Writeups roles at a glance. |
| **Public View Sync Fallback** | `sync-supabase-to-git.js`, `sync-writeups-to-git.js`, `sync-notes-to-git.js` | Falls back to `public_approved_submissions` / `public_event_writeups` via `env-config.js` when `SUPABASE_SERVICE_ROLE_KEY` is absent | Prevents silent no-op syncs locally or in CI if service-role credentials are unavailable. |
| **Static SEO Articles & Sitemap** | `generate-article-pages.js`, `robots.txt`, `pages.js`, `404.html`, `deploy-pages.yml` | Pre-renders `doc/notes/*.md` & `doc/writeups/*.md` to `notes/*.html`, `writeups/*.html`, `notes/index.html` & `sitemap.xml` at deploy time | Makes delegation notes and student writeups directly crawlable by Google Search with JSON-LD `Article` schema and CV-ready permalinks, with zero Git repo bloat. |
| **Active-Only Raid Previews** | `generate-raid-previews.js` (`getDhakaTodayIso`), `notify.yml`, `pages.js` | Skips & prunes past `raids/<N>.html` files daily while `404.html` still redirects legacy `/raids/<N>.html` links | Keeps `raids/` lightweight with only active campaigns while ensuring old shared links never break. |
| **Writeup Reader Modal & Desktop Grid** | `#writeup-view-modal`, `openWriteupModal`, `renderSimpleMarkdown` (`writeups.html`, `css/writeups.css`, `writeups.js`) | Clicking any writeup card opens a dedicated in-page modal window with `marked` + `DOMPurify` Markdown rendering; desktop displays cards in a responsive grid (`minmax(320px, 1fr)`); mobile defaults to a compact minimized header hiding filters/controls | Provides a focused reading experience with rich Markdown, maximizes visible writeups per row on desktop, and keeps mobile viewports uncluttered until filters are expanded. |
| **Attributed Resource Quote Card** | `.resource-card`, `.resource-quote`, `cite` in `index.html` & `style.css` | Business Competition Bangladesh card with accent-bordered quote block | Highlights competition tracking, teammate matching, and author attribution cleanly across dark and light themes. |
| **Handnotes List Modal** | `#handnotes-modal`, `normalizeHandnoteEntries`, `openHandnotesModal` (`index.html`, `style.css`, `pages.js`, `app.js`) | `Handnotes (N)` card button opening a compact vertical list modal with filename, extension badge, and new-tab link | Supports multiple `handnote` files per `notes.json` entry without cluttering note cards, while preserving 1-click direct links for single handnotes. |
| **Official Note File Rendering Guard** | `renderEventNotes` (`pages.js`), `notes.json` | Renders **View Notes** for any non-writeup `file` path regardless of `source: "writeups"` and promotes `bmupr-2026` to canonical note | Ensures official delegation notes (`doc/notes/*.md`) always display their **View Notes** button alongside **View Writeups** and **Handnotes**. |
| **Knowledge & Links Bento Box + EventifyBD** | `.resources-grid.bento-grid.bento-auto-pack`, `layoutAutoBentoGrids` (`index.html`, `style.css`, `app.js`) | Auto-packing CSS Grid (`grid-auto-rows: 4px`) with `ResizeObserver`, font-load & route-change layout calculation + EventifyBD card | Packs cards tightly with zero empty slots regardless of HTML card order or additions, keeping `bento-span-2`/`bento-full` highlights and unaffected `#notes-container`. |

