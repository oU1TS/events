# Session 28: Update README and SEO Strategy for Notes and Writeups

## Turn 1

### 👤 User
```
update the @[c:\Users\gsmur\OneDrive\Documents\GitHub\events\README.md] with the documentations and recent changes @[c:\Users\gsmur\OneDrive\Documents\GitHub\events\documentation.md] @[c:\Users\gsmur\OneDrive\Documents\GitHub\events\doc\prompts] and highlight the fact that, now there is a website-based alternative to contribut in this section: e @[c:\Users\gsmur\OneDrive\Documents\GitHub\events\README.md:L15-L26] 

read @[c:\Users\gsmur\OneDrive\Documents\GitHub\events\temp\Google-Search_can-you-read-the-articles-in-httpsou1ts.github.ioeventsindex.html#notes_20261206-2045.md] and suggest me the best appraoch for the articles in @[c:\Users\gsmur\OneDrive\Documents\GitHub\events\doc\notes] @[c:\Users\gsmur\OneDrive\Documents\GitHub\events\doc\writeups]  to be visible in Google search results.
```

### 🧠 AI Thinking
<details>
<summary>Click to expand internal reasoning</summary>

1. Read `README.md`, `documentation.md`, `notes.json`, `doc/notes/numo26.md`, `doc/writeups/raid-26.md`, `.github/workflows/deploy-pages.yml`, `.github/scripts/generate-raid-previews.js`, and `temp/Google-Search_can-you-read-the-articles-in-httpsou1ts.github.ioeventsindex.html#notes_20261206-2045.md`.
2. Checked `doc/prompts` to find the highest existing session prefix (`27`) and created `doc/prompts/28. Update README and SEO Strategy for Notes and Writeups/`.
3. Updated `README.md` to highlight the website-based contribution alternative (Email/Google OAuth login, Propose/Edit Events, Add Writeup, Official Event Notes CMS) alongside the traditional PR guide, updated event categories from 8 to 9 (`MUN / Diplomacy`), and synced Key Features & Project Structure with v1.19.2 and v1.20.0 changes.
4. Evaluated SEO options for `doc/notes/` and `doc/writeups/` based on the repo's existing `generate-raid-previews.js` + `deploy-pages.yml` architecture, recommending a build-time Node.js static HTML generator + `sitemap.xml` + `robots.txt` + Google Search Console submission.

</details>

### 🤖 Assistant Response (Pre-Commit)
> *(Archived pre-commit; will be replaced verbatim from `transcript_full.jsonl` on next sync.)*

Updated [`README.md`](file:///c:/Users/gsmur/OneDrive/Documents/GitHub/events/README.md) and analyzed the best SEO approach for [`doc/notes`](file:///c:/Users/gsmur/OneDrive/Documents/GitHub/events/doc/notes) and [`doc/writeups`](file:///c:/Users/gsmur/OneDrive/Documents/GitHub/events/doc/writeups).

### 1. `README.md` Updates
- **Website-Based Contribution Highlight ([`README.md`](file:///c:/Users/gsmur/OneDrive/Documents/GitHub/events/README.md#L15-L35)):** Updated the contribution section to `## Wish to Contribute? Contribute via Website or PR!` with a `[!TIP]` callout explaining how to contribute directly from the web portal (Email/Google OAuth login, **Propose/Edit Event** in Form or JSON mode, **Add Writeup** via `#writeup-cms-modal` & [`writeups.html`](file:///c:/Users/gsmur/OneDrive/Documents/GitHub/events/writeups.html), and staff **Official Event Notes CMS**), while preserving the traditional PR video guide and updating the supported event types count to **9** (adding `MUN / Diplomacy`).
- **Key Features & Project Structure Sync:** Updated items 4, 6, 9, and 14 plus the directory tree to include v1.19.2–v1.20.0 features: newest-first `#notes` ordering, `#note-cms-modal`, `#section-faq-modal`, role-priority sorting in `#mod-management-modal`, `doc/automation-updates.md` audit logging, `SECURITY DEFINER` RPCs, and the new scripts/workflows (`sync-notes-to-git.js`, `record-action-update.js`, `resolve-staff-actors.js`, `sync-notes.yml`, `document-repo-updates.yml`, `doc/writeups/`, `doc/event_glossary.md`).

### 2. Best Approach for Google Search Visibility (`doc/notes` & `doc/writeups`)
After reviewing [`temp/Google-Search_can-you-read-the-articles-in-httpsou1ts.github.ioeventsindex.html#notes_20261206-2045.md`](file:///c:/Users/gsmur/OneDrive/Documents/GitHub/events/temp/Google-Search_can-you-read-the-articles-in-httpsou1ts.github.ioeventsindex.html#notes_20261206-2045.md), the core issue is that hash URLs (`#notes`, `#note-<id>`) are ignored by crawlers, raw `.md` files are fetched client-side inside `render.html?file=...` / `writeups.html`, and there is currently no `robots.txt` or `sitemap.xml`.

**Recommended Approach: Build-Time Static HTML Pre-Rendering in GitHub Actions (extending your existing `generate-raid-previews.js` pattern)**
- **Why this fits best:** You already run `node .github/scripts/generate-raid-previews.js` inside [`.github/workflows/deploy-pages.yml`](file:///c:/Users/gsmur/OneDrive/Documents/GitHub/events/.github/workflows/deploy-pages.yml). Extending that same zero-framework pattern keeps `.nojekyll`, your vanilla SPA, and your Supabase → GitOps CMS intact—no Jekyll/Astro migration needed.
- **How to implement it:**
  1. **Static Article Generator (`.github/scripts/generate-article-pages.js`)**: Run during `deploy-pages.yml` to compile `doc/notes/*.md` and `doc/writeups/*.md` (using `notes.json` + YAML front matter) into standalone pages like `notes/<slug>.html` and `writeups/raid-<N>.html` containing the **full pre-rendered `<article>` HTML**, `<title>`, `<meta name="description">`, `<link rel="canonical">`, Open Graph tags, and `Article` JSON-LD (`headline`, `author`, `datePublished`).
  2. **Do not auto-redirect these pages to `#` hashes:** Unlike `raids/<N>.html` (which immediately redirects to `../#raid-<N>`), keep `notes/*.html` and `writeups/*.html` directly readable using `../css/render.css` (with a link back to the portal), so Googlebot indexes the full article text instead of treating it as a redirect.
  3. **Generate `sitemap.xml` & `robots.txt`:** Output `sitemap.xml` listing all generated `notes/*.html`, `writeups/*.html`, `raids/*.html`, `index.html`, and `writeups.html`, and add `robots.txt` pointing to `https://ou1ts.github.io/events/sitemap.xml`.
  4. **Link directly & submit to Google Search Console:** Point `View Notes` / `View Writeups` (or add static permalinks) to those `.html` paths and submit `sitemap.xml` in Google Search Console so contributors can link and search their articles on CVs/LinkedIn.
