# 34. Audit and Fix GitHub Workflows and Scripts

## Turn 1

### User

<USER_REQUEST>
@[d:\GitHub\[oU1TS]\events\.github] Audit and fix unnecessary automated commit churn, race conditions, and missing safety guards in `.github/workflows/` and `.github/scripts/` without changing any sync behavior when real data updates occur.

### Required Fixes

1. **Eliminate unconditional timestamp churn in sync scripts:**
   - `.github/scripts/sync-supabase-to-git.js`:
     - Only write `raids.json` if the serialized normalized JSON differs from the existing file on disk.
     - Only update `tracker.json` (`eventsCount`, `lastUpdated`) when `raids.json` actually changed.
   - `.github/scripts/sync-notes-to-git.js`:
     - Track whether any `.md` file in `doc/notes/` or `notes.json` actually changed (`prev !== next`).
     - Only write `notes.json` and update `tracker.json` (`notesCount`, `lastUpdated`) when real content changed.
   - `.github/scripts/sync-writeups-to-git.js`:
     - Track whether any `doc/writeups/raid-*.md` file was written/deleted or whether `notes.json` actually changed (`prev !== next`).
     - Only write `notes.json` and update `tracker.json` (`notesCount`, `lastUpdated`) when real content changed.
   - `.github/scripts/generate-rss.js`:
     - Avoid changing `<lastBuildDate>` on every run when no `<item>` content changed. Before writing `feed.xml`, compare the new XML against the existing `feed.xml` with `<lastBuildDate>.*?</lastBuildDate>` stripped; if identical, skip writing the file.

2. **Prevent duplicate push notifications in `.github/scripts/send-push.js`:**
   - In `runNewRaidDispatch()`, check `tracker.json` (e.g., `tracker.lastNotifiedRaidNum`) before sending a OneSignal push. If `newRaid.Raid_Num` was already notified, log and return without dispatching or modifying `tracker.json`.
   - When a new raid IS successfully dispatched, persist `tracker.lastNotifiedRaidNum = newRaid.Raid_Num`.

3. **Fix workflow scheduling, race conditions, and timeouts:**
   - Add `timeout-minutes: 10` to every job in:
     - `.github/workflows/sync-database-raids.yml`
     - `.github/workflows/sync-notes.yml`
     - `.github/workflows/sync-writeups.yml`
     - `.github/workflows/notify.yml`
     - `.github/workflows/document-repo-updates.yml`
     - `.github/workflows/deploy-pages.yml`
   - Add a shared concurrency group to prevent simultaneous pushes colliding on `tracker.json`, `notes.json`, and `doc/automation-updates.md`:
     ```yaml
     concurrency:
       group: repo-sync-main
       cancel-in-progress: false
     ```
     Apply this to `sync-database-raids.yml`, `sync-notes.yml`, `sync-writeups.yml`, `notify.yml`, and `document-repo-updates.yml`. (Keep `deploy-pages.yml` on its own `pages` group.)
   - Change the `schedule` cron in the three sync workflows from `0 */6 * * *` to staggered daily runs (since `repository_dispatch` already handles real-time syncs):
     - `sync-database-raids.yml`: `'0 5 * * *'`
     - `sync-notes.yml`: `'15 5 * * *'`
     - `sync-writeups.yml`: `'30 5 * * *'`

4. **Prevent unnecessary Pages redeploys on no-op syncs:**
   - In `.github/workflows/deploy-pages.yml`, keep `push` (to `main`), daily `schedule` (`'15 6 * * *'`), and `workflow_dispatch`.
   - Remove the unconditional `workflow_run` trigger (or gate deployment so it does not rebuild Pages when upstream sync workflows made no data commits). Explain which option you chose in your completion summary.

5. **Preserve existing safety guardrails:**
   - Keep `github-actions[bot]` commit identity, default `GITHUB_TOKEN`, `[skip ci]` commit messages, least-privilege `permissions`, and `if: github.actor != 'github-actions[bot]'` in `document-repo-updates.yml`.
   - Keep all existing Supabase fallback logic and file paths intact.

### Verification (Required Before Finishing)
- Inspect `git diff` across all modified files and verify minimal, clean changes.
- Run `node --check` on every modified `.js` file.
- Parse and validate YAML syntax for every modified `.yml` file (e.g., via Python `yaml.safe_load`).
- Test idempotency locally (without pushing or sending real OneSignal notifications):
  - Run `node .github/scripts/generate-rss.js` twice in a row and confirm the second run produces zero diff on `feed.xml`.
  - Confirm `sync-supabase-to-git.js`, `sync-notes-to-git.js`, and `sync-writeups-to-git.js` do not modify `tracker.json` when no data changed.
- Report the exact commands run, test results, and anything left unverified (such as live `repository_dispatch` / OneSignal credentials).
</USER_REQUEST>
<ADDITIONAL_METADATA>
The current local time is: 2027-01-02T01:31:37+06:00.

The user's current state is as follows:
Active Document: d:\GitHub\[oU1TS]\events\index.html (LANGUAGE_UNSPECIFIED)
Cursor is on line: 285
Other open documents:
- d:\GitHub\[oU1TS]\events\temp\TPCarticle.md (LANGUAGE_UNSPECIFIED)
- d:\GitHub\[oU1TS]\events\notes.json (LANGUAGE_UNSPECIFIED)

The user has mentioned some items in the form @[ITEM]. Here is extra information about the items that were mentioned by the user, in the order that they appear:

@[d:\GitHub\[oU1TS]\events\.github] is a [Directory]:
d:\GitHub\[oU1TS]\events\.github
</ADDITIONAL_METADATA>
<USER_SETTINGS_CHANGE>
The user changed setting `Model Selection` from None to Gemini Helium (Medium). No need to comment on this change if the user doesn't ask about it. If reporting what model you are, please use a human readable name instead of the exact string.
</USER_SETTINGS_CHANGE>

### AI Thinking

<details><summary>Click to expand internal reasoning</summary>

Target scripts and workflow definitions require simultaneous inspection to map integration dependencies. Initial review points toward potential state overlaps between database synchronization and documentation automation pipelines.



</details>

### AI Thinking

<details><summary>Click to expand internal reasoning</summary>

Files align completely with the audit checklist. Project documentation guidelines mandate storing walkthrough records in sequentially numbered folders under the prompt directory, where the highest existing index is three. Proceeding to verify remaining change details to ensure full compliance before execution.

Initial check suggested unconditional database file updates, but writing unchanged payloads causes unnecessary workflow churn. Verifying whether comparing existing and normalized content before writing prevents redundant commit triggers.

Potential cross-platform line ending discrepancies between local carriage returns and repository line feeds could cause false positive file modifications. Normalizing whitespace prevents redundant writes, though strict raw string comparison aligns closer with the stated update specification. Expanding change detection to track both individual note content and aggregate metadata ensures writes occur strictly when structural content differs.

Tracking write mutations explicitly prevents redundant file updates. Unconditional writes to disk risk triggering unnecessary commit cycles even when content remains identical. Introducing a boolean mutation flag ensures downstream tracking updates execute only when actual content modifications occur.

Checking tracker persistence logic reveals that `finalNotesCount` relies entirely on successful JSON merge execution. If parsing fails, count propagation breaks silently. Initial approach assumes `finalNotesCount` is always valid when writing trackers, but adding a fallback calculation ensures accurate state updates even if the merge block errors out.

Feed generation logic unconditionally overwrites output files using dynamic timestamps, causing continuous repository noise. Stripping timestamp elements before content comparison prevents redundant file writes and skips unnecessary commit triggers. Notification dispatch scripts lack duplicate tracking, requiring an explicit state check to prevent repeated messaging.

String casting comparison on raid identifiers ensures reliable equality checks despite type mismatches. Workflow configurations require explicit concurrency groups and execution timeouts to prevent overlapping runs and resource hangs across synchronization jobs.



</details>

### AI Thinking

<details><summary>Click to expand internal reasoning</summary>

File modifications completed successfully on initial attempt. Execution requires syntax validation across all modified script files and parsing checks on configuration structures. Verification sequence demands running the feed generation script consecutively to ensure output determinism and prevent unintended timestamp drifts in generated assets.



</details>

### AI Thinking

<details><summary>Click to expand internal reasoning</summary>

Brackets in the repository path caused PowerShell to drop execution back to system directories. Explicitly setting the working location using literal paths corrects the execution context. Python lacks PyYAML, requiring a pivot to evaluate available parsers or lightweight native parsing alternatives within the environment.



</details>

### AI Thinking

<details><summary>Click to expand internal reasoning</summary>

Initial generation test indicates a successful feed output, but subsequent runs correctly identify no changes and skip writing. Repository diff inspection required to verify line-ending consistency and payload stability between runs.



</details>

### AI Thinking

<details><summary>Click to expand internal reasoning</summary>

Line-ending discrepancies between carriage returns and line feeds cause string comparison failures in the build date validation on Windows. Normalizing whitespace across the XML inputs resolves the false mismatch.



</details>

### AI Thinking

<details><summary>Click to expand internal reasoning</summary>

Syntax validation via runtime checks confirms script validity, yet initial generation runs show fluctuating output timestamps causing unintended diffs. Normalizing the date generation logic ensures deterministic output across multiple executions. Workflow configuration files require structural validation despite local parser limitations, necessitating a lightweight script fallback to parse syntax safely.



</details>

### AI Thinking

<details><summary>Click to expand internal reasoning</summary>

Git index write failure in sandbox is expected due to restricted repository access. Comparing normalized file content against the active tree head shows matching output with timestamps stripped, confirming the generator correctly skips writes when no data changes. Plan and walkthrough archiving requirements mandate documenting these verification steps.



</details>

### Assistant Response (Pre-Commit)

_Final response will be synced verbatim from transcript_full.jsonl on the next update._
