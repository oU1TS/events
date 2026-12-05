/**
 * Automated Repository Update Logger
 * Records GitHub Actions and tracked-path commits (raids.json, doc/writeups, doc/notes)
 * into doc/automation-updates.md as a structured Markdown table with GitHub commit links.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const repoRoot = path.resolve(__dirname, '..', '..');
const logFilePath = path.join(repoRoot, 'doc', 'automation-updates.md');
const maxRows = 100;

const TRACKED_PREFIXES = [
    'raids.json',
    'doc/writeups/',
    'doc/notes/',
    'events/raids.json',
    'events/doc/writeups/',
    'events/doc/notes/'
];

function git(args) {
    return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' }).trim();
}

function sanitizeCell(value) {
    return String(value || '')
        .replace(/\|/g, '\\|')
        .replace(/\r?\n/g, ' ')
        .trim();
}

function isTrackedFile(filePath) {
    return TRACKED_PREFIXES.some(prefix =>
        prefix.endsWith('/') ? filePath.startsWith(prefix) : filePath === prefix
    );
}

function getModifiedFiles(commitSha) {
    let raw = '';
    try {
        raw = git(['diff-tree', '--no-commit-id', '--name-only', '-r', commitSha]);
    } catch {
        raw = '';
    }
    if (!raw) {
        try {
            raw = git(['show', '--pretty=format:', '--name-only', commitSha]);
        } catch {
            raw = '';
        }
    }
    return raw
        .split(/\r?\n/)
        .map(f => f.trim())
        .filter(f => f && f !== 'doc/automation-updates.md');
}

function formatUtcTimestamp(commitSha) {
    let iso = '';
    try {
        iso = git(['show', '-s', '--format=%cI', commitSha]);
    } catch {
        iso = new Date().toISOString();
    }
    const d = new Date(iso || Date.now());
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const min = String(d.getUTCMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

function loadAuditMeta(metaPath) {
    if (!metaPath || !fs.existsSync(metaPath)) return null;
    try {
        return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch {
        return null;
    }
}

function ensureLogDocument(existingContent) {
    const header = [
        '# Automated Repository Updates Log',
        '',
        '> Automatically maintained by GitHub Actions to track repository changes to `raids.json`, `doc/writeups/`, `doc/notes/`, and related generated assets, along with the admin/mod/source that triggered each update.',
        '',
        '| Timestamp (UTC) | Triggered By | Workflow / Event | Modified Files | Commit |',
        '| :--- | :--- | :--- | :--- | :--- |'
    ];
    if (!existingContent || !existingContent.includes('| Timestamp (UTC) |')) {
        return header;
    }
    return existingContent.split(/\r?\n/);
}

function main() {
    const commitSha = process.env.COMMIT_SHA || git(['rev-parse', 'HEAD']);
    const shortSha = commitSha.slice(0, 7);
    const repoSlug = process.env.GITHUB_REPOSITORY || 'oU1TS/events';
    const metaPath = process.env.AUDIT_META_FILE || path.join(repoRoot, '.git', 'sync-audit-meta.json');
    const filterTrackedOnly = process.env.FILTER_TRACKED_ONLY === 'true';

    const modifiedFiles = getModifiedFiles(commitSha);
    if (modifiedFiles.length === 0) {
        console.log('[Audit Log] No modified files found for commit; skipping.');
        return;
    }

    const hasTrackedFile = modifiedFiles.some(isTrackedFile);
    if (filterTrackedOnly && !hasTrackedFile) {
        console.log('[Audit Log] No tracked user-activity files (raids.json, doc/writeups, doc/notes) modified; skipping.');
        return;
    }

    const meta = loadAuditMeta(metaPath);
    const eventName = process.env.GITHUB_EVENT_NAME || (meta && meta.trigger) || 'push';
    const workflowName = process.env.WORKFLOW_NAME || (meta && meta.workflow) || (eventName === 'push' ? 'Repository Push' : 'GitHub Action');
    const ghActor = process.env.GITHUB_ACTOR || '';

    let triggeredBy = '';
    if (meta && Array.isArray(meta.actors) && meta.actors.length > 0) {
        triggeredBy = meta.actors.join(', ');
    } else if (eventName === 'schedule') {
        triggeredBy = 'Scheduled Sync (GitHub Actions)';
    } else if (ghActor) {
        triggeredBy = `${ghActor} (GitHub)`;
    } else {
        try {
            triggeredBy = git(['show', '-s', '--format=%an', commitSha]);
        } catch {
            triggeredBy = 'GitHub Actions';
        }
    }

    if (eventName === 'workflow_dispatch' && ghActor && !triggeredBy.includes(ghActor)) {
        triggeredBy = `${triggeredBy} • Manual: ${ghActor}`;
    }

    const timestamp = formatUtcTimestamp(commitSha);
    const filesSummary = modifiedFiles
        .slice(0, 8)
        .map(f => `\`${sanitizeCell(f)}\``)
        .join(', ') + (modifiedFiles.length > 8 ? ` (+${modifiedFiles.length - 8} more)` : '');

    const commitUrl = `https://github.com/${repoSlug}/commit/${commitSha}`;
    const commitCell = `[\`${shortSha}\`](${commitUrl})`;
    const newRow = `| ${sanitizeCell(timestamp)} | ${sanitizeCell(triggeredBy)} | ${sanitizeCell(workflowName)} | ${filesSummary} | ${commitCell} |`;

    fs.mkdirSync(path.dirname(logFilePath), { recursive: true });
    const existing = fs.existsSync(logFilePath) ? fs.readFileSync(logFilePath, 'utf8') : '';

    // Prevent duplicate logging for the same commit SHA
    if (existing.includes(commitSha)) {
        console.log(`[Audit Log] Commit ${shortSha} is already recorded; skipping.`);
        return;
    }

    const lines = ensureLogDocument(existing);
    const separatorIdx = lines.findIndex(line => /^\|\s*:?---/.test(line.trim()));
    if (separatorIdx === -1) {
        throw new Error('Could not locate Markdown table separator in doc/automation-updates.md');
    }

    const beforeTable = lines.slice(0, separatorIdx + 1);
    const existingRows = lines.slice(separatorIdx + 1).filter(l => l.trim().startsWith('|'));
    const updatedRows = [newRow, ...existingRows].slice(0, maxRows);

    const output = [...beforeTable, ...updatedRows, ''].join('\n');
    fs.writeFileSync(logFilePath, output, 'utf8');
    console.log(`[Audit Log] Recorded commit ${shortSha} (${workflowName}) in doc/automation-updates.md`);
}

main();
