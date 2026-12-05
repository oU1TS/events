# Supabase & GitHub GitOps Two-Way Synchronization Guide

This guide details the architecture, setup instructions, and database queries required to configure the **Bidirectional GitOps Pipeline** between the **Supabase Database** (`public.event_submissions`) and the **GitHub Repository** (`raids.json`).

---

## 1. Synchronization Architecture

```
  ┌────────────────────────────────────────────────────────┐
  │         Event Raiders Staff Review Dashboard           │
  │   (Staff clicks "Approve Proposal" on an event update) │
  └───────────────────────────┬────────────────────────────┘
                              │
                              ▼
  ┌────────────────────────────────────────────────────────┐
  │                 Supabase PostgreSQL DB                  │
  │     UPDATE public.event_submissions (status='approved')│
  └───────────────────────────┬────────────────────────────┘
                              │
            [PostgreSQL Trigger: pg_net http_post]
                              │
                              ▼
  ┌────────────────────────────────────────────────────────┐
  │             GitHub REST API Dispatch Endpoint          │
  │    POST /repos/oU1TS/events/dispatches                 │
  │    Body: {"event_type": "sync_raids_from_db"}          │
  └───────────────────────────┬────────────────────────────┘
                              │
                              ▼
  ┌────────────────────────────────────────────────────────┐
  │           GitHub Actions: sync-database-raids.yml      │
  │   1. Fetches approved records from Supabase            │
  │   2. Merges & normalizes canonical key order in JSON   │
  │   3. Updates tracker.json & regenerates feed.xml       │
  │   4. Commits & pushes to main branch with [skip ci]    │
  └───────────────────────────┬────────────────────────────┘
                              │
                              ▼
  ┌────────────────────────────────────────────────────────┐
  │              Local Maintainers / Production            │
  │  Running `git pull` pulls freshly approved events!     │
  └────────────────────────────────────────────────────────┘
```

---

## 2. Setup Prerequisites

### Step 1: Generate a Fine-Grained GitHub Personal Access Token (PAT)
To allow Supabase to trigger GitHub Actions via `repository_dispatch`, you need a tightly scoped GitHub Personal Access Token stored securely in **Supabase Vault**.

> [!NOTE]
> Personal Access Tokens belong to your **personal GitHub user account** (or a dedicated bot account), not an organization dashboard. Prefer **Fine-Grained Tokens** with an expiration date over classic tokens with broad `repo` access.

1. Go to your personal GitHub settings: **[github.com/settings/tokens?type=beta](https://github.com/settings/tokens?type=beta)**.
2. Select **Generate new token**:
   - **Token name**: `Supabase Webhook Event Raiders Dispatch`
   - **Expiration**: 90 days (rotate before expiry).
   - **Repository access**: **Only select repositories** ➔ select `oU1TS/events`.
   - **Repository permissions**: **Contents: Read and write** (required to emit `repository_dispatch`).
3. Click **Generate token** and copy the token (`github_pat_...`).
4. Store the token in **Supabase Dashboard ➔ Project Settings ➔ Vault** (or via SQL below) under the secret name `github_dispatch_pat` so it is never hardcoded in `pg_proc` function source code.

---

## 3. Database SQL Queries (Run in Supabase SQL Editor)

Navigate to your [Supabase Dashboard](https://supabase.com/dashboard) ➔ **SQL Editor**, and run the following queries:

### Query 1: Configure Least-Privilege Public View & CI Service Role Access
To prevent leaking submitter or reviewer emails (`user_email`, `reviewer_email`) on `public.event_submissions`:
- Frontend public visitors read from the sanitized `public.public_approved_submissions` view (created in `doc/db/event_raids_schema.sql`).
- GitHub Actions sync workflows (`sync-database-raids.yml`, `sync-writeups.yml`, `notify.yml`) authenticate using `SUPABASE_SERVICE_ROLE_KEY` stored in **GitHub Repository Secrets** (never fall back to `SUPABASE_ANON_KEY` for privileged sync).

```sql
-- Verify the sanitized public view is granted to anon/authenticated
GRANT SELECT ON public.public_approved_submissions TO anon, authenticated;
```

---

### Query 2: Store PAT in Supabase Vault & Create the GitHub Actions Dispatch Trigger
This sets up a PostgreSQL trigger utilizing the `pg_net` extension and **Supabase Vault**. Whenever a staff member approves a submission (`status = 'approved'`), Supabase reads the PAT from `vault.decrypted_secrets` at runtime and makes an HTTP `POST` to GitHub's dispatch API:

```sql
-- 1. Ensure pg_net and supabase_vault extensions are active
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS supabase_vault;

-- 2. Store your Fine-Grained PAT in Supabase Vault (run once; replace placeholder before executing)
SELECT vault.create_secret('<YOUR_GITHUB_PAT>', 'github_dispatch_pat', 'GitHub repository_dispatch PAT for Event Raiders');

-- 3. Create the hardened dispatch function (explicit search_path + Vault lookup)
CREATE OR REPLACE FUNCTION public.dispatch_github_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, net, vault, pg_temp
AS $$
DECLARE
  github_pat TEXT;
BEGIN
  -- Trigger dispatch ONLY when a submission transitions to 'approved'
  IF (NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status != 'approved')) THEN
    SELECT decrypted_secret INTO github_pat
    FROM vault.decrypted_secrets
    WHERE name = 'github_dispatch_pat'
    LIMIT 1;

    IF github_pat IS NULL OR github_pat = '' THEN
      RAISE WARNING 'Missing vault secret github_dispatch_pat; skipping GitHub dispatch.';
      RETURN NEW;
    END IF;

    PERFORM
      net.http_post(
        url := 'https://api.github.com/repos/oU1TS/events/dispatches',
        headers := jsonb_build_object(
          'Authorization', 'Bearer ' || github_pat,
          'Accept', 'application/vnd.github+json',
          'User-Agent', 'Supabase-Webhook',
          'Content-Type', 'application/json'
        ),
        body := '{"event_type": "sync_raids_from_db"}'::jsonb
      );
  END IF;
  RETURN NEW;
END;
$$;

-- 4. Attach trigger to public.event_submissions
DROP TRIGGER IF EXISTS trigger_dispatch_github_sync ON public.event_submissions;
CREATE TRIGGER trigger_dispatch_github_sync
AFTER UPDATE ON public.event_submissions
FOR EACH ROW
EXECUTE FUNCTION public.dispatch_github_sync();
```

> [!IMPORTANT]
> Never embed a raw PAT directly inside `CREATE FUNCTION` SQL (where it would be stored in plaintext inside `pg_proc`). Always read it from `vault.decrypted_secrets` and rotate the token before expiration.

---

## 4. Why Use a Native Postgres Trigger Instead of the UI Webhooks Page?

In Supabase's visual Webhooks page (`Integrations ➔ Webhooks`), the dashboard sends a default fixed envelope:
```json
{
  "type": "UPDATE",
  "table": "event_submissions",
  "record": { ... }
}
```
GitHub's dispatch API (`/repos/oU1TS/events/dispatches`) strictly mandates the request body:
```json
{
  "event_type": "sync_raids_from_db"
}
```
Attempting to map this in the UI "HTTP Parameters" field passes it as URL query parameters (`?application/json=...`), causing GitHub to respond with `HTTP 422: event_type is missing`.

Using the native PostgreSQL trigger with `net.http_post`:
1. Sends the **exact JSON payload** GitHub expects.
2. Only fires on real approvals (`NEW.status = 'approved'`).
3. Leaves the Supabase Webhooks UI clean with zero brittle configurations.

---

## 5. Verification & Diagnostics

### 1. Inspect Outgoing HTTP Responses in Supabase
You can view outgoing webhook HTTP responses sent by `pg_net` directly in the Supabase SQL Editor:

```sql
SELECT id, status_code, error_msg, created_at 
FROM net._http_response 
ORDER BY id DESC 
LIMIT 5;
```
* **Status Code `204`**: GitHub successfully received the dispatch and triggered the workflow.
* **Status Code `401` / `403`**: Invalid PAT or missing `contents: write` permissions.
* **Status Code `422`**: Malformed body or unknown `event_type`.

### 2. Verify Workflow Execution on GitHub
Open: **`https://github.com/oU1TS/events/actions`**
- Look for workflow **"Sync Database Approved Raids to Git"** (`sync-database-raids.yml`).
- It will show a successful run by `github-actions[bot]` with the commit message:
  `chore(sync): update raids.json from database approvals [skip ci]`

### 3. Verify Local Consistency
In your local workspace:
```bash
git pull origin main
```
`raids.json`, `tracker.json`, and `feed.xml` will be completely synchronized with the database updates!

