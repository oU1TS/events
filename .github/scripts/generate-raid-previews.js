/**
 * UITS Event Raiders - Static Raid Link Preview Generator
 * Generates per-raid static HTML pages (raids/<Raid_Num>.html) from raids.json
 * with Open Graph & Twitter Card metadata so shared raid links display rich
 * previews across messaging & social platforms while redirecting visitors to
 * the corresponding SPA deep link (../#raid-<Raid_Num>).
 */

const fs = require('fs');
const path = require('path');

// Locate raids.json (support root or subdirectory execution)
let repoRoot = path.resolve(__dirname, '..', '..');
let raidsPath = path.join(repoRoot, 'raids.json');

if (!fs.existsSync(raidsPath)) {
    const nestedRoot = path.join(repoRoot, 'events');
    if (fs.existsSync(path.join(nestedRoot, 'raids.json'))) {
        repoRoot = nestedRoot;
        raidsPath = path.join(repoRoot, 'raids.json');
    }
}

if (!fs.existsSync(raidsPath)) {
    raidsPath = path.resolve('raids.json');
    repoRoot = path.dirname(raidsPath);
}

if (!fs.existsSync(raidsPath)) {
    console.error('Error: raids.json not found at:', raidsPath);
    process.exit(1);
}

const outputDir = path.join(repoRoot, 'raids');
const SITE_URL = (process.env.SITE_URL || 'https://ou1ts.github.io/events/').replace(/\/+$/, '') + '/';

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function formatLocalDate(dateStr) {
    if (!dateStr) return '';
    const parts = String(dateStr).split('-');
    if (parts.length !== 3) return String(dateStr);
    const year = parts[0];
    const monthIndex = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const monthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    if (monthIndex >= 0 && monthIndex < 12 && !isNaN(day)) {
        return `${day} ${monthNames[monthIndex]} ${year}`;
    }
    return String(dateStr);
}

function getDhakaTodayIso() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());
}

function isIsoDatePassed(dateStr) {
    if (!dateStr) return false;
    const raw = String(dateStr).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return getDhakaTodayIso() > raw;
    }
    const parsed = new Date(raw);
    if (isNaN(parsed.getTime())) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    parsed.setHours(0, 0, 0, 0);
    return today > parsed;
}

function getEffectiveStatus(raid) {
    if (!raid) return 'Future';
    if (raid.Status === 'Past') return 'Past';
    if (raid.endDate && isIsoDatePassed(raid.endDate)) {
        return 'Past';
    }
    return raid.Status || 'Future';
}

function formatRegDeadline(regEndDate) {
    if (!regEndDate) return '';
    const raw = String(regEndDate).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) && isNaN(new Date(raw).getTime())) {
        return raw;
    }
    const formatted = formatLocalDate(raw);
    return isIsoDatePassed(raw) ? `${formatted} (Closed)` : formatted;
}

function buildVenueSummary(raid) {
    const venue = (raid.venue || 'TBA').trim();
    const extras = [];
    if (raid.IsOnline && !/online|virtual/i.test(venue)) {
        extras.push('Online');
    }
    if (raid.city && !venue.toLowerCase().includes(raid.city.toLowerCase())) {
        extras.push(raid.city);
    }
    if (raid.OutsideDhaka && !raid.IsOnline) {
        extras.push('Outside Dhaka');
    }
    return extras.length > 0 ? `${venue} (${extras.join(' • ')})` : venue;
}

function buildMetaDescription(raid, statusText) {
    const parts = [];
    if (raid.Type) parts.push(`Type: ${raid.Type}`);
    parts.push(`Status: ${statusText}`);
    if (raid.dateRange) parts.push(`Date: ${raid.dateRange}`);
    parts.push(`Venue: ${buildVenueSummary(raid)}`);
    if (raid.fee) parts.push(`Fee: ${raid.fee}`);
    if (raid.RegEndDate) parts.push(`Reg Deadline: ${formatRegDeadline(raid.RegEndDate)}`);

    const metaHeader = parts.join(' | ');
    const cleanDetails = (raid.details || '').replace(/\s+/g, ' ').trim();
    if (!cleanDetails) return metaHeader;

    const combined = `${metaHeader} — ${cleanDetails}`;
    const maxLen = 420;
    if (combined.length <= maxLen) return combined;
    return combined.slice(0, maxLen - 1).trimEnd() + '…';
}

function resolvePreviewLinkUrl(label, rawUrl) {
    if (!rawUrl) return '#';
    const url = String(rawUrl).trim();
    if (!url || /[\u0000-\u001F\u007F]/.test(url)) return '#';

    if (label.toLowerCase() === 'notes') {
        if (/^(javascript|data|vbscript):/i.test(url)) return '#';
        return `../render.html?file=${encodeURIComponent(url)}`;
    }
    if (/^(https?:\/\/|mailto:)/i.test(url)) {
        return url;
    }
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url)) {
        return `mailto:${url}`;
    }
    if (url.startsWith('doc/') && !url.includes('..')) {
        return `../${url}`;
    }
    return '#';
}

function buildPreviewHtml(raid) {
    const raidNum = raid.Raid_Num;
    const title = raid.title || `Raid #${raidNum}`;
    const statusText = getEffectiveStatus(raid);
    const typeText = raid.Type || 'Event';
    const canonicalUrl = `${SITE_URL}raids/${encodeURIComponent(raidNum)}.html`;
    const targetHref = `../#raid-${encodeURIComponent(raidNum)}`;
    const ogTitle = `${title} • ${typeText} (${statusText})`;
    const pageTitle = `${title} (Raid #${raidNum}) | UITS Event Raiders`;
    const metaDescription = buildMetaDescription(raid, statusText);
    const regDeadlineText = raid.RegEndDate ? formatRegDeadline(raid.RegEndDate) : '';
    const venueDisplay = buildVenueSummary(raid);

    const subEventsHtml = Array.isArray(raid.subEvents) && raid.subEvents.length > 0
        ? `<section class="section">
                <h2>Schedule &amp; Sub-Events</h2>
                <ul class="sub-events">
                    ${raid.subEvents.map(se => `
                        <li>
                            <strong>${escapeHtml(se.title || 'Session')}</strong>
                            ${se.details ? `<p>${escapeHtml(se.details)}</p>` : ''}
                        </li>
                    `).join('')}
                </ul>
           </section>`
        : (typeof raid.subEvents === 'string' && raid.subEvents.trim()
            ? `<section class="section">
                    <h2>Schedule &amp; Sub-Events</h2>
                    <p>${escapeHtml(raid.subEvents)}</p>
               </section>`
            : '');

    const linkEntries = raid.links && typeof raid.links === 'object'
        ? Object.entries(raid.links).filter(([, u]) => u && u !== '#')
        : [];
    const linksHtml = linkEntries.length > 0
        ? `<section class="section">
                <h2>Links &amp; Resources</h2>
                <div class="links">
                    ${linkEntries.map(([label, rawUrl]) => {
                        const href = resolvePreviewLinkUrl(label, rawUrl);
                        const isExternal = /^https?:\/\//i.test(href);
                        return `<a class="pill-link" href="${escapeHtml(href)}"${isExternal ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapeHtml(label)}</a>`;
                    }).join('')}
                </div>
           </section>`
        : '';

    const tags = [
        `<span class="badge accent">Raid #${escapeHtml(raidNum)}</span>`,
        `<span class="badge ${statusText.toLowerCase() === 'future' ? 'future' : 'past'}">${escapeHtml(statusText)}</span>`,
        `<span class="badge">${escapeHtml(typeText)}</span>`,
        raid.IsOnline ? '<span class="badge">Online</span>' : '',
        raid.OutsideDhaka ? '<span class="badge">Outside Dhaka</span>' : ''
    ].filter(Boolean).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(pageTitle)}</title>
    <meta name="description" content="${escapeHtml(metaDescription)}">
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}">

    <!-- Open Graph / Social Link Preview -->
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="UITS Event Raiders">
    <meta property="og:title" content="${escapeHtml(ogTitle)}">
    <meta property="og:description" content="${escapeHtml(metaDescription)}">
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}">

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary">
    <meta name="twitter:title" content="${escapeHtml(ogTitle)}">
    <meta name="twitter:description" content="${escapeHtml(metaDescription)}">

    <script>
        window.location.replace(${JSON.stringify(targetHref)});
    </script>
    <style>
        :root { color-scheme: dark; }
        body {
            margin: 0;
            padding: 2rem 1rem;
            font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: #07080b;
            color: #e2e8f0;
            line-height: 1.6;
        }
        .card {
            max-width: 720px;
            margin: 0 auto;
            background: #11141c;
            border: 1px solid rgba(212, 175, 55, 0.28);
            border-radius: 16px;
            padding: 1.75rem;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
        }
        .badges { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1rem; }
        .badge {
            font-size: 0.78rem;
            font-weight: 600;
            padding: 0.25rem 0.65rem;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.14);
        }
        .badge.accent { background: rgba(212, 175, 55, 0.16); color: #f6d365; border-color: rgba(212, 175, 55, 0.45); }
        .badge.future { background: rgba(16, 185, 129, 0.15); color: #34d399; border-color: rgba(16, 185, 129, 0.35); }
        .badge.past { background: rgba(148, 163, 184, 0.15); color: #94a3b8; }
        h1 { margin: 0 0 1rem; font-size: 1.65rem; line-height: 1.3; color: #f8fafc; }
        .meta-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
            gap: 0.75rem;
            margin-bottom: 1.25rem;
            padding: 1rem;
            border-radius: 12px;
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255, 255, 255, 0.08);
        }
        .meta-item strong { display: block; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; }
        .meta-item span { font-size: 0.92rem; color: #f1f5f9; }
        .section { margin-top: 1.25rem; }
        .section h2 { font-size: 1rem; margin: 0 0 0.5rem; color: #f6d365; }
        .details { white-space: pre-line; margin: 0; color: #cbd5e1; }
        .sub-events { margin: 0; padding-left: 1.2rem; }
        .sub-events li { margin-bottom: 0.6rem; }
        .sub-events p { margin: 0.2rem 0 0; color: #94a3b8; font-size: 0.9rem; }
        .links { display: flex; flex-wrap: wrap; gap: 0.5rem; }
        .pill-link {
            display: inline-block;
            padding: 0.4rem 0.85rem;
            border-radius: 8px;
            border: 1px solid rgba(212, 175, 55, 0.35);
            color: #f6d365;
            text-decoration: none;
            font-size: 0.85rem;
            font-weight: 600;
        }
        .cta {
            display: inline-block;
            margin-top: 1.5rem;
            padding: 0.7rem 1.25rem;
            border-radius: 10px;
            background: #d4af37;
            color: #07080b;
            font-weight: 700;
            text-decoration: none;
        }
    </style>
</head>
<body>
    <main class="card">
        <div class="badges">${tags}</div>
        <h1>${escapeHtml(title)}</h1>
        <div class="meta-grid">
            <div class="meta-item"><strong>Date</strong><span>${escapeHtml(raid.dateRange || 'TBA')}</span></div>
            <div class="meta-item"><strong>Venue</strong><span>${escapeHtml(venueDisplay)}</span></div>
            <div class="meta-item"><strong>Fee</strong><span>${escapeHtml(raid.fee || 'TBA')}</span></div>
            ${regDeadlineText ? `<div class="meta-item"><strong>Reg Deadline</strong><span>${escapeHtml(regDeadlineText)}</span></div>` : ''}
            ${raid.startDate ? `<div class="meta-item"><strong>Start – End</strong><span>${escapeHtml(formatLocalDate(raid.startDate))}${raid.endDate && raid.endDate !== raid.startDate ? ` – ${escapeHtml(formatLocalDate(raid.endDate))}` : ''}</span></div>` : ''}
            ${raid.city ? `<div class="meta-item"><strong>City</strong><span>${escapeHtml(raid.city)}</span></div>` : ''}
        </div>
        ${raid.details ? `<section class="section"><h2>Details</h2><p class="details">${escapeHtml(raid.details)}</p></section>` : ''}
        ${subEventsHtml}
        ${linksHtml}
        <a class="cta" href="${escapeHtml(targetHref)}">Open in UITS Event Raiders &rarr;</a>
    </main>
</body>
</html>
`;
}

function main() {
    const raids = JSON.parse(fs.readFileSync(raidsPath, 'utf8'));
    if (!Array.isArray(raids)) {
        throw new Error('raids.json must contain an array of raid objects.');
    }

    fs.mkdirSync(outputDir, { recursive: true });

    const generatedFiles = new Set();
    let count = 0;
    let skippedPast = 0;

    raids.forEach(raid => {
        if (!raid || raid.Raid_Num === undefined || raid.Raid_Num === null) return;
        if (getEffectiveStatus(raid) === 'Past') {
            skippedPast++;
            return;
        }
        const fileName = `${raid.Raid_Num}.html`;
        const filePath = path.join(outputDir, fileName);
        fs.writeFileSync(filePath, buildPreviewHtml(raid), 'utf8');
        generatedFiles.add(fileName);
        count++;
    });

    // Remove stale or past numeric preview files
    let removedCount = 0;
    fs.readdirSync(outputDir).forEach(file => {
        if (/^\d+\.html$/.test(file) && !generatedFiles.has(file)) {
            fs.unlinkSync(path.join(outputDir, file));
            removedCount++;
        }
    });

    console.log(`[Raid Preview Generator] Generated ${count} active preview pages (skipped ${skippedPast} past, pruned ${removedCount} stale) in ${outputDir}`);
}

main();
