/**
 * Sync Script: Supabase (event_notes) -> Git (doc/notes/ + notes.json)
 * Fetches Admin/Mod-authored Event Notes from public.event_notes, writes/updates
 * Markdown files in doc/notes/, and merges their metadata into notes.json.
 */

const fs = require('fs');
const path = require('path');
const { resolveStaffActors, writeAuditMeta } = require('./resolve-staff-actors');

const repoRoot = path.resolve(__dirname, '..', '..');
const baseDir = fs.existsSync(path.join(repoRoot, 'notes.json'))
    ? repoRoot
    : path.join(repoRoot, 'events');

const notesJsonPath = path.join(baseDir, 'notes.json');
const raidsPath = path.join(baseDir, 'raids.json');
const trackerPath = path.join(baseDir, 'tracker.json');
const docNotesDir = path.join(baseDir, 'doc', 'notes');
const envConfigPath = fs.existsSync(path.join(baseDir, 'js', 'env-config.js'))
    ? path.join(baseDir, 'js', 'env-config.js')
    : path.join(baseDir, 'env-config.js');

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

function sanitizeNoteFilePath(rawPath, fallbackId) {
    let cleaned = String(rawPath || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
    if (!cleaned.startsWith('doc/notes/')) {
        const baseName = path.posix.basename(cleaned || `${fallbackId || 'event-note'}.md`);
        cleaned = `doc/notes/${baseName}`;
    }
    if (!cleaned.toLowerCase().endsWith('.md')) {
        cleaned += '.md';
    }
    const resolved = path.resolve(baseDir, cleaned);
    const notesRootWithSep = docNotesDir + path.sep;
    if (!resolved.startsWith(notesRootWithSep)) {
        throw new Error(`Unsafe note file_path outside doc/notes/: ${rawPath}`);
    }
    return {
        relativePath: cleaned,
        absolutePath: resolved
    };
}

function buildNoteMarkdown(note, raidInfo) {
    const rawContent = String(note.content || '').replace(/\r\n/g, '\n').trim();
    if (/^---\s*\n[\s\S]*?\n---/.test(rawContent)) {
        return rawContent + '\n';
    }

    const tags = Array.isArray(note.tags) ? note.tags.filter(Boolean) : [];
    const dateVal = note.last_updated || (raidInfo && raidInfo.startDate) || new Date().toISOString().split('T')[0];
    const authorName = String(note.author_name || '').trim();
    const frontMatter = [
        '---',
        `title: "${escapeYamlString(note.title)}"`,
        `category: "${escapeYamlString(note.category || 'Delegation Notes')}"`,
        ...(note.raid_num ? [`raid: ${Number(note.raid_num)}`] : []),
        `date: "${escapeYamlString(dateVal)}"`,
        ...(raidInfo && raidInfo.venue ? [`venue: "${escapeYamlString(raidInfo.venue)}"`] : []),
        `tags: [${tags.map(t => `"${escapeYamlString(t)}"`).join(', ')}]`,
        ...(note.description ? [`summary: "${escapeYamlString(note.description)}"`] : []),
        ...(authorName ? [
            `added_by: "${escapeYamlString(authorName)}"`
        ] : []),
        '---',
        ''
    ];

    return [...frontMatter, rawContent, ''].join('\n');
}

async function fetchEventNotes() {
    const apiKey = supabaseKey || supabaseAnonKey;
    if (!apiKey) {
        throw new Error('Neither SUPABASE_SERVICE_ROLE_KEY nor SUPABASE_ANON_KEY is available.');
    }

    const endpoint = `${supabaseUrl}/rest/v1/event_notes?select=*&order=updated_at.asc`;
    const res = await fetch(endpoint, {
        headers: {
            'apikey': apiKey,
            'Authorization': `Bearer ${apiKey}`
        }
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Failed to query event_notes (HTTP ${res.status}): ${text}`);
    }

    return await res.json();
}

async function main() {
    if (!supabaseUrl || (!supabaseKey && !supabaseAnonKey)) {
        console.warn('[Sync Notes -> Git] SUPABASE_URL or Supabase API key is not set; skipping notes sync.');
        return;
    }

    console.log('[Sync Notes -> Git] Starting sync from Supabase event_notes to doc/notes/ and notes.json...');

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

    let dbNotes = [];
    try {
        dbNotes = await fetchEventNotes();
        console.log(`[Sync Notes -> Git] Retrieved ${dbNotes.length} note(s) from database.`);
    } catch (err) {
        console.warn(`[Sync Notes -> Git] Query failed or table unavailable: ${err.message}`);
        return;
    }

    if (!Array.isArray(dbNotes) || dbNotes.length === 0) {
        console.log('[Sync Notes -> Git] No event_notes rows found in database.');
        return;
    }

    fs.mkdirSync(docNotesDir, { recursive: true });

    let existingNotesJson = [];
    if (fs.existsSync(notesJsonPath)) {
        try {
            const parsed = JSON.parse(fs.readFileSync(notesJsonPath, 'utf8'));
            if (Array.isArray(parsed)) existingNotesJson = parsed;
        } catch (e) {
            console.warn('[Sync Notes -> Git] Could not parse existing notes.json, starting fresh:', e.message);
        }
    }

    const changedActorEntries = [];
    const officialRaidNums = new Set();
    let anyFileChanged = false;

    dbNotes.forEach(note => {
        if (!note || !note.note_id) return;

        const raidNum = note.raid_num !== null && note.raid_num !== undefined && note.raid_num !== ''
            ? Number(note.raid_num)
            : null;
        const raidInfo = raidNum ? raidMap.get(raidNum) : null;
        const { relativePath, absolutePath } = sanitizeNoteFilePath(note.file_path, note.note_id);

        fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
        const markdown = buildNoteMarkdown(note, raidInfo);
        const prevMarkdown = fs.existsSync(absolutePath) ? fs.readFileSync(absolutePath, 'utf8') : null;
        if (prevMarkdown !== markdown) {
            fs.writeFileSync(absolutePath, markdown, 'utf8');
            anyFileChanged = true;
            if (note.author_id || note.author_name) {
                changedActorEntries.push({
                    userId: note.author_id || null,
                    fallbackName: note.author_name || 'Staff',
                    defaultRole: 'mod'
                });
            }
            console.log(`[Sync Notes -> Git] Wrote ${relativePath}`);
        }

        if (raidNum && !isNaN(raidNum)) {
            officialRaidNums.add(raidNum);
        }

        const existingIdx = existingNotesJson.findIndex(item =>
            item && (
                item.id === note.note_id ||
                (item.file && item.file.toLowerCase() === relativePath.toLowerCase())
            )
        );

        const prevEntry = existingIdx !== -1 ? existingNotesJson[existingIdx] : {};
        const lastUpdatedDate = note.last_updated
            ? String(note.last_updated).slice(0, 10)
            : (note.updated_at ? String(note.updated_at).slice(0, 10) : new Date().toISOString().split('T')[0]);

        const mergedEntry = {
            id: note.note_id,
            title: note.title,
            category: note.category || 'Delegation Notes',
            description: note.description || '',
            file: relativePath,
            ...(prevEntry.handnote ? { handnote: prevEntry.handnote } : {}),
            ...(raidNum && !isNaN(raidNum) ? { raidNum } : {}),
            tags: Array.isArray(note.tags) ? note.tags.filter(Boolean) : [],
            lastUpdated: lastUpdatedDate,
            ...(prevEntry.writeupCount ? { writeupCount: prevEntry.writeupCount } : {}),
            ...(prevEntry.lastWriteupAt ? { lastWriteupAt: prevEntry.lastWriteupAt } : {})
        };

        if (existingIdx !== -1) {
            existingNotesJson[existingIdx] = mergedEntry;
        } else {
            existingNotesJson.unshift(mergedEntry);
        }
    });

    // Remove temporary source:"writeups" placeholder entries if an official doc/notes/ entry now covers that raid
    const finalNotes = existingNotesJson.filter(item => {
        if (!item) return false;
        if (item.source === 'writeups' && item.raidNum && officialRaidNums.has(Number(item.raidNum))) {
            return false;
        }
        return true;
    });

    finalNotes.sort((a, b) => {
        const aTs = Date.parse(a.lastWriteupAt || a.lastUpdated || 0) || 0;
        const bTs = Date.parse(b.lastWriteupAt || b.lastUpdated || 0) || 0;
        return bTs - aTs;
    });

    const prevNotesRaw = fs.existsSync(notesJsonPath) ? fs.readFileSync(notesJsonPath, 'utf8') : null;
    const nextNotesRaw = JSON.stringify(finalNotes, null, 2) + '\n';
    const notesJsonChanged = prevNotesRaw !== nextNotesRaw;

    if (!anyFileChanged && !notesJsonChanged) {
        console.log('[Sync Notes -> Git] No changes detected in doc/notes/ or notes.json; skipping writes and tracker update.');
        return;
    }

    if (notesJsonChanged) {
        fs.writeFileSync(notesJsonPath, nextNotesRaw, 'utf8');
        console.log(`[Sync Notes -> Git] Updated ${notesJsonPath} (${finalNotes.length} total notes).`);
    }

    if (fs.existsSync(trackerPath)) {
        try {
            const tracker = JSON.parse(fs.readFileSync(trackerPath, 'utf8'));
            tracker.notesCount = finalNotes.length;
            tracker.lastUpdated = new Date().toISOString();
            fs.writeFileSync(trackerPath, JSON.stringify(tracker, null, 2) + '\n', 'utf8');
        } catch (te) {
            console.warn('[Sync Notes -> Git] Could not update tracker.json:', te.message);
        }
    }

    const actors = supabaseKey
        ? await resolveStaffActors(supabaseUrl, supabaseKey, changedActorEntries)
        : [];
    writeAuditMeta({
        workflow: 'Sync Event Notes',
        trigger: process.env.GITHUB_EVENT_NAME || 'sync_notes_from_db',
        actors
    });

    console.log('[Sync Notes -> Git] Completed synchronization successfully.');
}

if (require.main === module) {
    main().catch(err => {
        console.error('[Sync Notes -> Git] Fatal error:', err);
        process.exit(1);
    });
}

module.exports = { buildNoteMarkdown, sanitizeNoteFilePath };
