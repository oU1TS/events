/**
 * Sync Script: Supabase (event_writeups) -> Git (doc/writeups/)
 * Fetches user-contributed writeups from public.event_writeups, groups them
 * by raid_num, and saves compiled Markdown files with YAML front matter into
 * doc/writeups/ (mirroring the doc/notes/ format).
 */

const fs = require('fs');
const path = require('path');
const { resolveStaffActors, writeAuditMeta } = require('./resolve-staff-actors');

const repoRoot = path.resolve(__dirname, '..', '..');
const raidsPath = fs.existsSync(path.join(repoRoot, 'raids.json'))
    ? path.join(repoRoot, 'raids.json')
    : path.join(repoRoot, 'events', 'raids.json');

const writeupsDir = path.join(path.dirname(raidsPath), 'doc', 'writeups');
const notesPath = path.join(path.dirname(raidsPath), 'notes.json');
const trackerPath = path.join(path.dirname(raidsPath), 'tracker.json');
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

function escapeYamlString(val) {
    return String(val || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

async function fetchEventWriteups() {
    if (supabaseKey) {
        const endpoint = `${supabaseUrl}/rest/v1/event_writeups?select=*&order=raid_num.desc,created_at.asc`;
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
        console.warn(`[Sync Writeups -> Git] Service-role query failed (HTTP ${res.status}): ${text}; trying public_event_writeups view...`);
    }

    if (!supabaseAnonKey) {
        throw new Error('Neither SUPABASE_SERVICE_ROLE_KEY nor SUPABASE_ANON_KEY is available.');
    }

    const rpcEndpoint = `${supabaseUrl}/rest/v1/rpc/get_public_event_writeups`;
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
        const rows = await rpcRes.json();
        return Array.isArray(rows)
            ? rows.sort((a, b) => (Number(b.raid_num) - Number(a.raid_num)) || (Date.parse(a.created_at) - Date.parse(b.created_at)))
            : rows;
    }

    const publicEndpoint = `${supabaseUrl}/rest/v1/public_event_writeups?select=*&order=raid_num.desc,created_at.asc`;
    const publicRes = await fetch(publicEndpoint, {
        headers: {
            'apikey': supabaseAnonKey,
            'Authorization': `Bearer ${supabaseAnonKey}`
        }
    });

    if (!publicRes.ok) {
        const text = await publicRes.text();
        throw new Error(`Failed to query get_public_event_writeups / public_event_writeups (HTTP ${publicRes.status}): ${text}`);
    }

    return await publicRes.json();
}

function buildWriteupMarkdown(raidNum, writeups, raidInfo) {
    const fallbackTitle = (writeups[0] && writeups[0].raid_title) || `Raid #${raidNum}`;
    const eventTitle = (raidInfo && raidInfo.title) || fallbackTitle;
    const category = (raidInfo && raidInfo.Type) || 'Community Writeups';
    const authors = [...new Set(writeups.map(w => w.author_name || 'Contributor').filter(Boolean))];
    const tags = [...new Set(writeups.flatMap(w => (Array.isArray(w.tags) ? w.tags : [])).filter(Boolean))];

    const frontMatter = [
        '---',
        `title: "Community Writeups: ${escapeYamlString(eventTitle)}"`,
        `category: "${escapeYamlString(category)}"`,
        `raid: ${raidNum}`,
        ...(raidInfo && raidInfo.startDate ? [`date: "${escapeYamlString(raidInfo.startDate)}"`] : []),
        ...(raidInfo && raidInfo.venue ? [`venue: "${escapeYamlString(raidInfo.venue)}"`] : []),
        `authors: [${authors.map(a => `"${escapeYamlString(a)}"`).join(', ')}]`,
        `tags: [${tags.map(t => `"${escapeYamlString(t)}"`).join(', ')}]`,
        `writeup_count: ${writeups.length}`,
        '---'
    ];

    const body = [
        '',
        `# ${eventTitle}`,
        '',
        `*Compiled automatically from ${writeups.length} user writeup(s) by ${authors.join(', ')}.*`,
        ''
    ];

    writeups.forEach(w => {
        const author = w.author_name || 'Contributor';
        const dept = w.author_department ? ` (${w.author_department})` : '';
        const timestamp = w.created_at ? new Date(w.created_at).toISOString().split('T')[0] : '';
        const metaParts = [`Author: **${author}**${dept}`];
        if (timestamp) metaParts.push(`Date: ${timestamp}`);
        if (Array.isArray(w.tags) && w.tags.length > 0) metaParts.push(`Tags: ${w.tags.join(', ')}`);

        body.push('---', '');
        body.push(`## ${w.title || 'Untitled Writeup'}`);
        body.push(`*${metaParts.join(' • ')}*`);
        body.push('');
        body.push(String(w.content || '').trim());
        body.push('');
    });

    return [...frontMatter, ...body].join('\n');
}

async function main() {
    if (!supabaseUrl || (!supabaseKey && !supabaseAnonKey)) {
        console.warn('[Sync Writeups -> Git] SUPABASE_URL or Supabase API key is not set; skipping writeups sync.');
        return;
    }
    console.log('[Sync Writeups -> Git] Starting sync from Supabase event_writeups to doc/writeups/...');

    let raids = [];
    if (fs.existsSync(raidsPath)) {
        raids = JSON.parse(fs.readFileSync(raidsPath, 'utf8'));
    }
    const raidMap = new Map();
    if (Array.isArray(raids)) {
        raids.forEach(r => {
            if (r && r.Raid_Num !== undefined && r.Raid_Num !== null) {
                raidMap.set(Number(r.Raid_Num), r);
            }
        });
    }

    let writeups = [];
    try {
        writeups = await fetchEventWriteups();
        console.log(`[Sync Writeups -> Git] Retrieved ${writeups.length} writeup(s) from database.`);
    } catch (err) {
        console.warn(`[Sync Writeups -> Git] Query failed or table unavailable: ${err.message}`);
        return;
    }

    if (!Array.isArray(writeups) || writeups.length === 0) {
        console.log('[Sync Writeups -> Git] No writeups found in database.');
        return;
    }

    const grouped = new Map();
    writeups.forEach(w => {
        const num = Number(w && w.raid_num);
        if (isNaN(num)) return;
        if (!grouped.has(num)) grouped.set(num, []);
        grouped.get(num).push(w);
    });

    fs.mkdirSync(writeupsDir, { recursive: true });

    const activeFiles = new Set();
    let writtenCount = 0;
    let anyFileChanged = false;
    const changedActorEntries = [];

    for (const [raidNum, entries] of grouped.entries()) {
        const fileName = `raid-${raidNum}.md`;
        const filePath = path.join(writeupsDir, fileName);
        const markdown = buildWriteupMarkdown(raidNum, entries, raidMap.get(raidNum));
        const existingContent = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
        if (existingContent !== markdown) {
            fs.writeFileSync(filePath, markdown, 'utf8');
            anyFileChanged = true;
            entries.forEach(w => {
                if (w) {
                    changedActorEntries.push({
                        userId: w.user_id || null,
                        fallbackName: w.author_name || 'Contributor',
                        defaultRole: 'user'
                    });
                }
            });
            writtenCount++;
        }
        activeFiles.add(fileName);
    }

    // Remove stale raid-*.md files if all writeups for a raid were deleted
    fs.readdirSync(writeupsDir).forEach(file => {
        if (/^raid-\d+\.md$/.test(file) && !activeFiles.has(file)) {
            fs.unlinkSync(path.join(writeupsDir, file));
            anyFileChanged = true;
        }
    });

    // Merge writeup entries into notes.json (preserving canonical doc/notes/*.md entries)
    let notesJsonChanged = false;
    let finalNotesCount = null;
    if (fs.existsSync(notesPath)) {
        try {
            const prevNotesRaw = fs.readFileSync(notesPath, 'utf8');
            const existingNotes = JSON.parse(prevNotesRaw);
            const existingWriteupByRaid = new Map();
            if (Array.isArray(existingNotes)) {
                existingNotes.forEach(n => {
                    if (n && n.source === 'writeups' && n.raidNum !== undefined && n.raidNum !== null) {
                        existingWriteupByRaid.set(Number(n.raidNum), n);
                    }
                });
            }

            const canonicalNotes = Array.isArray(existingNotes)
                ? existingNotes.filter(n => n && n.source !== 'writeups')
                : [];

            const canonicalByRaid = new Map();
            canonicalNotes.forEach(n => {
                const num = Number(n.raidNum);
                if (!isNaN(num)) canonicalByRaid.set(num, n);
            });

            const getLatestIso = (entries) => {
                let latestMs = 0;
                entries.forEach(w => {
                    const ms = Date.parse(w && (w.created_at || w.updated_at || 0)) || 0;
                    if (ms > latestMs) latestMs = ms;
                });
                return latestMs > 0 ? new Date(latestMs).toISOString() : new Date().toISOString();
            };

            const getShortTitle = (title) => {
                if (!title) return 'Event';
                return String(title).split('—')[0].split(':')[0].trim();
            };

            const mergedNotes = canonicalNotes.map(n => {
                const num = Number(n.raidNum);
                if (!isNaN(num) && grouped.has(num)) {
                    const entries = grouped.get(num);
                    return {
                        ...n,
                        writeupCount: entries.length,
                        lastWriteupAt: getLatestIso(entries)
                    };
                }
                const cleaned = { ...n };
                delete cleaned.writeupCount;
                delete cleaned.lastWriteupAt;
                return cleaned;
            });

            for (const [raidNum, entries] of grouped.entries()) {
                if (canonicalByRaid.has(raidNum)) continue;
                const raidInfo = raidMap.get(raidNum);
                const raidTitle = (raidInfo && raidInfo.title)
                    || (entries[0] && entries[0].raid_title)
                    || `Raid #${raidNum}`;
                const authors = [...new Set(entries.map(w => w.author_name).filter(Boolean))];
                const authorSummary = authors.length > 0 ? authors.join(', ') : 'community contributors';
                const tagSet = new Set();
                if (raidInfo && raidInfo.Type) tagSet.add(raidInfo.Type);
                entries.forEach(w => {
                    if (Array.isArray(w.tags)) {
                        w.tags.forEach(t => { if (t) tagSet.add(t); });
                    }
                });
                const latestIso = getLatestIso(entries);

                const prevWriteupEntry = existingWriteupByRaid.get(Number(raidNum)) || {};
                mergedNotes.push({
                    id: `writeups-raid-${raidNum}`,
                    title: `${getShortTitle(raidTitle)} — Writeups`,
                    category: 'Community Writeups',
                    description: `${entries.length} temporary writeup${entries.length === 1 ? '' : 's'} contributed by ${authorSummary}.`,
                    writeupsFile: `doc/writeups/raid-${raidNum}.md`,
                    ...(prevWriteupEntry.handnote ? { handnote: prevWriteupEntry.handnote } : {}),
                    raidNum,
                    tags: [...tagSet].slice(0, 6),
                    lastUpdated: latestIso.split('T')[0],
                    lastWriteupAt: latestIso,
                    writeupCount: entries.length,
                    source: 'writeups'
                });
            }

            // Sort newest writeups/notes first
            mergedNotes.sort((a, b) => {
                const aTs = Date.parse(a.lastWriteupAt || a.lastUpdated || 0) || 0;
                const bTs = Date.parse(b.lastWriteupAt || b.lastUpdated || 0) || 0;
                return bTs - aTs;
            });

            const nextNotesRaw = JSON.stringify(mergedNotes, null, 2) + '\n';
            finalNotesCount = mergedNotes.length;
            if (prevNotesRaw !== nextNotesRaw) {
                fs.writeFileSync(notesPath, nextNotesRaw, 'utf8');
                notesJsonChanged = true;
                console.log(`[Sync Writeups -> Git] Merged ${grouped.size} raid writeup group(s) into ${notesPath} (${mergedNotes.length} total notes).`);
            }
        } catch (ne) {
            console.warn('[Sync Writeups -> Git] Could not merge into notes.json:', ne.message);
        }
    }

    if (!anyFileChanged && !notesJsonChanged) {
        console.log('[Sync Writeups -> Git] No changes detected in doc/writeups/ or notes.json; skipping tracker update.');
        return;
    }

    if (fs.existsSync(trackerPath) && finalNotesCount !== null) {
        try {
            const tracker = JSON.parse(fs.readFileSync(trackerPath, 'utf8'));
            tracker.notesCount = finalNotesCount;
            tracker.lastUpdated = new Date().toISOString();
            fs.writeFileSync(trackerPath, JSON.stringify(tracker, null, 2) + '\n', 'utf8');
        } catch (te) {
            console.warn('[Sync Writeups -> Git] Could not update tracker.json:', te.message);
        }
    }

    const actors = supabaseKey
        ? await resolveStaffActors(supabaseUrl, supabaseKey, changedActorEntries)
        : [];
    writeAuditMeta({
        workflow: 'Sync User Writeups',
        trigger: process.env.GITHUB_EVENT_NAME || 'sync_writeups_from_db',
        actors
    });

    console.log(`[Sync Writeups -> Git] Saved ${writtenCount} event writeup file(s) in ${writeupsDir}.`);
}

if (require.main === module) {
    main().catch(err => {
        console.error('[Sync Writeups -> Git] Fatal error:', err);
        process.exit(1);
    });
}

module.exports = { buildWriteupMarkdown };
