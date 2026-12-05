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

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

function escapeYamlString(val) {
    return String(val || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

async function fetchEventWriteups() {
    const endpoint = `${supabaseUrl}/rest/v1/event_writeups?select=*&order=raid_num.desc,created_at.asc`;
    const res = await fetch(endpoint, {
        headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`
        }
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Failed to query event_writeups (HTTP ${res.status}): ${text}`);
    }

    return await res.json();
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
    if (!supabaseUrl || !supabaseKey) {
        console.warn('[Sync Writeups -> Git] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set; skipping writeups sync.');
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
    const changedActorEntries = [];

    for (const [raidNum, entries] of grouped.entries()) {
        const fileName = `raid-${raidNum}.md`;
        const filePath = path.join(writeupsDir, fileName);
        const markdown = buildWriteupMarkdown(raidNum, entries, raidMap.get(raidNum));
        const existingContent = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
        if (existingContent !== markdown) {
            entries.forEach(w => {
                if (w) {
                    changedActorEntries.push({
                        userId: w.user_id || null,
                        fallbackName: w.author_name || 'Contributor',
                        defaultRole: 'user'
                    });
                }
            });
        }
        fs.writeFileSync(filePath, markdown, 'utf8');
        activeFiles.add(fileName);
        writtenCount++;
    }

    // Remove stale raid-*.md files if all writeups for a raid were deleted
    fs.readdirSync(writeupsDir).forEach(file => {
        if (/^raid-\d+\.md$/.test(file) && !activeFiles.has(file)) {
            fs.unlinkSync(path.join(writeupsDir, file));
        }
    });

    const actors = await resolveStaffActors(supabaseUrl, supabaseKey, changedActorEntries);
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
