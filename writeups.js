/**
 * UITS Event Raiders - Dedicated Event Writeups & Author Compilation Controller
 * Displays temporary user-submitted writeups grouped with author attribution
 * before compilation into canonical Markdown articles under doc/notes/.
 */

document.addEventListener('DOMContentLoaded', async () => {
    const themeToggle = document.getElementById('theme-toggle');
    const raidFilterSelect = document.getElementById('writeups-raid-filter');
    const authorFilterSelect = document.getElementById('writeups-author-filter');
    const heroBannerEl = document.getElementById('writeups-hero-banner');
    const toggleBannerBtn = document.getElementById('toggle-banner-btn');
    const feedContainer = document.getElementById('writeups-feed');
    const scopeTagEl = document.getElementById('writeups-scope-tag');
    const pageHeadingEl = document.getElementById('writeups-page-heading');
    const pageSubtitleEl = document.getElementById('writeups-page-subtitle');
    const eventMetaEl = document.getElementById('writeups-event-meta');
    const bannerLinksEl = document.getElementById('writeups-banner-links');
    const compileActionsEl = document.querySelector('.writeups-compile-actions');
    const copyMdBtn = document.getElementById('copy-compiled-md-btn');
    const downloadMdBtn = document.getElementById('download-compiled-md-btn');

    let supabaseClient = null;
    let currentUser = null;
    let currentUserRole = 'user';
    let allRaids = [];
    let allNotes = [];
    let allWriteups = [];

    const urlParams = new URLSearchParams(window.location.search);
    const initialRaidParam = urlParams.get('raid');
    let selectedRaidNum = initialRaidParam ? parseInt(initialRaidParam, 10) : null;
    if (isNaN(selectedRaidNum)) selectedRaidNum = null;
    let selectedAuthorKey = 'all';
    let bannerMinimizeTimer = null;
    let hasUserToggledBanner = false;

    function setBannerMinimized(minimized) {
        if (!heroBannerEl) return;
        heroBannerEl.classList.toggle('minimized', Boolean(minimized));
        if (toggleBannerBtn) {
            toggleBannerBtn.setAttribute('aria-expanded', minimized ? 'false' : 'true');
            toggleBannerBtn.setAttribute('aria-label', minimized ? 'Expand overview' : 'Minimize overview');
            toggleBannerBtn.title = minimized ? 'Expand overview' : 'Minimize overview';
        }
    }

    function scheduleBannerAutoMinimize() {
        if (bannerMinimizeTimer) {
            clearTimeout(bannerMinimizeTimer);
        }
        if (hasUserToggledBanner || !heroBannerEl) return;
        bannerMinimizeTimer = setTimeout(() => {
            bannerMinimizeTimer = null;
            if (hasUserToggledBanner || !heroBannerEl) return;
            const activeEl = document.activeElement;
            const isInteractingWithBanner = activeEl && heroBannerEl.contains(activeEl);
            if (!isInteractingWithBanner) {
                setBannerMinimized(true);
            }
        }, 3500);
    }

    if (toggleBannerBtn && heroBannerEl) {
        toggleBannerBtn.addEventListener('click', () => {
            hasUserToggledBanner = true;
            if (bannerMinimizeTimer) {
                clearTimeout(bannerMinimizeTimer);
                bannerMinimizeTimer = null;
            }
            const nextState = !heroBannerEl.classList.contains('minimized');
            setBannerMinimized(nextState);
        });
    }

    /* ==========================================================================
       Theme Sync (Consistent with index.html & render.html)
       ========================================================================== */
    function initTheme() {
        const storedTheme = localStorage.getItem('theme');
        const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
        const isLight = storedTheme === 'light' || (!storedTheme && prefersLight);
        document.body.classList.toggle('light-theme', isLight);
        if (themeToggle) {
            themeToggle.setAttribute('aria-label', isLight ? 'Switch to Dark Theme' : 'Switch to Light Theme');
            themeToggle.addEventListener('click', () => {
                const nowLight = document.body.classList.toggle('light-theme');
                localStorage.setItem('theme', nowLight ? 'light' : 'dark');
                themeToggle.setAttribute('aria-label', nowLight ? 'Switch to Dark Theme' : 'Switch to Light Theme');
            });
        }
    }

    function isMissingRelationError(error) {
        if (!error) return false;
        return error.code === '42P01'
            || error.code === '42883'
            || error.code === 'PGRST205'
            || error.code === 'PGRST204'
            || error.code === 'PGRST202'
            || /does not exist|schema cache|Could not find the function/i.test(error.message || '');
    }

    function escapeHTML(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function formatBodyWithSafeLinks(text) {
        const escaped = escapeHTML(text || '');
        return escaped.replace(
            /(https?:\/\/[^\s<]+)/g,
            (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`
        );
    }

    function renderSimpleMarkdown(markdownText) {
        const raw = String(markdownText || '');
        if (window.marked && typeof window.marked.parse === 'function' && window.DOMPurify && typeof window.DOMPurify.sanitize === 'function') {
            const html = window.marked.parse(raw, { gfm: true, breaks: true });
            return window.DOMPurify.sanitize(html, { DATA_URI_TAGS: ['img'] });
        }
        return `<div style="white-space: pre-wrap;">${formatBodyWithSafeLinks(raw)}</div>`;
    }

    function getAuthorKey(w) {
        return w.user_id || w.author_name || 'unknown';
    }

    function getInitials(name) {
        if (!name) return 'U';
        return String(name)
            .trim()
            .split(/\s+/)
            .map(part => part[0])
            .join('')
            .slice(0, 2)
            .toUpperCase() || 'U';
    }

    const memoryStorage = {};
    const safeStorage = {
        getItem: (k) => { try { return window.localStorage.getItem(k); } catch (e) { return memoryStorage[k] || null; } },
        setItem: (k, v) => { try { window.localStorage.setItem(k, v); } catch (e) { memoryStorage[k] = v; } },
        removeItem: (k) => { try { window.localStorage.removeItem(k); } catch (e) { delete memoryStorage[k]; } }
    };

    /* ==========================================================================
       Supabase Initialization & Data Loading
       ========================================================================== */
    function initSupabase() {
        const env = window.__ENV || {};
        const supabaseUrl = env.SUPABASE_URL || '';
        const supabaseKey = env.SUPABASE_ANON_KEY || '';

        if (window.supabase && window.supabase.createClient && supabaseUrl && supabaseKey) {
            supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey, {
                auth: { storage: safeStorage, persistSession: true, autoRefreshToken: true }
            });
        }
    }

    async function loadSessionAndRole() {
        if (!supabaseClient) return;
        try {
            const { data } = await supabaseClient.auth.getSession();
            currentUser = data && data.session ? data.session.user : null;
            if (currentUser) {
                const { data: roleData } = await supabaseClient
                    .from('event_roles')
                    .select('role')
                    .eq('user_id', currentUser.id)
                    .maybeSingle();
                if (roleData && roleData.role) {
                    currentUserRole = roleData.role;
                } else {
                    const { data: profData } = await supabaseClient
                        .from('profiles')
                        .select('project_tags')
                        .eq('id', currentUser.id)
                        .maybeSingle();
                    if (profData && Array.isArray(profData.project_tags)) {
                        if (profData.project_tags.includes('events_admin') || profData.project_tags.includes('admin')) {
                            currentUserRole = 'admin';
                        } else if (profData.project_tags.includes('events_mod') || profData.project_tags.includes('mod')) {
                            currentUserRole = 'mod';
                        }
                    }
                }
            }
        } catch (err) {
            console.warn('Could not load session/role on writeups page:', err);
        }
    }

    async function loadStaticCatalogs() {
        const [raidsRes, notesRes] = await Promise.allSettled([
            fetch('raids.json'),
            fetch('notes.json')
        ]);

        if (raidsRes.status === 'fulfilled' && raidsRes.value.ok) {
            allRaids = await raidsRes.value.json();
        }
        if (notesRes.status === 'fulfilled' && notesRes.value.ok) {
            allNotes = await notesRes.value.json();
        }

        // Merge approved raids from Supabase public RPC (with non-PII fallback)
        if (supabaseClient) {
            try {
                let { data, error } = await supabaseClient.rpc('get_public_approved_submissions');

                if (error && isMissingRelationError(error)) {
                    const viewFallback = await supabaseClient
                        .from('public_approved_submissions')
                        .select('id, submission_type, raid_num, data, created_at')
                        .order('created_at', { ascending: true });
                    data = viewFallback.data;
                    error = viewFallback.error;
                }

                if (error && isMissingRelationError(error)) {
                    const fallback = await supabaseClient
                        .from('event_submissions')
                        .select('id, submission_type, raid_num, data, created_at')
                        .eq('status', 'approved')
                        .order('created_at', { ascending: true });
                    data = fallback.data;
                }

                if (Array.isArray(data)) {
                    data.forEach(sub => {
                        if (!sub || !sub.data) return;
                        const payload = sub.data;
                        const num = sub.raid_num || payload.Raid_Num;
                        const idx = allRaids.findIndex(r => r.Raid_Num === num);
                        if (idx !== -1) {
                            allRaids[idx] = Object.assign({}, allRaids[idx], payload);
                        } else {
                            allRaids.push(payload);
                        }
                    });
                }
            } catch (err) {
                console.warn('Could not merge approved DB raids:', err);
            }
        }
    }

    async function loadWriteups() {
        if (!supabaseClient) {
            renderErrorState('Supabase client unavailable. Cannot load community writeups.');
            return;
        }

        const writeupCols = 'id, raid_num, raid_title, user_id, author_name, author_department, title, content, tags, created_at, updated_at';
        try {
            let { data, error } = await supabaseClient.rpc('get_public_event_writeups');

            if (error && isMissingRelationError(error)) {
                const viewFallback = await supabaseClient
                    .from('public_event_writeups')
                    .select(writeupCols)
                    .order('created_at', { ascending: false });
                data = viewFallback.data;
                error = viewFallback.error;
            }

            if (error && isMissingRelationError(error)) {
                const fallback = await supabaseClient
                    .from('event_writeups')
                    .select(writeupCols)
                    .order('created_at', { ascending: false });
                data = fallback.data;
                error = fallback.error;
            }

            if (error) {
                if (isMissingRelationError(error)) {
                    renderErrorState("The 'event_writeups' table has not been initialized yet. Please run doc/db/event_raids_schema.sql in Supabase SQL Editor.");
                    return;
                }
                throw error;
            }

            allWriteups = Array.isArray(data) ? data : [];
            populateRaidFilter();
            renderPage();
        } catch (err) {
            console.error('Error loading event writeups:', err);
            renderErrorState(err.message || 'Failed to load writeups.');
        }
    }

    function renderErrorState(message) {
        if (feedContainer) {
            feedContainer.innerHTML = `
                <div class="writeups-empty-state">
                    <h3>Unable to Load Writeups</h3>
                    <p>${escapeHTML(message)}</p>
                </div>
            `;
        }
    }

    function findRaidInfo(raidNum) {
        return allRaids.find(r => r.Raid_Num === raidNum) || null;
    }

    function findCompiledNotePath(raidNum) {
        const noteEntry = allNotes.find(n => Number(n.raidNum) === Number(raidNum) && n.file);
        if (noteEntry) return noteEntry.file;
        const raid = findRaidInfo(raidNum);
        if (raid && raid.links && raid.links.notes) return raid.links.notes;
        return null;
    }

    /* ==========================================================================
       Filtering & Rendering
       ========================================================================== */
    function populateRaidFilter() {
        if (!raidFilterSelect) return;

        const raidMap = new Map();
        allWriteups.forEach(w => {
            const num = parseInt(w.raid_num, 10);
            if (!isNaN(num) && !raidMap.has(num)) {
                const raid = findRaidInfo(num);
                raidMap.set(num, (raid && raid.title) || w.raid_title || `Raid #${num}`);
            }
        });

        // Include URL-selected raid even if it currently has 0 writeups
        if (selectedRaidNum !== null && !raidMap.has(selectedRaidNum)) {
            const raid = findRaidInfo(selectedRaidNum);
            raidMap.set(selectedRaidNum, (raid && raid.title) || `Raid #${selectedRaidNum}`);
        }

        const sortedNums = [...raidMap.keys()].sort((a, b) => b - a);
        raidFilterSelect.innerHTML = '<option value="all">All Events with Writeups</option>';
        sortedNums.forEach(num => {
            const opt = document.createElement('option');
            opt.value = String(num);
            opt.textContent = `Raid #${num} — ${raidMap.get(num)}`;
            raidFilterSelect.appendChild(opt);
        });

        raidFilterSelect.value = selectedRaidNum !== null ? String(selectedRaidNum) : 'all';
    }

    function getScopedWriteupsByRaid() {
        if (selectedRaidNum === null) return allWriteups;
        return allWriteups.filter(w => Number(w.raid_num) === Number(selectedRaidNum));
    }

    function getFilteredWriteups() {
        const byRaid = getScopedWriteupsByRaid();
        if (selectedAuthorKey === 'all') return byRaid;
        return byRaid.filter(w => getAuthorKey(w) === selectedAuthorKey);
    }

    function renderContextBanner() {
        eventMetaEl.innerHTML = '';
        bannerLinksEl.innerHTML = '';

        if (compileActionsEl) {
            compileActionsEl.style.display = selectedRaidNum !== null ? 'flex' : 'none';
        }

        if (selectedRaidNum === null) {
            scopeTagEl.textContent = 'All Temporary Field Notes';
            pageHeadingEl.textContent = 'Event Writeups & Authors';
            pageSubtitleEl.innerHTML = 'Browse all temporary writeups submitted by guild members before compiling them into markdown notes under <code>doc/notes/</code>.';

            const totalCount = allWriteups.length;
            const authorCount = new Set(allWriteups.map(getAuthorKey)).size;
            eventMetaEl.innerHTML = `
                <span class="writeups-event-meta-pill">${totalCount} Writeup${totalCount === 1 ? '' : 's'}</span>
                <span class="writeups-event-meta-pill">${authorCount} Author${authorCount === 1 ? '' : 's'}</span>
            `;
            return;
        }

        const raid = findRaidInfo(selectedRaidNum);
        const fallbackTitle = (allWriteups.find(w => Number(w.raid_num) === selectedRaidNum) || {}).raid_title;
        const eventTitle = (raid && raid.title) || fallbackTitle || `Raid #${selectedRaidNum}`;
        const compiledNotePath = findCompiledNotePath(selectedRaidNum);

        scopeTagEl.textContent = `Raid #${selectedRaidNum} • Temporary Writeups`;
        pageHeadingEl.textContent = eventTitle;
        pageSubtitleEl.innerHTML = 'All author writeups for this campaign are collected below for reading and markdown compilation into <code>doc/notes/</code>.';

        if (raid) {
            if (raid.dateRange) {
                eventMetaEl.innerHTML += `<span class="writeups-event-meta-pill">📅 ${escapeHTML(raid.dateRange)}</span>`;
            }
            if (raid.venue) {
                eventMetaEl.innerHTML += `<span class="writeups-event-meta-pill">📍 ${escapeHTML(raid.venue)}</span>`;
            }
        }

        const raidLink = document.createElement('a');
        raidLink.className = 'raid-link';
        raidLink.href = `index.html#raid-${selectedRaidNum}`;
        raidLink.innerHTML = '<span>View Raid Card</span>';
        bannerLinksEl.appendChild(raidLink);

        if (compiledNotePath) {
            const notesLink = document.createElement('a');
            notesLink.className = 'raid-link raid-writeups-link';
            notesLink.href = `render.html?file=${encodeURIComponent(compiledNotePath)}`;
            notesLink.innerHTML = '<span>View Compiled Notes</span>';
            bannerLinksEl.appendChild(notesLink);
        }
    }

    function populateAuthorFilter(scopedWriteups) {
        const authorMap = new Map();
        scopedWriteups.forEach(w => {
            const key = getAuthorKey(w);
            if (!authorMap.has(key)) {
                authorMap.set(key, {
                    key,
                    name: w.author_name || 'Contributor',
                    count: 0
                });
            }
            authorMap.get(key).count += 1;
        });

        const authors = [...authorMap.values()];

        if (authorFilterSelect) {
            const prevVal = selectedAuthorKey;
            authorFilterSelect.innerHTML = '<option value="all">All Contributing Authors</option>';
            authors.forEach(a => {
                const opt = document.createElement('option');
                opt.value = a.key;
                opt.textContent = `${a.name} (${a.count})`;
                authorFilterSelect.appendChild(opt);
            });
            selectedAuthorKey = authorMap.has(prevVal) ? prevVal : 'all';
            authorFilterSelect.value = selectedAuthorKey;
        }
    }

    function renderWriteupsFeed(writeups) {
        feedContainer.innerHTML = '';

        if (!writeups || writeups.length === 0) {
            feedContainer.innerHTML = `
                <div class="writeups-empty-state">
                    <h3>No Temporary Writeups Yet</h3>
                    <p>No writeups have been added for this selection yet. Logged-in raiders can contribute writeups from the Event Notes page.</p>
                </div>
            `;
            return;
        }

        writeups.forEach(w => {
            const card = document.createElement('article');
            card.className = 'writeup-entry-card';
            card.setAttribute('data-writeup-id', String(w.id));

            const authorName = w.author_name || 'Raider Contributor';
            const metaParts = [];
            if (w.author_department) metaParts.push(`Dept: ${w.author_department}`);
            if (w.created_at) {
                metaParts.push(new Date(w.created_at).toLocaleString(undefined, {
                    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                }));
            }

            const raid = findRaidInfo(Number(w.raid_num));
            const raidTitle = (raid && raid.title) || w.raid_title || `Raid #${w.raid_num}`;

            card.innerHTML = `
                <div class="writeup-entry-top">
                    <button type="button" class="writeup-entry-summary" aria-haspopup="dialog"
                        aria-label="Open writeup: ${escapeHTML(w.title)}">
                        <div class="writeup-entry-header">
                            <div class="writeup-author-block">
                                <div class="writeup-author-avatar">${escapeHTML(getInitials(authorName))}</div>
                                <div>
                                    <div class="writeup-author-name">${escapeHTML(authorName)}</div>
                                    <div class="writeup-author-meta">${escapeHTML(metaParts.join(' • '))}</div>
                                </div>
                            </div>
                            <span class="writeup-entry-open-icon" aria-hidden="true" title="Open writeup window">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                    stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="15 3 21 3 21 9"></polyline>
                                    <polyline points="9 21 3 21 3 15"></polyline>
                                    <line x1="21" y1="3" x2="14" y2="10"></line>
                                    <line x1="3" y1="21" x2="10" y2="14"></line>
                                </svg>
                            </span>
                        </div>
                        <h2 class="writeup-entry-title">${escapeHTML(w.title)}</h2>
                    </button>
                    <div class="writeup-entry-badges">
                        <a href="writeups.html?raid=${encodeURIComponent(w.raid_num)}" class="writeup-raid-pill"
                           title="Filter to Raid #${escapeHTML(String(w.raid_num))}">
                            Raid #${escapeHTML(String(w.raid_num))} • ${escapeHTML(raidTitle)}
                        </a>
                    </div>
                </div>
            `;

            const summaryBtn = card.querySelector('.writeup-entry-summary');
            if (summaryBtn) {
                summaryBtn.addEventListener('click', () => {
                    openWriteupModal(w);
                });
            }

            feedContainer.appendChild(card);
        });
    }

    function renderPage() {
        renderContextBanner();
        const scoped = getScopedWriteupsByRaid();
        populateAuthorFilter(scoped);
        const filtered = getFilteredWriteups();
        renderWriteupsFeed(filtered);
    }

    /* ==========================================================================
       Markdown Compilation Helper (for authoring doc/notes/*.md)
       ========================================================================== */
    function buildCompiledMarkdownDraft(writeups) {
        if (selectedRaidNum === null || !writeups || writeups.length === 0) return '';
        const raid = selectedRaidNum !== null ? findRaidInfo(selectedRaidNum) : null;
        const title = raid ? raid.title : (selectedRaidNum !== null ? `Raid #${selectedRaidNum} Event Notes` : 'Compiled Event Writeups');
        const allTags = [...new Set(writeups.flatMap(w => Array.isArray(w.tags) ? w.tags : []).filter(Boolean))];
        const authors = [...new Set(writeups.map(w => w.author_name || 'Contributor').filter(Boolean))];

        const lines = [
            '---',
            `title: "Event Note: ${title.replace(/"/g, '\\"')}"`,
            `category: "${raid && raid.Type ? raid.Type : 'Event Notes'}"`,
            ...(selectedRaidNum !== null ? [`raid: ${selectedRaidNum}`] : []),
            ...(raid && raid.startDate ? [`date: "${raid.startDate}"`] : []),
            ...(raid && raid.venue ? [`venue: "${raid.venue.replace(/"/g, '\\"')}"`] : []),
            `authors: [${authors.join(', ')}]`,
            `tags: [${allTags.join(', ')}]`,
            '---',
            '',
            `# ${title}`,
            '',
            `*Compiled from ${writeups.length} contributor writeup(s) by ${authors.join(', ')}.*`,
            ''
        ];

        writeups.forEach(w => {
            const author = w.author_name || 'Contributor';
            const dept = w.author_department ? ` (${w.author_department})` : '';
            lines.push('---', '');
            lines.push(`## ${w.title}`);
            lines.push(`*Author: **${author}**${dept} • Raid #${w.raid_num}*`);
            lines.push('');
            lines.push((w.content || '').trim());
            lines.push('');
        });

        return lines.join('\n');
    }

    if (copyMdBtn) {
        copyMdBtn.addEventListener('click', () => {
            if (selectedRaidNum === null) return;
            const filtered = getFilteredWriteups();
            if (filtered.length === 0) return;
            const md = buildCompiledMarkdownDraft(filtered);
            navigator.clipboard.writeText(md).then(() => {
                const orig = copyMdBtn.innerHTML;
                copyMdBtn.innerHTML = '<span>Copied Markdown!</span>';
                setTimeout(() => { copyMdBtn.innerHTML = orig; }, 2000);
            }).catch(err => console.error('Copy failed:', err));
        });
    }

    if (downloadMdBtn) {
        downloadMdBtn.addEventListener('click', () => {
            if (selectedRaidNum === null) return;
            const filtered = getFilteredWriteups();
            if (filtered.length === 0) return;
            const md = buildCompiledMarkdownDraft(filtered);
            const filename = selectedRaidNum !== null
                ? `raid-${selectedRaidNum}-writeups-draft.md`
                : 'event-writeups-draft.md';
            const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });
    }

    /* ==========================================================================
       Dedicated Writeup Reader Modal
       ========================================================================== */
    const viewModal = document.getElementById('writeup-view-modal');
    const viewTitleEl = document.getElementById('writeup-view-modal-title');
    const viewRaidBadgeWrap = document.getElementById('writeup-view-raid-badge-wrap');
    const viewMetaBar = document.getElementById('writeup-view-meta-bar');
    const viewBodyScroll = document.getElementById('writeup-view-body-scroll');
    const viewMarkdownEl = document.getElementById('writeup-view-markdown');
    const viewTagsEl = document.getElementById('writeup-view-tags');
    const viewActionsEl = document.getElementById('writeup-view-actions');

    function closeWriteupModal() {
        if (!viewModal) return;
        viewModal.classList.remove('open');
        viewModal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    function openWriteupModal(w) {
        if (!viewModal || !w) return;
        const isStaff = currentUserRole === 'admin' || currentUserRole === 'mod';
        const canManage = currentUser && (currentUser.id === w.user_id || isStaff);

        const authorName = w.author_name || 'Raider Contributor';
        const metaParts = [];
        if (w.author_department) metaParts.push(`Dept: ${w.author_department}`);
        if (w.created_at) {
            metaParts.push(new Date(w.created_at).toLocaleString(undefined, {
                year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
            }));
        }

        const raid = findRaidInfo(Number(w.raid_num));
        const raidTitle = (raid && raid.title) || w.raid_title || `Raid #${w.raid_num}`;

        if (viewRaidBadgeWrap) {
            viewRaidBadgeWrap.innerHTML = `
                <a href="writeups.html?raid=${encodeURIComponent(w.raid_num)}" class="writeup-raid-pill"
                   title="Filter to Raid #${escapeHTML(String(w.raid_num))}">
                    Raid #${escapeHTML(String(w.raid_num))} • ${escapeHTML(raidTitle)}
                </a>
            `;
        }

        if (viewTitleEl) {
            viewTitleEl.textContent = w.title || 'Writeup';
        }

        if (viewMetaBar) {
            viewMetaBar.innerHTML = `
                <div class="writeup-author-block">
                    <div class="writeup-author-avatar">${escapeHTML(getInitials(authorName))}</div>
                    <div>
                        <div class="writeup-author-name">${escapeHTML(authorName)}</div>
                        <div class="writeup-author-meta">${escapeHTML(metaParts.join(' • '))}</div>
                    </div>
                </div>
            `;
        }

        if (viewMarkdownEl) {
            viewMarkdownEl.innerHTML = renderSimpleMarkdown(w.content || '');
            viewMarkdownEl.querySelectorAll('a[href]').forEach(link => {
                const href = link.getAttribute('href') || '';
                if (/^https?:\/\//i.test(href)) {
                    link.setAttribute('target', '_blank');
                    link.setAttribute('rel', 'noopener noreferrer');
                }
            });
        }

        if (viewTagsEl) {
            viewTagsEl.innerHTML = Array.isArray(w.tags) && w.tags.length > 0
                ? w.tags.map(t => `<span class="writeup-tag-pill">${escapeHTML(t)}</span>`).join('')
                : '';
        }

        if (viewActionsEl) {
            viewActionsEl.innerHTML = `
                <button type="button" class="btn btn-secondary btn-xs writeup-copy-btn" id="writeup-view-copy-btn" title="Copy writeup text">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                    </svg>
                    <span>Copy Text</span>
                </button>
                ${canManage ? `
                    <button type="button" class="btn btn-secondary btn-xs" id="writeup-view-edit-btn">Edit</button>
                    <button type="button" class="btn-danger-outline" id="writeup-view-delete-btn">Delete</button>
                ` : ''}
            `;

            const copyBtn = document.getElementById('writeup-view-copy-btn');
            if (copyBtn) {
                copyBtn.addEventListener('click', () => {
                    const textToCopy = (w.content || '').trim();
                    if (!textToCopy) return;
                    navigator.clipboard.writeText(textToCopy).then(() => {
                        const origHtml = copyBtn.innerHTML;
                        copyBtn.innerHTML = '<span>Copied!</span>';
                        setTimeout(() => { copyBtn.innerHTML = origHtml; }, 2000);
                    }).catch(err => console.error('Copy writeup text failed:', err));
                });
            }

            const editBtn = document.getElementById('writeup-view-edit-btn');
            if (editBtn) {
                editBtn.addEventListener('click', () => {
                    closeWriteupModal();
                    openEditModal(w);
                });
            }

            const delBtn = document.getElementById('writeup-view-delete-btn');
            if (delBtn) {
                delBtn.addEventListener('click', async () => {
                    const deleted = await deleteWriteup(w);
                    if (deleted) closeWriteupModal();
                });
            }
        }

        if (viewBodyScroll) viewBodyScroll.scrollTop = 0;
        viewModal.classList.add('open');
        viewModal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    document.getElementById('writeup-view-close-btn')?.addEventListener('click', closeWriteupModal);
    document.getElementById('writeup-view-backdrop')?.addEventListener('click', closeWriteupModal);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && viewModal && viewModal.classList.contains('open')) {
            closeWriteupModal();
        }
    });

    /* ==========================================================================
       Edit & Delete Handlers (Author or Staff)
       ========================================================================== */
    const editModal = document.getElementById('writeup-edit-modal');
    const editForm = document.getElementById('writeup-edit-form');
    const editAlert = document.getElementById('writeup-edit-alert');
    const editTitleEl = document.getElementById('edit-writeup-title');
    const editTagsEl = document.getElementById('edit-writeup-tags');
    const editContentEl = document.getElementById('edit-writeup-content');
    const editDraftBadge = document.getElementById('edit-writeup-draft-status');
    const discardEditDraftBtn = document.getElementById('discard-edit-writeup-draft-btn');
    let activeEditWriteup = null;
    let editDraftTimer = null;

    function getEditDraftKey(id) {
        return `ev_writeup_edit_draft_${id}`;
    }

    function setEditDraftStatus(mode = 'idle', label = 'Auto-save ready') {
        if (editDraftBadge) {
            editDraftBadge.className = mode === 'saved'
                ? 'writeup-draft-badge saved'
                : (mode === 'restored' ? 'writeup-draft-badge restored' : 'writeup-draft-badge');
            editDraftBadge.textContent = label;
        }
        if (discardEditDraftBtn) {
            discardEditDraftBtn.style.display = (mode === 'saved' || mode === 'restored') ? 'inline-block' : 'none';
        }
    }

    function persistEditDraftNow() {
        if (!activeEditWriteup) return;
        const id = activeEditWriteup.id;
        const title = editTitleEl ? editTitleEl.value : '';
        const tags = editTagsEl ? editTagsEl.value : '';
        const content = editContentEl ? editContentEl.value : '';

        if (!title.trim() && !tags.trim() && !content.trim()) {
            safeStorage.removeItem(getEditDraftKey(id));
            setEditDraftStatus('idle', 'Auto-save ready');
            return;
        }

        try {
            safeStorage.setItem(getEditDraftKey(id), JSON.stringify({
                title,
                tags,
                content,
                updatedAt: new Date().toISOString()
            }));
            const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            setEditDraftStatus('saved', `✓ Draft saved locally (${timeLabel})`);
        } catch (e) {
            console.warn('Could not save edit draft:', e);
        }
    }

    function scheduleEditDraftSave() {
        if (editDraftTimer) clearTimeout(editDraftTimer);
        editDraftTimer = setTimeout(() => {
            editDraftTimer = null;
            persistEditDraftNow();
        }, 300);
    }

    function flushEditDraftSave() {
        if (editDraftTimer) {
            clearTimeout(editDraftTimer);
            editDraftTimer = null;
            persistEditDraftNow();
        }
    }

    function clearEditDraft(id) {
        if (editDraftTimer) {
            clearTimeout(editDraftTimer);
            editDraftTimer = null;
        }
        if (id) {
            safeStorage.removeItem(getEditDraftKey(id));
        }
        setEditDraftStatus('idle', 'Auto-save ready');
    }

    function closeEditModal() {
        flushEditDraftSave();
        activeEditWriteup = null;
        if (!editModal) return;
        editModal.classList.remove('open');
        editModal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    function openEditModal(writeup) {
        if (!editModal) return;
        activeEditWriteup = writeup;
        document.getElementById('edit-writeup-id').value = writeup.id;

        let restored = false;
        try {
            const raw = safeStorage.getItem(getEditDraftKey(writeup.id));
            if (raw) {
                const draft = JSON.parse(raw);
                if (draft && (draft.title || draft.tags || draft.content)) {
                    if (editTitleEl) editTitleEl.value = draft.title || '';
                    if (editTagsEl) editTagsEl.value = draft.tags || '';
                    if (editContentEl) editContentEl.value = draft.content || '';
                    setEditDraftStatus('restored', '✓ Restored local draft');
                    restored = true;
                }
            }
        } catch (e) { }

        if (!restored) {
            if (editTitleEl) editTitleEl.value = writeup.title || '';
            if (editTagsEl) editTagsEl.value = Array.isArray(writeup.tags) ? writeup.tags.join(', ') : '';
            if (editContentEl) editContentEl.value = writeup.content || '';
            setEditDraftStatus('idle', 'Auto-save ready');
        }

        if (editAlert) editAlert.style.display = 'none';
        editModal.classList.add('open');
        editModal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    if (discardEditDraftBtn) {
        discardEditDraftBtn.addEventListener('click', () => {
            if (!activeEditWriteup) return;
            clearEditDraft(activeEditWriteup.id);
            if (editTitleEl) editTitleEl.value = activeEditWriteup.title || '';
            if (editTagsEl) editTagsEl.value = Array.isArray(activeEditWriteup.tags) ? activeEditWriteup.tags.join(', ') : '';
            if (editContentEl) editContentEl.value = activeEditWriteup.content || '';
        });
    }

    [editTitleEl, editTagsEl, editContentEl].forEach(el => {
        if (el) el.addEventListener('input', scheduleEditDraftSave);
    });
    window.addEventListener('beforeunload', flushEditDraftSave);

    document.getElementById('writeup-edit-close-btn')?.addEventListener('click', closeEditModal);
    document.getElementById('writeup-edit-cancel-btn')?.addEventListener('click', closeEditModal);
    document.getElementById('writeup-edit-backdrop')?.addEventListener('click', closeEditModal);

    if (editForm) {
        editForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!supabaseClient) return;
            const id = document.getElementById('edit-writeup-id').value;
            const title = document.getElementById('edit-writeup-title').value.trim();
            const rawTags = document.getElementById('edit-writeup-tags').value.trim();
            const content = document.getElementById('edit-writeup-content').value.trim();
            const tags = rawTags ? rawTags.split(',').map(t => t.trim()).filter(Boolean) : [];
            const saveBtn = document.getElementById('writeup-edit-save-btn');
            saveBtn.disabled = true;

            try {
                const { error } = await supabaseClient
                    .from('event_writeups')
                    .update({ title, content, tags, updated_at: new Date().toISOString() })
                    .eq('id', id);

                if (error) throw error;
                clearEditDraft(id);
                closeEditModal();
                await loadWriteups();
            } catch (err) {
                if (editAlert) {
                    editAlert.className = 'modal-alert error';
                    editAlert.textContent = err.message || 'Failed to update writeup.';
                    editAlert.style.display = 'block';
                }
            } finally {
                saveBtn.disabled = false;
            }
        });
    }

    async function deleteWriteup(writeup) {
        if (!supabaseClient || !confirm(`Delete writeup "${writeup.title}"?`)) return false;
        try {
            const { error } = await supabaseClient
                .from('event_writeups')
                .delete()
                .eq('id', writeup.id);
            if (error) throw error;
            await loadWriteups();
            return true;
        } catch (err) {
            alert('Could not delete writeup: ' + (err.message || err));
            return false;
        }
    }

    /* ==========================================================================
       Filter Dropdown Listeners & Boot
       ========================================================================== */
    if (raidFilterSelect) {
        raidFilterSelect.addEventListener('change', () => {
            const val = raidFilterSelect.value;
            selectedRaidNum = val === 'all' ? null : parseInt(val, 10);
            selectedAuthorKey = 'all';
            const nextUrl = selectedRaidNum !== null
                ? `writeups.html?raid=${encodeURIComponent(selectedRaidNum)}`
                : 'writeups.html';
            window.history.replaceState(null, '', nextUrl);
            renderPage();
        });
    }

    if (authorFilterSelect) {
        authorFilterSelect.addEventListener('change', () => {
            selectedAuthorKey = authorFilterSelect.value || 'all';
            renderPage();
        });
    }

    initTheme();
    initSupabase();
    if (window.matchMedia && window.matchMedia('(max-width: 768px)').matches) {
        setBannerMinimized(true);
    } else {
        scheduleBannerAutoMinimize();
    }
    await Promise.all([loadSessionAndRole(), loadStaticCatalogs()]);
    await loadWriteups();
});
