/**
 * Shared helper for GitHub Actions sync scripts to resolve Admin/Mod/Author
 * display names & roles from Supabase and persist audit metadata to .git/sync-audit-meta.json.
 */

const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');

function formatRoleLabel(role) {
    if (role === 'admin') return 'Admin';
    if (role === 'mod') return 'Mod';
    return 'Member';
}

async function fetchJson(url, supabaseKey) {
    const res = await fetch(url, {
        headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`
        }
    });
    if (!res.ok) return [];
    return await res.json();
}

async function resolveStaffActors(supabaseUrl, supabaseKey, entries) {
    if (!Array.isArray(entries) || entries.length === 0) return [];

    const userIds = [...new Set(entries.map(e => e && e.userId).filter(Boolean))];
    const profileMap = new Map();
    const roleMap = new Map();

    if (supabaseUrl && supabaseKey && userIds.length > 0) {
        const encodedIds = userIds.map(id => encodeURIComponent(id)).join(',');
        try {
            const [profiles, roles] = await Promise.all([
                fetchJson(`${supabaseUrl}/rest/v1/profiles?id=in.(${encodedIds})&select=id,full_name,project_tags`, supabaseKey),
                fetchJson(`${supabaseUrl}/rest/v1/event_roles?user_id=in.(${encodedIds})&select=user_id,role`, supabaseKey)
            ]);

            if (Array.isArray(profiles)) {
                profiles.forEach(p => {
                    if (p && p.id) profileMap.set(p.id, p);
                });
            }
            if (Array.isArray(roles)) {
                roles.forEach(r => {
                    if (r && r.user_id) roleMap.set(r.user_id, r.role);
                });
            }
        } catch (err) {
            console.warn('[Audit Meta] Could not resolve staff actors from Supabase:', err.message);
        }
    }

    const labels = new Set();
    entries.forEach(entry => {
        if (!entry) return;
        const profile = entry.userId ? profileMap.get(entry.userId) : null;
        let role = (entry.userId && roleMap.get(entry.userId)) || entry.defaultRole || 'user';

        if (role === 'user' && profile && Array.isArray(profile.project_tags)) {
            if (profile.project_tags.includes('events_admin') || profile.project_tags.includes('admin')) {
                role = 'admin';
            } else if (profile.project_tags.includes('events_mod') || profile.project_tags.includes('mod')) {
                role = 'mod';
            }
        }

        const displayName =
            (profile && profile.full_name) ||
            entry.fallbackName ||
            (entry.fallbackEmail ? String(entry.fallbackEmail).split('@')[0] : '') ||
            'Staff';

        labels.add(`${displayName} (${formatRoleLabel(role)})`);
    });

    return [...labels];
}

function writeAuditMeta({ workflow, trigger, actors }) {
    const metaPath = path.join(repoRoot, '.git', 'sync-audit-meta.json');
    try {
        fs.mkdirSync(path.dirname(metaPath), { recursive: true });
        fs.writeFileSync(
            metaPath,
            JSON.stringify({ workflow, trigger: trigger || 'sync', actors: actors || [] }, null, 2),
            'utf8'
        );
    } catch (err) {
        console.warn('[Audit Meta] Failed to write sync-audit-meta.json:', err.message);
    }
}

module.exports = { resolveStaffActors, writeAuditMeta };
