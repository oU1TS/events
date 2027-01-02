/**
 * UITS Event Raiders - Static SEO Article & Sitemap Generator
 * Compiles doc/notes/*.md and doc/writeups/*.md into crawlable static HTML pages
 * (notes/<slug>.html, notes/index.html, writeups/<slug>.html) with full pre-rendered
 * article content, Open Graph tags, JSON-LD Article schema, and sitemap.xml.
 *
 * Designed with zero external npm dependencies for fast execution in GitHub Actions
 * (deploy-pages.yml) or local testing.
 */

const fs = require('fs');
const path = require('path');

function resolveBaseDir() {
    const candidates = [
        path.resolve(__dirname, '..', '..'),
        path.resolve(__dirname, '..', '..', 'events'),
        process.cwd()
    ];
    for (const dir of candidates) {
        if (fs.existsSync(path.join(dir, 'index.html')) && fs.existsSync(path.join(dir, 'notes.json'))) {
            return dir;
        }
    }
    throw new Error('Could not locate repository root containing index.html and notes.json');
}

const baseDir = resolveBaseDir();
const SITE_URL = (process.env.SITE_URL || 'https://ou1ts.github.io/events/').replace(/\/+$/, '') + '/';

const notesJsonPath = path.join(baseDir, 'notes.json');
const raidsJsonPath = path.join(baseDir, 'raids.json');
const docNotesDir = path.join(baseDir, 'doc', 'notes');
const docWriteupsDir = path.join(baseDir, 'doc', 'writeups');
const outNotesDir = path.join(baseDir, 'notes');
const outWriteupsDir = path.join(baseDir, 'writeups');
const outRaidsDir = path.join(baseDir, 'raids');
const sitemapPath = path.join(baseDir, 'sitemap.xml');

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function escapeXml(value) {
    return escapeHtml(value);
}

function toKebabSlug(name) {
    return String(name || 'article')
        .replace(/\.md$/i, '')
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'article';
}

function slugifyHeading(text) {
    return String(text || '')
        .replace(/<[^>]*>/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-') || 'section';
}

function stripYamlFrontMatter(raw) {
    const normalized = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    if (!match) {
        return { meta: {}, body: normalized };
    }

    const yamlBlock = match[1];
    const body = match[2] || '';
    const meta = {};

    yamlBlock.split('\n').forEach(line => {
        const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
        if (!kv) return;
        const key = kv[1].trim();
        let val = kv[2].trim();

        if (val.startsWith('[') && val.endsWith(']')) {
            const inner = val.slice(1, -1).trim();
            meta[key] = inner
                ? inner.split(',').map(item => item.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
                : [];
            return;
        }

        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
        }
        meta[key] = val;
    });

    return { meta, body };
}

function resolveArticleUrl(rawUrl, sourceRelDir) {
    if (!rawUrl) return '#';
    let url = String(rawUrl).trim();
    if (!url || /[\u0000-\u001F\u007F]/.test(url)) return '#';

    // Handle accidentally percent-encoded protocols (e.g. https%3A%2F%2F...)
    if (/^https?%3A%2F%2F/i.test(url)) {
        try {
            url = decodeURIComponent(url);
        } catch (e) {
            return '#';
        }
    }

    if (/^(javascript|data|vbscript):/i.test(url)) return '#';
    if (/^(https?:\/\/|mailto:|#)/i.test(url)) return url;

    // Rewrite repo-root relative links like doc/... for pages inside notes/ or writeups/
    if (url.startsWith('doc/') || url.startsWith('raids/') || url.startsWith('assets/') || url.startsWith('index.html')) {
        return encodeURI(`../${url}`);
    }
    if (url.startsWith('./') || url.startsWith('../')) {
        const normalizedPosix = path.posix.normalize(path.posix.join(sourceRelDir, url));
        if (!normalizedPosix.startsWith('..')) {
            return encodeURI(`../${normalizedPosix}`);
        }
    }
    if (/^[^/]+\.md(#.*)?$/i.test(url) && sourceRelDir === 'doc/notes') {
        const [mdFile, hashPart] = url.split('#');
        return `${toKebabSlug(mdFile)}.html${hashPart ? '#' + hashPart : ''}`;
    }
    return encodeURI(`../${path.posix.normalize(path.posix.join(sourceRelDir, url))}`);
}

function formatInlineMarkdown(rawText, sourceRelDir) {
    let text = String(rawText || '');

    // Extract inline code spans first so formatting inside code is untouched
    const codeTokens = [];
    text = text.replace(/`([^`\n]+)`/g, (_, code) => {
        const idx = codeTokens.length;
        codeTokens.push(`<code>${escapeHtml(code)}</code>`);
        return `\u0000CODE${idx}\u0000`;
    });

    // Extract inline math ($...$) so underscores/asterisks inside formulas stay intact
    const mathTokens = [];
    text = text.replace(/\$([^$\n]+?)\$/g, (full, expr) => {
        if (/^\d/.test(expr.trim()) && !/[\\^_{}=+\-*/]/.test(expr)) {
            return full; // Keep plain currency like "$10" untouched
        }
        const idx = mathTokens.length;
        mathTokens.push(`$${escapeHtml(expr)}$`);
        return `\u0000MATH${idx}\u0000`;
    });

    // Preserve safe inline <mark>...</mark> and <br> tags
    const tagTokens = [];
    text = text.replace(/<br\s*\/?>/gi, () => {
        const idx = tagTokens.length;
        tagTokens.push('<br>');
        return `\u0000TAG${idx}\u0000`;
    });
    text = text.replace(/<mark>([\s\S]*?)<\/mark>/gi, (_, inner) => {
        const idx = tagTokens.length;
        tagTokens.push(`<mark>${formatInlineMarkdown(inner, sourceRelDir)}</mark>`);
        return `\u0000TAG${idx}\u0000`;
    });

    // Extract Markdown images ![alt](url)
    const linkTokens = [];
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/g, (_, alt, rawHref) => {
        const href = rawHref.replace(/\s+"[^"]*"$/, '');
        const safeSrc = resolveArticleUrl(href, sourceRelDir);
        const idx = linkTokens.length;
        linkTokens.push(`<img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(alt)}" loading="lazy">`);
        return `\u0000LINK${idx}\u0000`;
    });

    // Extract Markdown links with angle brackets [label](<url with spaces>)
    text = text.replace(/\[([^\]]+)\]\(<([^>]+)>\s*(?:"[^"]*")?\)/g, (_, label, rawHref) => {
        const safeHref = resolveArticleUrl(rawHref, sourceRelDir);
        const isExternal = /^https?:\/\//i.test(safeHref);
        const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
        const idx = linkTokens.length;
        const renderedLabel = formatInlineSimple(label);
        linkTokens.push(`<a href="${escapeHtml(safeHref)}"${relAttr}>${renderedLabel}</a>`);
        return `\u0000LINK${idx}\u0000`;
    });

    // Extract Markdown links [label](url)
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/g, (_, label, rawHref) => {
        const href = rawHref.replace(/\s+"[^"]*"$/, '');
        const safeHref = resolveArticleUrl(href, sourceRelDir);
        const isExternal = /^https?:\/\//i.test(safeHref);
        const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
        const idx = linkTokens.length;
        // Allow bold/code inside link label
        const renderedLabel = formatInlineSimple(label);
        linkTokens.push(`<a href="${escapeHtml(safeHref)}"${relAttr}>${renderedLabel}</a>`);
        return `\u0000LINK${idx}\u0000`;
    });

    // Auto-link bare http(s) URLs
    text = text.replace(/(^|[\s(>])(https?:\/\/[^\s<)]+)/g, (_, prefix, bareUrl) => {
        const cleanUrl = bareUrl.replace(/[.,;:!?]+$/, '');
        const trailing = bareUrl.slice(cleanUrl.length);
        const idx = linkTokens.length;
        linkTokens.push(`<a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(cleanUrl)}</a>`);
        return `${prefix}\u0000LINK${idx}\u0000${trailing}`;
    });

    text = formatInlineSimple(text);

    // Restore protected tokens
    text = text.replace(/\u0000LINK(\d+)\u0000/g, (_, idx) => linkTokens[Number(idx)] || '');
    text = text.replace(/\u0000TAG(\d+)\u0000/g, (_, idx) => tagTokens[Number(idx)] || '');
    text = text.replace(/\u0000MATH(\d+)\u0000/g, (_, idx) => mathTokens[Number(idx)] || '');
    text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || '');

    return text;
}

function formatInlineSimple(raw) {
    let out = escapeHtml(raw);
    out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    out = out.replace(/(^|[^\w*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    out = out.replace(/(^|[^\w_])_([^_\n]+)_(?!_)/g, '$1<em>$2</em>');
    return out;
}

function splitTableRow(line) {
    let trimmed = line.trim();
    if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
    if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map(cell => cell.trim());
}

function isTableSeparator(line) {
    const trimmed = line.trim();
    if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
    const cells = splitTableRow(trimmed);
    return cells.length > 0 && cells.every(c => /^:?-{2,}:?$/.test(c));
}

function parseTableAlignments(line) {
    return splitTableRow(line).map(cell => {
        if (cell.startsWith(':') && cell.endsWith(':')) return 'center';
        if (cell.endsWith(':')) return 'right';
        if (cell.startsWith(':')) return 'left';
        return '';
    });
}

function renderMarkdownToHtml(markdownBody, sourceRelDir) {
    const lines = String(markdownBody || '').replace(/\r\n/g, '\n').split('\n');
    const html = [];
    const headingIds = new Set();
    let i = 0;

    function uniqueHeadingId(text) {
        const base = slugifyHeading(text);
        let candidate = base;
        let counter = 2;
        while (headingIds.has(candidate)) {
            candidate = `${base}-${counter++}`;
        }
        headingIds.add(candidate);
        return candidate;
    }

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        // Blank line
        if (!trimmed) {
            i++;
            continue;
        }

        // Fenced code block
        const fenceMatch = trimmed.match(/^```([\w-]*)\s*$/);
        if (fenceMatch) {
            const lang = fenceMatch[1] || '';
            i++;
            const codeLines = [];
            while (i < lines.length && !lines[i].trim().startsWith('```')) {
                codeLines.push(lines[i]);
                i++;
            }
            if (i < lines.length) i++;
            const codeText = codeLines.join('\n');
            if (lang.toLowerCase() === 'mermaid') {
                html.push(`<pre class="mermaid">${escapeHtml(codeText)}</pre>`);
            } else {
                const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
                html.push(`<pre><code${cls}>${escapeHtml(codeText)}</code></pre>`);
            }
            continue;
        }

        // Horizontal rule
        if (/^(\*{3,}|-{3,}|_{3,})$/.test(trimmed)) {
            html.push('<hr>');
            i++;
            continue;
        }

        // Heading
        const headingMatch = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
        if (headingMatch) {
            const level = headingMatch[1].length;
            const rawHeading = headingMatch[2];
            const id = uniqueHeadingId(rawHeading);
            html.push(`<h${level} id="${escapeHtml(id)}">${formatInlineMarkdown(rawHeading, sourceRelDir)}</h${level}>`);
            i++;
            continue;
        }

        // Blockquote
        if (/^>\s?/.test(trimmed)) {
            const quoteLines = [];
            while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
                quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
                i++;
            }
            const innerHtml = renderMarkdownToHtml(quoteLines.join('\n'), sourceRelDir);
            html.push(`<blockquote>${innerHtml}</blockquote>`);
            continue;
        }

        // GFM Table
        if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
            const headers = splitTableRow(line);
            const aligns = parseTableAlignments(lines[i + 1]);
            i += 2;
            const rows = [];
            while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
                rows.push(splitTableRow(lines[i]));
                i++;
            }
            const thead = `<thead><tr>${headers.map((h, idx) => {
                const align = aligns[idx] ? ` style="text-align:${aligns[idx]}"` : '';
                return `<th${align}>${formatInlineMarkdown(h, sourceRelDir)}</th>`;
            }).join('')}</tr></thead>`;
            const tbody = rows.length > 0
                ? `<tbody>${rows.map(r => `<tr>${headers.map((_, idx) => {
                    const align = aligns[idx] ? ` style="text-align:${aligns[idx]}"` : '';
                    return `<td${align}>${formatInlineMarkdown(r[idx] || '', sourceRelDir)}</td>`;
                }).join('')}</tr>`).join('')}</tbody>`
                : '';
            html.push(`<div class="table-scroll"><table>${thead}${tbody}</table></div>`);
            continue;
        }

        // Unordered or ordered list
        const listStartMatch = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
        if (listStartMatch) {
            const isOrdered = /^\d+\./.test(listStartMatch[2]);
            const tag = isOrdered ? 'ol' : 'ul';
            const items = [];
            while (i < lines.length) {
                const cur = lines[i];
                const curMatch = cur.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
                if (!curMatch) break;
                const curOrdered = /^\d+\./.test(curMatch[2]);
                if (items.length > 0 && curMatch[1].length === 0 && curOrdered !== isOrdered) break;
                let itemText = curMatch[3];
                const taskMatch = itemText.match(/^\[( |x|X)\]\s+(.*)$/);
                if (taskMatch) {
                    const checked = taskMatch[1].toLowerCase() === 'x';
                    itemText = `<input type="checkbox" disabled${checked ? ' checked' : ''}> ${formatInlineMarkdown(taskMatch[2], sourceRelDir)}`;
                } else {
                    itemText = formatInlineMarkdown(itemText, sourceRelDir);
                }
                items.push(`<li>${itemText}</li>`);
                i++;
            }
            html.push(`<${tag}>${items.join('')}</${tag}>`);
            continue;
        }

        // Paragraph (collect contiguous non-block lines)
        const paraLines = [];
        while (i < lines.length) {
            const cur = lines[i];
            const curTrim = cur.trim();
            if (
                !curTrim ||
                /^```/.test(curTrim) ||
                /^#{1,6}\s+/.test(curTrim) ||
                /^>\s?/.test(curTrim) ||
                /^(\*{3,}|-{3,}|_{3,})$/.test(curTrim) ||
                /^(\s*)([-*+]|\d+\.)\s+/.test(cur) ||
                (curTrim.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
            ) {
                break;
            }
            paraLines.push(curTrim);
            i++;
        }
        if (paraLines.length > 0) {
            html.push(`<p>${formatInlineMarkdown(paraLines.join(' '), sourceRelDir)}</p>`);
        }
    }

    return html.join('\n');
}

function stripPlainSummary(markdownBody, fallback = '') {
    if (fallback && String(fallback).trim()) return String(fallback).trim();
    const plain = String(markdownBody || '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/^#+\s+/gm, '')
        .replace(/[*_`>#|~\-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!plain) return 'UITS Event Raiders community field notes and event documentation.';
    return plain.length > 220 ? plain.slice(0, 217).trimEnd() + '…' : plain;
}

function buildArticleHtml(article) {
    const canonicalUrl = `${SITE_URL}${article.outRelPath}`;
    const pageTitle = `${article.title} | UITS Event Raiders`;
    const description = article.summary;
    const tagsList = Array.isArray(article.tags) ? article.tags : [];
    const authorsList = Array.isArray(article.authors) && article.authors.length > 0
        ? article.authors
        : ['UITS Event Raiders'];
    const publishedDate = article.date || article.lastUpdated || '';

    const ldJson = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: article.title,
        description,
        url: canonicalUrl,
        mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': canonicalUrl
        },
        author: authorsList.map(name => ({ '@type': 'Person', name })),
        publisher: {
            '@type': 'Organization',
            name: 'UITS Event Raiders (oU1TS Community)',
            url: SITE_URL
        }
    };
    if (publishedDate) {
        ldJson.datePublished = publishedDate;
        ldJson.dateModified = article.lastUpdated || publishedDate;
    }
    if (tagsList.length > 0) {
        ldJson.keywords = tagsList.join(', ');
    }

    const jsonLdSafe = JSON.stringify(ldJson).replace(/</g, '\\u003c');
    const interactiveReaderHref = `../render.html?file=${encodeURIComponent(article.sourceRelPath)}`;
    const liveWriteupsHref = article.raidNum ? `../writeups.html?raid=${encodeURIComponent(article.raidNum)}` : '../writeups.html';
    const raidDeepLink = article.raidNum ? `../#raid-${encodeURIComponent(article.raidNum)}` : '';

    const metaChips = [
        article.category ? `<span class="article-chip accent">${escapeHtml(article.category)}</span>` : '',
        article.raidNum ? `<a class="article-chip link" href="${escapeHtml(raidDeepLink)}">Raid #${escapeHtml(article.raidNum)}</a>` : '',
        publishedDate ? `<span class="article-chip">Date: ${escapeHtml(publishedDate)}</span>` : '',
        article.venue ? `<span class="article-chip">${escapeHtml(article.venue)}</span>` : '',
        authorsList.length > 0 ? `<span class="article-chip">By ${escapeHtml(authorsList.join(', '))}</span>` : ''
    ].filter(Boolean).join('');

    const tagsHtml = tagsList.length > 0
        ? `<div class="article-tags">${tagsList.map(t => `<span class="article-tag">#${escapeHtml(t)}</span>`).join('')}</div>`
        : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <meta name="referrer" content="strict-origin-when-cross-origin">
    <title>${escapeHtml(pageTitle)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    ${tagsList.length > 0 ? `<meta name="keywords" content="${escapeHtml(tagsList.join(', '))}">` : ''}
    <meta name="author" content="${escapeHtml(authorsList.join(', '))}">
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}">

    <!-- Open Graph / Social Link Preview -->
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="UITS Event Raiders">
    <meta property="og:title" content="${escapeHtml(article.title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
    ${publishedDate ? `<meta property="article:published_time" content="${escapeHtml(publishedDate)}">` : ''}
    ${tagsList.map(t => `<meta property="article:tag" content="${escapeHtml(t)}">`).join('\n    ')}

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary">
    <meta name="twitter:title" content="${escapeHtml(article.title)}">
    <meta name="twitter:description" content="${escapeHtml(description)}">

    <!-- Structured Data -->
    <script type="application/ld+json">${jsonLdSafe}</script>

    <!-- Fonts & Styles -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/github-markdown-css/5.8.1/github-markdown.min.css">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
    <link rel="stylesheet" href="../css/render.css">
    <link rel="alternate" type="application/rss+xml" title="UITS Event Raiders RSS Feed" href="../feed.xml">
    <style>
        .seo-header-actions { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
        .seo-nav-pill {
            display: inline-flex;
            align-items: center;
            gap: 0.35rem;
            padding: 0.42rem 0.78rem;
            border-radius: 999px;
            font-size: 0.84rem;
            font-weight: 600;
            text-decoration: none;
            color: var(--text-primary);
            background: var(--bg-tertiary);
            border: 1px solid var(--border-color);
            cursor: pointer;
            transition: border-color 0.2s, background 0.2s;
        }
        .seo-nav-pill:hover { border-color: var(--accent); color: var(--accent); }
        .article-meta-banner {
            max-width: 900px;
            margin: 1.5rem auto 0;
            padding: 1.25rem 1.5rem;
            border-radius: 16px;
            background: var(--card-bg);
            border: 1px solid var(--border-color);
            backdrop-filter: var(--glass-blur);
        }
        .article-chips { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
        .article-chip {
            font-size: 0.78rem;
            font-weight: 600;
            padding: 0.24rem 0.65rem;
            border-radius: 999px;
            background: var(--bg-tertiary);
            border: 1px solid var(--border-color);
            color: var(--text-secondary);
            text-decoration: none;
        }
        .article-chip.accent { background: var(--accent-bg); color: var(--accent); border-color: var(--accent); }
        .article-chip.link:hover { border-color: var(--accent); color: var(--accent); }
        .article-summary-lead { margin: 0.25rem 0 0.75rem; color: var(--text-secondary); font-size: 0.96rem; line-height: 1.55; }
        .article-tags { display: flex; flex-wrap: wrap; gap: 0.4rem; }
        .article-tag {
            font-size: 0.75rem;
            color: var(--text-muted);
            background: var(--bg-secondary);
            border: 1px solid var(--border-color);
            padding: 0.16rem 0.55rem;
            border-radius: 6px;
        }
        .table-scroll { width: 100%; overflow-x: auto; margin: 1rem 0; }
        .viewer-container { margin-top: 1rem; }
        @media (max-width: 640px) {
            .article-meta-banner { margin: 1rem 0.75rem 0; padding: 1rem; }
            .seo-nav-pill span.hide-sm { display: none; }
        }
    </style>
</head>
<body>
    <header>
        <div class="header-left">
            <a href="../index.html#notes" class="back-btn" title="Back to Event Notes">
                <span aria-hidden="true">&larr;</span>
            </a>
            <div class="file-info">
                <span class="file-name">${escapeHtml(article.title)}</span>
                <span class="file-path">${escapeHtml(article.sourceRelPath)}</span>
            </div>
        </div>
        <div class="seo-header-actions">
            <a href="../notes/" class="seo-nav-pill">Archive</a>
            <a href="${escapeHtml(interactiveReaderHref)}" class="seo-nav-pill">Interactive <span class="hide-sm">Reader</span></a>
            ${article.kind === 'writeup' ? `<a href="${escapeHtml(liveWriteupsHref)}" class="seo-nav-pill">Live Writeups</a>` : ''}
            <button type="button" id="seo-theme-toggle" class="seo-nav-pill" aria-label="Toggle Theme">Theme</button>
        </div>
    </header>

    <section class="article-meta-banner" aria-label="Article Metadata">
        <div class="article-chips">${metaChips}</div>
        <p class="article-summary-lead">${escapeHtml(description)}</p>
        ${tagsHtml}
    </section>

    <main class="viewer-container">
        <article class="markdown-body">
            ${article.bodyHtml}
        </article>
    </main>

    <footer class="render-footer">
        <a href="../index.html#notes" style="color: inherit; text-decoration: none;">UITS Event Raiders</a> &bull;
        <a href="../notes/" style="color: inherit;">All Notes &amp; Writeups</a> &bull;
        <a href="../feed.xml" style="color: inherit;">RSS Feed</a>
    </footer>

    <script>
        (function () {
            var stored = null;
            try { stored = localStorage.getItem('theme'); } catch (e) {}
            var prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
            var isLight = stored === 'light' || (!stored && prefersLight);
            document.body.classList.toggle('light-theme', isLight);
            document.body.classList.toggle('dark-theme', !isLight);
            var btn = document.getElementById('seo-theme-toggle');
            if (btn) {
                btn.textContent = isLight ? 'Dark' : 'Light';
                btn.addEventListener('click', function () {
                    var nowLight = document.body.classList.toggle('light-theme');
                    document.body.classList.toggle('dark-theme', !nowLight);
                    btn.textContent = nowLight ? 'Dark' : 'Light';
                    try { localStorage.setItem('theme', nowLight ? 'light' : 'dark'); } catch (e) {}
                });
            }
        })();
    </script>
    <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
    <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"
        onload="if (typeof renderMathInElement === 'function') { renderMathInElement(document.body, { delimiters: [{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},{left:'\\\\(',right:'\\\\)',display:false},{left:'\\\\[',right:'\\\\]',display:true}], throwOnError: false }); }"></script>
</body>
</html>
`;
}

function buildArchiveIndexHtml(articles) {
    const canonicalUrl = `${SITE_URL}notes/`;
    const notes = articles.filter(a => a.kind === 'note');
    const writeups = articles.filter(a => a.kind === 'writeup');

    const renderCards = (items) => items.map(item => {
        const href = item.kind === 'note' ? `${encodeURIComponent(item.slug)}.html` : `../${item.outRelPath}`;
        const dateStr = item.date || item.lastUpdated || '';
        const authors = Array.isArray(item.authors) && item.authors.length > 0 ? item.authors.join(', ') : '';
        return `
        <article class="archive-card">
            <div class="archive-badges">
                <span class="archive-badge accent">${escapeHtml(item.category || (item.kind === 'writeup' ? 'Community Writeups' : 'Event Note'))}</span>
                ${item.raidNum ? `<span class="archive-badge">Raid #${escapeHtml(item.raidNum)}</span>` : ''}
                ${dateStr ? `<span class="archive-badge">${escapeHtml(dateStr)}</span>` : ''}
            </div>
            <h2><a href="${escapeHtml(href)}">${escapeHtml(item.title)}</a></h2>
            <p>${escapeHtml(item.summary)}</p>
            ${authors ? `<p class="archive-authors">Contributors: ${escapeHtml(authors)}</p>` : ''}
            <div class="archive-links">
                <a class="archive-btn" href="${escapeHtml(href)}">Read Article &rarr;</a>
                <a class="archive-btn secondary" href="../render.html?file=${encodeURIComponent(item.sourceRelPath)}">Interactive Reader</a>
            </div>
        </article>`;
    }).join('\n');

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="referrer" content="strict-origin-when-cross-origin">
    <title>Event Notes &amp; Writeups Archive | UITS Event Raiders</title>
    <meta name="description" content="Searchable archive of UITS Event Raiders delegation notes, competition guides, and student writeups from hackathons, olympiads, and tech conferences.">
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="UITS Event Raiders">
    <meta property="og:title" content="Event Notes & Writeups Archive | UITS Event Raiders">
    <meta property="og:description" content="Searchable archive of UITS Event Raiders delegation notes, competition guides, and student writeups.">
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="../css/style.css">
    <style>
        .archive-wrap { max-width: 1100px; margin: 0 auto; padding: 6rem 1.25rem 4rem; }
        .archive-section-title { font-family: var(--font-heading, Outfit, sans-serif); font-size: 1.5rem; margin: 2.25rem 0 1rem; color: var(--text-primary); }
        .archive-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1.25rem; }
        .archive-card {
            display: flex;
            flex-direction: column;
            gap: 0.75rem;
            padding: 1.35rem;
            border-radius: 16px;
            background: var(--card-bg, rgba(17, 20, 28, 0.85));
            border: 1px solid var(--border-color, rgba(255,255,255,0.1));
        }
        .archive-card h2 { margin: 0; font-size: 1.15rem; line-height: 1.35; }
        .archive-card h2 a { color: var(--text-primary); text-decoration: none; }
        .archive-card h2 a:hover { color: var(--accent); }
        .archive-card p { margin: 0; color: var(--text-secondary); font-size: 0.92rem; line-height: 1.55; }
        .archive-authors { font-size: 0.84rem !important; color: var(--text-muted) !important; }
        .archive-badges { display: flex; flex-wrap: wrap; gap: 0.4rem; }
        .archive-badge {
            font-size: 0.74rem;
            font-weight: 600;
            padding: 0.2rem 0.55rem;
            border-radius: 999px;
            background: rgba(255,255,255,0.06);
            border: 1px solid var(--border-color, rgba(255,255,255,0.12));
            color: var(--text-secondary);
        }
        .archive-badge.accent { color: var(--accent); border-color: var(--accent); }
        .archive-links { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: auto; padding-top: 0.25rem; }
        .archive-btn {
            display: inline-block;
            padding: 0.45rem 0.85rem;
            border-radius: 10px;
            font-size: 0.84rem;
            font-weight: 600;
            text-decoration: none;
            background: var(--accent);
            color: #07080b;
        }
        .archive-btn.secondary {
            background: transparent;
            color: var(--text-primary);
            border: 1px solid var(--border-color, rgba(255,255,255,0.16));
        }
    </style>
</head>
<body>
    <header class="header">
        <div class="header-container">
            <a href="../index.html" class="logo"><span class="logo-accent">&lt;</span>UITS Event Raiders<span class="logo-accent">/&gt;</span></a>
            <div style="display:flex;gap:0.75rem;align-items:center;">
                <a href="../index.html#notes" class="btn btn-secondary">Back to Portal</a>
                <a href="../writeups.html" class="btn btn-primary">Live Writeups</a>
            </div>
        </div>
    </header>
    <main class="archive-wrap">
        <span class="section-tag">Search-Indexed Archive</span>
        <h1 class="section-title" style="text-align:left;margin-top:0.4rem;">Event Notes &amp; Community Writeups</h1>
        <p class="section-desc" style="text-align:left;margin-left:0;">Static, search-engine-indexed editions of delegation notes, competition guides, and student writeups for easy sharing on CVs, portfolios, and LinkedIn.</p>

        <h2 class="archive-section-title">Official Delegation Notes &amp; Guides (${notes.length})</h2>
        <div class="archive-grid">${renderCards(notes)}</div>

        <h2 class="archive-section-title">Community Event Writeups (${writeups.length})</h2>
        <div class="archive-grid">${renderCards(writeups)}</div>
    </main>
    <script>
        (function () {
            var stored = null;
            try { stored = localStorage.getItem('theme'); } catch (e) {}
            var prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
            document.body.classList.toggle('light-theme', stored === 'light' || (!stored && prefersLight));
        })();
    </script>
</body>
</html>
`;
}

function collectArticles() {
    const notesJson = fs.existsSync(notesJsonPath)
        ? JSON.parse(fs.readFileSync(notesJsonPath, 'utf8'))
        : [];
    const raidsJson = fs.existsSync(raidsJsonPath)
        ? JSON.parse(fs.readFileSync(raidsJsonPath, 'utf8'))
        : [];

    const raidsByNum = new Map();
    if (Array.isArray(raidsJson)) {
        raidsJson.forEach(r => {
            if (r && r.Raid_Num !== undefined && r.Raid_Num !== null) {
                raidsByNum.set(Number(r.Raid_Num), r);
            }
        });
    }

    const noteMetaByFile = new Map();
    if (Array.isArray(notesJson)) {
        notesJson.forEach(entry => {
            if (entry && entry.file) {
                noteMetaByFile.set(String(entry.file).replace(/\\/g, '/').toLowerCase(), entry);
            }
            if (entry && entry.writeupsFile) {
                noteMetaByFile.set(String(entry.writeupsFile).replace(/\\/g, '/').toLowerCase(), entry);
            }
        });
    }

    const articles = [];

    // 1. Official Notes & Guides in doc/notes/*.md
    if (fs.existsSync(docNotesDir)) {
        const files = fs.readdirSync(docNotesDir, { withFileTypes: true })
            .filter(ent => ent.isFile() && ent.name.toLowerCase().endsWith('.md'))
            .map(ent => ent.name)
            .sort();

        files.forEach(fileName => {
            const fullPath = path.join(docNotesDir, fileName);
            const relPath = `doc/notes/${fileName}`;
            const raw = fs.readFileSync(fullPath, 'utf8');
            const { meta, body } = stripYamlFrontMatter(raw);
            const jsonEntry = noteMetaByFile.get(relPath.toLowerCase()) || null;

            const slug = (jsonEntry && jsonEntry.id) ? toKebabSlug(jsonEntry.id) : toKebabSlug(fileName);
            const raidNum = (jsonEntry && jsonEntry.raidNum) || (meta.raid ? parseInt(meta.raid, 10) : null);
            const matchingRaid = raidNum ? raidsByNum.get(Number(raidNum)) : null;

            const title = (jsonEntry && jsonEntry.title) || meta.title || fileName.replace(/\.md$/i, '');
            const category = (jsonEntry && jsonEntry.category) || meta.category || 'Delegation Notes';
            const date = meta.date || (jsonEntry && jsonEntry.lastUpdated) || (matchingRaid && matchingRaid.startDate) || '';
            const lastUpdated = (jsonEntry && jsonEntry.lastUpdated) || meta.date || '';
            const venue = meta.venue || (matchingRaid && matchingRaid.venue) || '';
            const tags = (jsonEntry && Array.isArray(jsonEntry.tags) && jsonEntry.tags.length > 0)
                ? jsonEntry.tags
                : (Array.isArray(meta.tags) ? meta.tags : []);
            const authors = Array.isArray(meta.authors) ? meta.authors : (meta.author ? [meta.author] : ['UITS Event Raiders']);
            const summary = stripPlainSummary(body, (jsonEntry && jsonEntry.description) || meta.summary);

            articles.push({
                kind: 'note',
                slug,
                sourceRelPath: relPath,
                outRelPath: `notes/${slug}.html`,
                outFilePath: path.join(outNotesDir, `${slug}.html`),
                title,
                category,
                raidNum: raidNum && !isNaN(raidNum) ? Number(raidNum) : null,
                date,
                lastUpdated,
                venue,
                tags,
                authors,
                summary,
                bodyHtml: renderMarkdownToHtml(body, 'doc/notes')
            });
        });
    }

    // 2. Compiled Community Writeups in doc/writeups/*.md
    if (fs.existsSync(docWriteupsDir)) {
        const files = fs.readdirSync(docWriteupsDir, { withFileTypes: true })
            .filter(ent => ent.isFile() && ent.name.toLowerCase().endsWith('.md'))
            .map(ent => ent.name)
            .sort();

        files.forEach(fileName => {
            const fullPath = path.join(docWriteupsDir, fileName);
            const relPath = `doc/writeups/${fileName}`;
            const raw = fs.readFileSync(fullPath, 'utf8');
            const { meta, body } = stripYamlFrontMatter(raw);
            const jsonEntry = noteMetaByFile.get(relPath.toLowerCase()) || null;

            const slug = toKebabSlug(fileName);
            const raidNum = (meta.raid ? parseInt(meta.raid, 10) : null) || (jsonEntry && jsonEntry.raidNum) || null;
            const matchingRaid = raidNum ? raidsByNum.get(Number(raidNum)) : null;

            const title = meta.title || (jsonEntry && jsonEntry.title) || fileName.replace(/\.md$/i, '');
            const category = meta.category || (jsonEntry && jsonEntry.category) || 'Community Writeups';
            const date = (jsonEntry && jsonEntry.lastUpdated) || meta.date || (matchingRaid && matchingRaid.startDate) || '';
            const lastUpdated = (jsonEntry && jsonEntry.lastUpdated) || meta.date || '';
            const venue = meta.venue || (matchingRaid && matchingRaid.venue) || '';
            const tags = Array.isArray(meta.tags) && meta.tags.length > 0
                ? meta.tags
                : (jsonEntry && Array.isArray(jsonEntry.tags) ? jsonEntry.tags : []);
            const authors = Array.isArray(meta.authors) && meta.authors.length > 0 ? meta.authors : ['Community Contributors'];
            const summary = stripPlainSummary(body, (jsonEntry && jsonEntry.description) || meta.summary);

            articles.push({
                kind: 'writeup',
                slug,
                sourceRelPath: relPath,
                outRelPath: `writeups/${slug}.html`,
                outFilePath: path.join(outWriteupsDir, `${slug}.html`),
                title,
                category,
                raidNum: raidNum && !isNaN(raidNum) ? Number(raidNum) : null,
                date,
                lastUpdated,
                venue,
                tags,
                authors,
                summary,
                bodyHtml: renderMarkdownToHtml(body, 'doc/writeups')
            });
        });
    }

    articles.sort((a, b) => {
        const da = Date.parse(a.lastUpdated || a.date || 0) || 0;
        const db = Date.parse(b.lastUpdated || b.date || 0) || 0;
        return db - da;
    });

    return articles;
}

function buildSitemapXml(articles) {
    const todayIso = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());

    const urls = [
        { loc: SITE_URL, lastmod: todayIso, priority: '1.0' },
        { loc: `${SITE_URL}writeups.html`, lastmod: todayIso, priority: '0.8' },
        { loc: `${SITE_URL}notes/`, lastmod: todayIso, priority: '0.9' }
    ];

    articles.forEach(article => {
        const modDate = /^\d{4}-\d{2}-\d{2}/.test(article.lastUpdated || article.date || '')
            ? String(article.lastUpdated || article.date).slice(0, 10)
            : todayIso;
        urls.push({
            loc: `${SITE_URL}${article.outRelPath}`,
            lastmod: modDate,
            priority: '0.8'
        });
    });

    if (fs.existsSync(outRaidsDir)) {
        fs.readdirSync(outRaidsDir)
            .filter(f => /^\d+\.html$/.test(f))
            .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
            .forEach(file => {
                urls.push({
                    loc: `${SITE_URL}raids/${file}`,
                    lastmod: todayIso,
                    priority: '0.7'
                });
            });
    }

    const entriesXml = urls.map(u => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${escapeXml(u.lastmod)}</lastmod>
    <priority>${escapeXml(u.priority)}</priority>
  </url>`).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entriesXml}
</urlset>
`;
}

function main() {
    const articles = collectArticles();

    fs.mkdirSync(outNotesDir, { recursive: true });
    fs.mkdirSync(outWriteupsDir, { recursive: true });

    const generatedNoteFiles = new Set(['index.html']);
    const generatedWriteupFiles = new Set();

    articles.forEach(article => {
        fs.writeFileSync(article.outFilePath, buildArticleHtml(article), 'utf8');
        if (article.kind === 'note') {
            generatedNoteFiles.add(`${article.slug}.html`);
        } else {
            generatedWriteupFiles.add(`${article.slug}.html`);
        }
    });

    fs.writeFileSync(path.join(outNotesDir, 'index.html'), buildArchiveIndexHtml(articles), 'utf8');

    // Prune stale generated HTML pages
    fs.readdirSync(outNotesDir).forEach(f => {
        if (f.endsWith('.html') && !generatedNoteFiles.has(f)) {
            fs.unlinkSync(path.join(outNotesDir, f));
        }
    });
    fs.readdirSync(outWriteupsDir).forEach(f => {
        if (f.endsWith('.html') && !generatedWriteupFiles.has(f)) {
            fs.unlinkSync(path.join(outWriteupsDir, f));
        }
    });

    fs.writeFileSync(sitemapPath, buildSitemapXml(articles), 'utf8');

    const noteCount = articles.filter(a => a.kind === 'note').length;
    const writeupCount = articles.filter(a => a.kind === 'writeup').length;
    console.log(`[Article SEO Generator] Generated ${noteCount} note pages, ${writeupCount} writeup pages, notes/index.html, and sitemap.xml`);
}

main();
