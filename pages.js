/**
 * UITS Event Raiders - Page-Specific Controllers & Renderers
 * Handles the #raids (Raid Campaigns, Calendar, Filter, Toggle, Details Modal)
 * and #notes (Event Notes) SPA sections.
 * Language: ES6+ (Vanilla JS)
 */

window.EventRaidersPages = (() => {
    // Module State
    let raidsContainer = null;
    let pastRaidsData = null;
    let rawRaidsJsonSnapshot = null;
    let staticRaidNums = new Set();
    let isDataLoading = false;
    let pendingRaidScroll = null;
    let pendingNoteScroll = null;
    let eventNotesData = null;
    let isNotesLoading = false;
    let eventNotesDbData = [];
    let isDbNotesLoading = false;
    let hasLoadedDbNotes = false;
    let eventWriteupsData = [];
    let isWriteupsLoading = false;
    let hasLoadedWriteups = false;
    let teamsData = null;
    let teamsRawPayload = null;
    let teamsSocialLinks = {};
    let teamsDetailsMap = {};
    let isTeamsLoading = false;
    let teamsContainer = null;
    let currentTeamsCategory = 'all';
    let currentTeamsSearch = '';
    let currentFilterType = 'all';
    let showPastRaids = false;

    let activeRaidScrollTimeout = null;
    let activeHighlightTimeout = null;
    let activeHighlightState = { raidNum: null, startedAt: 0, durationMs: 2100 };
    let activeNoteScrollTimeout = null;
    let activeNoteHighlightTimeout = null;
    let activeRaidModalNum = null;
    let activeRaidModalCloseTimer = null;

    let appContext = {
        getCurrentUser: () => null,
        getUserRole: () => 'user',
        getSupabaseClient: () => null,
        applyCachedApprovedSubmissions: () => { },
        syncApprovedSubmissionsFromDatabase: () => { },
        openEventFormModal: () => { },
        openWriteupCmsModal: () => { },
        openNoteCmsModal: () => { },
        openModal: () => { },
        generateUpdatedRaidsJson: () => JSON.stringify(pastRaidsData || [], null, 2)
    };

    /* ==========================================================================
       Shared Page Utilities
       ========================================================================== */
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

    /**
     * Validates a URL to block javascript:, data:, vbscript:, or protocol-relative injection.
     * Allows only http(s) URLs and, when allowRelative is true, safe relative/hash paths.
     */
    function sanitizeUrl(rawUrl, options = {}) {
        const allowRelative = options.allowRelative !== false;
        if (!rawUrl || typeof rawUrl !== 'string') return '#';
        const trimmed = rawUrl.trim();
        if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return '#';

        if (allowRelative && (trimmed.startsWith('#') || (!trimmed.startsWith('//') && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)))) {
            return trimmed;
        }

        try {
            const parsed = new URL(trimmed, window.location.origin);
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                return parsed.href;
            }
        } catch (e) {
            return '#';
        }
        return '#';
    }

    function getShortTitle(title) {
        if (!title) return '';
        let short = title;
        if (short.includes('(')) {
            short = short.split('(')[0];
        }
        if (short.includes(':')) {
            short = short.split(':')[0];
        }
        return short.trim();
    }

    function formatLocalDate(dateStr) {
        if (!dateStr) return '';
        const parts = dateStr.split('-');
        if (parts.length !== 3) return dateStr;
        const year = parts[0];
        const monthIndex = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);

        const monthNames = [
            'January', 'February', 'March', 'April', 'May', 'June',
            'July', 'August', 'September', 'October', 'November', 'December'
        ];

        if (monthIndex >= 0 && monthIndex < 12) {
            return `${day} ${monthNames[monthIndex]} ${year}`;
        }
        return dateStr;
    }

    function isPastRaid(raid) {
        if (!raid) return false;
        if (raid.Status === 'Past') return true;
        if (raid.endDate) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const checkDate = new Date(raid.endDate);
            checkDate.setHours(0, 0, 0, 0);
            if (today > checkDate) {
                raid.Status = 'Past';
                return true;
            }
        }
        return false;
    }

    function createCopyLinkButton(getShareUrl, label = 'Copy link') {
        const copyIconMarkup = `
            <svg class="copy-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
        `;
        const checkIconMarkup = `
            <svg class="check-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
        `;

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'copy-raid-link-btn';
        copyBtn.title = label;
        copyBtn.setAttribute('aria-label', label);
        copyBtn.innerHTML = copyIconMarkup;

        copyBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const shareUrl = getShareUrl();
            navigator.clipboard.writeText(shareUrl).then(() => {
                copyBtn.classList.add('copied');
                copyBtn.innerHTML = checkIconMarkup;
                setTimeout(() => {
                    copyBtn.classList.remove('copied');
                    copyBtn.innerHTML = copyIconMarkup;
                }, 2000);
            }).catch(err => {
                console.error('Failed to copy link: ', err);
            });
        });

        return copyBtn;
    }

    function stopNoteHighlightAnimation(card) {
        if (!card) return;
        card.classList.remove('highlighted');
        if (activeNoteHighlightTimeout) {
            clearTimeout(activeNoteHighlightTimeout);
            activeNoteHighlightTimeout = null;
        }
    }

    function scrollToNote(noteId) {
        if (!noteId) return;
        if (activeNoteScrollTimeout) {
            clearTimeout(activeNoteScrollTimeout);
        }
        activeNoteScrollTimeout = setTimeout(() => {
            const card = document.getElementById(`note-card-${noteId}`);
            if (card) {
                card.scrollIntoView({ behavior: 'smooth', block: 'start' });

                if (card.classList.contains('highlighted') && activeNoteHighlightTimeout) {
                    return;
                }

                document.querySelectorAll('#notes-container .resource-card.highlighted').forEach(el => {
                    if (el !== card) el.classList.remove('highlighted');
                });

                card.classList.remove('highlighted');
                void card.offsetWidth;
                card.classList.add('highlighted');

                if (activeNoteHighlightTimeout) {
                    clearTimeout(activeNoteHighlightTimeout);
                }
                activeNoteHighlightTimeout = setTimeout(() => {
                    stopNoteHighlightAnimation(card);
                }, 2200);

                const onAnimationEnd = (e) => {
                    if (e.target !== card || e.animationName !== 'highlightPulse') return;
                    card.removeEventListener('animationend', onAnimationEnd);
                    stopNoteHighlightAnimation(card);
                };
                card.addEventListener('animationend', onAnimationEnd);
            }
        }, 120);
    }

    /* ==========================================================================
       #raids Page: Highlighting, Scrolling & Data Loading
       ========================================================================== */
    function stopHighlightAnimation(card) {
        if (card) {
            card.classList.remove('highlighted');
            card.style.animationDelay = '';
        }
        if (activeHighlightTimeout) {
            clearTimeout(activeHighlightTimeout);
            activeHighlightTimeout = null;
        }
        activeHighlightState = { raidNum: null, startedAt: 0, durationMs: 2100 };
    }

    function scrollToRaid(raidNum) {
        if (activeRaidScrollTimeout) {
            clearTimeout(activeRaidScrollTimeout);
        }
        // Wait slightly to ensure elements are rendered and layout settled
        activeRaidScrollTimeout = setTimeout(() => {
            const card = document.getElementById(`raid-card-${raidNum}`);
            if (card) {
                card.scrollIntoView({ behavior: 'smooth', block: 'start' });

                // If this card is already highlighted and actively running its pulse, do not restart
                if (activeHighlightState.raidNum === raidNum && card.classList.contains('highlighted') && activeHighlightTimeout) {
                    return;
                }

                // If another card had a highlight, remove it cleanly
                document.querySelectorAll('.raid-card.highlighted').forEach(el => {
                    if (el !== card) {
                        el.classList.remove('highlighted');
                        el.style.animationDelay = '';
                    }
                });

                // Reset and apply highlight smoothly with forced reflow
                card.classList.remove('highlighted');
                card.style.animationDelay = '';
                void card.offsetWidth;
                activeHighlightState = {
                    raidNum: raidNum,
                    startedAt: Date.now(),
                    durationMs: 2100
                };
                card.classList.add('highlighted');

                if (activeHighlightTimeout) {
                    clearTimeout(activeHighlightTimeout);
                }
                activeHighlightTimeout = setTimeout(() => {
                    stopHighlightAnimation(card);
                }, 2200);

                const onAnimationEnd = (e) => {
                    if (e.target !== card || e.animationName !== 'highlightPulse') return;
                    card.removeEventListener('animationend', onAnimationEnd);
                    stopHighlightAnimation(card);
                };
                card.addEventListener('animationend', onAnimationEnd);
            }
        }, 120);
    }

    async function loadPastRaids(options = {}) {
        // Prevent double loading or redundant fetches unless forced
        if (pastRaidsData && !options.forceFresh) return;
        if (isDataLoading) return;

        isDataLoading = true;

        try {
            // Fetch from separate JSON file, force bypass browser cache if requested
            const fetchOptions = options.forceFresh ? { cache: 'no-cache' } : {};
            const response = await fetch('raids.json', fetchOptions);

            if (!response.ok) {
                throw new Error(`Failed to load data (HTTP ${response.status})`);
            }

            const freshData = await response.json();
            const freshSnapshot = JSON.stringify(freshData);

            // Compare against raw snapshot before in-memory mutations (isPastRaid / approved cache) to avoid redundant re-renders
            if (pastRaidsData && options.forceFresh && freshSnapshot === rawRaidsJsonSnapshot) {
                return;
            }

            rawRaidsJsonSnapshot = freshSnapshot;
            pastRaidsData = freshData;
            staticRaidNums = new Set(
                Array.isArray(freshData)
                    ? freshData
                        .filter(r => r && r.Raid_Num !== undefined && r.Raid_Num !== null && !isPastRaid(r))
                        .map(r => r.Raid_Num)
                    : []
            );

            // 1. Immediately apply cached approved submissions from localStorage
            if (appContext.applyCachedApprovedSubmissions) {
                appContext.applyCachedApprovedSubmissions();
            }

            if (pendingRaidScroll) {
                const targetRaid = pastRaidsData.find(r => r.Raid_Num === pendingRaidScroll);
                if (targetRaid && isPastRaid(targetRaid)) {
                    showPastRaids = true;
                    updatePastRaidsToggleUI();
                }
            }
            filterAndRenderRaids();
            renderEventNotes();

            // 2. Fetch fresh approved submissions from Supabase in the background
            if (appContext.syncApprovedSubmissionsFromDatabase) {
                appContext.syncApprovedSubmissionsFromDatabase();
            }

        } catch (error) {
            console.error('Error fetching past raids:', error);
            renderErrorBanner(error.message);
        } finally {
            isDataLoading = false;
        }
    }

    function filterAndRenderRaids() {
        if (!pastRaidsData) return;

        let filtered = pastRaidsData;

        // Filter out past raids if showPastRaids is false
        if (!showPastRaids) {
            filtered = filtered.filter(raid => !isPastRaid(raid));
        }

        if (currentFilterType !== 'all') {
            filtered = filtered.filter(raid => raid.Type === currentFilterType);
        }

        renderRaids(filtered);
    }

    /* ==========================================================================
       #notes Page: Asynchronous Event Notes Loading & Rendering (from notes.json)
       ========================================================================== */
    function normalizeHandnoteEntries(rawHandnote) {
        if (!rawHandnote) return [];
        const items = Array.isArray(rawHandnote) ? rawHandnote : [rawHandnote];
        const normalized = [];

        items.forEach(item => {
            let rawUrl = '';
            let customLabel = '';

            if (typeof item === 'string') {
                rawUrl = item;
            } else if (item && typeof item === 'object') {
                rawUrl = item.url || item.path || item.file || item.href || '';
                customLabel = item.title || item.label || item.name || '';
            }

            const safeUrl = sanitizeUrl(rawUrl);
            if (!safeUrl || safeUrl === '#') return;

            const cleanPath = safeUrl.split(/[?#]/)[0];
            const rawFilename = cleanPath.split('/').pop() || safeUrl;
            let decodedName = rawFilename;
            try {
                decodedName = decodeURIComponent(rawFilename);
            } catch (e) {
                decodedName = rawFilename;
            }

            const extMatch = decodedName.match(/\.([a-zA-Z0-9]{1,8})$/);
            const ext = extMatch ? extMatch[1].toUpperCase() : '';
            const baseName = extMatch ? decodedName.slice(0, -extMatch[0].length) : decodedName;
            const displayName = (customLabel && String(customLabel).trim()) || baseName || decodedName;

            normalized.push({
                url: safeUrl,
                name: displayName,
                ext
            });
        });

        return normalized;
    }

    function openHandnotesModal(entries, noteTitle) {
        const titleEl = document.getElementById('handnotes-modal-title');
        const subtitleEl = document.getElementById('handnotes-modal-subtitle');
        const listEl = document.getElementById('handnotes-modal-list');
        if (!listEl) return;

        if (titleEl) {
            titleEl.textContent = `Handnotes (${entries.length})`;
        }
        if (subtitleEl) {
            subtitleEl.textContent = noteTitle || 'Linked documents';
        }

        listEl.innerHTML = '';
        entries.forEach((entry, index) => {
            const itemLink = document.createElement('a');
            itemLink.className = 'handnote-list-item';
            itemLink.href = encodeURI(entry.url);
            itemLink.target = '_blank';
            itemLink.rel = 'noopener noreferrer';
            itemLink.setAttribute('role', 'listitem');
            itemLink.title = entry.name;

            const mainDiv = document.createElement('div');
            mainDiv.className = 'handnote-list-item-main';

            const iconSpan = document.createElement('span');
            iconSpan.className = 'handnote-list-item-icon';
            iconSpan.setAttribute('aria-hidden', 'true');
            iconSpan.innerHTML = `
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                    <line x1="16" y1="13" x2="8" y2="13"></line>
                    <line x1="16" y1="17" x2="8" y2="17"></line>
                </svg>
            `;

            const nameSpan = document.createElement('span');
            nameSpan.className = 'handnote-list-item-name';
            nameSpan.textContent = entry.name || `Handnote ${index + 1}`;

            mainDiv.appendChild(iconSpan);
            mainDiv.appendChild(nameSpan);

            const metaDiv = document.createElement('div');
            metaDiv.className = 'handnote-list-item-meta';

            if (entry.ext) {
                const extBadge = document.createElement('span');
                extBadge.className = 'handnote-list-item-ext';
                extBadge.textContent = entry.ext;
                metaDiv.appendChild(extBadge);
            }

            const extIcon = document.createElement('span');
            extIcon.setAttribute('aria-hidden', 'true');
            extIcon.innerHTML = `
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                    <polyline points="15 3 21 3 21 9"></polyline>
                    <line x1="10" y1="14" x2="21" y2="3"></line>
                </svg>
            `;
            metaDiv.appendChild(extIcon);

            itemLink.appendChild(mainDiv);
            itemLink.appendChild(metaDiv);
            listEl.appendChild(itemLink);
        });

        if (appContext.openModal) {
            appContext.openModal('handnotes-modal', { clearStack: true });
        }
    }

    async function loadEventNotes(options = {}) {
        if (eventNotesData && !options.forceFresh) return eventNotesData;
        if (isNotesLoading) return;

        isNotesLoading = true;

        try {
            const fetchOptions = options.forceFresh ? { cache: 'no-cache' } : {};
            const response = await fetch('notes.json', fetchOptions);

            if (!response.ok) {
                throw new Error(`Failed to load event notes (HTTP ${response.status})`);
            }

            eventNotesData = await response.json();
            renderEventNotes();
            return eventNotesData;
        } catch (error) {
            console.error('Error fetching event notes:', error);
            renderNotesError(error.message);
        } finally {
            isNotesLoading = false;
        }
    }

    function renderNotesError(message) {
        const notesContainer = document.getElementById('notes-container');
        if (!notesContainer) return;
        notesContainer.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 2.5rem; background: var(--bg-secondary); border-radius: 16px; border: 1px dashed var(--border-color);">
                <p style="color: var(--danger-color, #ef4444); margin-bottom: 1rem; font-weight: 600;">Failed to load event notes: ${escapeHTML(message)}</p>
                <button class="btn btn-secondary" onclick="window.loadEventNotes && window.loadEventNotes({ forceFresh: true })">Try Again</button>
            </div>
        `;
    }

    async function loadEventNotesFromDb(options = {}) {
        if (hasLoadedDbNotes && !options.forceFresh) return eventNotesDbData;
        if (isDbNotesLoading && !options.forceFresh) return eventNotesDbData;

        const supabase = appContext.getSupabaseClient ? appContext.getSupabaseClient() : null;
        if (!supabase) return eventNotesDbData;

        isDbNotesLoading = true;
        try {
            const { data, error } = await supabase
                .from('event_notes')
                .select('id, note_id, raid_num, title, category, description, file_path, tags, content, author_id, author_name, last_updated, created_at, updated_at')
                .order('updated_at', { ascending: false });

            if (error) {
                if (isMissingRelationError(error)) {
                    eventNotesDbData = [];
                    hasLoadedDbNotes = true;
                    return eventNotesDbData;
                }
                throw error;
            }

            eventNotesDbData = Array.isArray(data) ? data : [];
            hasLoadedDbNotes = true;
            renderEventNotes();
            return eventNotesDbData;
        } catch (err) {
            console.warn('Could not load event_notes from Supabase:', err);
            return eventNotesDbData;
        } finally {
            isDbNotesLoading = false;
        }
    }

    async function loadEventWriteups(options = {}) {
        if (hasLoadedWriteups && !options.forceFresh) return eventWriteupsData;
        if (isWriteupsLoading && !options.forceFresh) return eventWriteupsData;

        const supabase = appContext.getSupabaseClient ? appContext.getSupabaseClient() : null;
        if (!supabase) return eventWriteupsData;

        isWriteupsLoading = true;
        const writeupCols = 'id, raid_num, raid_title, user_id, author_name, author_department, title, content, tags, created_at, updated_at';
        try {
            let { data, error } = await supabase.rpc('get_public_event_writeups');

            if (error && isMissingRelationError(error)) {
                const viewFallback = await supabase
                    .from('public_event_writeups')
                    .select(writeupCols)
                    .order('created_at', { ascending: false });
                data = viewFallback.data;
                error = viewFallback.error;
            }

            if (error && isMissingRelationError(error)) {
                const fallback = await supabase
                    .from('event_writeups')
                    .select(writeupCols)
                    .order('created_at', { ascending: false });
                data = fallback.data;
                error = fallback.error;
            }

            if (error) {
                if (isMissingRelationError(error)) {
                    eventWriteupsData = [];
                    hasLoadedWriteups = true;
                    return eventWriteupsData;
                }
                throw error;
            }

            eventWriteupsData = Array.isArray(data) ? data : [];
            hasLoadedWriteups = true;
            renderEventNotes();
            return eventWriteupsData;
        } catch (err) {
            console.warn('Could not load event writeups:', err);
            return eventWriteupsData;
        } finally {
            isWriteupsLoading = false;
        }
    }

    function getWriteupsByRaid() {
        const grouped = {};
        if (!Array.isArray(eventWriteupsData)) return grouped;
        eventWriteupsData.forEach(w => {
            const num = parseInt(w.raid_num, 10);
            if (!isNaN(num)) {
                if (!grouped[num]) grouped[num] = [];
                grouped[num].push(w);
            }
        });
        return grouped;
    }

    function createViewWriteupsButton(raidNum, count) {
        const writeupsLink = document.createElement('a');
        writeupsLink.className = 'raid-link raid-writeups-link';
        writeupsLink.href = `writeups.html?raid=${encodeURIComponent(raidNum)}`;
        writeupsLink.innerHTML = `
            <span>View Writeups (${count})</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                <circle cx="9" cy="7" r="4"></circle>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
        `;
        return writeupsLink;
    }

    function renderEventNotes(notes) {
        const notesContainer = document.getElementById('notes-container');
        if (!notesContainer) return;

        let notesToRender = notes || eventNotesData;
        if (!notesToRender) {
            loadEventNotes();
            return;
        }

        // Duplicate list to avoid mutating original
        let combinedNotes = Array.isArray(notesToRender) ? [...notesToRender] : [];

        // Merge official Admin/Mod notes stored in Supabase public.event_notes
        const dbOfficialRaidNums = new Set();
        if (Array.isArray(eventNotesDbData) && eventNotesDbData.length > 0) {
            eventNotesDbData.forEach(dbNote => {
                if (!dbNote || !dbNote.note_id) return;
                const raidNum = dbNote.raid_num !== null && dbNote.raid_num !== undefined && dbNote.raid_num !== ''
                    ? parseInt(dbNote.raid_num, 10)
                    : null;
                if (raidNum && !isNaN(raidNum)) dbOfficialRaidNums.add(raidNum);

                const mappedNote = {
                    id: dbNote.note_id,
                    title: dbNote.title,
                    category: dbNote.category || 'Delegation Notes',
                    description: dbNote.description || '',
                    file: dbNote.file_path,
                    ...(raidNum && !isNaN(raidNum) ? { raidNum } : {}),
                    tags: Array.isArray(dbNote.tags) ? dbNote.tags : [],
                    lastUpdated: dbNote.last_updated || (dbNote.updated_at ? String(dbNote.updated_at).slice(0, 10) : ''),
                    dbNote
                };

                const matchIdx = combinedNotes.findIndex(item =>
                    item && (
                        item.id === dbNote.note_id ||
                        (item.file && dbNote.file_path && item.file.toLowerCase() === dbNote.file_path.toLowerCase())
                    )
                );

                if (matchIdx !== -1) {
                    const prev = combinedNotes[matchIdx];
                    combinedNotes[matchIdx] = {
                        ...prev,
                        ...mappedNote,
                        ...(prev.writeupCount ? { writeupCount: prev.writeupCount } : {}),
                        ...(prev.lastWriteupAt ? { lastWriteupAt: prev.lastWriteupAt } : {})
                    };
                } else {
                    combinedNotes.unshift(mappedNote);
                }
            });

            if (dbOfficialRaidNums.size > 0) {
                combinedNotes = combinedNotes.filter(item =>
                    !(item && item.source === 'writeups' && item.raidNum && dbOfficialRaidNums.has(Number(item.raidNum)))
                );
            }
        }

        // Track files already present in notes.json / DB notes
        const existingFiles = new Set(combinedNotes.map(n => (n.file || '').toLowerCase()).filter(Boolean));

        // Cross-reference any custom notes link from pastRaidsData (e.g., from approved submissions)
        if (pastRaidsData && Array.isArray(pastRaidsData)) {
            pastRaidsData.forEach(raid => {
                if (raid.links && raid.links.notes && typeof raid.links.notes === 'string') {
                    const notePath = raid.links.notes.trim();
                    if (notePath.endsWith('.md') && !existingFiles.has(notePath.toLowerCase())) {
                        existingFiles.add(notePath.toLowerCase());
                        combinedNotes.push({
                            id: `raid-note-${raid.Raid_Num}`,
                            title: `${getShortTitle(raid.title)} Delegation Notes`,
                            category: 'Delegation Notes',
                            description: `Field notes and event documentation from Raid #${raid.Raid_Num}: ${raid.title}.`,
                            file: notePath,
                            raidNum: raid.Raid_Num,
                            tags: [raid.Type || 'Event Note']
                        });
                    }
                }
            });
        }

        const writeupsByRaid = getWriteupsByRaid();
        const renderedRaidNums = new Set();

        const getLatestWriteupTimestamp = (raidWriteups) => {
            if (!Array.isArray(raidWriteups) || raidWriteups.length === 0) return 0;
            return raidWriteups.reduce((latest, w) => {
                const ts = Date.parse(w && (w.created_at || w.updated_at || 0)) || 0;
                return ts > latest ? ts : latest;
            }, 0);
        };

        const getNoteSortTimestamp = (note, raidWriteups) => {
            const liveTs = getLatestWriteupTimestamp(raidWriteups);
            const noteTs = Date.parse((note && (note.lastWriteupAt || note.lastUpdated)) || 0) || 0;
            return Math.max(liveTs, noteTs);
        };

        // Build unified list of cards (notes.json + synthesized CMS writeup cards),
        // keeping live writeup metadata fresh and sorting newest writeups/notes to the top.
        const cardEntries = [];

        combinedNotes.forEach((note, idx) => {
            const raidNum = note.raidNum ? parseInt(note.raidNum, 10) : null;
            const raidWriteups = raidNum ? (writeupsByRaid[raidNum] || []) : [];

            // If this is a git-synced writeup card and live Supabase writeups are loaded,
            // skip stale synced cards whose writeups were all deleted (unless an official note file is linked),
            // or refresh description/tags.
            const hasOfficialNoteFile = Boolean(
                note.file && !String(note.file).toLowerCase().startsWith('doc/writeups/')
            );
            let effectiveNote = note;
            if (note.source === 'writeups' && hasLoadedWriteups) {
                if (raidWriteups.length === 0 && !hasOfficialNoteFile) {
                    return;
                }
                if (!hasOfficialNoteFile) {
                    const authors = [...new Set(raidWriteups.map(w => w.author_name).filter(Boolean))];
                    const authorSummary = authors.length > 0 ? authors.join(', ') : 'community contributors';
                    effectiveNote = {
                        ...note,
                        description: `${raidWriteups.length} temporary writeup${raidWriteups.length === 1 ? '' : 's'} contributed by ${authorSummary}.`
                    };
                }
            }

            if (raidNum) renderedRaidNums.add(raidNum);
            cardEntries.push({
                note: effectiveNote,
                raidWriteups,
                hasWriteups: raidWriteups.length > 0 || note.source === 'writeups',
                sortTs: getNoteSortTimestamp(effectiveNote, raidWriteups),
                originalOrder: idx
            });
        });

        // Synthesize Event Note cards for raids that only have CMS temporary writeups so far
        const unrenderedRaidNums = Object.keys(writeupsByRaid)
            .map(n => parseInt(n, 10))
            .filter(n => !isNaN(n) && !renderedRaidNums.has(n));

        unrenderedRaidNums.forEach((raidNum, idx) => {
            const raidWriteups = writeupsByRaid[raidNum];
            const matchingRaid = Array.isArray(pastRaidsData)
                ? pastRaidsData.find(r => r.Raid_Num === raidNum)
                : null;
            const raidTitle = (matchingRaid && matchingRaid.title)
                || (raidWriteups[0] && raidWriteups[0].raid_title)
                || `Raid #${raidNum}`;

            const authors = [...new Set(raidWriteups.map(w => w.author_name).filter(Boolean))];
            const authorSummary = authors.length > 0 ? authors.join(', ') : 'community contributors';
            const tagSet = new Set();
            if (matchingRaid && matchingRaid.Type) tagSet.add(matchingRaid.Type);
            raidWriteups.forEach(w => {
                if (Array.isArray(w.tags)) {
                    w.tags.forEach(t => { if (t) tagSet.add(t); });
                }
            });

            const synthNote = {
                id: `writeups-raid-${raidNum}`,
                title: `${getShortTitle(raidTitle)} — Writeups`,
                category: 'Community Writeups',
                description: `${raidWriteups.length} temporary writeup${raidWriteups.length === 1 ? '' : 's'} contributed by ${authorSummary}.`,
                raidNum: raidNum,
                tags: [...tagSet].slice(0, 6),
                source: 'writeups'
            };

            cardEntries.push({
                note: synthNote,
                raidWriteups,
                hasWriteups: true,
                sortTs: getNoteSortTimestamp(synthNote, raidWriteups),
                originalOrder: combinedNotes.length + idx
            });
        });

        // Sort so newly added writeups appear at the very top, followed by remaining notes
        cardEntries.sort((a, b) => {
            if (b.sortTs !== a.sortTs) return b.sortTs - a.sortTs;
            if (a.hasWriteups !== b.hasWriteups) return a.hasWriteups ? -1 : 1;
            return a.originalOrder - b.originalOrder;
        });

        notesContainer.innerHTML = '';

        const renderNoteCard = (note, raidWriteups, index = 0) => {
            const noteSlug = String(note.id || (note.raidNum ? `raid-${note.raidNum}` : `note-${index}`));

            const cardWrapper = document.createElement('div');
            cardWrapper.className = 'note-card-wrapper';

            const card = document.createElement('div');
            card.className = 'resource-card';
            card.id = `note-card-${noteSlug}`;

            const copyBtn = createCopyLinkButton(
                () => window.location.href.split('#')[0] + '#note-' + encodeURIComponent(noteSlug),
                'Copy link to this event note'
            );
            copyBtn.classList.add('copy-note-link-btn');

            // Header badges: Category & optional Raid #
            const headerEl = document.createElement('div');
            headerEl.className = 'note-header-badges';

            const catBadge = document.createElement('span');
            catBadge.className = 'note-category-badge';
            catBadge.textContent = note.category || 'Event Note';
            headerEl.appendChild(catBadge);

            if (note.raidNum) {
                const raidBadge = document.createElement('span');
                raidBadge.className = 'note-raid-badge';
                raidBadge.textContent = `Raid #${note.raidNum}`;
                headerEl.appendChild(raidBadge);
            }
            card.appendChild(headerEl);

            // Title
            const titleEl = document.createElement('h3');
            titleEl.className = 'resource-title';
            titleEl.textContent = note.title;
            card.appendChild(titleEl);

            // Description
            if (note.description) {
                const descEl = document.createElement('p');
                descEl.className = 'resource-desc';
                descEl.textContent = note.description;
                card.appendChild(descEl);
            }

            // Tag Pills
            if (note.tags && Array.isArray(note.tags) && note.tags.length > 0) {
                const tagsContainer = document.createElement('div');
                tagsContainer.className = 'note-tags-container';
                note.tags.forEach(tag => {
                    const tagEl = document.createElement('span');
                    tagEl.className = 'note-tag';
                    tagEl.textContent = tag;
                    tagsContainer.appendChild(tagEl);
                });
                card.appendChild(tagsContainer);
            }

            // Action Buttons
            const actionContainer = document.createElement('div');
            actionContainer.style.display = 'flex';
            actionContainer.style.gap = '0.75rem';
            actionContainer.style.marginTop = 'auto';
            actionContainer.style.flexWrap = 'wrap';

            // Link to the rendered official markdown notes (never auto-link doc/writeups/ as "View Notes")
            const isOfficialNoteFile = Boolean(
                note.file && !String(note.file).toLowerCase().startsWith('doc/writeups/')
            );
            if (isOfficialNoteFile) {
                const notesLink = document.createElement('a');
                notesLink.className = 'raid-link';
                notesLink.href = `render.html?file=${encodeURIComponent(note.file)}`;
                notesLink.innerHTML = `
                    <span>View Notes</span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                        <polyline points="14 2 14 8 20 8"></polyline>
                        <line x1="16" y1="13" x2="8" y2="13"></line>
                        <line x1="16" y1="17" x2="8" y2="17"></line>
                        <polyline points="10 9 9 9 8 9"></polyline>
                    </svg>
                `;
                actionContainer.appendChild(notesLink);
            }

            // Always show "View Writeups" beside "View Notes" when temporary writeups exist
            if (note.raidNum && raidWriteups && raidWriteups.length > 0) {
                actionContainer.appendChild(createViewWriteupsButton(note.raidNum, raidWriteups.length));
            }

            // Direct link to static search-indexed HTML article (for Google Search / CV sharing)
            const hasStaticNoteArticle = isOfficialNoteFile && !note.dbNote;
            const hasStaticWriteupArticle = Boolean(note.writeupsFile && String(note.writeupsFile).toLowerCase().startsWith('doc/writeups/'));
            if (hasStaticNoteArticle || hasStaticWriteupArticle) {
                const fileBase = String(note.file || '').split('/').pop().replace(/\.md$/i, '');
                const fallbackSlug = fileBase
                    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-+|-+$/g, '') || noteSlug;
                const resolvedNoteSlug = (note.id && !String(note.id).startsWith('raid-note-'))
                    ? String(note.id).toLowerCase()
                    : fallbackSlug;
                const staticHref = hasStaticNoteArticle
                    ? `notes/${encodeURIComponent(resolvedNoteSlug)}.html`
                    : `writeups/raid-${encodeURIComponent(note.raidNum)}.html`;
                const articleLink = document.createElement('a');
                articleLink.className = 'raid-link';
                articleLink.href = staticHref;
                articleLink.title = 'Open search-indexed static article page (ideal for CV & LinkedIn links)';
                articleLink.innerHTML = `
                    <span>Article</span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                        <polyline points="15 3 21 3 21 9"></polyline>
                        <line x1="10" y1="14" x2="21" y2="3"></line>
                    </svg>
                `;
                actionContainer.appendChild(articleLink);
            }

            // Show "Handnote" button when one or more handnote files are linked in notes.json
            const handnoteEntries = normalizeHandnoteEntries(note.handnote);
            if (handnoteEntries.length === 1) {
                const entry = handnoteEntries[0];
                const handnoteLink = document.createElement('a');
                handnoteLink.className = 'raid-link raid-handnote-link';
                handnoteLink.href = encodeURI(entry.url);
                handnoteLink.target = '_blank';
                handnoteLink.rel = 'noopener noreferrer';
                handnoteLink.title = entry.name || 'Open linked handnote document';
                handnoteLink.innerHTML = `
                    <span>Handnote</span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                        <polyline points="14 2 14 8 20 8"></polyline>
                        <line x1="16" y1="13" x2="8" y2="13"></line>
                        <line x1="16" y1="17" x2="8" y2="17"></line>
                    </svg>
                `;
                actionContainer.appendChild(handnoteLink);
            } else if (handnoteEntries.length > 1) {
                const handnotesBtn = document.createElement('button');
                handnotesBtn.type = 'button';
                handnotesBtn.className = 'raid-link raid-handnote-link';
                handnotesBtn.title = `View ${handnoteEntries.length} linked handnotes`;
                handnotesBtn.innerHTML = `
                    <span>Handnotes (${handnoteEntries.length})</span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                        <polyline points="14 2 14 8 20 8"></polyline>
                        <line x1="16" y1="13" x2="8" y2="13"></line>
                        <line x1="16" y1="17" x2="8" y2="17"></line>
                    </svg>
                `;
                handnotesBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openHandnotesModal(handnoteEntries, note.title);
                });
                actionContainer.appendChild(handnotesBtn);
            }

            // Link to the corresponding raid card in the #raids section (if associated with a raid)
            if (note.raidNum) {
                const cardLink = document.createElement('a');
                cardLink.className = 'raid-link';
                cardLink.href = `#raid-${note.raidNum}`;
                cardLink.innerHTML = `
                    <span>View Campaign</span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="7" y1="17" x2="17" y2="7"></line>
                        <polyline points="7 7 17 7 17 17"></polyline>
                    </svg>
                `;
                actionContainer.appendChild(cardLink);
            }

            // Staff-only button on Event Notes card to add or edit official Event Notes (doc/notes + notes.json)
            const currentRole = appContext.getUserRole ? appContext.getUserRole() : 'user';
            if (currentRole === 'admin' || currentRole === 'mod') {
                const isWriteupPlaceholder = !isOfficialNoteFile;
                const editNoteBtn = document.createElement('button');
                editNoteBtn.type = 'button';
                editNoteBtn.className = 'raid-link raid-note-edit-btn';
                editNoteBtn.title = isWriteupPlaceholder
                    ? 'Create an official Event Note in doc/notes & notes.json for this Raid'
                    : 'Edit this official Event Note (doc/notes & notes.json)';
                editNoteBtn.innerHTML = `
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M12 20h9"></path>
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                    </svg>
                    <span>${isWriteupPlaceholder ? 'Add Official Note' : 'Edit Note'}</span>
                `;
                editNoteBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (appContext.openNoteCmsModal) {
                        appContext.openNoteCmsModal({
                            note: isWriteupPlaceholder ? null : note,
                            raidNum: note.raidNum || null
                        });
                    }
                });
                actionContainer.appendChild(editNoteBtn);
            }

            card.appendChild(actionContainer);
            cardWrapper.appendChild(card);
            cardWrapper.appendChild(copyBtn);
            notesContainer.appendChild(cardWrapper);
        };

        cardEntries.forEach((entry, idx) => {
            renderNoteCard(entry.note, entry.raidWriteups, idx);
        });

        if (cardEntries.length === 0) {
            notesContainer.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--text-secondary); padding: 2rem;">No notes available at the moment.</p>';
        }

        // Resolve deep-linked note card scroll & highlight once rendered in DOM
        if (pendingNoteScroll) {
            const targetCard = document.getElementById(`note-card-${pendingNoteScroll}`);
            if (targetCard) {
                scrollToNote(pendingNoteScroll);
                pendingNoteScroll = null;
            }
        }
    }

    /* ==========================================================================
       #raids Page: Raid Card Formatting, Badges, Modal & Grid Rendering
       ========================================================================== */
    function getPortalBaseUrl() {
        const cleanHref = window.location.href.split('#')[0].split('?')[0];
        if (window.location.protocol === 'file:') {
            return cleanHref.replace(/[^/]*$/, '');
        }
        let pathname = window.location.pathname || '/';
        if (/\/index\.html$/i.test(pathname)) {
            pathname = pathname.replace(/index\.html$/i, '');
        } else if (!pathname.endsWith('/')) {
            pathname = `${pathname}/`;
        }
        return `${window.location.origin}${pathname}`;
    }

    function getRaidShareUrl(raidOrNum) {
        const raidNum = (raidOrNum && typeof raidOrNum === 'object') ? raidOrNum.Raid_Num : raidOrNum;
        const baseUrl = getPortalBaseUrl();
        if (raidNum === undefined || raidNum === null) {
            return baseUrl;
        }
        if (window.location.protocol !== 'file:' && staticRaidNums.has(raidNum)) {
            return `${baseUrl}raids/${encodeURIComponent(raidNum)}.html`;
        }
        return `${baseUrl}#raid-${encodeURIComponent(raidNum)}`;
    }

    function formatRaidCardText(raid) {
        if (!raid) return '';
        const lines = [];

        // Title and Raid number
        const raidNumStr = (raid.Raid_Num !== undefined && raid.Raid_Num !== null) ? ` (Raid #${raid.Raid_Num})` : '';
        lines.push(`🏆 ${raid.title || 'Untitled Event'}${raidNumStr}`);
        lines.push('');

        // Key Metadata
        if (raid.dateRange) {
            lines.push(`📅 Date: ${raid.dateRange}`);
        }
        if (raid.Type) {
            lines.push(`🏷️ Type: ${raid.Type}`);
        }
        if (raid.Status) {
            lines.push(`⚡ Status: ${raid.Status}`);
        }
        if (raid.venue) {
            lines.push(`📍 Venue: ${raid.venue}`);
        }
        if (raid.fee) {
            lines.push(`💰 Fees: ${raid.fee}`);
        }
        if (raid.RegEndDate) {
            const formattedReg = formatLocalDate(raid.RegEndDate) || raid.RegEndDate;
            lines.push(`⏳ Registration Deadline: ${formattedReg}`);
        }

        // Details / Description
        if (raid.details && raid.details.trim()) {
            lines.push('');
            lines.push('📝 Description:');
            lines.push(raid.details.trim());
        }

        // Sub Events / Schedule
        if (raid.subEvents) {
            lines.push('');
            lines.push('🗓️ Schedule:');
            if (Array.isArray(raid.subEvents) && raid.subEvents.length > 0) {
                raid.subEvents.forEach(sub => {
                    if (sub.title && sub.details) {
                        lines.push(`• ${sub.title}: ${sub.details}`);
                    } else if (sub.title) {
                        lines.push(`• ${sub.title}`);
                    } else if (sub.details) {
                        lines.push(`• ${sub.details}`);
                    }
                });
            } else if (typeof raid.subEvents === 'string' && raid.subEvents.trim()) {
                lines.push(raid.subEvents.trim());
            }
        }

        // Links
        if (raid.links && Object.keys(raid.links).length > 0) {
            lines.push('');
            lines.push('🔗 Links:');
            Object.entries(raid.links).forEach(([linkName, url]) => {
                if (linkName.toLowerCase() === 'notes') {
                    const fullNotesUrl = window.location.origin + window.location.pathname.replace(/[^/]*$/, '') + `render.html?file=${encodeURIComponent(url)}`;
                    lines.push(`• View Notes: ${fullNotesUrl}`);
                } else {
                    lines.push(`• ${linkName}: ${url}`);
                }
            });
        }

        // Deep Link back to this card on Event Raiders
        if (raid.Raid_Num !== undefined && raid.Raid_Num !== null) {
            const raidUrl = getRaidShareUrl(raid);
            lines.push('');
            lines.push(`🌐 Event Raiders: ${raidUrl}`);
        }

        return lines.join('\n');
    }

    function createVenueBadge(raid) {
        const mapQueryUrl = raid.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raid.venue)}` : '';
        const handleMapClick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (mapQueryUrl) {
                window.open(mapQueryUrl, '_blank', 'noopener,noreferrer');
            }
        };

        if (raid.OutsideDhaka) {
            const cornerBadge = document.createElement('span');
            cornerBadge.className = 'raid-venue-corner-badge outside-dhaka-tag map-link';
            cornerBadge.title = 'View venue location on Google Maps';
            cornerBadge.addEventListener('click', handleMapClick);

            const pinSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;
            const htmlStateDhaka = `<s>Dhaka</s>`;
            cornerBadge.innerHTML = htmlStateDhaka;

            let showIconOnly = false;
            const cycleInterval = setInterval(() => {
                if (!document.body.contains(cornerBadge)) {
                    clearInterval(cycleInterval);
                    return;
                }
                showIconOnly = !showIconOnly;
                cornerBadge.classList.add('fade-transition');
                setTimeout(() => {
                    cornerBadge.innerHTML = showIconOnly ? pinSvg : htmlStateDhaka;
                    cornerBadge.classList.toggle('icon-only', showIconOnly);
                    cornerBadge.classList.remove('fade-transition');
                }, 180);
            }, 2000);

            return cornerBadge;
        }

        if (raid.IsOnline) {
            const cornerBadge = document.createElement('span');
            cornerBadge.className = 'raid-venue-corner-badge is-online-tag';
            cornerBadge.textContent = 'Online';
            return cornerBadge;
        }

        const cornerBadge = document.createElement('span');
        cornerBadge.className = 'raid-venue-corner-badge static-location-tag map-link icon-only';
        cornerBadge.title = 'View venue location on Google Maps';
        cornerBadge.addEventListener('click', handleMapClick);
        cornerBadge.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;
        return cornerBadge;
    }

    function openRaidDetailsModal(raid, sourceCardEl) {
        const modal = document.getElementById('raid-details-modal');
        if (!modal || !raid) return;
        const modalContent = modal.querySelector('.raid-details-modal-content');
        if (!modalContent) return;

        if (activeRaidModalCloseTimer) {
            clearTimeout(activeRaidModalCloseTimer);
            activeRaidModalCloseTimer = null;
        }
        modal.classList.remove('closing');

        activeRaidModalNum = raid.Raid_Num;

        const dateEl = document.getElementById('raid-modal-date');
        const statusEl = document.getElementById('raid-modal-status');
        const editBtn = document.getElementById('raid-modal-edit-btn');
        const copyLinkBtn = document.getElementById('raid-modal-copy-link-btn');
        const titleEl = document.getElementById('raid-modal-title');
        const badgesEl = document.getElementById('raid-modal-badges');
        const descEl = document.getElementById('raid-modal-description');
        const infoGroupEl = document.getElementById('raid-modal-info-group');
        const linksEl = document.getElementById('raid-modal-links');
        const copyContentBtn = document.getElementById('raid-modal-copy-content-btn');
        const modalBodyEl = document.getElementById('raid-modal-body');

        const statusText = raid.Status || 'Future';
        const statusClass = statusText.toLowerCase() === 'future' ? 'status-future' : 'status-past';

        if (dateEl) {
            dateEl.innerHTML = `
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                    <line x1="16" y1="2" x2="16" y2="6"></line>
                    <line x1="8" y1="2" x2="8" y2="6"></line>
                    <line x1="3" y1="10" x2="21" y2="10"></line>
                </svg>
                <span>${escapeHTML(raid.dateRange)}</span>
            `;
        }

        if (statusEl) {
            statusEl.className = `status-badge ${statusClass}`;
            statusEl.textContent = statusText;
        }

        if (editBtn) {
            if (appContext.getCurrentUser()) {
                editBtn.style.display = 'inline-flex';
                editBtn.onclick = () => {
                    closeRaidDetailsModal();
                    if (appContext.openEventFormModal) {
                        appContext.openEventFormModal('update', raid);
                    }
                };
            } else {
                editBtn.style.display = 'none';
                editBtn.onclick = null;
            }
        }

        const copyIconSvg = `
            <svg class="copy-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
        `;
        const checkIconSvg = `
            <svg class="check-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
        `;

        if (copyLinkBtn) {
            copyLinkBtn.classList.remove('copied');
            copyLinkBtn.innerHTML = copyIconSvg;
            copyLinkBtn.onclick = () => {
                const raidUrl = getRaidShareUrl(raid);
                navigator.clipboard.writeText(raidUrl).then(() => {
                    copyLinkBtn.classList.add('copied');
                    copyLinkBtn.innerHTML = checkIconSvg;
                    setTimeout(() => {
                        copyLinkBtn.classList.remove('copied');
                        copyLinkBtn.innerHTML = copyIconSvg;
                    }, 2000);
                }).catch(err => console.error('Failed to copy link: ', err));
            };
        }

        if (titleEl) {
            titleEl.textContent = raid.title;
        }

        if (badgesEl) {
            badgesEl.innerHTML = '';
            if (raid.Type) {
                const typeTag = document.createElement('span');
                typeTag.className = 'raid-type-tag';
                typeTag.textContent = raid.Type;
                badgesEl.appendChild(typeTag);
            }
            badgesEl.appendChild(createVenueBadge(raid));
        }

        if (descEl) {
            descEl.textContent = raid.details || '';
        }

        if (infoGroupEl) {
            infoGroupEl.innerHTML = '';
            infoGroupEl.appendChild(createInfoItem('Venue', raid.venue));
            infoGroupEl.appendChild(createInfoItem('Fees', raid.fee));

            if (raid.RegEndDate) {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const regDate = new Date(raid.RegEndDate);
                const isValidDate = !isNaN(regDate.getTime());
                let isClosed = false;
                let regText = raid.RegEndDate;

                if (isValidDate) {
                    regDate.setHours(0, 0, 0, 0);
                    isClosed = today > regDate;
                    const formattedRegDate = formatLocalDate(raid.RegEndDate);
                    regText = isClosed ? `${formattedRegDate} (Closed)` : formattedRegDate;
                }

                const regEndItem = createInfoItem('Reg Deadline', regText);
                const valSpan = regEndItem.querySelector('.raid-info-value');
                if (valSpan) {
                    if (isClosed) {
                        valSpan.style.color = 'var(--text-muted)';
                    } else {
                        valSpan.style.color = 'var(--success-color)';
                        valSpan.style.fontWeight = '600';
                    }
                }
                infoGroupEl.appendChild(regEndItem);
            }

            if (raid.subEvents) {
                const subEventsItem = document.createElement('div');
                subEventsItem.className = 'raid-info-item raid-schedule-group';

                const labelSpan = document.createElement('span');
                labelSpan.className = 'raid-info-label';
                labelSpan.textContent = 'Schedule';
                subEventsItem.appendChild(labelSpan);

                const valueSpan = document.createElement('div');
                valueSpan.className = 'raid-info-value';

                if (Array.isArray(raid.subEvents)) {
                    raid.subEvents.forEach(sub => {
                        const subDetailsEl = document.createElement('details');
                        subDetailsEl.className = 'schedule-dropdown';

                        const subSummaryEl = document.createElement('summary');
                        subSummaryEl.className = 'schedule-summary';
                        subSummaryEl.textContent = sub.title;

                        const contentDiv = document.createElement('div');
                        contentDiv.className = 'schedule-dropdown-content raid-sub-events';
                        contentDiv.textContent = sub.details;

                        subDetailsEl.appendChild(subSummaryEl);
                        subDetailsEl.appendChild(contentDiv);
                        valueSpan.appendChild(subDetailsEl);
                    });
                } else {
                    const textSpan = document.createElement('span');
                    textSpan.className = 'raid-sub-events';
                    textSpan.textContent = raid.subEvents;
                    valueSpan.appendChild(textSpan);
                }

                subEventsItem.appendChild(valueSpan);
                infoGroupEl.appendChild(subEventsItem);
            }
        }

        if (linksEl) {
            linksEl.innerHTML = '';
            let raidLinks = raid.links ? Object.assign({}, raid.links) : {};
            if (!raidLinks.notes && eventNotesData && Array.isArray(eventNotesData)) {
                const matchingNote = eventNotesData.find(n => n.raidNum === raid.Raid_Num && n.file);
                if (matchingNote) {
                    raidLinks.notes = matchingNote.file;
                }
            }

            if (Object.keys(raidLinks).length > 0) {
                linksEl.style.display = 'flex';
                Object.entries(raidLinks).forEach(([linkName, url]) => {
                    const anchor = document.createElement('a');
                    anchor.className = 'raid-link';

                    if (linkName.toLowerCase() === 'notes') {
                        const safeNotesPath = sanitizeUrl(url, { allowRelative: true });
                        anchor.href = safeNotesPath === '#' ? '#' : `render.html?file=${encodeURIComponent(safeNotesPath)}`;
                        anchor.innerHTML = `
                            <span>View Notes</span>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                <polyline points="14 2 14 8 20 8"></polyline>
                                <line x1="16" y1="13" x2="8" y2="13"></line>
                                <line x1="16" y1="17" x2="8" y2="17"></line>
                                <polyline points="10 9 9 9 8 9"></polyline>
                            </svg>
                        `;
                    } else {
                        const safeHref = sanitizeUrl(url, { allowRelative: false });
                        anchor.href = safeHref;
                        anchor.target = '_blank';
                        anchor.rel = 'noopener noreferrer';
                        anchor.innerHTML = `
                            <span>${escapeHTML(linkName)}</span>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                <line x1="7" y1="17" x2="17" y2="7"></line>
                                <polyline points="7 7 17 7 17 17"></polyline>
                            </svg>
                        `;
                    }
                    linksEl.appendChild(anchor);
                });
            } else {
                linksEl.style.display = 'none';
            }
        }

        if (copyContentBtn) {
            copyContentBtn.classList.remove('copied');
            copyContentBtn.innerHTML = `${copyIconSvg}<span>Copy Details</span>`;
            copyContentBtn.onclick = () => {
                const formattedText = formatRaidCardText(raid);
                navigator.clipboard.writeText(formattedText).then(() => {
                    copyContentBtn.classList.add('copied');
                    copyContentBtn.innerHTML = `${checkIconSvg}<span>Copied!</span>`;
                    setTimeout(() => {
                        copyContentBtn.classList.remove('copied');
                        copyContentBtn.innerHTML = `${copyIconSvg}<span>Copy Details</span>`;
                    }, 2000);
                }).catch(err => console.error('Failed to copy card contents: ', err));
            };
        }

        const addWriteupBtn = document.getElementById('raid-modal-add-writeup-btn');
        if (addWriteupBtn) {
            addWriteupBtn.onclick = () => {
                closeRaidDetailsModal();
                if (appContext.openWriteupCmsModal) {
                    appContext.openWriteupCmsModal(raid.Raid_Num);
                }
            };
        }

        const viewWriteupsLink = document.getElementById('raid-modal-view-writeups-link');
        if (viewWriteupsLink) {
            const raidWriteups = getWriteupsByRaid()[raid.Raid_Num] || [];
            if (raidWriteups.length > 0) {
                viewWriteupsLink.href = `writeups.html?raid=${encodeURIComponent(raid.Raid_Num)}`;
                viewWriteupsLink.innerHTML = `<span>View Writeups (${raidWriteups.length})</span>`;
                viewWriteupsLink.style.display = 'inline-flex';
            } else {
                viewWriteupsLink.style.display = 'none';
            }
        }

        if (modalBodyEl) {
            modalBodyEl.scrollTop = 0;
        }

        // Measure target centered rect and compute FLIP transform from source card
        modalContent.style.transition = 'none';
        modalContent.style.transform = 'none';
        modalContent.style.opacity = '1';
        modal.classList.add('measuring');
        modal.setAttribute('aria-hidden', 'false');

        const targetRect = modalContent.getBoundingClientRect();
        const cardEl = sourceCardEl || document.getElementById(`raid-card-${raid.Raid_Num}`);
        if (cardEl && targetRect.width > 0 && targetRect.height > 0) {
            const sourceRect = cardEl.getBoundingClientRect();
            const dx = (sourceRect.left + sourceRect.width / 2) - (targetRect.left + targetRect.width / 2);
            const dy = (sourceRect.top + sourceRect.height / 2) - (targetRect.top + targetRect.height / 2);
            const sx = Math.max(0.2, sourceRect.width / targetRect.width);
            const sy = Math.max(0.2, sourceRect.height / targetRect.height);
            modalContent.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
            modalContent.style.opacity = '0.35';
            void modalContent.offsetWidth;
        } else {
            modalContent.style.transform = 'scale(0.92) translateY(20px)';
            modalContent.style.opacity = '0';
            void modalContent.offsetWidth;
        }

        modal.classList.remove('measuring');
        document.body.style.overflow = 'hidden';

        requestAnimationFrame(() => {
            modalContent.style.transition = '';
            modalContent.style.transform = '';
            modalContent.style.opacity = '';
            modal.classList.add('open');
        });
    }

    function closeRaidDetailsModal() {
        const modal = document.getElementById('raid-details-modal');
        if (!modal) return;
        if (!modal.classList.contains('open') && !modal.classList.contains('measuring')) return;

        const modalContent = modal.querySelector('.raid-details-modal-content');
        if (!modalContent) return;

        if (activeRaidModalCloseTimer) {
            clearTimeout(activeRaidModalCloseTimer);
            activeRaidModalCloseTimer = null;
        }

        const sourceCardEl = activeRaidModalNum ? document.getElementById(`raid-card-${activeRaidModalNum}`) : null;
        const targetRect = modalContent.getBoundingClientRect();

        modal.classList.remove('open', 'measuring');
        modal.classList.add('closing');

        if (sourceCardEl && document.body.contains(sourceCardEl) && targetRect.width > 0 && targetRect.height > 0) {
            const sourceRect = sourceCardEl.getBoundingClientRect();
            if (sourceRect.width > 0 && sourceRect.height > 0) {
                const dx = (sourceRect.left + sourceRect.width / 2) - (targetRect.left + targetRect.width / 2);
                const dy = (sourceRect.top + sourceRect.height / 2) - (targetRect.top + targetRect.height / 2);
                const sx = Math.max(0.18, sourceRect.width / targetRect.width);
                const sy = Math.max(0.18, sourceRect.height / targetRect.height);
                modalContent.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
                modalContent.style.opacity = '0';
            } else {
                modalContent.style.transform = 'scale(0.88) translateY(16px)';
                modalContent.style.opacity = '0';
            }
        } else {
            modalContent.style.transform = 'scale(0.88) translateY(16px)';
            modalContent.style.opacity = '0';
        }

        const finishClose = () => {
            if (activeRaidModalCloseTimer) {
                clearTimeout(activeRaidModalCloseTimer);
                activeRaidModalCloseTimer = null;
            }
            modal.classList.remove('closing');
            modal.setAttribute('aria-hidden', 'true');
            modalContent.style.transition = '';
            modalContent.style.transform = '';
            modalContent.style.opacity = '';
            activeRaidModalNum = null;

            const anyOpen = document.querySelectorAll('.custom-modal.open, .calendar-modal.open');
            if (anyOpen.length === 0) {
                document.body.style.overflow = '';
            }
        };

        const onTransitionEnd = (e) => {
            if (e.target !== modalContent || e.propertyName !== 'transform') return;
            modalContent.removeEventListener('transitionend', onTransitionEnd);
            finishClose();
        };
        modalContent.addEventListener('transitionend', onTransitionEnd);
        activeRaidModalCloseTimer = setTimeout(() => {
            modalContent.removeEventListener('transitionend', onTransitionEnd);
            finishClose();
        }, 420);
    }

    function renderRaids(raids) {
        if (!raidsContainer) raidsContainer = document.getElementById('raids-container');
        if (!raidsContainer) return;

        // Preserve active highlight state across re-renders
        const highlightedCard = raidsContainer.querySelector('.raid-card.highlighted');
        const highlightedCardId = highlightedCard ? highlightedCard.id : null;

        // Clear skeleton loader elements
        raidsContainer.innerHTML = '';

        if (!raids || raids.length === 0) {
            raidsContainer.innerHTML = `
                <div class="error-banner">
                    <p>No past raids recorded yet. Assemble your team and map out the first raid!</p>
                </div>`;
            return;
        }

        raids.forEach(raid => {
            // Wrapper div for card + protruding copy-link button
            const cardWrapper = document.createElement('div');
            cardWrapper.className = 'raid-card-wrapper';

            // Create Compact Raid Card Element (expands into modal on click)
            const card = document.createElement('div');
            card.className = 'raid-card parent-raid-card';
            card.id = `raid-card-${raid.Raid_Num}`;

            // Restore active highlight seamlessly at current elapsed frame if re-rendered mid-pulse
            if (highlightedCardId === card.id && activeHighlightState.raidNum === raid.Raid_Num && activeHighlightTimeout) {
                const elapsed = Math.max(0, Date.now() - activeHighlightState.startedAt);
                if (elapsed < activeHighlightState.durationMs) {
                    card.style.animationDelay = `-${elapsed}ms`;
                    card.classList.add('highlighted');
                    const onRestoreAnimationEnd = (e) => {
                        if (e.target !== card || e.animationName !== 'highlightPulse') return;
                        card.removeEventListener('animationend', onRestoreAnimationEnd);
                        stopHighlightAnimation(card);
                    };
                    card.addEventListener('animationend', onRestoreAnimationEnd);
                    clearTimeout(activeHighlightTimeout);
                    activeHighlightTimeout = setTimeout(() => {
                        stopHighlightAnimation(card);
                    }, Math.max(50, 2200 - elapsed));
                }
            }

            // Create Summary Header Element
            const summaryEl = document.createElement('div');
            summaryEl.className = 'parent-raid-summary';
            summaryEl.addEventListener('click', () => {
                if (card.classList.contains('highlighted')) {
                    stopHighlightAnimation(card);
                }
                openRaidDetailsModal(raid, card);
            });

            // Meta Section
            const metaDiv = document.createElement('div');
            metaDiv.className = 'raid-meta';

            // Dynamically check and update Status from Future to Past if the date has passed
            if (raid.endDate) {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const checkDate = new Date(raid.endDate);
                checkDate.setHours(0, 0, 0, 0);
                if (today > checkDate) {
                    raid.Status = "Past";
                }
            }

            const statusText = raid.Status || "Future";
            const statusClass = statusText.toLowerCase() === 'future' ? 'status-future' : 'status-past';

            metaDiv.innerHTML = `
                <div class="raid-date-wrapper">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                    <span>${escapeHTML(raid.dateRange)}</span>
                </div>
                <div class="raid-meta-right">
                    <span class="status-badge ${statusClass}">${escapeHTML(statusText)}</span>
                </div>
            `;

            // If user is logged in, append Suggest Edit button next to status badge
            if (appContext.getCurrentUser()) {
                const metaRight = metaDiv.querySelector('.raid-meta-right');
                if (metaRight) {
                    const editBtn = document.createElement('span');
                    editBtn.className = 'raid-edit-suggest-btn';
                    editBtn.innerHTML = `
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                        </svg>
                        <span>Edit</span>
                    `;
                    editBtn.title = `Propose an update for Raid #${raid.Raid_Num}`;
                    editBtn.setAttribute('aria-label', `Propose update for Raid #${raid.Raid_Num}`);
                    editBtn.addEventListener('click', (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (appContext.openEventFormModal) {
                            appContext.openEventFormModal('update', raid);
                        }
                    });
                    metaRight.insertBefore(editBtn, metaRight.firstChild);
                }
            }

            // Protruding Copy Link Button at top-right corner of card
            const copyBtn = createCopyLinkButton(
                () => getRaidShareUrl(raid),
                'Copy link to this raid'
            );

            summaryEl.appendChild(metaDiv);

            // Title Row with Expand Icon
            const titleRow = document.createElement('div');
            titleRow.className = 'parent-raid-title-row';

            const titleEl = document.createElement('h3');
            titleEl.className = 'raid-title';
            titleEl.textContent = raid.title;

            // Make title selectable without triggering modal open on selection/drag/double-click
            let titleClickTimeout = null;
            let isDraggingTitle = false;
            let titleStartX = 0;
            let titleStartY = 0;

            titleEl.addEventListener('mousedown', (e) => {
                titleStartX = e.clientX;
                titleStartY = e.clientY;
                isDraggingTitle = false;
            });

            titleEl.addEventListener('mousemove', (e) => {
                if (Math.hypot(e.clientX - titleStartX, e.clientY - titleStartY) > 5) {
                    isDraggingTitle = true;
                }
            });

            titleEl.addEventListener('click', (e) => {
                e.stopPropagation();

                if (card.classList.contains('highlighted')) {
                    stopHighlightAnimation(card);
                }

                const hasSelection = window.getSelection() && window.getSelection().toString().trim().length > 0;
                if (isDraggingTitle || hasSelection || e.detail > 1) {
                    if (titleClickTimeout) {
                        clearTimeout(titleClickTimeout);
                        titleClickTimeout = null;
                    }
                    return;
                }

                if (titleClickTimeout) {
                    clearTimeout(titleClickTimeout);
                    titleClickTimeout = null;
                    return;
                }

                // Single click without drag or text selection - opens expanded raid modal
                titleClickTimeout = setTimeout(() => {
                    titleClickTimeout = null;
                    const currentSelection = window.getSelection() && window.getSelection().toString().trim().length > 0;
                    if (!currentSelection) {
                        openRaidDetailsModal(raid, card);
                    }
                }, 220);
            });

            titleRow.appendChild(titleEl);

            const expandBtn = document.createElement('button');
            expandBtn.type = 'button';
            expandBtn.className = 'raid-expand-btn';
            expandBtn.title = 'Expand raid details';
            expandBtn.setAttribute('aria-label', `Expand details for ${raid.title}`);
            expandBtn.innerHTML = `
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="15 3 21 3 21 9"></polyline>
                    <polyline points="9 21 3 21 3 15"></polyline>
                    <line x1="21" y1="3" x2="14" y2="10"></line>
                    <line x1="3" y1="21" x2="10" y2="14"></line>
                </svg>
            `;
            expandBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (card.classList.contains('highlighted')) {
                    stopHighlightAnimation(card);
                }
                openRaidDetailsModal(raid, card);
            });
            titleRow.appendChild(expandBtn);

            summaryEl.appendChild(titleRow);

            // Event Type Tag (Displayed below title)
            if (raid.Type) {
                const typeTag = document.createElement('span');
                typeTag.className = 'raid-type-tag';
                typeTag.textContent = raid.Type;
                summaryEl.appendChild(typeTag);
            }

            // Venue Location Badge (Bottom-Right Corner of card summary)
            summaryEl.appendChild(createVenueBadge(raid));

            card.appendChild(summaryEl);

            // Append Card inside its wrapper, then protruding copy-link button on top, then wrapper to container
            cardWrapper.appendChild(card);
            cardWrapper.appendChild(copyBtn);
            raidsContainer.appendChild(cardWrapper);
        });

        // Check for pending raid scroll
        if (pendingRaidScroll) {
            scrollToRaid(pendingRaidScroll);
            pendingRaidScroll = null;
        }
    }

    function createInfoItem(label, value) {
        const itemDiv = document.createElement('div');
        itemDiv.className = 'raid-info-item';

        const labelSpan = document.createElement('span');
        labelSpan.className = 'raid-info-label';
        labelSpan.textContent = label;

        const valueSpan = document.createElement('span');
        valueSpan.className = 'raid-info-value';
        valueSpan.textContent = value;

        itemDiv.appendChild(labelSpan);
        itemDiv.appendChild(valueSpan);
        return itemDiv;
    }

    function renderErrorBanner(errorMessage) {
        if (!raidsContainer) raidsContainer = document.getElementById('raids-container');
        if (!raidsContainer) return;
        raidsContainer.innerHTML = `
            <div class="error-banner">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom: 1rem;">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="8" x2="12" y2="12"></line>
                    <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                <h3>Failed to Load Raids</h3>
                <p>We encountered an issue while loading the past campaigns: "${escapeHTML(errorMessage)}".</p>
                <button onclick="window.location.reload()" style="margin-top: 1rem; padding: 0.5rem 1.25rem; background-color: #ef4444; color: white; border-radius: 8px; font-weight: 600;">Retry</button>
            </div>
        `;
    }

    /* ==========================================================================
       #raids Page: Campaign Calendar Controller
       ========================================================================== */
    function initCalendar() {
        const openCalendarBtn = document.getElementById('open-calendar-btn');
        const floatingCalendarBtn = document.getElementById('floating-calendar-btn');
        const floatingPastRaidsBtn = document.getElementById('floating-past-raids-btn');
        const closeCalendarBtn = document.getElementById('close-calendar-btn');
        const calendarModal = document.getElementById('calendar-modal');
        const calendarBackdrop = document.getElementById('calendar-modal-backdrop');
        const calendarMonthYear = document.getElementById('calendar-month-year');
        const calendarDays = document.getElementById('calendar-days');
        const prevMonthBtn = document.getElementById('prev-month-btn');
        const nextMonthBtn = document.getElementById('next-month-btn');

        const dayEventsOverlay = document.getElementById('day-events-overlay');
        const overlayDateLabel = document.getElementById('overlay-date-label');
        const overlayEventsList = document.getElementById('overlay-events-list');
        const closeOverlayBtn = document.getElementById('close-overlay-btn');

        // State for currently displayed calendar month (Defaults to Current Month & Year)
        const currentCalendarDate = new Date();
        let calendarYear = currentCalendarDate.getFullYear();
        let calendarMonth = currentCalendarDate.getMonth(); // 0-indexed

        // Expose renderCalendarGrid globally so data updates can refresh calendar
        window.renderCalendarGrid = () => {
            renderCalendarGrid();
        };

        if (!openCalendarBtn || !calendarModal) return;

        // State variables for routing page & scroll states
        let isRaidsActive = false;
        let isStaticBtnScrolledAway = false;

        const updateFloatingBtnVisibility = () => {
            if (isRaidsActive && isStaticBtnScrolledAway) {
                if (floatingCalendarBtn) floatingCalendarBtn.classList.add('show');
                if (floatingPastRaidsBtn) floatingPastRaidsBtn.classList.add('show');
            } else {
                if (floatingCalendarBtn) floatingCalendarBtn.classList.remove('show');
                if (floatingPastRaidsBtn) floatingPastRaidsBtn.classList.remove('show');
            }
        };

        // Window hook to enable/disable floating button from the router
        window.enableFloatingCalendarBtn = (active) => {
            isRaidsActive = active;
            updateFloatingBtnVisibility();
        };

        // Floating button observer: trigger floating style when static container scrolls out of view
        const calendarBtnContainer = document.querySelector('.calendar-btn-container');
        if (calendarBtnContainer) {
            const observer = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    isStaticBtnScrolledAway = !entry.isIntersecting && entry.boundingClientRect.top < 0;
                    updateFloatingBtnVisibility();
                });
            }, { threshold: 0 });
            observer.observe(calendarBtnContainer);
        }

        const openModalWithData = () => {
            // Always reset to current month & year when opening the calendar
            const now = new Date();
            calendarYear = now.getFullYear();
            calendarMonth = now.getMonth();

            if (!pastRaidsData) {
                loadPastRaids().then(() => {
                    renderCalendarGrid();
                    openModal();
                });
            } else {
                renderCalendarGrid();
                openModal();
            }
        };

        // Open modal
        openCalendarBtn.addEventListener('click', openModalWithData);
        if (floatingCalendarBtn) {
            floatingCalendarBtn.addEventListener('click', openModalWithData);
        }

        // Close modal
        closeCalendarBtn.addEventListener('click', closeModal);
        if (calendarBackdrop) {
            calendarBackdrop.addEventListener('click', closeModal);
        }

        // Prev/Next month navigation
        prevMonthBtn.addEventListener('click', () => {
            calendarMonth--;
            if (calendarMonth < 0) {
                calendarMonth = 11;
                calendarYear--;
            }
            renderCalendarGrid();
        });

        nextMonthBtn.addEventListener('click', () => {
            calendarMonth++;
            if (calendarMonth > 11) {
                calendarMonth = 0;
                calendarYear++;
            }
            renderCalendarGrid();
        });

        // Close events overlay
        closeOverlayBtn.addEventListener('click', closeOverlay);

        function openModal() {
            calendarModal.classList.add('open');
            calendarModal.setAttribute('aria-hidden', 'false');
        }

        function closeModal() {
            calendarModal.classList.remove('open');
            calendarModal.setAttribute('aria-hidden', 'true');
            closeOverlay();
        }

        // Export closeModal to window scope so routing can trigger it
        window.closeCalendarModal = closeModal;

        function closeOverlay() {
            dayEventsOverlay.classList.remove('open');
        }

        // Helper: timezone-safe local date parser
        function parseLocalDate(dateStr) {
            if (!dateStr) return null;
            const parts = dateStr.split('-');
            if (parts.length !== 3) return null;
            return {
                year: parseInt(parts[0], 10),
                month: parseInt(parts[1], 10) - 1, // 0-indexed
                day: parseInt(parts[2], 10)
            };
        }

        function renderCalendarGrid() {
            calendarDays.innerHTML = '';
            closeOverlay();

            // Month names
            const monthNames = [
                'January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December'
            ];
            calendarMonthYear.textContent = `${monthNames[calendarMonth]} ${calendarYear}`;

            // First day of the month (0 = Sun, 1 = Mon, ..., 6 = Sat)
            const firstDayIndex = new Date(calendarYear, calendarMonth, 1).getDay();

            // Last day of the month
            const lastDay = new Date(calendarYear, calendarMonth + 1, 0).getDate();

            // Today's date info for today highlighting
            const today = new Date();
            const isCurrentMonthYear = today.getFullYear() === calendarYear && today.getMonth() === calendarMonth;

            // Render empty cells for padding before the 1st of the month
            for (let i = 0; i < firstDayIndex; i++) {
                const emptyCell = document.createElement('div');
                emptyCell.className = 'calendar-day empty';
                calendarDays.appendChild(emptyCell);
            }

            // Group raids by day for this month and year
            const eventsByDay = {};
            if (pastRaidsData) {
                pastRaidsData.forEach(raid => {
                    const parsed = parseLocalDate(raid.startDate);
                    if (parsed && parsed.year === calendarYear && parsed.month === calendarMonth) {
                        if (!eventsByDay[parsed.day]) {
                            eventsByDay[parsed.day] = [];
                        }
                        eventsByDay[parsed.day].push(raid);
                    }
                });
            }

            // Render day cells
            for (let day = 1; day <= lastDay; day++) {
                const dayCell = document.createElement('div');
                dayCell.className = 'calendar-day';
                dayCell.textContent = day;

                // Today highlighting
                if (isCurrentMonthYear && today.getDate() === day) {
                    dayCell.classList.add('today');
                }

                // Check if any events fall on this day
                const dayEvents = eventsByDay[day];
                if (dayEvents && dayEvents.length > 0) {
                    dayCell.classList.add('highlighted');
                    dayCell.setAttribute('role', 'button');
                    dayCell.setAttribute('tabindex', '0');

                    // Gray out date cell if ALL events on this date are past raids
                    const allPastEvents = dayEvents.every(raid => isPastRaid(raid));
                    if (allPastEvents) {
                        dayCell.classList.add('past-only');
                    }

                    // If 2 or more events overlap, render badge count
                    if (dayEvents.length >= 2) {
                        const badge = document.createElement('span');
                        badge.className = 'event-count-badge';
                        badge.textContent = dayEvents.length;
                        dayCell.appendChild(badge);
                    }

                    // Click handler
                    dayCell.addEventListener('click', (e) => {
                        e.stopPropagation();
                        showDayEvents(day, monthNames[calendarMonth], dayEvents);
                    });

                    // Keyboard access
                    dayCell.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            showDayEvents(day, monthNames[calendarMonth], dayEvents);
                        }
                    });
                }

                calendarDays.appendChild(dayCell);
            }

            // Pad the rest of the grid if necessary to maintain exact row heights/alignment
            const totalCells = firstDayIndex + lastDay;
            const remaining = 42 - totalCells; // 6 rows * 7 columns = 42 cells total
            for (let i = 0; i < remaining; i++) {
                const emptyCell = document.createElement('div');
                emptyCell.className = 'calendar-day empty';
                calendarDays.appendChild(emptyCell);
            }
        }

        function showDayEvents(day, monthName, events) {
            overlayDateLabel.textContent = `Events on ${day} ${monthName} ${calendarYear}`;
            overlayEventsList.innerHTML = '';

            events.forEach(raid => {
                const eventItem = document.createElement('button');
                eventItem.className = 'overlay-event-item';
                eventItem.setAttribute('aria-label', `Navigate to ${raid.title}`);

                eventItem.innerHTML = `
                    <span class="overlay-event-title">${escapeHTML(raid.title)}</span>
                    <span class="overlay-event-link-icon">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="7" y1="17" x2="17" y2="7"></line>
                            <polyline points="7 7 17 7 17 17"></polyline>
                        </svg>
                    </span>
                `;

                eventItem.addEventListener('click', () => {
                    closeModal();
                    window.location.hash = `#raid-${raid.Raid_Num}`;
                });

                overlayEventsList.appendChild(eventItem);
            });

            dayEventsOverlay.classList.add('open');
        }
    }

    /* ==========================================================================
       #raids Page: Event Type Dropdown Filter Controls
       ========================================================================== */
    function initDropdownFilter() {
        const filterContainer = document.getElementById('event-type-filter-container');
        if (!filterContainer) return;
        const filterBtn = document.getElementById('filter-type-btn');
        const filterBtnText = document.getElementById('filter-btn-text');
        const dropdownMenu = filterContainer.querySelector('.dropdown-menu');
        const dropdownItems = filterContainer.querySelectorAll('.dropdown-item');

        if (!filterBtn || !dropdownMenu) return;

        // Toggle dropdown open/close
        filterBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = filterContainer.classList.toggle('open');
            dropdownMenu.classList.toggle('show');
            filterBtn.setAttribute('aria-expanded', isOpen);
        });

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!filterContainer.contains(e.target)) {
                filterContainer.classList.remove('open');
                dropdownMenu.classList.remove('show');
                filterBtn.setAttribute('aria-expanded', 'false');
            }
        });

        // Dropdown options selection
        dropdownItems.forEach(item => {
            item.addEventListener('click', (e) => {
                e.stopPropagation();

                // Update active state in UI
                dropdownItems.forEach(i => {
                    i.classList.remove('active');
                    i.setAttribute('aria-selected', 'false');
                });
                item.classList.add('active');
                item.setAttribute('aria-selected', 'true');

                // Update trigger button label
                const selectedVal = item.getAttribute('data-value');
                const selectedText = item.textContent;

                if (selectedVal === 'all') {
                    filterBtnText.textContent = 'All Types';
                } else {
                    filterBtnText.textContent = selectedText;
                }

                // Close dropdown
                filterContainer.classList.remove('open');
                dropdownMenu.classList.remove('show');
                filterBtn.setAttribute('aria-expanded', 'false');

                // Trigger filter and render
                currentFilterType = selectedVal;
                filterAndRenderRaids();
            });
        });
    }

    function resetTypeFilter() {
        currentFilterType = 'all';
        const filterContainer = document.getElementById('event-type-filter-container');
        if (!filterContainer) return;

        const filterBtnText = document.getElementById('filter-btn-text');
        if (filterBtnText) {
            filterBtnText.textContent = 'All Types';
        }

        const filterBtn = document.getElementById('filter-type-btn');
        if (filterBtn) {
            filterBtn.setAttribute('aria-expanded', 'false');
        }

        const dropdownMenu = filterContainer.querySelector('.dropdown-menu');
        if (dropdownMenu) {
            dropdownMenu.classList.remove('show');
        }
        filterContainer.classList.remove('open');

        const dropdownItems = filterContainer.querySelectorAll('.dropdown-item');
        dropdownItems.forEach(item => {
            if (item.getAttribute('data-value') === 'all') {
                item.classList.add('active');
                item.setAttribute('aria-selected', 'true');
            } else {
                item.classList.remove('active');
                item.setAttribute('aria-selected', 'false');
            }
        });

        filterAndRenderRaids();
    }

    /* ==========================================================================
       #raids Page: Past Raids Toggle Controls
       ========================================================================== */
    function updatePastRaidsToggleUI() {
        const toggleBtns = document.querySelectorAll('#toggle-past-raids-btn, #floating-past-raids-btn');
        const toggleText = document.getElementById('toggle-past-raids-text');

        toggleBtns.forEach(btn => {
            if (showPastRaids) {
                btn.classList.add('active');
                btn.setAttribute('aria-pressed', 'true');
                const svg = btn.querySelector('svg');
                if (svg) {
                    svg.innerHTML = `
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                        <line x1="1" y1="1" x2="23" y2="23"></line>
                    `;
                }
            } else {
                btn.classList.remove('active');
                btn.setAttribute('aria-pressed', 'false');
                const svg = btn.querySelector('svg');
                if (svg) {
                    svg.innerHTML = `
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                        <circle cx="12" cy="12" r="3"></circle>
                    `;
                }
            }
        });

        if (toggleText) {
            toggleText.textContent = showPastRaids ? 'Hide Past Raids' : 'Unhide Past Raids';
        }
    }

    function initPastRaidsToggle() {
        const toggleBtns = document.querySelectorAll('#toggle-past-raids-btn, #floating-past-raids-btn');
        toggleBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                showPastRaids = !showPastRaids;
                updatePastRaidsToggleUI();
                filterAndRenderRaids();
            });
        });
    }

    /* ==========================================================================
       #raids & #notes Pages: Dataset Download Helpers
       ========================================================================== */
    function triggerJsonDownload(filename, jsonText) {
        const blob = new Blob([jsonText], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function downloadRaidsJsonFile() {
        if (pastRaidsData && pastRaidsData.length > 0) {
            triggerJsonDownload('raids.json', appContext.generateUpdatedRaidsJson());
        } else {
            fetch('raids.json')
                .then(r => r.json())
                .then(data => {
                    pastRaidsData = data;
                    triggerJsonDownload('raids.json', JSON.stringify(data, null, 2));
                })
                .catch(err => {
                    console.error('Download error:', err);
                    alert('Could not download raids.json: ' + err.message);
                });
        }
    }

    function downloadNotesJsonFile() {
        if (eventNotesData && eventNotesData.length > 0) {
            triggerJsonDownload('notes.json', JSON.stringify(eventNotesData, null, 2));
        } else {
            fetch('notes.json')
                .then(res => res.text())
                .then(text => triggerJsonDownload('notes.json', text))
                .catch(err => {
                    console.error('Download error:', err);
                    alert('Could not download notes.json: ' + err.message);
                });
        }
    }

    /* ==========================================================================
       #teams Page: Load, Filter & Render Teams by Event Type
       ========================================================================== */
    async function loadTeams(options = {}) {
        const forceFresh = Boolean(options && options.forceFresh);
        if (isTeamsLoading && !forceFresh) return;
        isTeamsLoading = true;

        try {
            const response = await fetch('teams.json', { cache: forceFresh ? 'no-cache' : 'default' });
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            teamsRawPayload = data;
            if (Array.isArray(data)) {
                teamsSocialLinks = {};
                teamsDetailsMap = {};
                teamsData = data;
            } else if (data && typeof data === 'object') {
                teamsSocialLinks = (data.Social && typeof data.Social === 'object' && !Array.isArray(data.Social))
                    ? data.Social
                    : {};
                teamsDetailsMap = (data.details && typeof data.details === 'object' && !Array.isArray(data.details))
                    ? data.details
                    : {};
                teamsData = Array.isArray(data.categories) ? data.categories : [];
            } else {
                teamsSocialLinks = {};
                teamsDetailsMap = {};
                teamsData = [];
            }
            populateTeamsCategoryMenu();
            renderTeams();
        } catch (error) {
            console.error('Error loading teams.json:', error);
            if (teamsContainer) {
                teamsContainer.innerHTML = `
                    <div class="team-empty-card">
                        <h3>Unable to load teams directory</h3>
                        <p>Please check that <code>teams.json</code> is accessible and valid JSON.</p>
                    </div>
                `;
            }
        } finally {
            isTeamsLoading = false;
        }
    }

    function populateTeamsCategoryMenu() {
        const menu = document.getElementById('teams-filter-menu');
        if (!menu || !Array.isArray(teamsData)) return;

        const categories = teamsData
            .map(entry => (entry && typeof entry.category === 'string' ? entry.category.trim() : ''))
            .filter(Boolean);

        const itemsHtml = [
            `<li><button class="dropdown-item ${currentTeamsCategory === 'all' ? 'active' : ''}" data-value="all" role="option" aria-selected="${currentTeamsCategory === 'all'}">All Categories</button></li>`,
            ...categories.map(cat => {
                const isActive = currentTeamsCategory === cat;
                return `<li><button class="dropdown-item ${isActive ? 'active' : ''}" data-value="${escapeHTML(cat)}" role="option" aria-selected="${isActive}">${escapeHTML(cat)}</button></li>`;
            })
        ].join('');

        menu.innerHTML = itemsHtml;

        const btnText = document.getElementById('teams-filter-btn-text');
        const container = document.getElementById('teams-category-filter-container');
        const btn = document.getElementById('teams-filter-btn');

        menu.querySelectorAll('.dropdown-item').forEach(item => {
            item.addEventListener('click', (e) => {
                e.stopPropagation();
                const value = item.getAttribute('data-value') || 'all';
                currentTeamsCategory = value;
                menu.querySelectorAll('.dropdown-item').forEach(el => {
                    el.classList.remove('active');
                    el.setAttribute('aria-selected', 'false');
                });
                item.classList.add('active');
                item.setAttribute('aria-selected', 'true');
                if (btnText) btnText.textContent = value === 'all' ? 'All Categories' : value;
                if (container) container.classList.remove('open');
                menu.classList.remove('show');
                if (btn) btn.setAttribute('aria-expanded', 'false');
                renderTeams();
            });
        });
    }

    function lookupMemberMeta(map, name) {
        if (!name || typeof name !== 'string' || !map) return '';
        const trimmed = name.trim();
        if (!trimmed) return '';
        if (typeof map[trimmed] === 'string' && map[trimmed].trim()) {
            return map[trimmed].trim();
        }
        const lower = trimmed.toLowerCase();
        for (const [key, value] of Object.entries(map)) {
            if (key.trim().toLowerCase() === lower && typeof value === 'string' && value.trim()) {
                return value.trim();
            }
        }
        return '';
    }

    function getSocialLinkForMember(name) {
        return lookupMemberMeta(teamsSocialLinks, name);
    }

    function getDetailsForMember(member) {
        if (member && typeof member.details === 'string' && member.details.trim()) {
            return member.details.trim();
        }
        if (member && typeof member.interests === 'string' && member.interests.trim()) {
            return member.interests.trim();
        }
        return lookupMemberMeta(teamsDetailsMap, member && member.name);
    }

    function memberMatchesSearch(member, categoryName, query) {
        if (!query) return true;
        const resolvedDetails = getDetailsForMember(member);
        const fields = [
            categoryName,
            member && member.name,
            member && member.role,
            member && member.handle,
            resolvedDetails,
            member && member.note
        ];
        return fields.some(val => typeof val === 'string' && val.toLowerCase().includes(query));
    }

    function renderTeamMember(member) {
        const rawName = (member && member.name) ? member.name : 'Unnamed Raider';
        const name = escapeHTML(rawName);
        const role = (member && member.role) ? escapeHTML(member.role) : '';
        const handle = (member && member.handle) ? escapeHTML(member.handle) : '';
        const details = escapeHTML(getDetailsForMember(member));
        const rawContact = (member && typeof member.contact === 'string' && member.contact.trim())
            ? member.contact.trim()
            : getSocialLinkForMember(rawName);
        const safeContact = rawContact ? sanitizeUrl(rawContact, { allowRelative: false }) : '#';
        const hasContact = safeContact !== '#';

        const metaParts = [];
        if (handle) metaParts.push(`<span class="team-member-handle">${handle}</span>`);
        if (details) metaParts.push(`<span class="team-member-details">${details}</span>`);

        return `
            <li class="team-member-item">
                <div class="team-member-main">
                    <div class="team-member-header">
                        <span class="team-member-name">${name}</span>
                        ${role ? `<span class="team-member-role">${role}</span>` : ''}
                    </div>
                    ${metaParts.length > 0 ? `<div class="team-member-meta">${metaParts.join('')}</div>` : ''}
                </div>
                ${hasContact ? `
                    <a href="${escapeHTML(safeContact)}" class="team-member-contact" target="_blank" rel="noopener noreferrer" aria-label="Contact ${name}">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <line x1="7" y1="17" x2="17" y2="7"></line>
                            <polyline points="7 7 17 7 17 17"></polyline>
                        </svg>
                    </a>
                ` : ''}
            </li>
        `;
    }

    function renderTeams() {
        if (!teamsContainer) {
            teamsContainer = document.getElementById('teams-container');
        }
        if (!teamsContainer || !Array.isArray(teamsData)) return;

        const query = currentTeamsSearch.trim().toLowerCase();

        const filteredGroups = teamsData
            .filter(group => currentTeamsCategory === 'all' || group.category === currentTeamsCategory)
            .map(group => {
                const rawMembers = Array.isArray(group.members) ? group.members : [];
                const categoryMatches = !query || (group.category || '').toLowerCase().includes(query) || (group.description || '').toLowerCase().includes(query);
                const matchedMembers = (query
                    ? (categoryMatches && rawMembers.length === 0 ? [] : rawMembers.filter(m => memberMatchesSearch(m, group.category || '', query)))
                    : rawMembers.slice()
                ).sort((a, b) => String((a && a.name) || '').localeCompare(String((b && b.name) || ''), undefined, { sensitivity: 'base' }));
                const keepGroup = !query || categoryMatches || matchedMembers.length > 0;
                return { group, members: matchedMembers, totalCount: rawMembers.length, keepGroup };
            })
            .filter(item => item.keepGroup)
            .sort((a, b) => a.totalCount - b.totalCount);

        if (filteredGroups.length === 0) {
            teamsContainer.innerHTML = `
                <div class="team-empty-card">
                    <h3>No matching teams or members</h3>
                    <p>Try clearing your search or selecting <strong>All Categories</strong>.</p>
                </div>
            `;
            return;
        }

        teamsContainer.innerHTML = filteredGroups.map(({ group, members, totalCount }) => {
            const category = escapeHTML(group.category || 'Uncategorized');
            const description = escapeHTML(group.description || '');
            const countLabel = query && members.length !== totalCount
                ? `${members.length} / ${totalCount}`
                : `${totalCount} ${totalCount === 1 ? 'Member' : 'Members'}`;

            const membersHtml = members.length > 0
                ? `<ul class="team-members-list">${members.map(renderTeamMember).join('')}</ul>`
                : `<div class="team-empty-state">
                        <span>No members listed yet.</span>
                        <a href="#join" class="team-join-inline">Join to coordinate &rarr;</a>
                   </div>`;

            return `
                <article class="team-card">
                    <div class="team-card-header">
                        <h3 class="team-card-title">${category}</h3>
                        <span class="team-count-badge">${escapeHTML(countLabel)}</span>
                    </div>
                    ${description ? `<p class="team-card-desc">${description}</p>` : ''}
                    ${membersHtml}
                </article>
            `;
        }).join('');
    }

    function initTeamsControls() {
        const container = document.getElementById('teams-category-filter-container');
        const btn = document.getElementById('teams-filter-btn');
        const menu = document.getElementById('teams-filter-menu');
        const searchInput = document.getElementById('teams-search-input');

        if (btn && container && menu) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const isOpen = container.classList.toggle('open');
                menu.classList.toggle('show', isOpen);
                btn.setAttribute('aria-expanded', isOpen);
            });

            document.addEventListener('click', (e) => {
                if (!container.contains(e.target)) {
                    container.classList.remove('open');
                    menu.classList.remove('show');
                    btn.setAttribute('aria-expanded', 'false');
                }
            });
        }

        if (searchInput) {
            searchInput.addEventListener('input', () => {
                currentTeamsSearch = searchInput.value || '';
                renderTeams();
            });
        }
    }

    function downloadTeamsJsonFile() {
        if (teamsRawPayload) {
            triggerJsonDownload('teams.json', JSON.stringify(teamsRawPayload, null, 2));
        } else if (teamsData && teamsData.length > 0) {
            triggerJsonDownload('teams.json', JSON.stringify(teamsData, null, 2));
        } else {
            fetch('teams.json')
                .then(res => res.text())
                .then(text => triggerJsonDownload('teams.json', text))
                .catch(err => {
                    console.error('Download error:', err);
                    alert('Could not download teams.json: ' + err.message);
                });
        }
    }

    function openRaidsJsonGuideModal() {
        if (typeof appContext.openModal === 'function') {
            appContext.openModal('raids-json-guide-modal', { clearStack: true });
        } else {
            const modal = document.getElementById('raids-json-guide-modal');
            if (modal) {
                modal.classList.add('open');
                modal.setAttribute('aria-hidden', 'false');
            }
        }
    }

    function initPageDownloadButtons() {
        const downloadRaidsSectionBtn = document.getElementById('download-raids-json-section-btn');
        if (downloadRaidsSectionBtn) {
            downloadRaidsSectionBtn.addEventListener('click', openRaidsJsonGuideModal);
        }

        const confirmDownloadRaidsBtn = document.getElementById('confirm-download-raids-json-btn');
        if (confirmDownloadRaidsBtn) {
            confirmDownloadRaidsBtn.addEventListener('click', downloadRaidsJsonFile);
        }

        const openPasteJsonBtn = document.getElementById('open-paste-json-proposal-btn');
        if (openPasteJsonBtn) {
            openPasteJsonBtn.addEventListener('click', () => {
                const guideModal = document.getElementById('raids-json-guide-modal');
                if (guideModal) {
                    guideModal.classList.remove('open');
                    guideModal.setAttribute('aria-hidden', 'true');
                }
                if (typeof appContext.openEventFormModal === 'function') {
                    appContext.openEventFormModal('create', null, 'json');
                }
            });
        }

        const copyPromptBtn = document.getElementById('copy-raids-ai-prompt-btn');
        if (copyPromptBtn) {
            copyPromptBtn.addEventListener('click', () => {
                const promptEl = document.getElementById('raids-ai-prompt-text');
                const promptText = promptEl ? promptEl.textContent : '';
                if (!promptText) return;
                const origLabel = copyPromptBtn.textContent;
                const showCopied = () => {
                    copyPromptBtn.textContent = 'Copied!';
                    setTimeout(() => { copyPromptBtn.textContent = origLabel; }, 1800);
                };
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(promptText).then(showCopied).catch(() => {
                        const ta = document.createElement('textarea');
                        ta.value = promptText;
                        document.body.appendChild(ta);
                        ta.select();
                        document.execCommand('copy');
                        document.body.removeChild(ta);
                        showCopied();
                    });
                } else {
                    const ta = document.createElement('textarea');
                    ta.value = promptText;
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand('copy');
                    document.body.removeChild(ta);
                    showCopied();
                }
            });
        }

        const downloadNotesSectionBtn = document.getElementById('download-notes-json-section-btn');
        if (downloadNotesSectionBtn) {
            downloadNotesSectionBtn.addEventListener('click', downloadNotesJsonFile);
        }

        const downloadTeamsSectionBtn = document.getElementById('download-teams-json-section-btn');
        if (downloadTeamsSectionBtn) {
            downloadTeamsSectionBtn.addEventListener('click', downloadTeamsJsonFile);
        }
    }

    function init(context = {}) {
        appContext = Object.assign({}, appContext, context);
        raidsContainer = document.getElementById('raids-container');
        teamsContainer = document.getElementById('teams-container');

        window.loadEventNotes = loadEventNotes;
        window.renderEventNotes = renderEventNotes;

        initCalendar();
        initDropdownFilter();
        initTeamsControls();
        initPastRaidsToggle();
        initPageDownloadButtons();
    }

    return {
        init,
        escapeHTML,
        sanitizeUrl,
        isMissingRelationError,
        getShortTitle,
        formatLocalDate,
        isPastRaid,
        scrollToRaid,
        scrollToNote,
        loadPastRaids,
        filterAndRenderRaids,
        renderRaids,
        openRaidDetailsModal,
        closeRaidDetailsModal,
        loadEventNotes,
        loadEventNotesFromDb,
        renderEventNotes,
        loadEventWriteups,
        loadTeams,
        renderTeams,
        getTeamsData: () => teamsData,
        downloadTeamsJsonFile,
        hasLoadedWriteups: () => hasLoadedWriteups,
        getWriteupsData: () => eventWriteupsData,
        getDbNotesData: () => eventNotesDbData,
        getWriteupsByRaid,
        updatePastRaidsToggleUI,
        resetTypeFilter,
        downloadRaidsJsonFile,
        downloadNotesJsonFile,
        getRaidsData: () => pastRaidsData,
        setRaidsData: (data) => { pastRaidsData = data; },
        getNotesData: () => eventNotesData,
        getShowPastRaids: () => showPastRaids,
        setShowPastRaids: (val) => { showPastRaids = Boolean(val); },
        setPendingRaidScroll: (raidNum) => { pendingRaidScroll = raidNum; },
        setPendingNoteScroll: (noteId) => { pendingNoteScroll = noteId; }
    };
})();
