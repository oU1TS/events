/**
 * Two-Way Sync Script: Supabase -> Git (raids.json)
 * Fetches approved proposals from Supabase and merges them into raids.json in canonical key order.
 */

const fs = require('fs');
const path = require('path');
const { resolveStaffActors, writeAuditMeta } = require('./resolve-staff-actors');

// Determine file paths relative to script location
const repoRoot = path.resolve(__dirname, '..', '..');
const raidsPath = fs.existsSync(path.join(repoRoot, 'raids.json'))
  ? path.join(repoRoot, 'raids.json')
  : path.join(repoRoot, 'events', 'raids.json');

const trackerPath = fs.existsSync(path.join(repoRoot, 'tracker.json'))
  ? path.join(repoRoot, 'tracker.json')
  : path.join(repoRoot, 'events', 'tracker.json');

const envConfigPath = fs.existsSync(path.join(repoRoot, 'js', 'env-config.js'))
  ? path.join(repoRoot, 'js', 'env-config.js')
  : (fs.existsSync(path.join(repoRoot, 'env-config.js'))
    ? path.join(repoRoot, 'env-config.js')
    : path.join(repoRoot, 'events', 'js', 'env-config.js'));

function readEnvConfigFallback() {
  if (!fs.existsSync(envConfigPath)) return {};
  try {
    const raw = fs.readFileSync(envConfigPath, 'utf8');
    const urlMatch = raw.match(/SUPABASE_URL\s*:\s*["']([^"']+)["']/);
    const anonMatch = raw.match(/SUPABASE_ANON_KEY\s*:\s*["']([^"']+)["']/);
    return {
      url: urlMatch ? urlMatch[1] : '',
      anonKey: anonMatch ? anonMatch[1] : ''
    };
  } catch (e) {
    return {};
  }
}

const envFallback = readEnvConfigFallback();
const supabaseUrl = process.env.SUPABASE_URL || envFallback.url;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || envFallback.anonKey;

const canonicalKeys = [
  'Raid_Num',
  'title',
  'Status',
  'Type',
  'dateRange',
  'startDate',
  'endDate',
  'RegEndDate',
  'venue',
  'fee',
  'details',
  'subEvents',
  'links',
  'OutsideDhaka',
  'IsOnline',
  'city'
];

function normalizeRaidKeyOrder(raid) {
  if (!raid || typeof raid !== 'object') return raid;
  const normalized = {};
  canonicalKeys.forEach(k => {
    if (k in raid) normalized[k] = raid[k];
  });
  Object.keys(raid).forEach(k => {
    if (!(k in normalized)) normalized[k] = raid[k];
  });
  return normalized;
}

async function fetchApprovedSubmissions() {
  if (supabaseKey) {
    const endpoint = `${supabaseUrl}/rest/v1/event_submissions?status=eq.approved&select=*&order=created_at.asc`;
    const res = await fetch(endpoint, {
      headers: {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`
      }
    });

    if (res.ok) {
      return await res.json();
    }
    const text = await res.text();
    console.warn(`[Sync DB -> Git] Service-role query failed (HTTP ${res.status}): ${text}; trying public_approved_submissions view...`);
  }

  if (!supabaseAnonKey) {
    throw new Error('Neither SUPABASE_SERVICE_ROLE_KEY nor SUPABASE_ANON_KEY is available.');
  }

  const rpcEndpoint = `${supabaseUrl}/rest/v1/rpc/get_public_approved_submissions`;
  const rpcRes = await fetch(rpcEndpoint, {
    method: 'POST',
    headers: {
      'apikey': supabaseAnonKey,
      'Authorization': `Bearer ${supabaseAnonKey}`,
      'Content-Type': 'application/json'
    },
    body: '{}'
  });

  if (rpcRes.ok) {
    return await rpcRes.json();
  }

  const publicEndpoint = `${supabaseUrl}/rest/v1/public_approved_submissions?select=*&order=created_at.asc`;
  const publicRes = await fetch(publicEndpoint, {
    headers: {
      'apikey': supabaseAnonKey,
      'Authorization': `Bearer ${supabaseAnonKey}`
    }
  });

  if (!publicRes.ok) {
    const text = await publicRes.text();
    throw new Error(`Failed to query get_public_approved_submissions / public_approved_submissions (HTTP ${publicRes.status}): ${text}`);
  }

  return await publicRes.json();
}

async function main() {
  if (!supabaseUrl || (!supabaseKey && !supabaseAnonKey)) {
    console.warn('[Sync DB -> Git] SUPABASE_URL or Supabase API key is not set; skipping database sync.');
    return;
  }
  console.log('[Sync DB -> Git] Starting sync from Supabase to raids.json...');
  if (!fs.existsSync(raidsPath)) {
    throw new Error(`raids.json not found at: ${raidsPath}`);
  }

  let localRaids = JSON.parse(fs.readFileSync(raidsPath, 'utf8'));
  let approvedSubmissions = [];

  try {
    approvedSubmissions = await fetchApprovedSubmissions();
    console.log(`[Sync DB -> Git] Retrieved ${approvedSubmissions.length} approved submissions from database.`);
  } catch (err) {
    console.warn(`[Sync DB -> Git] Query failed or no approved submissions available: ${err.message}`);
    return;
  }

  let hasChanges = false;
  const changedActorEntries = [];

  approvedSubmissions.forEach(sub => {
    if (!sub || !sub.data) return;
    const raidPayload = sub.data;
    const targetRaidNum = sub.raid_num || raidPayload.Raid_Num;
    let subChanged = false;

    if (sub.submission_type === 'update') {
      const idx = localRaids.findIndex(r => r.Raid_Num === targetRaidNum);
      if (idx !== -1) {
        const beforeStr = JSON.stringify(normalizeRaidKeyOrder(localRaids[idx]));
        const merged = Object.assign({}, localRaids[idx], raidPayload);
        const afterStr = JSON.stringify(normalizeRaidKeyOrder(merged));
        localRaids[idx] = merged;
        if (beforeStr !== afterStr) {
          subChanged = true;
          hasChanges = true;
          console.log(`[Sync DB -> Git] Merged update to Raid #${targetRaidNum}`);
        }
      }
    } else {
      // New raid
      const idx = localRaids.findIndex(r => r.Raid_Num === raidPayload.Raid_Num);
      if (idx !== -1) {
        const beforeStr = JSON.stringify(normalizeRaidKeyOrder(localRaids[idx]));
        const merged = Object.assign({}, localRaids[idx], raidPayload);
        const afterStr = JSON.stringify(normalizeRaidKeyOrder(merged));
        localRaids[idx] = merged;
        if (beforeStr !== afterStr) subChanged = true;
      } else {
        localRaids.unshift(raidPayload);
        subChanged = true;
        console.log(`[Sync DB -> Git] Added new Raid #${raidPayload.Raid_Num}: "${raidPayload.title}"`);
      }
      if (subChanged) hasChanges = true;
    }

    if (subChanged && (sub.reviewer_id || sub.reviewer_email)) {
      changedActorEntries.push({
        userId: sub.reviewer_id || null,
        fallbackEmail: sub.reviewer_email || '',
        defaultRole: 'mod'
      });
    }
  });

  // Sort descending by Raid_Num
  localRaids.sort((a, b) => (b.Raid_Num || 0) - (a.Raid_Num || 0));

  // Normalize key order
  const normalizedRaids = localRaids.map(normalizeRaidKeyOrder);
  const prevRaidsRaw = fs.readFileSync(raidsPath, 'utf8');
  const nextRaidsRaw = JSON.stringify(normalizedRaids, null, 2) + '\n';

  if (prevRaidsRaw === nextRaidsRaw) {
    console.log('[Sync DB -> Git] No changes detected in raids.json; skipping write and tracker update.');
    return;
  }

  fs.writeFileSync(raidsPath, nextRaidsRaw, 'utf8');
  console.log(`[Sync DB -> Git] Updated ${raidsPath} with ${normalizedRaids.length} total raids.`);

  // Update tracker.json if present
  if (fs.existsSync(trackerPath)) {
    try {
      const tracker = JSON.parse(fs.readFileSync(trackerPath, 'utf8'));
      tracker.eventsCount = normalizedRaids.length;
      tracker.lastUpdated = new Date().toISOString();
      fs.writeFileSync(trackerPath, JSON.stringify(tracker, null, 2) + '\n', 'utf8');
      console.log(`[Sync DB -> Git] Updated tracker.json (eventsCount: ${tracker.eventsCount})`);
    } catch (te) {
      console.warn('[Sync DB -> Git] Could not update tracker.json:', te);
    }
  }

  const actors = supabaseKey
    ? await resolveStaffActors(supabaseUrl, supabaseKey, changedActorEntries)
    : [];
  writeAuditMeta({
    workflow: 'Sync Approved Raids',
    trigger: process.env.GITHUB_EVENT_NAME || 'sync_raids_from_db',
    actors
  });

  console.log('[Sync DB -> Git] Completed synchronization successfully.');
}

main().catch(err => {
  console.error('[Sync DB -> Git] Fatal error:', err);
  process.exit(1);
});
