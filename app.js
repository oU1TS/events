/**
 * UITS Event Raiders - SPA Client Application Controller
 * Author: Antigravity AI & oU1TS Community
 * Language: ES6+ (Vanilla JS)
 */

document.addEventListener('DOMContentLoaded', () => {
    const pages = window.EventRaidersPages;
    const escapeHTML = pages.escapeHTML;
    const sanitizeUrl = pages.sanitizeUrl;
    const isMissingRelationError = pages.isMissingRelationError;

    // Cache UI Selectors
    const appThemeToggle = document.getElementById('theme-toggle');
    const sections = document.querySelectorAll('.section');
    const navLinks = document.querySelectorAll('#main-nav .nav-link');
    const mobileToggle = document.getElementById('mobile-toggle');
    const mainNav = document.getElementById('main-nav');

    // Available SPA Routes
    const validRoutes = ['#home', '#raids', '#notes', '#teams', '#join', '#learn-more'];

    /* ==========================================================================
       1. Theme Management (Light / Dark Mode)
       ========================================================================== */
    function initializeTheme() {
        const storedTheme = localStorage.getItem('theme');

        // System preference default check
        const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;

        if (storedTheme === 'light' || (!storedTheme && prefersLight)) {
            document.body.classList.add('light-theme');
            updateThemeToggleAccessibility(true);
        } else {
            document.body.classList.remove('light-theme');
            updateThemeToggleAccessibility(false);
        }
    }

    function toggleTheme() {
        const isLightThemeActive = document.body.classList.toggle('light-theme');
        localStorage.setItem('theme', isLightThemeActive ? 'light' : 'dark');
        updateThemeToggleAccessibility(isLightThemeActive);
    }

    function updateThemeToggleAccessibility(isLight) {
        appThemeToggle.setAttribute('aria-label', isLight ? 'Switch to Dark Theme' : 'Switch to Light Theme');
    }

    appThemeToggle.addEventListener('click', toggleTheme);

    /* ==========================================================================
       2. SPA Hash Routing
       ========================================================================== */
    function routePage() {
        if (window.closeCalendarModal) {
            window.closeCalendarModal();
        }
        let currentHash = window.location.hash;
        let targetRaidNum = null;
        let targetNoteId = null;

        // Parse hash to see if it's a raid link, e.g., #raid-1
        if (currentHash.startsWith('#raid-')) {
            targetRaidNum = parseInt(currentHash.replace('#raid-', ''), 10);
            currentHash = '#raids';
            pages.resetTypeFilter();
        } else if (currentHash.startsWith('#note-')) {
            targetNoteId = decodeURIComponent(currentHash.slice('#note-'.length));
            currentHash = '#notes';
        }

        // Support backward compatibility for legacy hash
        if (currentHash === '#past-raids') {
            currentHash = '#raids';
            history.replaceState(null, null, currentHash);
        }

        // Default route fallback if hash is empty or invalid
        if (!currentHash || !validRoutes.includes(currentHash)) {
            currentHash = '#home';
            // Silently update hash without triggering another route run
            history.replaceState(null, null, currentHash);
        }

        // 1. Update Active Navigation Links
        navLinks.forEach(link => {
            if (link.getAttribute('href') === currentHash) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        });

        // 2. Switch Section Visibility
        sections.forEach(section => {
            const sectionId = section.getAttribute('id');
            if (`#${sectionId}` === currentHash) {
                section.classList.add('active');
            } else {
                section.classList.remove('active');
            }
        });

        // Recalculate auto-packing bento grids whenever a section becomes visible
        if (window.layoutAutoBentoGrids) {
            requestAnimationFrame(() => window.layoutAutoBentoGrids());
        }

        // 3. Trigger Data Fetching when entering Past Raids & Event Notes
        if (currentHash === '#raids' || currentHash === '#notes') {
            const pastRaidsData = pages.getRaidsData();
            const eventNotesData = pages.getNotesData();

            if (targetRaidNum) {
                if (pastRaidsData) {
                    const targetRaid = pastRaidsData.find(r => r.Raid_Num === targetRaidNum);
                    let needsReFilter = false;
                    if (targetRaid && pages.isPastRaid(targetRaid) && !pages.getShowPastRaids()) {
                        pages.setShowPastRaids(true);
                        pages.updatePastRaidsToggleUI();
                        needsReFilter = true;
                    }
                    const existingCard = document.getElementById(`raid-card-${targetRaidNum}`);
                    if (!existingCard || needsReFilter) {
                        pages.filterAndRenderRaids();
                    }
                    pages.scrollToRaid(targetRaidNum);
                } else {
                    pages.setPendingRaidScroll(targetRaidNum);
                    pages.loadPastRaids();
                }
            } else {
                if (currentHash === '#notes') {
                    if (targetNoteId) {
                        const existingNoteCard = document.getElementById(`note-card-${targetNoteId}`);
                        if (existingNoteCard) {
                            pages.scrollToNote(targetNoteId);
                        } else {
                            pages.setPendingNoteScroll(targetNoteId);
                        }
                    }
                    if (eventNotesData) {
                        pages.renderEventNotes();
                    } else {
                        pages.loadEventNotes();
                    }
                    if (!pages.hasLoadedWriteups()) {
                        pages.loadEventWriteups();
                    }
                    if (!pastRaidsData) {
                        pages.loadPastRaids();
                    }
                } else {
                    if (pastRaidsData) {
                        pages.filterAndRenderRaids();
                    } else {
                        pages.loadPastRaids();
                    }
                }
            }
            if (window.enableFloatingCalendarBtn) {
                window.enableFloatingCalendarBtn(true);
            }
        } else if (currentHash === '#teams') {
            const teamsData = pages.getTeamsData();
            if (teamsData) {
                pages.renderTeams();
            } else {
                pages.loadTeams();
            }
            if (window.enableFloatingCalendarBtn) {
                window.enableFloatingCalendarBtn(false);
            }
        } else {
            if (window.enableFloatingCalendarBtn) {
                window.enableFloatingCalendarBtn(false);
            }
        }

        // 4. Scroll to top on navigation change (only if not scrolling to a specific raid or note card)
        if (!targetRaidNum && !targetNoteId) {
            window.scrollTo({ top: 0, behavior: 'instant' });
        }

        // 5. Close mobile navigation menu if open
        closeMobileMenu();
    }

    // Hash change event listener
    window.addEventListener('hashchange', routePage);

    /* ==========================================================================
       3. Mobile Navigation Menu Toggle
       ========================================================================== */
    function toggleMobileMenu() {
        const isOpened = mainNav.classList.toggle('open');
        mobileToggle.classList.toggle('open');
        mobileToggle.setAttribute('aria-expanded', isOpened);
    }

    function closeMobileMenu() {
        mainNav.classList.remove('open');
        mobileToggle.classList.remove('open');
        mobileToggle.setAttribute('aria-expanded', false);
    }

    mobileToggle.addEventListener('click', toggleMobileMenu);

    // Close menu when clicking outside of the navbar
    document.addEventListener('click', (event) => {
        if (!mainNav.contains(event.target) && !mobileToggle.contains(event.target)) {
            closeMobileMenu();
        }
    });

    /* ==========================================================================
       7. Caching Registry & Client-Side Notifications Engine
       ========================================================================== */
    async function initCacheAndNotifications() {
        try {
            // Aggressive cache fetch: bypass browser asset cache for tracker.json
            const trackerResponse = await fetch('tracker.json', { cache: 'no-cache' });
            if (!trackerResponse.ok) {
                throw new Error(`Failed to fetch tracker.json: ${trackerResponse.status}`);
            }
            const remoteTracker = await trackerResponse.json();

            // State validation in localStorage
            const localTrackerStr = localStorage.getItem('ev_tracker');
            let localTracker = { eventsCount: 0, lastUpdated: '' };
            if (localTrackerStr) {
                try {
                    localTracker = JSON.parse(localTrackerStr);
                } catch (e) {
                    console.error('Error parsing local tracker, resetting cache', e);
                }
            }

            const hasNewerCount = remoteTracker.eventsCount > localTracker.eventsCount;
            const hasNewerUpdate = remoteTracker.lastUpdated !== localTracker.lastUpdated;

            if (hasNewerCount || hasNewerUpdate) {
                console.log('Stale cache detected. Flushing local cache parameters and fetching new raids...');
                // Update local storage configuration parameters
                localStorage.setItem('ev_tracker', JSON.stringify({
                    eventsCount: remoteTracker.eventsCount,
                    lastUpdated: remoteTracker.lastUpdated
                }));
                // Force fresh load of raids.json, notes.json, and writeups
                await Promise.allSettled([
                    pages.loadPastRaids({ forceFresh: true }),
                    pages.loadEventNotes({ forceFresh: true }),
                    pages.loadEventNotesFromDb({ forceFresh: true }),
                    pages.loadEventWriteups({ forceFresh: true }),
                    pages.loadTeams({ forceFresh: true })
                ]);
            } else {
                // Load using standard cache profile
                await Promise.allSettled([
                    pages.loadPastRaids(),
                    pages.loadEventNotes(),
                    pages.loadEventNotesFromDb(),
                    pages.loadEventWriteups(),
                    pages.loadTeams()
                ]);
            }

            // Registration Deadline Evaluation
            if (remoteTracker.activeReminders && Array.isArray(remoteTracker.activeReminders)) {
                checkRegistrationDeadlines(remoteTracker.activeReminders);
            }

        } catch (error) {
            console.error('Error during cache synchronization and deadline check:', error);
            // Fallback: load raids.json, notes.json, and writeups normally if tracker fails
            await Promise.allSettled([
                pages.loadPastRaids(),
                pages.loadEventNotes(),
                pages.loadEventNotesFromDb(),
                pages.loadEventWriteups()
            ]);
        }
    }

    function checkRegistrationDeadlines(activeReminders) {
        if (!activeReminders || activeReminders.length === 0) return;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        activeReminders.forEach(reminder => {
            if (!reminder.regEndDate) return;

            // Parse YYYY-MM-DD to local midnight
            const parts = reminder.regEndDate.split('-');
            if (parts.length !== 3) return;

            const regDate = new Date(
                parseInt(parts[0], 10),
                parseInt(parts[1], 10) - 1,
                parseInt(parts[2], 10)
            );
            regDate.setHours(0, 0, 0, 0);

            // Compute difference in days
            const diffTime = regDate.getTime() - today.getTime();
            const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

            // exactly 1 day prior
            if (diffDays === 1) {
                const storageKey = `ev_alert_sent_${reminder.raidNum}`;
                if (!localStorage.getItem(storageKey)) {
                    // Trigger warning
                    triggerDeadlineNotification(reminder.raidNum, reminder.regEndDate);
                    // Commit token flag to localStorage to prevent redundant notifications
                    localStorage.setItem(storageKey, 'true');
                }
            }
        });
    }

    function triggerDeadlineNotification(raidNum, regEndDate) {
        let raidTitle = "Upcoming Raid";
        let raidVenue = "See details";

        const pastRaidsData = pages.getRaidsData();
        if (pastRaidsData) {
            const raid = pastRaidsData.find(r => r.Raid_Num === raidNum);
            if (raid) {
                raidTitle = raid.title;
                raidVenue = raid.venue;
            }
        }

        const notificationTitle = "Raid Registration Deadline!";
        const notificationBody = `Registration for "${raidTitle}" closes tomorrow! Venue: ${raidVenue}.`;

        // 1. System Push notification (HTML5 API)
        if ("Notification" in window) {
            if (Notification.permission === "granted") {
                showSystemNotification(notificationTitle, notificationBody, raidNum);
            } else if (Notification.permission !== "denied") {
                Notification.requestPermission().then(permission => {
                    if (permission === "granted") {
                        showSystemNotification(notificationTitle, notificationBody, raidNum);
                    }
                });
            }
        }

        // 2. Fallback Premium UI Toast notification
        showUiToastNotification(raidTitle, raidVenue, raidNum);
    }

    function showSystemNotification(title, body, raidNum) {
        try {
            const notification = new Notification(title, {
                body: body,
                icon: 'favicon.ico',
                tag: `raid-deadline-${raidNum}`
            });

            notification.onclick = function () {
                window.focus();
                window.location.hash = `#raid-${raidNum}`;
                pages.scrollToRaid(raidNum);
                notification.close();
            };
        } catch (e) {
            console.error('System notification execution failed:', e);
        }
    }

    // Safe storage adapter (shared across auth, caching & one-time prompts)
    const memoryStorage = {};
    const safeStorage = {
        getItem: (key) => {
            try {
                return window.localStorage.getItem(key);
            } catch (e) {
                return memoryStorage[key] || null;
            }
        },
        setItem: (key, value) => {
            try {
                window.localStorage.setItem(key, value);
            } catch (e) {
                memoryStorage[key] = value;
            }
        },
        removeItem: (key) => {
            try {
                window.localStorage.removeItem(key);
            } catch (e) {
                delete memoryStorage[key];
            }
        }
    };

    const FIRST_VISIT_LOGIN_PROMPT_KEY = 'ev_first_visit_login_prompt_dismissed';
    let hasEvaluatedFirstVisitLoginPrompt = false;

    function createToastNotification({
        id,
        icon = '🔔',
        title,
        bodyHtml,
        primaryLabel,
        onPrimaryClick,
        secondaryLabel = 'Dismiss',
        onDismiss,
        autoDismissMs = 12000
    }) {
        const existing = id ? document.getElementById(id) : null;
        if (existing) return existing;

        let toastContainer = document.getElementById('toast-notification-container');
        if (!toastContainer) {
            toastContainer = document.createElement('div');
            toastContainer.id = 'toast-notification-container';
            toastContainer.className = 'toast-container';
            document.body.appendChild(toastContainer);
        }

        const toast = document.createElement('div');
        toast.className = 'premium-toast';
        if (id) toast.id = id;
        toast.setAttribute('role', 'alert');

        toast.innerHTML = `
            <div class="toast-glow"></div>
            <div class="toast-content-wrapper">
                <div class="toast-header">
                    <span class="toast-icon">${icon}</span>
                    <span class="toast-title">${escapeHTML(title)}</span>
                    <button type="button" class="toast-close" aria-label="Close Alert">&times;</button>
                </div>
                <div class="toast-body">${bodyHtml}</div>
                <div class="toast-actions">
                    ${primaryLabel ? `<button type="button" class="toast-btn toast-btn-primary">${escapeHTML(primaryLabel)}</button>` : ''}
                    ${secondaryLabel ? `<button type="button" class="toast-btn toast-btn-secondary toast-close-btn">${escapeHTML(secondaryLabel)}</button>` : ''}
                </div>
            </div>
            ${autoDismissMs > 0 ? '<div class="toast-progress"></div>' : ''}
        `;

        toastContainer.appendChild(toast);

        const closeBtn = toast.querySelector('.toast-close');
        const dismissBtn = toast.querySelector('.toast-close-btn');
        const primaryBtn = toast.querySelector('.toast-btn-primary');

        let removed = false;
        const removeToastNode = () => {
            if (removed) return;
            removed = true;
            toast.remove();
            if (toastContainer.children.length === 0) {
                toastContainer.remove();
            }
        };

        const dismissToast = (triggerCallback = true) => {
            if (removed) return;
            if (triggerCallback && typeof onDismiss === 'function') {
                onDismiss();
            }
            toast.classList.add('toast-dismissing');
            toast.addEventListener('transitionend', removeToastNode, { once: true });
            setTimeout(removeToastNode, 420);
        };

        if (closeBtn) closeBtn.addEventListener('click', () => dismissToast(true));
        if (dismissBtn) dismissBtn.addEventListener('click', () => dismissToast(true));
        if (primaryBtn && typeof onPrimaryClick === 'function') {
            primaryBtn.addEventListener('click', () => onPrimaryClick(dismissToast));
        }

        if (autoDismissMs > 0) {
            let autoDismissTimer = setTimeout(() => dismissToast(false), autoDismissMs);
            toast.addEventListener('mouseenter', () => {
                const bar = toast.querySelector('.toast-progress');
                if (bar) bar.style.animationPlayState = 'paused';
                clearTimeout(autoDismissTimer);
            });
            toast.addEventListener('mouseleave', () => {
                const bar = toast.querySelector('.toast-progress');
                if (bar) bar.style.animationPlayState = 'running';
                autoDismissTimer = setTimeout(() => dismissToast(false), Math.min(autoDismissMs, 6000));
            });
        }

        return toast;
    }

    function showUiToastNotification(raidTitle, raidVenue, raidNum) {
        createToastNotification({
            id: `deadline-toast-${raidNum}`,
            icon: '⏳',
            title: 'Deadline Alert',
            bodyHtml: `
                <p class="toast-text">Registration for <strong>${escapeHTML(raidTitle)}</strong> closes tomorrow!</p>
                <p class="toast-venue">📍 ${escapeHTML(raidVenue)}</p>
            `,
            primaryLabel: 'View Raid',
            onPrimaryClick: (dismissToast) => {
                window.location.hash = `#raid-${raidNum}`;
                pages.scrollToRaid(raidNum);
                dismissToast(false);
            },
            secondaryLabel: 'Dismiss',
            autoDismissMs: 12000
        });
    }

    function dismissFirstVisitLoginPrompt(persist = true) {
        if (persist) {
            safeStorage.setItem(FIRST_VISIT_LOGIN_PROMPT_KEY, 'true');
        }
        const existing = document.getElementById('first-visit-login-prompt');
        if (existing) {
            const closeBtn = existing.querySelector('.toast-close');
            if (closeBtn) {
                closeBtn.click();
            } else {
                existing.remove();
            }
        }
    }

    function maybeShowFirstVisitLoginPrompt() {
        if (hasEvaluatedFirstVisitLoginPrompt) return;
        hasEvaluatedFirstVisitLoginPrompt = true;

        if (currentSessionUser) {
            safeStorage.setItem(FIRST_VISIT_LOGIN_PROMPT_KEY, 'true');
            return;
        }
        if (safeStorage.getItem(FIRST_VISIT_LOGIN_PROMPT_KEY)) return;

        const authModal = document.getElementById('auth-modal');
        if (authModal && authModal.classList.contains('open')) return;

        createToastNotification({
            id: 'first-visit-login-prompt',
            icon: '🛡️',
            title: 'Join as a Contributor',
            bodyHtml: `
                <p class="toast-text">First time here? <strong>Log in</strong> if you'd like to propose new events, suggest updates, or add event writeups.</p>
            `,
            primaryLabel: 'Log In',
            onPrimaryClick: (dismissToast) => {
                safeStorage.setItem(FIRST_VISIT_LOGIN_PROMPT_KEY, 'true');
                dismissToast(false);
                openModal('auth-modal');
            },
            secondaryLabel: 'Dismiss',
            onDismiss: () => {
                safeStorage.setItem(FIRST_VISIT_LOGIN_PROMPT_KEY, 'true');
            },
            autoDismissMs: 0
        });
    }

    /* ==========================================================================
       8. Central Database Authentication, Roles, Event Proposals & Review Dashboard
       ========================================================================== */
    let supabaseClient = null;
    let currentSessionUser = null;
    let currentUserRole = 'user'; // 'admin' | 'mod' | 'user'
    let currentReviewFilter = 'pending';
    let currentSubmissionsList = [];
    let communityUsersList = [];

    // Modal Display & Sequential Stack Helpers
    const STACKABLE_MODAL_IDS = new Set([
        'dashboard-modal',
        'event-form-modal',
        'writeup-cms-modal',
        'note-cms-modal',
        'review-dashboard-modal',
        'mod-management-modal'
    ]);
    const modalHistoryStack = [];

    function openModal(modalId, options = {}) {
        const modal = document.getElementById(modalId);
        if (!modal) return;

        const { pushPrevious = false, clearStack = false } = options;

        if (clearStack) {
            modalHistoryStack.length = 0;
        }

        if (STACKABLE_MODAL_IDS.has(modalId)) {
            const openModals = Array.from(document.querySelectorAll('.custom-modal.open'));
            openModals.forEach(prevModal => {
                if (prevModal.id === modalId) return;
                if (STACKABLE_MODAL_IDS.has(prevModal.id)) {
                    if (pushPrevious && modalHistoryStack[modalHistoryStack.length - 1] !== prevModal.id) {
                        modalHistoryStack.push(prevModal.id);
                    }
                    if (prevModal.id === 'writeup-cms-modal' && typeof flushWriteupDraftSave === 'function') {
                        flushWriteupDraftSave();
                    }
                    prevModal.classList.remove('open');
                    prevModal.setAttribute('aria-hidden', 'true');
                }
            });
        }

        modal.classList.add('open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    function closeAllModals() {
        modalHistoryStack.length = 0;
        const openModals = Array.from(document.querySelectorAll('.custom-modal.open'));
        openModals.forEach(m => {
            if (m.id === 'raid-details-modal') {
                pages.closeRaidDetailsModal();
                return;
            }
            if (m.id === 'writeup-cms-modal' && typeof flushWriteupDraftSave === 'function') {
                flushWriteupDraftSave();
            }
            m.classList.remove('open');
            m.setAttribute('aria-hidden', 'true');
        });
        const anyOpen = document.querySelectorAll('.custom-modal.open, .calendar-modal.open');
        if (anyOpen.length === 0) {
            document.body.style.overflow = '';
        }
    }

    function closeModal(modalId, options = {}) {
        const { closeAll = false } = options;

        if (closeAll) {
            closeAllModals();
            return;
        }

        if (modalId === 'raid-details-modal') {
            pages.closeRaidDetailsModal();
            return;
        }
        if (modalId === 'writeup-cms-modal' && typeof flushWriteupDraftSave === 'function') {
            flushWriteupDraftSave();
        }
        const modal = document.getElementById(modalId);
        if (!modal || !modal.classList.contains('open')) return;
        modal.classList.remove('open');
        modal.setAttribute('aria-hidden', 'true');

        // Restore previous modal in sequential stack (e.g. closing Proposal/Review/Mod/Writeup returns to Dashboard)
        if (STACKABLE_MODAL_IDS.has(modalId) && modalHistoryStack.length > 0) {
            const previousModalId = modalHistoryStack.pop();
            if (previousModalId && previousModalId !== modalId) {
                openModal(previousModalId);
                if (previousModalId === 'dashboard-modal' && currentSessionUser) {
                    loadUserSubmissions();
                    if (currentUserRole === 'admin' || currentUserRole === 'mod') {
                        updateStaffBadgeCount();
                    }
                    if (currentUserRole === 'admin') {
                        loadAdminRepoUpdates();
                    }
                }
                return;
            }
        }

        // Restore body scroll if no other custom modal is open
        const anyOpen = document.querySelectorAll('.custom-modal.open, .calendar-modal.open');
        if (anyOpen.length === 0) {
            document.body.style.overflow = '';
        }
    }

    function showModalAlert(alertElementId, message, type = 'error') {
        const alertBox = document.getElementById(alertElementId);
        if (!alertBox) return;
        alertBox.className = `modal-alert ${type}`;
        alertBox.innerText = message;
        alertBox.style.display = 'block';
    }

    function clearModalAlert(alertElementId) {
        const alertBox = document.getElementById(alertElementId);
        if (!alertBox) return;
        alertBox.style.display = 'none';
        alertBox.innerText = '';
    }

    // Initialize Supabase Client & Setup Event Listeners
    function initSupabaseAuth() {
        const env = window.__ENV || {};
        const supabaseUrl = env.SUPABASE_URL || '';
        const supabaseKey = env.SUPABASE_ANON_KEY || '';

        if (window.supabase && window.supabase.createClient && supabaseUrl && supabaseKey) {
            try {
                supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey, {
                    auth: {
                        storage: safeStorage,
                        persistSession: true,
                        autoRefreshToken: true
                    }
                });
            } catch (err) {
                console.error("Failed to initialize Supabase client:", err);
            }
        } else {
            console.warn("Supabase library not loaded. Authentication features run with placeholder fallback.");
        }

        // Global modal close buttons & backdrop click handlers
        document.querySelectorAll('[data-close-modal]').forEach(trigger => {
            trigger.addEventListener('click', (e) => {
                e.preventDefault();
                if (trigger.classList.contains('custom-modal-backdrop')) {
                    closeAllModals();
                    return;
                }
                const targetModalId = trigger.getAttribute('data-close-modal');
                closeModal(targetModalId);
            });
        });

        // Close on Escape key
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeAllModals();
            }
        });

        // Desktop Floating Auth Button
        const desktopAuthBtn = document.getElementById('desktop-auth-btn');
        if (desktopAuthBtn) {
            desktopAuthBtn.addEventListener('click', () => {
                if (currentSessionUser) {
                    openModal('dashboard-modal', { clearStack: true });
                } else {
                    openModal('auth-modal', { clearStack: true });
                }
            });
        }

        // Mobile Sidebar Auth Button
        const mobileAuthBtn = document.getElementById('mobile-auth-btn');
        if (mobileAuthBtn) {
            mobileAuthBtn.addEventListener('click', () => {
                closeMobileMenu();
                if (currentSessionUser) {
                    openModal('dashboard-modal', { clearStack: true });
                } else {
                    openModal('auth-modal', { clearStack: true });
                }
            });
        }

        // Auth Tabs Toggle (Login / Register / Forgot Password)
        const authTabs = document.querySelectorAll('.auth-tab-btn');
        const loginForm = document.getElementById('login-form');
        const registerForm = document.getElementById('register-form');
        const forgotForm = document.getElementById('forgot-form');
        const authModalTitle = document.getElementById('auth-modal-title');
        const oauthDivider = document.getElementById('oauth-divider');
        const googleLoginBtn = document.getElementById('google-login-btn');

        authTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                authTabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                clearModalAlert('auth-alert');

                const targetTab = tab.getAttribute('data-auth-tab');
                if (targetTab === 'login') {
                    if (loginForm) loginForm.style.display = 'flex';
                    if (registerForm) registerForm.style.display = 'none';
                    if (forgotForm) forgotForm.style.display = 'none';
                    if (oauthDivider) oauthDivider.style.display = 'flex';
                    if (googleLoginBtn) googleLoginBtn.style.display = 'flex';
                    if (authModalTitle) authModalTitle.innerText = 'Sign In to Event Raiders';
                } else if (targetTab === 'register') {
                    if (loginForm) loginForm.style.display = 'none';
                    if (registerForm) registerForm.style.display = 'flex';
                    if (forgotForm) forgotForm.style.display = 'none';
                    if (oauthDivider) oauthDivider.style.display = 'flex';
                    if (googleLoginBtn) googleLoginBtn.style.display = 'flex';
                    if (authModalTitle) authModalTitle.innerText = 'Create Raider Account';
                } else if (targetTab === 'forgot') {
                    if (loginForm) loginForm.style.display = 'none';
                    if (registerForm) registerForm.style.display = 'none';
                    if (forgotForm) forgotForm.style.display = 'flex';
                    if (oauthDivider) oauthDivider.style.display = 'none';
                    if (googleLoginBtn) googleLoginBtn.style.display = 'none';
                    if (authModalTitle) authModalTitle.innerText = 'Reset Account Password';
                }
            });
        });

        // Google OAuth Sign In
        if (googleLoginBtn) {
            googleLoginBtn.addEventListener('click', async () => {
                clearModalAlert('auth-alert');

                if (window.location.protocol === 'file:') {
                    showModalAlert('auth-alert', 'Google Sign-In requires http:// or https:// (e.g. running via Live Server or hosted on GitHub Pages). Google does not allow redirects to local file:// URLs.', 'error');
                    return;
                }

                if (!supabaseClient) {
                    showModalAlert('auth-alert', 'Database connection not available.');
                    return;
                }

                const originalBtnHtml = googleLoginBtn.innerHTML;
                googleLoginBtn.disabled = true;
                googleLoginBtn.innerHTML = `<span>Connecting to Google...</span>`;

                try {
                    const redirectUrl = window.location.origin + window.location.pathname;
                    const { error } = await supabaseClient.auth.signInWithOAuth({
                        provider: 'google',
                        options: {
                            redirectTo: redirectUrl
                        }
                    });
                    if (error) throw error;
                } catch (err) {
                    console.error("Google login error:", err);
                    showModalAlert('auth-alert', err.message || 'Google sign in failed. Please try again.');
                    googleLoginBtn.disabled = false;
                    googleLoginBtn.innerHTML = originalBtnHtml;
                }
            });
        }

        // 1. Sign In Form Handler
        if (loginForm) {
            loginForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                clearModalAlert('auth-alert');
                const email = document.getElementById('login-email').value.trim();
                const password = document.getElementById('login-password').value;
                const submitBtn = document.getElementById('login-submit-btn');

                if (!email || !password) {
                    showModalAlert('auth-alert', 'Please enter both email and password.');
                    return;
                }

                if (!supabaseClient) {
                    showModalAlert('auth-alert', 'Database connection not available.');
                    return;
                }

                submitBtn.disabled = true;
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<span>Signing In...</span>';

                try {
                    const { data, error } = await supabaseClient.auth.signInWithPassword({
                        email,
                        password
                    });

                    if (error) throw error;

                    showModalAlert('auth-alert', 'Login successful!', 'success');
                    await syncAuthState(data.session);

                    setTimeout(() => {
                        closeModal('auth-modal', { closeAll: true });
                        openModal('dashboard-modal', { clearStack: true });
                    }, 500);

                } catch (err) {
                    console.error("Login error:", err);
                    showModalAlert('auth-alert', err.message || 'Login failed. Please verify credentials.');
                } finally {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = originalText;
                }
            });
        }

        // 2. Register Form Handler
        if (registerForm) {
            registerForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                clearModalAlert('auth-alert');

                const fullName = document.getElementById('reg-name').value.trim();
                const studentId = document.getElementById('reg-student-id').value.trim();
                const department = document.getElementById('reg-dept').value;
                const bloodGroup = document.getElementById('reg-blood').value;
                const email = document.getElementById('reg-email').value.trim();
                const password = document.getElementById('reg-password').value;
                const submitBtn = document.getElementById('register-submit-btn');

                if (!/^[0-9]+$/.test(studentId)) {
                    showModalAlert('auth-alert', 'Student ID must contain only digits.');
                    return;
                }

                if (!supabaseClient) {
                    showModalAlert('auth-alert', 'Database connection not available.');
                    return;
                }

                submitBtn.disabled = true;
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<span>Creating Account...</span>';

                try {
                    const { data, error } = await supabaseClient.auth.signUp({
                        email,
                        password,
                        options: {
                            data: {
                                full_name: fullName,
                                student_id: studentId,
                                department: department,
                                blood_group: bloodGroup || null
                            }
                        }
                    });

                    if (error) throw error;

                    // Tag user profile with 'events' project
                    try {
                        await supabaseClient.rpc('add_project_tag', { tag: 'events' });
                    } catch (pe) {
                        // Optional trigger fallback
                    }

                    if (data && data.session) {
                        showModalAlert('auth-alert', 'Registration successful! Logging you in...', 'success');
                        await syncAuthState(data.session);
                        setTimeout(() => {
                            closeModal('auth-modal', { closeAll: true });
                            openModal('dashboard-modal', { clearStack: true });
                        }, 800);
                    } else {
                        showModalAlert('auth-alert', 'Registration successful! Please check your email inbox to verify your account, or sign in.', 'success');
                    }

                } catch (err) {
                    console.error("Registration error:", err);
                    showModalAlert('auth-alert', err.message || 'Registration failed.');
                } finally {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = originalText;
                }
            });
        }

        // 3. Forgot Password Form Handler
        if (forgotForm) {
            forgotForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                clearModalAlert('auth-alert');
                const email = document.getElementById('forgot-email').value.trim();
                const submitBtn = document.getElementById('forgot-submit-btn');

                if (!email) {
                    showModalAlert('auth-alert', 'Please enter your account email.');
                    return;
                }

                if (!supabaseClient) {
                    showModalAlert('auth-alert', 'Database connection not available.');
                    return;
                }

                submitBtn.disabled = true;
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<span>Sending Link...</span>';

                try {
                    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
                        redirectTo: window.location.origin + window.location.pathname
                    });
                    if (error) throw error;
                    showModalAlert('auth-alert', 'Password reset email sent! Check your inbox and spam folder.', 'success');
                } catch (err) {
                    console.error("Forgot password error:", err);
                    showModalAlert('auth-alert', err.message || 'Failed to send reset link.');
                } finally {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = originalText;
                }
            });
        }

        // 4. Log Out Handler
        const logoutBtn = document.getElementById('logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', async () => {
                if (supabaseClient) {
                    try {
                        await supabaseClient.auth.signOut();
                    } catch (err) {
                        console.warn("Sign out error:", err);
                    }
                }
                currentSessionUser = null;
                currentUserRole = 'user';
                closeAllModals();
                updateAuthUI();
                pages.filterAndRenderRaids();
                pages.renderEventNotes();
            });
        }

        // 5. Dashboard Action Triggers (Sequential Modal Stack)
        const dashProposeBtn = document.getElementById('dash-propose-event-btn');
        if (dashProposeBtn) {
            dashProposeBtn.addEventListener('click', () => {
                openEventFormModal('new');
            });
        }

        const dashAddWriteupBtn = document.getElementById('dash-add-writeup-btn');
        if (dashAddWriteupBtn) {
            dashAddWriteupBtn.addEventListener('click', () => {
                openWriteupCmsModal();
            });
        }

        const openWriteupCmsBtn = document.getElementById('open-writeup-cms-btn');
        if (openWriteupCmsBtn) {
            openWriteupCmsBtn.addEventListener('click', () => {
                openWriteupCmsModal();
            });
        }

        initWriteupCmsForm();

        const openNoteCmsBtn = document.getElementById('open-note-cms-btn');
        if (openNoteCmsBtn) {
            openNoteCmsBtn.addEventListener('click', () => {
                openNoteCmsModal();
            });
        }

        initNoteCmsForm();
        initSectionFaqModal();

        const dashReviewBtn = document.getElementById('dash-review-btn');
        if (dashReviewBtn) {
            dashReviewBtn.addEventListener('click', () => {
                openReviewDashboardModal();
            });
        }

        const dashModsBtn = document.getElementById('dash-mods-btn');
        if (dashModsBtn) {
            dashModsBtn.addEventListener('click', () => {
                openModManagementModal();
            });
        }

        const refreshRepoUpdatesBtn = document.getElementById('refresh-repo-updates-btn');
        if (refreshRepoUpdatesBtn) {
            refreshRepoUpdatesBtn.addEventListener('click', () => {
                loadAdminRepoUpdates();
            });
        }

        // 6. Sub-Events Repeater (+ Add Sub-Event)
        const addSubEventBtn = document.getElementById('add-sub-event-btn');
        if (addSubEventBtn) {
            addSubEventBtn.addEventListener('click', () => {
                addSubEventRow('', '');
            });
        }

        const addCustomLinkBtn = document.getElementById('add-custom-link-btn');
        if (addCustomLinkBtn) {
            addCustomLinkBtn.addEventListener('click', () => {
                addCustomLinkRow('', '');
            });
        }

        // 7. Proposal Mode Switcher & Raw JSON Actions
        const pillForm = document.getElementById('mode-pill-form');
        const pillJson = document.getElementById('mode-pill-json');
        if (pillForm) {
            pillForm.addEventListener('click', () => switchProposalInputMode('form', true));
        }
        if (pillJson) {
            pillJson.addEventListener('click', () => switchProposalInputMode('json', true));
        }

        const btnInsertTemplate = document.getElementById('btn-insert-json-template');
        if (btnInsertTemplate) {
            btnInsertTemplate.addEventListener('click', () => {
                const targetNum = parseInt(document.getElementById('form-target-raid-num').value, 10) || 1;
                const jsonTextarea = document.getElementById('form-json-raw');
                if (jsonTextarea) {
                    jsonTextarea.value = getStarterJsonTemplate(targetNum);
                    updateJsonSyntaxBadge();
                }
            });
        }

        const btnFormatJson = document.getElementById('btn-format-json');
        if (btnFormatJson) {
            btnFormatJson.addEventListener('click', () => {
                const jsonTextarea = document.getElementById('form-json-raw');
                if (!jsonTextarea) return;
                const raw = jsonTextarea.value.trim();
                if (!raw) {
                    showModalAlert('event-form-alert', 'JSON editor is currently empty.', 'info');
                    return;
                }
                try {
                    let parsed = JSON.parse(raw);
                    if (Array.isArray(parsed) && parsed.length > 0) parsed = parsed[0];
                    jsonTextarea.value = JSON.stringify(parsed, null, 2);
                    updateJsonSyntaxBadge();
                    showModalAlert('event-form-alert', 'JSON formatted successfully!', 'success');
                    setTimeout(() => clearModalAlert('event-form-alert'), 2000);
                } catch (e) {
                    showModalAlert('event-form-alert', 'Cannot format invalid JSON: ' + e.message);
                }
            });
        }

        const btnSyncToForm = document.getElementById('btn-sync-json-to-form');
        if (btnSyncToForm) {
            btnSyncToForm.addEventListener('click', () => {
                const jsonTextarea = document.getElementById('form-json-raw');
                if (!jsonTextarea) return;
                const raw = jsonTextarea.value.trim();
                if (!raw) {
                    showModalAlert('event-form-alert', 'Please paste a JSON block before syncing.', 'info');
                    return;
                }
                try {
                    let parsed = JSON.parse(raw);
                    if (Array.isArray(parsed)) {
                        if (parsed.length === 0) throw new Error("Array is empty");
                        parsed = parsed[0];
                    }
                    if (!parsed || typeof parsed !== 'object') throw new Error("Must be a JSON object");
                    populateFormFromRaidObject(parsed);
                    switchProposalInputMode('form', false);
                    showModalAlert('event-form-alert', 'Form fields populated from JSON block!', 'success');
                    setTimeout(() => clearModalAlert('event-form-alert'), 2500);
                } catch (e) {
                    showModalAlert('event-form-alert', 'Cannot sync invalid JSON: ' + e.message);
                }
            });
        }

        const jsonCodeEditor = document.getElementById('form-json-raw');
        if (jsonCodeEditor) {
            jsonCodeEditor.addEventListener('input', updateJsonSyntaxBadge);
        }

        // 8. Event Proposal / Edit Form Handler
        const raidSubmissionForm = document.getElementById('raid-submission-form');
        if (raidSubmissionForm) {
            raidSubmissionForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                clearModalAlert('event-form-alert');

                if (!currentSessionUser) {
                    showModalAlert('event-form-alert', 'You must be logged in to submit event proposals.');
                    return;
                }

                let submissionType;
                let raidNum;
                let raidData;
                const submitterNote = (document.getElementById('form-submitter-note').value || '').trim();

                if (currentProposalInputMode === 'json') {
                    const rawJsonText = (document.getElementById('form-json-raw')?.value || '').trim();
                    if (!rawJsonText) {
                        showModalAlert('event-form-alert', 'Please paste a JSON block before submitting.');
                        return;
                    }
                    let parsed;
                    try {
                        parsed = JSON.parse(rawJsonText);
                    } catch (parseErr) {
                        showModalAlert('event-form-alert', 'Invalid JSON syntax: ' + parseErr.message);
                        return;
                    }

                    if (Array.isArray(parsed)) {
                        if (parsed.length === 0) {
                            showModalAlert('event-form-alert', 'Pasted JSON array is empty.');
                            return;
                        }
                        parsed = parsed[0];
                    }

                    if (!parsed || typeof parsed !== 'object') {
                        showModalAlert('event-form-alert', 'Pasted content must be a valid JSON object.');
                        return;
                    }

                    if (!parsed.title || !String(parsed.title).trim()) {
                        showModalAlert('event-form-alert', 'The event JSON block must include a "title" property.');
                        return;
                    }

                    let parsedNum = parseInt(parsed.Raid_Num, 10);
                    if (isNaN(parsedNum)) {
                        parsedNum = parseInt(document.getElementById('form-target-raid-num').value, 10) || 1;
                        parsed.Raid_Num = parsedNum;
                    }
                    raidNum = parsedNum;

                    // Automatically determine whether this is an update or a new proposal
                    const pastRaidsData = pages.getRaidsData();
                    const exists = pastRaidsData && pastRaidsData.some(r => r.Raid_Num === raidNum);
                    submissionType = exists ? 'update' : 'new';
                    raidData = parsed;

                } else {
                    // Form Mode
                    submissionType = document.getElementById('form-submission-type').value;
                    raidNum = parseInt(document.getElementById('form-raid-num').value, 10);
                    const title = document.getElementById('form-title').value.trim();
                    const type = document.getElementById('form-type').value;
                    const status = document.getElementById('form-status').value;
                    const dateRange = document.getElementById('form-date-range').value.trim();
                    const startDate = document.getElementById('form-start-date').value;
                    const endDate = document.getElementById('form-end-date').value;
                    const regEndDate = document.getElementById('form-reg-end-date').value;
                    const venue = document.getElementById('form-venue').value.trim();
                    const city = document.getElementById('form-city').value.trim();
                    const isOnline = document.getElementById('form-is-online').checked;
                    const outsideDhaka = document.getElementById('form-outside-dhaka').checked;
                    const fee = document.getElementById('form-fee').value.trim() || 'Free';
                    const details = document.getElementById('form-details').value.trim();

                    // Collect sub-events
                    const subEvents = [];
                    const subRows = document.querySelectorAll('#sub-events-repeater .sub-event-row');
                    subRows.forEach(row => {
                        const st = row.querySelector('.sub-event-title-input').value.trim();
                        const sd = row.querySelector('.sub-event-details-input').value.trim();
                        if (st) {
                            subEvents.push({ title: st, details: sd });
                        }
                    });

                    // Collect links (standard + custom image / doc links)
                    const links = collectLinksFromForm();

                    raidData = {
                        Raid_Num: raidNum,
                        title: title,
                        Status: status,
                        Type: type,
                        dateRange: dateRange,
                        startDate: startDate,
                        endDate: endDate,
                        RegEndDate: regEndDate || endDate,
                        venue: venue,
                        fee: fee,
                        details: details,
                        subEvents: subEvents,
                        links: links,
                        OutsideDhaka: outsideDhaka,
                        IsOnline: isOnline
                    };
                    if (city) raidData.city = city;
                }

                const submitBtn = document.getElementById('submit-event-btn');
                submitBtn.disabled = true;
                const originalBtnText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<span>Submitting Proposal...</span>';

                try {
                    if (!supabaseClient) throw new Error("Database not connected.");

                    const payload = {
                        user_id: currentSessionUser.id,
                        user_email: currentSessionUser.email,
                        user_name: currentSessionUser.full_name || currentSessionUser.email,
                        submission_type: submissionType,
                        raid_num: raidNum,
                        data: raidData,
                        status: 'pending',
                        review_notes: submitterNote,
                        created_at: new Date().toISOString()
                    };

                    const { error } = await supabaseClient
                        .from('event_submissions')
                        .insert([payload]);

                    if (error) {
                        // Check if table missing
                        if (error.code === '42P01' || (error.message && error.message.includes('does not exist'))) {
                            throw new Error("The 'event_submissions' table does not exist in Supabase yet. Please run doc/db/event_raids_schema.sql in your Supabase SQL Editor.");
                        }
                        throw error;
                    }

                    showModalAlert('event-form-alert', 'Proposal submitted successfully! It is now pending approval by admins/mods.', 'success');
                    setTimeout(() => {
                        closeModal('event-form-modal');
                        loadUserSubmissions();
                    }, 1200);

                } catch (err) {
                    console.error("Submission error:", err);
                    showModalAlert('event-form-alert', err.message || 'Failed to submit event proposal.');
                } finally {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = originalBtnText;
                }
            });
        }

        // 9. Review Dashboard Filter Tabs
        document.querySelectorAll('.review-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.review-tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentReviewFilter = btn.getAttribute('data-status-filter');
                renderSubmissionsList();
            });
        });

        // 10. Download & Copy raids.json Export Buttons
        const downloadRaidsBtn = document.getElementById('download-raids-json-btn');
        if (downloadRaidsBtn) {
            downloadRaidsBtn.addEventListener('click', pages.downloadRaidsJsonFile);
        }

        const copyRaidsBtn = document.getElementById('copy-raids-json-btn');
        if (copyRaidsBtn) {
            copyRaidsBtn.addEventListener('click', () => {
                const updatedJson = generateUpdatedRaidsJson();
                navigator.clipboard.writeText(updatedJson).then(() => {
                    const originalText = copyRaidsBtn.innerHTML;
                    copyRaidsBtn.innerHTML = `<span>Copied!</span>`;
                    setTimeout(() => { copyRaidsBtn.innerHTML = originalText; }, 2000);
                });
            });
        }

        // 10. Mod User Search Filter
        const modSearchInput = document.getElementById('mod-user-search-input');
        if (modSearchInput) {
            modSearchInput.addEventListener('input', () => {
                renderCommunityUsersList(modSearchInput.value.trim().toLowerCase());
            });
        }

        // Initial Session Retrieval
        if (supabaseClient) {
            supabaseClient.auth.getSession().then(async ({ data }) => {
                if (data && data.session) {
                    await syncAuthState(data.session);
                } else {
                    updateAuthUI();
                    maybeShowFirstVisitLoginPrompt();
                }
            }).catch(err => {
                console.warn("Could not retrieve initial session:", err);
                updateAuthUI();
                maybeShowFirstVisitLoginPrompt();
            });

            supabaseClient.auth.onAuthStateChange(async (event, session) => {
                if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
                    // Clean OAuth callback hash/search parameters from URL
                    if (window.location.search.includes('code=') || window.location.hash.includes('access_token=')) {
                        try {
                            const cleanHash = (window.location.hash && !window.location.hash.includes('access_token=')) ? window.location.hash : (window.location.hash.startsWith('#') && !window.location.hash.includes('=') ? window.location.hash : '');
                            window.history.replaceState(null, document.title, window.location.pathname + cleanHash);
                        } catch (e) { }
                    }
                }
                await syncAuthState(session);
            });
        } else {
            updateAuthUI();
            maybeShowFirstVisitLoginPrompt();
        }
    }

    // Sync Authentication State & Fetch Role from Supabase
    async function syncAuthState(session) {
        const prevRole = currentUserRole;
        const prevUserId = currentSessionUser ? currentSessionUser.id : null;

        if (!session || !session.user) {
            currentSessionUser = null;
            currentUserRole = 'user';
            updateAuthUI();
            // Only re-render if role or user identity actually changed
            if (prevRole !== 'user' || prevUserId !== null) {
                pages.filterAndRenderRaids();
            }
            return;
        }

        const user = session.user;
        let profile = null;
        let role = 'user';

        if (supabaseClient) {
            // 1. Fetch user profile
            try {
                const { data: profData } = await supabaseClient
                    .from('profiles')
                    .select('*')
                    .eq('id', user.id)
                    .maybeSingle();
                if (profData) {
                    profile = profData;
                    // Tag user with 'events' project if missing
                    if (!profile.project_tags || !profile.project_tags.includes('events')) {
                        try {
                            await supabaseClient.rpc('add_project_tag', { tag: 'events' });
                        } catch (te) { }
                    }
                }
            } catch (pe) {
                console.warn("Profile query failed:", pe);
            }

            // 2. Fetch project role from event_roles table
            try {
                const { data: roleData, error: roleError } = await supabaseClient
                    .from('event_roles')
                    .select('role')
                    .eq('user_id', user.id)
                    .maybeSingle();

                if (!roleError && roleData && roleData.role) {
                    role = roleData.role;
                } else {
                    // Check fallback tag in profiles
                    if (profile && Array.isArray(profile.project_tags)) {
                        if (profile.project_tags.includes('events_admin') || profile.project_tags.includes('admin')) {
                            role = 'admin';
                        } else if (profile.project_tags.includes('events_mod') || profile.project_tags.includes('mod')) {
                            role = 'mod';
                        }
                    }
                }
            } catch (re) {
                console.warn("Role query failed:", re);
            }
        }

        const metadata = user.user_metadata || {};
        const avatarUrl = metadata.avatar_url || metadata.picture || (profile && profile.avatar_url) || null;
        currentSessionUser = {
            id: user.id,
            email: user.email,
            full_name: (profile && profile.full_name) || metadata.full_name || metadata.name || user.email.split('@')[0],
            student_id: (profile && profile.student_id) || metadata.student_id || 'OAUTH_USER',
            department: (profile && profile.department) || metadata.department || 'General',
            blood_group: (profile && profile.blood_group) || metadata.blood_group || '',
            avatar_url: avatarUrl
        };
        currentUserRole = role;

        dismissFirstVisitLoginPrompt(true);
        updateAuthUI();
        loadUserSubmissions();

        if (currentUserRole === 'admin' || currentUserRole === 'mod') {
            updateStaffBadgeCount();
        }
        if (currentUserRole === 'admin') {
            loadAdminRepoUpdates();
        }

        // Sync approved submissions from database with active credentials
        syncApprovedSubmissionsFromDatabase();

        // Re-render raids and notes to show staff/edit buttons only if role or session changed
        if (prevRole !== currentUserRole || prevUserId !== user.id) {
            pages.filterAndRenderRaids();
            pages.renderEventNotes();
        }
    }

    // Update Floating Desktop and Mobile Navigation Auth Button States
    function updateAuthUI() {
        const desktopAuthBtn = document.getElementById('desktop-auth-btn');
        const desktopAuthLabel = document.getElementById('desktop-auth-label');
        const mobileAuthLabel = document.getElementById('mobile-auth-label');

        const dashAvatar = document.getElementById('dash-avatar');
        const dashUserName = document.getElementById('dash-user-name');
        const dashUserEmail = document.getElementById('dash-user-email');
        const dashStudentId = document.getElementById('dash-student-id');
        const dashDept = document.getElementById('dash-dept');
        const dashRoleBadge = document.getElementById('dash-role-badge');
        const staffButtons = document.querySelectorAll('.staff-only');
        const adminButtons = document.querySelectorAll('.admin-only');

        if (currentSessionUser) {
            // Logged in: buttons become Dashboard
            if (desktopAuthBtn) {
                desktopAuthBtn.classList.add('is-logged-in');
                desktopAuthBtn.setAttribute('aria-label', `Open Dashboard (${currentSessionUser.full_name})`);
            }
            if (desktopAuthLabel) desktopAuthLabel.innerText = 'Dashboard';
            if (mobileAuthLabel) mobileAuthLabel.innerText = 'Dashboard';

            // Populate dashboard profile details
            const nameParts = currentSessionUser.full_name.split(' ');
            const initials = nameParts.map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'U';

            if (dashAvatar) {
                dashAvatar.textContent = '';
                const safeAvatarUrl = sanitizeUrl(currentSessionUser.avatar_url, { allowRelative: false });
                if (safeAvatarUrl && safeAvatarUrl !== '#') {
                    const img = document.createElement('img');
                    img.src = safeAvatarUrl;
                    img.alt = currentSessionUser.full_name || 'User avatar';
                    img.style.width = '100%';
                    img.style.height = '100%';
                    img.style.borderRadius = '50%';
                    img.style.objectFit = 'cover';
                    img.style.display = 'block';
                    img.addEventListener('error', () => {
                        dashAvatar.textContent = initials;
                    });
                    dashAvatar.appendChild(img);
                } else {
                    dashAvatar.innerText = initials;
                }
            }
            if (dashUserName) dashUserName.innerText = currentSessionUser.full_name;
            if (dashUserEmail) dashUserEmail.innerText = currentSessionUser.email;
            if (dashStudentId) dashStudentId.innerText = `ID: ${currentSessionUser.student_id}`;
            if (dashDept) dashDept.innerText = `Dept: ${currentSessionUser.department}`;

            if (dashRoleBadge) {
                dashRoleBadge.className = `role-badge role-${currentUserRole}`;
                dashRoleBadge.innerText = currentUserRole === 'admin' ? 'Admin' : (currentUserRole === 'mod' ? 'Moderator' : 'Member');
            }

            // Role visibility toggles
            staffButtons.forEach(b => {
                b.style.display = (currentUserRole === 'admin' || currentUserRole === 'mod') ? 'flex' : 'none';
            });
            adminButtons.forEach(b => {
                b.style.display = (currentUserRole === 'admin') ? 'flex' : 'none';
            });

        } else {
            // Logged out: buttons become Login
            if (desktopAuthBtn) {
                desktopAuthBtn.classList.remove('is-logged-in');
                desktopAuthBtn.setAttribute('aria-label', 'Account Login');
            }
            if (desktopAuthLabel) desktopAuthLabel.innerText = 'Login';
            if (mobileAuthLabel) mobileAuthLabel.innerText = 'Login';

            staffButtons.forEach(b => b.style.display = 'none');
            adminButtons.forEach(b => b.style.display = 'none');
        }
    }

    // Load Admin-Only Automated Repository Updates from doc/automation-updates.md
    function parseAutomationUpdatesMarkdown(markdownText) {
        if (!markdownText) return [];
        const lines = markdownText.split(/\r?\n/);
        const sepIdx = lines.findIndex(line => /^\|\s*:?---/.test(line.trim()));
        if (sepIdx === -1) return [];

        const rows = [];
        for (let i = sepIdx + 1; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line.startsWith('|')) continue;
            const cells = line
                .slice(1, line.endsWith('|') ? -1 : line.length)
                .split(/(?<!\\)\|/)
                .map(c => c.replace(/\\\|/g, '|').trim());

            if (cells.length < 5) continue;
            const [timestamp, triggeredBy, workflow, filesRaw, commitRaw] = cells;
            const commitMatch = commitRaw.match(/\[`?([^`\]]+)`?\]\(([^)]+)\)/);
            const files = filesRaw
                .split(',')
                .map(f => f.replace(/`/g, '').trim())
                .filter(Boolean);

            rows.push({
                timestamp,
                triggeredBy,
                workflow,
                files,
                commitLabel: commitMatch ? commitMatch[1] : commitRaw.replace(/`/g, ''),
                commitUrl: commitMatch ? sanitizeUrl(commitMatch[2], { allowRelative: false }) : '#'
            });
        }
        return rows;
    }

    async function loadAdminRepoUpdates() {
        const listContainer = document.getElementById('dash-repo-updates-list');
        if (!listContainer || currentUserRole !== 'admin') return;

        listContainer.innerHTML = '<p class="empty-list-text">Loading automated repository updates...</p>';
        try {
            const res = await fetch(`doc/automation-updates.md?t=${Date.now()}`, { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const markdown = await res.text();
            const entries = parseAutomationUpdatesMarkdown(markdown);

            if (entries.length === 0) {
                listContainer.innerHTML = '<p class="empty-list-text">No automated repository updates recorded yet.</p>';
                return;
            }

            listContainer.innerHTML = '';
            entries.slice(0, 12).forEach(entry => {
                const item = document.createElement('div');
                item.className = 'repo-update-item';

                const filePills = entry.files.map(f => {
                    const isTracked = f === 'raids.json' || f.startsWith('doc/writeups/') || f.startsWith('doc/notes/');
                    return `<code class="repo-file-pill ${isTracked ? 'is-tracked' : ''}">${escapeHTML(f)}</code>`;
                }).join('');

                const commitHtml = entry.commitUrl && entry.commitUrl !== '#'
                    ? `<a href="${escapeHTML(entry.commitUrl)}" target="_blank" rel="noopener noreferrer" class="repo-commit-link">${escapeHTML(entry.commitLabel)} ↗</a>`
                    : `<span class="repo-commit-muted">${escapeHTML(entry.commitLabel || 'N/A')}</span>`;

                item.innerHTML = `
                    <div class="repo-update-top">
                        <span class="repo-update-workflow">${escapeHTML(entry.workflow)}</span>
                        <span class="repo-update-time">${escapeHTML(entry.timestamp)}</span>
                    </div>
                    <div class="repo-update-actor-row">
                        <span class="repo-update-actor">Triggered by: <strong>${escapeHTML(entry.triggeredBy)}</strong></span>
                        ${commitHtml}
                    </div>
                    <div class="repo-update-files">${filePills}</div>
                `;
                listContainer.appendChild(item);
            });
        } catch (err) {
            console.warn('Could not load automated repository updates:', err);
            listContainer.innerHTML = '<p class="empty-list-text">Unable to load automated update log.</p>';
        }
    }

    // Load logged-in user's recent submissions for dashboard list
    async function loadUserSubmissions() {
        const listContainer = document.getElementById('user-submissions-list');
        if (!listContainer || !currentSessionUser || !supabaseClient) return;

        try {
            const { data, error } = await supabaseClient
                .from('event_submissions')
                .select('*')
                .eq('user_id', currentSessionUser.id)
                .order('created_at', { ascending: false })
                .limit(5);

            if (error || !data || data.length === 0) {
                listContainer.innerHTML = '<p class="empty-list-text">No submissions yet. Propose an event to get started!</p>';
                return;
            }

            listContainer.innerHTML = '';
            data.forEach(sub => {
                const item = document.createElement('div');
                item.className = 'dashboard-submission-item';
                item.style.padding = '0.5rem 0.75rem';
                item.style.background = 'var(--bg-secondary)';
                item.style.borderRadius = '6px';
                item.style.display = 'flex';
                item.style.justifyContent = 'space-between';
                item.style.alignItems = 'center';
                item.style.fontSize = '0.82rem';

                const statusColor = sub.status === 'approved' ? '#10b981' : (sub.status === 'rejected' ? '#ef4444' : 'var(--accent)');
                item.innerHTML = `
                    <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 70%;">
                        <strong>${escapeHTML(sub.data ? sub.data.title : 'Raid')}</strong>
                        <div style="color: var(--text-muted); font-size: 0.75rem;">${sub.submission_type === 'update' ? `Edit to Raid #${sub.raid_num}` : 'New Raid'}</div>
                    </div>
                    <span style="color: ${statusColor}; font-weight: 700; text-transform: capitalize;">${escapeHTML(sub.status)}</span>
                `;
                listContainer.appendChild(item);
            });
        } catch (e) {
            listContainer.innerHTML = '<p class="empty-list-text">Unable to load submissions history.</p>';
        }
    }

    // Update pending badge count for admin/mods
    async function updateStaffBadgeCount() {
        if (!supabaseClient) return;
        try {
            const { count, error } = await supabaseClient
                .from('event_submissions')
                .select('*', { count: 'exact', head: true })
                .eq('status', 'pending');

            if (!error && count !== null) {
                const dashBadge = document.getElementById('pending-reviews-count-badge');
                const reviewBadge = document.getElementById('review-pending-badge');
                if (dashBadge) dashBadge.innerText = count;
                if (reviewBadge) reviewBadge.innerText = count;
            }
        } catch (e) {
            // Ignore badge count failure
        }
    }

    // Proposal Input Mode State & Helpers
    let currentProposalInputMode = 'form';

    function switchProposalInputMode(mode, syncData = true) {
        currentProposalInputMode = mode;
        const pillForm = document.getElementById('mode-pill-form');
        const pillJson = document.getElementById('mode-pill-json');
        const formView = document.getElementById('proposal-form-fields-view');
        const jsonView = document.getElementById('proposal-json-view');
        const indicator = document.getElementById('mode-active-indicator');
        const rawJsonTextarea = document.getElementById('form-json-raw');
        const raidForm = document.getElementById('raid-submission-form');

        if (mode === 'json') {
            if (pillForm) {
                pillForm.classList.remove('active');
                pillForm.setAttribute('aria-selected', 'false');
            }
            if (pillJson) {
                pillJson.classList.add('active');
                pillJson.setAttribute('aria-selected', 'true');
            }
            if (formView) formView.style.display = 'none';
            if (jsonView) jsonView.style.display = 'block';
            if (indicator) indicator.textContent = 'Direct Gemini JSON block mode';
            if (raidForm) raidForm.noValidate = true;

            if (syncData && rawJsonTextarea) {
                const currentVal = rawJsonTextarea.value.trim();
                if (!currentVal) {
                    const currentFormObj = getRaidObjectFromForm();
                    if (currentFormObj && currentFormObj.title) {
                        rawJsonTextarea.value = JSON.stringify(currentFormObj, null, 2);
                    } else {
                        const targetNum = parseInt(document.getElementById('form-target-raid-num').value, 10) || 1;
                        rawJsonTextarea.value = getStarterJsonTemplate(targetNum);
                    }
                }
            }
            updateJsonSyntaxBadge();
        } else {
            if (pillForm) {
                pillForm.classList.add('active');
                pillForm.setAttribute('aria-selected', 'true');
            }
            if (pillJson) {
                pillJson.classList.remove('active');
                pillJson.setAttribute('aria-selected', 'false');
            }
            if (formView) formView.style.display = 'block';
            if (jsonView) jsonView.style.display = 'none';
            if (indicator) indicator.textContent = 'Interactive form input';
            if (raidForm) raidForm.noValidate = false;

            if (syncData && rawJsonTextarea) {
                const rawVal = rawJsonTextarea.value.trim();
                if (rawVal) {
                    try {
                        let parsed = JSON.parse(rawVal);
                        if (Array.isArray(parsed) && parsed.length > 0) parsed = parsed[0];
                        if (parsed && typeof parsed === 'object') {
                            populateFormFromRaidObject(parsed);
                        }
                    } catch (e) {
                        // Ignore syntax errors during toggle
                    }
                }
            }
        }
    }

    function updateJsonSyntaxBadge() {
        const indicator = document.getElementById('json-syntax-indicator');
        const jsonTextarea = document.getElementById('form-json-raw');
        if (!indicator || !jsonTextarea) return;

        const text = jsonTextarea.value.trim();
        if (!text) {
            indicator.className = 'json-syntax-badge';
            indicator.innerText = 'Empty (Paste JSON block)';
            return;
        }

        try {
            let parsed = JSON.parse(text);
            if (Array.isArray(parsed)) {
                if (parsed.length === 0) throw new Error("Array is empty");
                parsed = parsed[0];
            }
            if (!parsed || typeof parsed !== 'object') {
                throw new Error("Must be a JSON object");
            }
            const raidNum = parsed.Raid_Num !== undefined ? `#${parsed.Raid_Num}` : 'No #';
            const title = parsed.title ? `"${parsed.title.slice(0, 20)}${parsed.title.length > 20 ? '...' : ''}"` : 'Untitled';
            indicator.className = 'json-syntax-badge valid';
            indicator.innerText = `✓ Valid JSON: Raid ${raidNum} • ${title}`;
        } catch (e) {
            indicator.className = 'json-syntax-badge invalid';
            indicator.innerText = `⚠ Syntax Error: ${e.message.slice(0, 36)}`;
        }
    }

    function getStarterJsonTemplate(raidNum) {
        const num = raidNum || 1;
        return JSON.stringify({
            "Raid_Num": num,
            "title": "New Event Title 2026",
            "Status": "Future",
            "Type": "Hackathons",
            "dateRange": "DD - DD Month YYYY",
            "startDate": "2026-11-15",
            "endDate": "2026-11-17",
            "RegEndDate": "2026-11-10",
            "venue": "Campus / Venue, Dhaka, Bangladesh",
            "fee": "Free",
            "details": "Comprehensive description of the competition or raid...",
            "subEvents": [
                {
                    "title": "Main Track / Hackathon",
                    "details": "Details about the track, round, or contest segment."
                }
            ],
            "links": {
                "Official Website": "https://...",
                "Registration": "https://...",
                "Facebook Post": "https://facebook.com/..."
            },
            "OutsideDhaka": false,
            "IsOnline": false
        }, null, 2);
    }

    function getRaidObjectFromForm() {
        const raidNumInput = document.getElementById('form-raid-num');
        const raidNum = raidNumInput ? (parseInt(raidNumInput.value, 10) || 1) : 1;
        const title = (document.getElementById('form-title')?.value || '').trim();
        const type = document.getElementById('form-type')?.value || 'Hackathons';
        const status = document.getElementById('form-status')?.value || 'Future';
        const dateRange = (document.getElementById('form-date-range')?.value || '').trim();
        const startDate = document.getElementById('form-start-date')?.value || '';
        const endDate = document.getElementById('form-end-date')?.value || '';
        const regEndDate = document.getElementById('form-reg-end-date')?.value || endDate;
        const venue = (document.getElementById('form-venue')?.value || '').trim();
        const city = (document.getElementById('form-city')?.value || '').trim();
        const isOnline = Boolean(document.getElementById('form-is-online')?.checked);
        const outsideDhaka = Boolean(document.getElementById('form-outside-dhaka')?.checked);
        const fee = (document.getElementById('form-fee')?.value || '').trim() || 'Free';
        const details = (document.getElementById('form-details')?.value || '').trim();

        const subEvents = [];
        const subRows = document.querySelectorAll('#sub-events-repeater .sub-event-row');
        subRows.forEach(row => {
            const st = row.querySelector('.sub-event-title-input')?.value.trim();
            const sd = row.querySelector('.sub-event-details-input')?.value.trim();
            if (st) subEvents.push({ title: st, details: sd });
        });

        const links = collectLinksFromForm();

        const obj = {
            Raid_Num: raidNum,
            title: title,
            Status: status,
            Type: type,
            dateRange: dateRange,
            startDate: startDate,
            endDate: endDate,
            RegEndDate: regEndDate,
            venue: venue,
            fee: fee,
            details: details,
            subEvents: subEvents,
            links: links,
            OutsideDhaka: outsideDhaka,
            IsOnline: isOnline
        };
        if (city) obj.city = city;
        return obj;
    }

    function populateFormFromRaidObject(data) {
        if (!data || typeof data !== 'object') return;

        if (data.Raid_Num !== undefined) {
            const rnInput = document.getElementById('form-raid-num');
            const trnInput = document.getElementById('form-target-raid-num');
            if (rnInput) rnInput.value = data.Raid_Num;
            if (trnInput) trnInput.value = data.Raid_Num;
        }
        if (data.title) {
            const t = document.getElementById('form-title');
            if (t) t.value = data.title;
        }
        if (data.Type) {
            const typeSel = document.getElementById('form-type');
            if (typeSel) {
                // Ensure value exists in options; if custom, create option dynamically
                let optExists = Array.from(typeSel.options).some(o => o.value === data.Type);
                if (!optExists) {
                    const customOpt = document.createElement('option');
                    customOpt.value = data.Type;
                    customOpt.textContent = data.Type;
                    typeSel.appendChild(customOpt);
                }
                typeSel.value = data.Type;
            }
        }
        if (data.Status) {
            const stSel = document.getElementById('form-status');
            if (stSel) stSel.value = data.Status;
        }
        if (data.dateRange) {
            const dr = document.getElementById('form-date-range');
            if (dr) dr.value = data.dateRange;
        }
        if (data.startDate) {
            const sd = document.getElementById('form-start-date');
            if (sd) sd.value = data.startDate;
        }
        if (data.endDate) {
            const ed = document.getElementById('form-end-date');
            if (ed) ed.value = data.endDate;
        }
        if (data.RegEndDate) {
            const red = document.getElementById('form-reg-end-date');
            if (red) red.value = data.RegEndDate;
        }
        if (data.venue) {
            const v = document.getElementById('form-venue');
            if (v) v.value = data.venue;
        }
        if (data.city) {
            const c = document.getElementById('form-city');
            if (c) c.value = data.city;
        }
        if (data.fee !== undefined) {
            const f = document.getElementById('form-fee');
            if (f) f.value = data.fee;
        }
        if (data.details) {
            const d = document.getElementById('form-details');
            if (d) d.value = data.details;
        }

        const onlineCheck = document.getElementById('form-is-online');
        if (onlineCheck) onlineCheck.checked = Boolean(data.IsOnline);

        const dhakaCheck = document.getElementById('form-outside-dhaka');
        if (dhakaCheck) dhakaCheck.checked = Boolean(data.OutsideDhaka);

        const links = data.links || {};
        const standardKeys = new Set();

        const webInput = document.getElementById('form-link-website');
        const webVal = links['Event Website'] || links['Official Website'] || links['Official Portal'] || links['Website'] || '';
        if (webInput) webInput.value = webVal;
        if (webVal) {
            for (const k of ['Event Website', 'Official Website', 'Official Portal', 'Website']) {
                if (links[k]) standardKeys.add(k);
            }
        }

        const regInput = document.getElementById('form-link-registration');
        const regVal = links['Registration'] || links['Registration Portal'] || links['CTF Registration'] || '';
        if (regInput) regInput.value = regVal;
        if (regVal) {
            for (const k of ['Registration', 'Registration Portal', 'CTF Registration']) {
                if (links[k]) standardKeys.add(k);
            }
        }

        const fbInput = document.getElementById('form-link-facebook');
        const fbVal = links['Facebook Event'] || links['Facebook Post'] || '';
        if (fbInput) fbInput.value = fbVal;
        if (fbVal) {
            for (const k of ['Facebook Event', 'Facebook Post']) {
                if (links[k]) standardKeys.add(k);
            }
        }

        const notesInput = document.getElementById('form-link-notes');
        const notesVal = links['notes'] || '';
        if (notesInput) notesInput.value = notesVal;
        if (notesVal) standardKeys.add('notes');

        // Populate custom links repeater with any other links (image links, docs, etc.)
        const customLinksRepeater = document.getElementById('custom-links-repeater');
        if (customLinksRepeater) {
            customLinksRepeater.innerHTML = '';
            Object.entries(links).forEach(([name, url]) => {
                if (!standardKeys.has(name) && url) {
                    addCustomLinkRow(name, url);
                }
            });
        }

        const repeater = document.getElementById('sub-events-repeater');
        if (repeater) {
            repeater.innerHTML = '';
            if (Array.isArray(data.subEvents) && data.subEvents.length > 0) {
                data.subEvents.forEach(se => addSubEventRow(se.title, se.details));
            } else {
                addSubEventRow('', '');
            }
        }
    }

    // Open Event Proposal / Edit Modal
    window.openEventFormModal = function (mode, existingRaid = null, initialInputMode = 'form') {
        if (!currentSessionUser) {
            openModal('auth-modal', { clearStack: true });
            showModalAlert('auth-alert', 'Please sign in to propose an event or update raids.', 'info');
            return;
        }

        clearModalAlert('event-form-alert');
        const formModeTag = document.getElementById('event-form-mode-tag');
        const formTitle = document.getElementById('event-form-modal-title');
        const formSubmittionType = document.getElementById('form-submission-type');
        const formTargetRaidNum = document.getElementById('form-target-raid-num');

        const raidNumInput = document.getElementById('form-raid-num');
        const titleInput = document.getElementById('form-title');
        const typeSelect = document.getElementById('form-type');
        const statusSelect = document.getElementById('form-status');
        const dateRangeInput = document.getElementById('form-date-range');
        const startDateInput = document.getElementById('form-start-date');
        const endDateInput = document.getElementById('form-end-date');
        const regEndDateInput = document.getElementById('form-reg-end-date');
        const venueInput = document.getElementById('form-venue');
        const cityInput = document.getElementById('form-city');
        const isOnlineCheck = document.getElementById('form-is-online');
        const outsideDhakaCheck = document.getElementById('form-outside-dhaka');
        const feeInput = document.getElementById('form-fee');
        const detailsInput = document.getElementById('form-details');

        const webInput = document.getElementById('form-link-website');
        const regLinkInput = document.getElementById('form-link-registration');
        const fbInput = document.getElementById('form-link-facebook');
        const notesInput = document.getElementById('form-link-notes');
        const noteInput = document.getElementById('form-submitter-note');
        const jsonRawTextarea = document.getElementById('form-json-raw');

        const subEventsRepeater = document.getElementById('sub-events-repeater');
        if (subEventsRepeater) subEventsRepeater.innerHTML = '';

        // Reset mode to requested input mode (Form View by default)
        switchProposalInputMode(initialInputMode === 'json' ? 'json' : 'form', false);

        if (mode === 'update' && existingRaid) {
            if (formModeTag) formModeTag.innerText = `Edit Proposal • Raid #${existingRaid.Raid_Num}`;
            if (formTitle) formTitle.innerText = `Propose Updates for Raid #${existingRaid.Raid_Num}`;
            if (formSubmittionType) formSubmittionType.value = 'update';
            if (formTargetRaidNum) formTargetRaidNum.value = existingRaid.Raid_Num;

            populateFormFromRaidObject(existingRaid);
            noteInput.value = '';

            if (jsonRawTextarea) {
                jsonRawTextarea.value = JSON.stringify(existingRaid, null, 2);
            }

        } else {
            // New raid proposal
            let nextNum = 1;
            const pastRaidsData = pages.getRaidsData();
            if (pastRaidsData && pastRaidsData.length > 0) {
                const nums = pastRaidsData.map(r => r.Raid_Num).filter(n => typeof n === 'number');
                if (nums.length > 0) nextNum = Math.max(...nums) + 1;
            }

            if (formModeTag) formModeTag.innerText = 'New Campaign Proposal';
            if (formTitle) formTitle.innerText = 'Propose New Raid Campaign';
            if (formSubmittionType) formSubmittionType.value = 'new';
            if (formTargetRaidNum) formTargetRaidNum.value = nextNum;

            raidNumInput.value = nextNum;
            titleInput.value = '';
            typeSelect.value = 'Hackathons';
            statusSelect.value = 'Future';
            dateRangeInput.value = '';
            startDateInput.value = '';
            endDateInput.value = '';
            regEndDateInput.value = '';
            venueInput.value = '';
            cityInput.value = '';
            isOnlineCheck.checked = false;
            outsideDhakaCheck.checked = false;
            feeInput.value = 'Free';
            detailsInput.value = '';

            webInput.value = '';
            regLinkInput.value = '';
            fbInput.value = '';
            notesInput.value = '';
            noteInput.value = '';

            if (jsonRawTextarea) {
                jsonRawTextarea.value = getStarterJsonTemplate(nextNum);
            }

            addSubEventRow('', '');
            const customRepeater = document.getElementById('custom-links-repeater');
            if (customRepeater) customRepeater.innerHTML = '';
        }

        updateJsonSyntaxBadge();
        openModal('event-form-modal', { pushPrevious: true });
    };

    // Helper: Add dynamic sub-event row in repeater
    function addSubEventRow(title = '', details = '') {
        const repeater = document.getElementById('sub-events-repeater');
        if (!repeater) return;

        const row = document.createElement('div');
        row.className = 'sub-event-row';
        row.innerHTML = `
            <div class="sub-event-row-top">
                <input type="text" class="form-input sub-event-title-input" placeholder="Sub-event / Track title (e.g. 48-Hour CTF)" value="${escapeHTML(title)}" aria-label="Sub-event or track title" required>
                <button type="button" class="remove-sub-event-btn" title="Remove sub-event" aria-label="Remove sub-event">&times;</button>
            </div>
            <textarea class="form-input form-textarea sub-event-details-input" rows="2" placeholder="Sub-event description or schedule details..." aria-label="Sub-event description or schedule details">${escapeHTML(details)}</textarea>
        `;

        row.querySelector('.remove-sub-event-btn').addEventListener('click', () => {
            row.remove();
        });

        repeater.appendChild(row);
    }

    // Helper: Add dynamic custom link row in repeater
    function addCustomLinkRow(name = '', url = '') {
        const repeater = document.getElementById('custom-links-repeater');
        if (!repeater) return;

        const row = document.createElement('div');
        row.className = 'custom-link-row';
        row.innerHTML = `
            <input type="text" class="form-input custom-link-name-input" list="custom-link-preset-suggestions" placeholder="Label (e.g. Poster Image, Rulebook)" value="${escapeHTML(name)}" aria-label="Custom link or document title" required>
            <input type="text" class="form-input custom-link-url-input" placeholder="URL or path (https://... or doc/...)" value="${escapeHTML(url)}" aria-label="Custom link URL or relative path" required>
            <button type="button" class="remove-custom-link-btn" title="Remove custom link" aria-label="Remove custom link">&times;</button>
        `;

        row.querySelector('.remove-custom-link-btn').addEventListener('click', () => {
            row.remove();
        });

        repeater.appendChild(row);
    }

    // Helper: Collect all links (standard + custom rows) from proposal form
    function collectLinksFromForm() {
        const links = {};
        const webLink = (document.getElementById('form-link-website')?.value || '').trim();
        const regLink = (document.getElementById('form-link-registration')?.value || '').trim();
        const fbLink = (document.getElementById('form-link-facebook')?.value || '').trim();
        const notesLink = (document.getElementById('form-link-notes')?.value || '').trim();

        if (webLink) links['Event Website'] = webLink;
        if (regLink) links['Registration'] = regLink;
        if (fbLink) links['Facebook Event'] = fbLink;
        if (notesLink) links['notes'] = notesLink;

        const customRows = document.querySelectorAll('#custom-links-repeater .custom-link-row');
        customRows.forEach(row => {
            const name = (row.querySelector('.custom-link-name-input')?.value || '').trim();
            const url = (row.querySelector('.custom-link-url-input')?.value || '').trim();
            if (name && url) {
                links[name] = url;
            }
        });

        return links;
    }

    // Open Review Dashboard Modal (Staff Only)
    async function openReviewDashboardModal() {
        if (currentUserRole !== 'admin' && currentUserRole !== 'mod') {
            alert('Access restricted: Only guild admins and moderators can access the Review Dashboard.');
            return;
        }

        openModal('review-dashboard-modal', { pushPrevious: true });
        await fetchSubmissions();
        renderSubmissionsList();
    }

    // Fetch Submissions from Supabase
    async function fetchSubmissions() {
        const container = document.getElementById('review-submissions-container');
        if (!container || !supabaseClient) return;

        container.innerHTML = '<div class="review-loading-state">Loading submissions from database...</div>';
        clearModalAlert('review-dashboard-alert');

        try {
            const { data, error } = await supabaseClient
                .from('event_submissions')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) {
                if (error.code === '42P01' || (error.message && error.message.includes('does not exist'))) {
                    container.innerHTML = `
                        <div style="padding: 1.5rem; text-align: center; color: var(--text-muted); background: var(--bg-tertiary); border-radius: 12px; border: 1px dashed var(--border-color);">
                            <p style="font-size: 1.1rem; color: var(--text-primary); margin-bottom: 0.5rem;">Database Table Not Found</p>
                            <p style="font-size: 0.9rem; margin-bottom: 1rem;">The <code>event_submissions</code> table has not been initialized in Supabase yet.</p>
                            <p style="font-size: 0.85rem;">Run the migration script <strong>doc/db/event_raids_schema.sql</strong> in your Supabase SQL Editor to enable real-time reviews.</p>
                        </div>
                    `;
                    return;
                }
                throw error;
            }

            currentSubmissionsList = data || [];

            // Update badge counts
            const pendingCount = currentSubmissionsList.filter(s => s.status === 'pending').length;
            const approvedCount = currentSubmissionsList.filter(s => s.status === 'approved').length;
            const rejectedCount = currentSubmissionsList.filter(s => s.status === 'rejected').length;

            const pBadge = document.getElementById('review-pending-badge');
            const aBadge = document.getElementById('review-approved-badge');
            const rBadge = document.getElementById('review-rejected-badge');
            if (pBadge) pBadge.innerText = pendingCount;
            if (aBadge) aBadge.innerText = approvedCount;
            if (rBadge) rBadge.innerText = rejectedCount;

            const dashBadge = document.getElementById('pending-reviews-count-badge');
            if (dashBadge) dashBadge.innerText = pendingCount;

        } catch (err) {
            console.error("Fetch submissions error:", err);
            container.innerHTML = `<p class="empty-list-text" style="color: #ef4444;">Failed to load submissions: ${escapeHTML(err.message)}</p>`;
        }
    }

    // Render Submissions List based on current status filter
    function renderSubmissionsList() {
        const container = document.getElementById('review-submissions-container');
        if (!container) return;

        const filtered = currentSubmissionsList.filter(s => s.status === currentReviewFilter);

        if (filtered.length === 0) {
            container.innerHTML = `<p class="empty-list-text">No ${currentReviewFilter} submissions found.</p>`;
            return;
        }

        container.innerHTML = '';

        filtered.forEach(sub => {
            const card = document.createElement('div');
            card.className = 'review-card';

            const createdDate = sub.created_at ? new Date(sub.created_at).toLocaleDateString(undefined, {
                year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
            }) : 'Recent';

            const raidData = sub.data || {};
            const isUpdate = sub.submission_type === 'update';
            const badgeClass = isUpdate ? 'type-update' : 'type-new';
            const badgeLabel = isUpdate ? `Update: Raid #${sub.raid_num}` : 'New Raid Proposal';

            // Find original raid for diff if updating
            let originalRaid = null;
            const pastRaidsData = pages.getRaidsData();
            if (isUpdate && pastRaidsData) {
                originalRaid = pastRaidsData.find(r => r.Raid_Num === sub.raid_num);
            }

            let diffHtml = '';
            if (isUpdate && originalRaid) {
                diffHtml = buildDiffTable(originalRaid, raidData);
            } else {
                diffHtml = buildNewRaidSummary(raidData);
            }

            let actionsHtml = '';
            if (sub.status === 'pending') {
                actionsHtml = `
                    <div class="review-actions-row">
                        <button type="button" class="btn-reject" data-reject-id="${sub.id}">Reject</button>
                        <button type="button" class="btn-approve" data-approve-id="${sub.id}">Approve Proposal</button>
                    </div>
                `;
            } else {
                actionsHtml = `
                    <div style="font-size: 0.8rem; color: var(--text-muted); text-align: right;">
                        Status: <strong style="text-transform: capitalize; color: ${sub.status === 'approved' ? '#10b981' : '#ef4444'}">${sub.status}</strong>
                        ${sub.reviewed_at ? ` on ${new Date(sub.reviewed_at).toLocaleDateString()}` : ''}
                        ${sub.review_notes ? `<br>Note: <em>${escapeHTML(sub.review_notes)}</em>` : ''}
                    </div>
                `;
            }

            card.innerHTML = `
                <div class="review-card-header">
                    <div class="review-card-title-group">
                        <h4>${escapeHTML(raidData.title || 'Untitled Raid')}</h4>
                        <p class="review-submitter-meta">
                            Submitted by <strong>${escapeHTML(sub.user_name || sub.user_email)}</strong> (${escapeHTML(sub.user_email)}) • ${createdDate}
                        </p>
                    </div>
                    <span class="review-type-badge ${badgeClass}">${badgeLabel}</span>
                </div>

                ${sub.review_notes ? `<div style="font-size: 0.85rem; color: var(--text-secondary); background: var(--bg-secondary); padding: 0.5rem 0.75rem; border-radius: 6px;"><strong>Submitter Note:</strong> ${escapeHTML(sub.review_notes)}</div>` : ''}

                <div class="review-details-box">
                    ${diffHtml}
                </div>

                ${actionsHtml}
            `;

            // Action button listeners
            const approveBtn = card.querySelector('[data-approve-id]');
            if (approveBtn) {
                approveBtn.addEventListener('click', () => approveSubmission(sub));
            }

            const rejectBtn = card.querySelector('[data-reject-id]');
            if (rejectBtn) {
                rejectBtn.addEventListener('click', () => rejectSubmission(sub));
            }

            container.appendChild(card);
        });
    }

    // Helper: Build Side-by-Side Diff Table for Updates
    function buildDiffTable(oldRaid, newRaid) {
        const fields = [
            { label: 'Title', oldVal: oldRaid.title, newVal: newRaid.title },
            { label: 'Type', oldVal: oldRaid.Type, newVal: newRaid.Type },
            { label: 'Status', oldVal: oldRaid.Status, newVal: newRaid.Status },
            { label: 'Dates', oldVal: oldRaid.dateRange, newVal: newRaid.dateRange },
            { label: 'Start Date', oldVal: oldRaid.startDate, newVal: newRaid.startDate },
            { label: 'End Date', oldVal: oldRaid.endDate, newVal: newRaid.endDate },
            { label: 'Registration End', oldVal: oldRaid.RegEndDate, newVal: newRaid.RegEndDate },
            { label: 'Venue', oldVal: oldRaid.venue, newVal: newRaid.venue },
            { label: 'City', oldVal: oldRaid.city || '', newVal: newRaid.city || '' },
            { label: 'Fee', oldVal: oldRaid.fee, newVal: newRaid.fee },
            { label: 'Virtual / Online', oldVal: Boolean(oldRaid.IsOnline), newVal: Boolean(newRaid.IsOnline) },
            { label: 'Outside Dhaka', oldVal: Boolean(oldRaid.OutsideDhaka), newVal: Boolean(newRaid.OutsideDhaka) }
        ];

        let rows = '';
        fields.forEach(f => {
            const hasChanged = String(f.oldVal) !== String(f.newVal);
            rows += `
                <tr>
                    <th>${escapeHTML(f.label)}</th>
                    <td>
                        ${hasChanged ? `<span class="diff-val-old">${escapeHTML(String(f.oldVal || '-'))}</span> &rarr; ` : ''}
                        <span class="${hasChanged ? 'diff-val-new' : ''}">${escapeHTML(String(f.newVal || '-'))}</span>
                    </td>
                </tr>
            `;
        });

        return `
            <table class="review-diff-table">
                <tbody>${rows}</tbody>
            </table>
        `;
    }

    // Helper: Build New Raid Summary Table
    function buildNewRaidSummary(newRaid) {
        return `
            <table class="review-diff-table">
                <tbody>
                    <tr><th>Type</th><td>${escapeHTML(newRaid.Type || '-')}</td></tr>
                    <tr><th>Date Range</th><td>${escapeHTML(newRaid.dateRange || '-')} (${escapeHTML(newRaid.startDate || '')} to ${escapeHTML(newRaid.endDate || '')})</td></tr>
                    <tr><th>Registration</th><td>${escapeHTML(newRaid.RegEndDate || '-')}</td></tr>
                    <tr><th>Venue</th><td>${escapeHTML(newRaid.venue || '-')} ${newRaid.IsOnline ? '(Online)' : ''}</td></tr>
                    <tr><th>Fee</th><td>${escapeHTML(newRaid.fee || 'Free')}</td></tr>
                    <tr><th>Details</th><td>${escapeHTML(newRaid.details || '-')}</td></tr>
                    <tr><th>Sub-Events</th><td>${Array.isArray(newRaid.subEvents) ? newRaid.subEvents.map(s => `<strong>${escapeHTML(s.title)}</strong>`).join(', ') : 'None'}</td></tr>
                    <tr><th>Links & Documents</th><td>${newRaid.links && Object.keys(newRaid.links).length > 0 ? Object.entries(newRaid.links).map(([k, v]) => `<strong>${escapeHTML(k)}:</strong> <a href="${escapeHTML(sanitizeUrl(v, { allowRelative: true }))}" target="_blank" rel="noopener noreferrer" style="color: var(--accent); text-decoration: underline;">${escapeHTML(v)}</a>`).join('<br>') : 'None'}</td></tr>
                </tbody>
            </table>
        `;
    }

    // Approve a submission
    async function approveSubmission(submission) {
        if (!confirm(`Are you sure you want to approve "${submission.data ? submission.data.title : 'this submission'}"?`)) {
            return;
        }

        try {
            if (!supabaseClient) throw new Error("Database not connected.");

            const { error } = await supabaseClient
                .from('event_submissions')
                .update({
                    status: 'approved',
                    reviewer_id: currentSessionUser.id,
                    reviewer_email: currentSessionUser.email,
                    reviewed_at: new Date().toISOString()
                })
                .eq('id', submission.id);

            if (error) throw error;

            // Apply in-memory update so the active user sees the approved data immediately
            applyApprovedSubmissionToMemory(submission);

            showModalAlert('review-dashboard-alert', 'Submission approved successfully!', 'success');
            await fetchSubmissions();
            renderSubmissionsList();
            pages.filterAndRenderRaids();

        } catch (err) {
            console.error("Approve error:", err);
            showModalAlert('review-dashboard-alert', err.message || 'Failed to approve submission.');
        }
    }

    // Reject a submission
    async function rejectSubmission(submission) {
        const reason = prompt("Enter a reason or feedback for rejection (optional):", "");
        if (reason === null) return; // User cancelled

        try {
            if (!supabaseClient) throw new Error("Database not connected.");

            const { error } = await supabaseClient
                .from('event_submissions')
                .update({
                    status: 'rejected',
                    reviewer_id: currentSessionUser.id,
                    reviewer_email: currentSessionUser.email,
                    review_notes: reason ? reason.trim() : submission.review_notes,
                    reviewed_at: new Date().toISOString()
                })
                .eq('id', submission.id);

            if (error) throw error;

            // If it was cached as approved, remove it from cache
            try {
                const raw = localStorage.getItem('event_raids_approved_cache');
                if (raw) {
                    let cache = JSON.parse(raw);
                    if (Array.isArray(cache)) {
                        cache = cache.filter(item => item.id !== submission.id);
                        localStorage.setItem('event_raids_approved_cache', JSON.stringify(cache));
                    }
                }
            } catch (e) { }

            showModalAlert('review-dashboard-alert', 'Submission rejected.', 'info');
            await fetchSubmissions();
            renderSubmissionsList();

        } catch (err) {
            console.error("Reject error:", err);
            showModalAlert('review-dashboard-alert', err.message || 'Failed to reject submission.');
        }
    }

    // Apply cached approved submissions from localStorage
    function applyCachedApprovedSubmissions() {
        try {
            const cached = localStorage.getItem('event_raids_approved_cache');
            if (cached) {
                const approvedList = JSON.parse(cached);
                if (Array.isArray(approvedList) && approvedList.length > 0) {
                    applyApprovedSubmissionsToDataset(approvedList);
                }
            }
        } catch (e) {
            console.warn("Could not read approved submissions cache:", e);
        }
    }

    // Apply approved submissions (array or single object) directly into pastRaidsData
    function applyApprovedSubmissionsToDataset(submissions) {
        const pastRaidsData = pages.getRaidsData();
        if (!pastRaidsData) return false;
        const list = Array.isArray(submissions) ? submissions : [submissions];
        let hasChanges = false;

        list.forEach(sub => {
            if (!sub || !sub.data) return;
            const raidPayload = sub.data;
            const targetRaidNum = sub.raid_num || raidPayload.Raid_Num;

            if (sub.submission_type === 'update') {
                const index = pastRaidsData.findIndex(r => r.Raid_Num === targetRaidNum);
                if (index !== -1) {
                    const existingJson = JSON.stringify(pastRaidsData[index]);
                    const mergedLinks = (pastRaidsData[index].links || raidPayload.links)
                        ? Object.assign({}, pastRaidsData[index].links || {}, raidPayload.links || {})
                        : undefined;
                    const merged = Object.assign({}, pastRaidsData[index], raidPayload);
                    if (mergedLinks) merged.links = mergedLinks;
                    if (JSON.stringify(merged) !== existingJson) {
                        pastRaidsData[index] = merged;
                        hasChanges = true;
                    }
                }
            } else {
                // New raid: Check if already present to avoid duplicates
                const index = pastRaidsData.findIndex(r => r.Raid_Num === raidPayload.Raid_Num);
                if (index !== -1) {
                    const existingJson = JSON.stringify(pastRaidsData[index]);
                    const merged = Object.assign({}, pastRaidsData[index], raidPayload);
                    if (JSON.stringify(merged) !== existingJson) {
                        pastRaidsData[index] = merged;
                        hasChanges = true;
                    }
                } else {
                    pastRaidsData.unshift(raidPayload);
                    hasChanges = true;
                }
            }
        });

        if (hasChanges) {
            pastRaidsData.sort((a, b) => (b.Raid_Num || 0) - (a.Raid_Num || 0));
        }

        return hasChanges;
    }

    // Sync approved submissions from Supabase and cache them
    async function syncApprovedSubmissionsFromDatabase() {
        if (!supabaseClient) return;
        const publicCols = 'id, submission_type, raid_num, data, created_at, reviewed_at';
        try {
            let { data, error } = await supabaseClient.rpc('get_public_approved_submissions');

            if (error && isMissingRelationError(error)) {
                const viewFallback = await supabaseClient
                    .from('public_approved_submissions')
                    .select(publicCols)
                    .order('created_at', { ascending: true });
                data = viewFallback.data;
                error = viewFallback.error;
            }

            if (error && isMissingRelationError(error)) {
                const fallback = await supabaseClient
                    .from('event_submissions')
                    .select(publicCols)
                    .eq('status', 'approved')
                    .order('created_at', { ascending: true });
                data = fallback.data;
                error = fallback.error;
            }

            if (error) {
                return;
            }

            if (data && Array.isArray(data)) {
                try {
                    localStorage.setItem('event_raids_approved_cache', JSON.stringify(data));
                } catch (e) { }
                const changed = applyApprovedSubmissionsToDataset(data);
                if (changed) {
                    pages.filterAndRenderRaids();
                    pages.renderEventNotes();
                    if (window.renderCalendarGrid) {
                        window.renderCalendarGrid();
                    }
                }
            }
        } catch (err) {
            console.warn("Could not sync approved submissions from database:", err);
        }
    }

    // Apply approved submission directly into pastRaidsData and persist to localStorage cache
    function applyApprovedSubmissionToMemory(submission) {
        if (!pages.getRaidsData() || !submission.data) return;

        applyApprovedSubmissionsToDataset([submission]);

        // Persist to localStorage cache so it remains across page reloads
        try {
            let cache = [];
            const raw = localStorage.getItem('event_raids_approved_cache');
            if (raw) {
                try { cache = JSON.parse(raw); } catch (e) { }
            }
            if (!Array.isArray(cache)) cache = [];
            const existingIdx = cache.findIndex(item => item.id === submission.id);
            if (existingIdx !== -1) {
                cache[existingIdx] = submission;
            } else {
                cache.push(submission);
            }
            localStorage.setItem('event_raids_approved_cache', JSON.stringify(cache));
        } catch (e) {
            console.warn("Could not cache approved submission to localStorage:", e);
        }
    }

    // Helper: Normalize raid object properties into canonical schema order
    function normalizeRaidKeyOrder(raid) {
        if (!raid || typeof raid !== 'object') return raid;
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
        const normalized = {};
        canonicalKeys.forEach(k => {
            if (k in raid) normalized[k] = raid[k];
        });
        // Include any additional custom properties
        Object.keys(raid).forEach(k => {
            if (!(k in normalized)) normalized[k] = raid[k];
        });
        return normalized;
    }

    // Generate updated JSON formatted matching raids.json
    function generateUpdatedRaidsJson() {
        const pastRaidsData = pages.getRaidsData();
        if (!pastRaidsData) return '[]';
        const sorted = [...pastRaidsData].sort((a, b) => (b.Raid_Num || 0) - (a.Raid_Num || 0));
        const normalizedList = sorted.map(normalizeRaidKeyOrder);
        return JSON.stringify(normalizedList, null, 2);
    }

    // Open Mod Management Modal (Admin Only)
    async function openModManagementModal() {
        if (currentUserRole !== 'admin') {
            alert('Access restricted: Only Guild Admins can manage moderators.');
            return;
        }

        openModal('mod-management-modal', { pushPrevious: true });
        await fetchCommunityUsers();
        renderCommunityUsersList();
    }

    // Fetch Community Users from profiles & event_roles
    async function fetchCommunityUsers() {
        const listContainer = document.getElementById('mod-users-list');
        if (!listContainer || !supabaseClient) return;

        listContainer.innerHTML = '<div class="review-loading-state">Loading registered community members...</div>';
        clearModalAlert('mod-management-alert');

        try {
            // 1. Fetch registered profiles via Admin RPC (bypasses single-row profiles RLS) or fallback
            let profiles = [];
            let usedFallbackProfiles = false;

            const { data: rpcProfiles, error: rpcError } = await supabaseClient.rpc('get_event_community_users');
            if (!rpcError && Array.isArray(rpcProfiles)) {
                profiles = rpcProfiles;
            } else {
                usedFallbackProfiles = true;
                const { data: directProfiles, error: pError } = await supabaseClient
                    .from('profiles')
                    .select('id, full_name, email, student_id, department, project_tags')
                    .order('created_at', { ascending: false })
                    .limit(100);

                if (pError) throw pError;
                profiles = directProfiles || [];
            }

            // 2. Fetch existing roles
            let roleMap = {};
            try {
                const { data: roles, error: rError } = await supabaseClient
                    .from('event_roles')
                    .select('user_id, role');

                if (!rError && roles) {
                    roles.forEach(r => { roleMap[r.user_id] = r.role; });
                }
            } catch (re) {
                console.warn("Could not query event_roles:", re);
            }

            const userMap = new Map();
            (profiles || []).forEach(p => {
                if (!p || !p.id) return;
                let userRole = roleMap[p.id] || 'user';
                if (userRole === 'user' && Array.isArray(p.project_tags)) {
                    if (p.project_tags.includes('events_admin') || p.project_tags.includes('admin')) userRole = 'admin';
                    else if (p.project_tags.includes('events_mod') || p.project_tags.includes('mod')) userRole = 'mod';
                }
                userMap.set(p.id, {
                    id: p.id,
                    name: p.full_name || 'Member',
                    email: p.email || '',
                    student_id: p.student_id || 'N/A',
                    department: p.department || 'N/A',
                    role: userRole
                });
            });

            // 3. Fallback merge: also surface any contributors visible via submissions/writeups/roles
            if (usedFallbackProfiles) {
                try {
                    const [subRes, writeupRes] = await Promise.allSettled([
                        supabaseClient.from('event_submissions').select('user_id, user_name, user_email'),
                        supabaseClient.from('event_writeups').select('user_id, author_name, author_email, author_student_id, author_department')
                    ]);

                    if (subRes.status === 'fulfilled' && Array.isArray(subRes.value.data)) {
                        subRes.value.data.forEach(s => {
                            if (s && s.user_id && !userMap.has(s.user_id)) {
                                userMap.set(s.user_id, {
                                    id: s.user_id,
                                    name: s.user_name || 'Member',
                                    email: s.user_email || '',
                                    student_id: 'N/A',
                                    department: 'N/A',
                                    role: roleMap[s.user_id] || 'user'
                                });
                            }
                        });
                    }
                    if (writeupRes.status === 'fulfilled' && Array.isArray(writeupRes.value.data)) {
                        writeupRes.value.data.forEach(w => {
                            if (w && w.user_id && !userMap.has(w.user_id)) {
                                userMap.set(w.user_id, {
                                    id: w.user_id,
                                    name: w.author_name || 'Member',
                                    email: w.author_email || '',
                                    student_id: w.author_student_id || 'N/A',
                                    department: w.author_department || 'N/A',
                                    role: roleMap[w.user_id] || 'user'
                                });
                            }
                        });
                    }
                } catch (mergeErr) {
                    console.warn("Could not merge contributor users:", mergeErr);
                }

                if (userMap.size <= 1) {
                    showModalAlert('mod-management-alert', 'Only your own profile is visible due to profiles RLS. Run the updated doc/db/event_raids_schema.sql (get_event_community_users RPC) in Supabase SQL Editor to list all registered students.', 'info');
                }
            }

            communityUsersList = Array.from(userMap.values());

        } catch (err) {
            console.error("Fetch community users error:", err);
            listContainer.innerHTML = `<p class="empty-list-text" style="color: #ef4444;">Failed to load users: ${escapeHTML(err.message)}</p>`;
        }
    }

    // Render Community Users in Mod Management Modal
    function renderCommunityUsersList(searchQuery = '') {
        const listContainer = document.getElementById('mod-users-list');
        if (!listContainer) return;

        let filtered = communityUsersList;
        if (searchQuery) {
            filtered = filtered.filter(u =>
                (u.name && u.name.toLowerCase().includes(searchQuery)) ||
                (u.email && u.email.toLowerCase().includes(searchQuery)) ||
                (u.student_id && String(u.student_id).toLowerCase().includes(searchQuery))
            );
        }

        const getRolePriority = (u) => {
            if (u.role === 'admin' || (currentSessionUser && currentSessionUser.id === u.id)) return 0;
            if (u.role === 'mod') return 1;
            return 2;
        };

        filtered = [...filtered].sort((a, b) => getRolePriority(a) - getRolePriority(b));

        if (filtered.length === 0) {
            listContainer.innerHTML = '<p class="empty-list-text">No community members matched your search.</p>';
            return;
        }

        listContainer.innerHTML = '';
        filtered.forEach(u => {
            const row = document.createElement('div');
            row.className = 'mod-user-row';

            const isCurrentUser = currentSessionUser && currentSessionUser.id === u.id;
            const isAdmin = u.role === 'admin';
            const isMod = u.role === 'mod';

            let actionButton = '';
            if (isAdmin) {
                actionButton = `<span class="role-badge role-admin">Admin</span>`;
            } else if (isCurrentUser) {
                actionButton = `<span class="role-badge role-admin">You (Admin)</span>`;
            } else {
                actionButton = `
                    <button type="button" class="btn-toggle-mod ${isMod ? 'is-mod' : 'not-mod'}" data-user-id="${u.id}" data-action="${isMod ? 'revoke' : 'promote'}">
                        ${isMod ? 'Revoke Mod' : 'Appoint Mod'}
                    </button>
                `;
            }

            row.innerHTML = `
                <div class="mod-user-details">
                    <h5 class="mod-user-name">${escapeHTML(u.name)}</h5>
                    <p class="mod-user-meta">${escapeHTML(u.email)} • ID: ${escapeHTML(u.student_id)} • Dept: ${escapeHTML(u.department)}</p>
                </div>
                <div class="mod-user-action">
                    ${actionButton}
                </div>
            `;

            const toggleBtn = row.querySelector('[data-user-id]');
            if (toggleBtn) {
                toggleBtn.addEventListener('click', () => {
                    const makeMod = toggleBtn.getAttribute('data-action') === 'promote';
                    toggleModRole(u.id, makeMod);
                });
            }

            listContainer.appendChild(row);
        });
    }

    // Assign / Revoke Moderator Role in Supabase
    async function toggleModRole(userId, makeMod) {
        clearModalAlert('mod-management-alert');
        try {
            if (!supabaseClient) throw new Error("Database not connected.");

            const targetRole = makeMod ? 'mod' : 'user';

            const { error } = await supabaseClient
                .from('event_roles')
                .upsert({
                    user_id: userId,
                    role: targetRole,
                    assigned_by: currentSessionUser.id,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'user_id' });

            if (error) {
                if (error.code === '42P01' || (error.message && error.message.includes('does not exist'))) {
                    throw new Error("The 'event_roles' table has not been initialized. Please run doc/db/event_raids_schema.sql in Supabase SQL Editor.");
                }
                throw error;
            }

            showModalAlert('mod-management-alert', `Moderator role ${makeMod ? 'appointed' : 'revoked'} successfully!`, 'success');
            await fetchCommunityUsers();
            const searchVal = document.getElementById('mod-user-search-input')?.value.trim().toLowerCase() || '';
            renderCommunityUsersList(searchVal);

        } catch (err) {
            console.error("Toggle mod role error:", err);
            showModalAlert('mod-management-alert', err.message || 'Failed to update moderator role.');
        }
    }

    /* ==========================================================================
       8b. Event Writeups CMS (Temporary Writeups for Listed Raids)
       ========================================================================== */
    let writeupDraftSaveTimer = null;
    let activeWriteupDraftScope = 'general';

    function getWriteupDraftBucketKey() {
        const uid = currentSessionUser && currentSessionUser.id ? currentSessionUser.id : 'anon';
        return `ev_writeup_drafts_${uid}`;
    }

    function getWriteupDraftScope(editId, raidNum) {
        if (editId) return `edit:${editId}`;
        const parsed = parseInt(raidNum, 10);
        return !isNaN(parsed) ? `raid:${parsed}` : 'general';
    }

    function readWriteupDraftBucket() {
        try {
            const raw = safeStorage.getItem(getWriteupDraftBucketKey());
            if (!raw) return { lastScopeKey: null, drafts: {} };
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return { lastScopeKey: null, drafts: {} };
            return {
                lastScopeKey: parsed.lastScopeKey || null,
                drafts: (parsed.drafts && typeof parsed.drafts === 'object') ? parsed.drafts : {}
            };
        } catch (e) {
            return { lastScopeKey: null, drafts: {} };
        }
    }

    function writeWriteupDraftBucket(bucket) {
        try {
            const remainingKeys = Object.keys(bucket.drafts || {});
            if (remainingKeys.length === 0) {
                safeStorage.removeItem(getWriteupDraftBucketKey());
                return;
            }
            safeStorage.setItem(getWriteupDraftBucketKey(), JSON.stringify(bucket));
        } catch (e) {
            console.warn('Could not persist writeup draft:', e);
        }
    }

    function setWriteupDraftStatus(mode = 'idle', label = 'Auto-save ready') {
        const badge = document.getElementById('writeup-draft-status');
        const discardBtn = document.getElementById('discard-writeup-draft-btn');
        if (badge) {
            badge.className = mode === 'saved'
                ? 'writeup-draft-badge saved'
                : (mode === 'restored' ? 'writeup-draft-badge restored' : 'writeup-draft-badge');
            badge.textContent = label;
        }
        if (discardBtn) {
            discardBtn.style.display = (mode === 'saved' || mode === 'restored') ? 'inline-block' : 'none';
        }
    }

    function collectCurrentWriteupFields() {
        const editId = (document.getElementById('writeup-edit-id')?.value || '').trim();
        const raidVal = (document.getElementById('writeup-raid-select')?.value || '').trim();
        const title = document.getElementById('writeup-title')?.value || '';
        const tags = document.getElementById('writeup-tags')?.value || '';
        const content = document.getElementById('writeup-content')?.value || '';
        return { editId, raidNum: raidVal, title, tags, content };
    }

    function hasDraftText(fields) {
        return Boolean(
            (fields.title && fields.title.trim()) ||
            (fields.tags && fields.tags.trim()) ||
            (fields.content && fields.content.trim())
        );
    }

    function persistWriteupDraftNow() {
        if (!currentSessionUser) return;
        const fields = collectCurrentWriteupFields();
        const scopeKey = getWriteupDraftScope(fields.editId, fields.raidNum);
        const bucket = readWriteupDraftBucket();

        // If user started typing before picking a raid and then picked a raid, migrate 'general' draft
        if (activeWriteupDraftScope === 'general' && scopeKey !== 'general' && bucket.drafts.general) {
            delete bucket.drafts.general;
        }
        activeWriteupDraftScope = scopeKey;

        if (!hasDraftText(fields)) {
            if (bucket.drafts[scopeKey]) {
                delete bucket.drafts[scopeKey];
                if (bucket.lastScopeKey === scopeKey) {
                    bucket.lastScopeKey = Object.keys(bucket.drafts)[0] || null;
                }
                writeWriteupDraftBucket(bucket);
            }
            setWriteupDraftStatus('idle', 'Auto-save ready');
            return;
        }

        bucket.drafts[scopeKey] = {
            editId: fields.editId,
            raidNum: fields.raidNum,
            title: fields.title,
            tags: fields.tags,
            content: fields.content,
            updatedAt: new Date().toISOString()
        };
        bucket.lastScopeKey = scopeKey;
        writeWriteupDraftBucket(bucket);

        const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setWriteupDraftStatus('saved', `✓ Draft saved locally (${timeLabel})`);
    }

    function scheduleWriteupDraftSave() {
        if (writeupDraftSaveTimer) clearTimeout(writeupDraftSaveTimer);
        writeupDraftSaveTimer = setTimeout(() => {
            writeupDraftSaveTimer = null;
            persistWriteupDraftNow();
        }, 300);
    }

    function flushWriteupDraftSave() {
        if (writeupDraftSaveTimer) {
            clearTimeout(writeupDraftSaveTimer);
            writeupDraftSaveTimer = null;
            persistWriteupDraftNow();
        }
    }

    function clearWriteupDraft(scopeKey) {
        if (writeupDraftSaveTimer) {
            clearTimeout(writeupDraftSaveTimer);
            writeupDraftSaveTimer = null;
        }
        const bucket = readWriteupDraftBucket();
        if (scopeKey && bucket.drafts[scopeKey]) {
            delete bucket.drafts[scopeKey];
        }
        if (bucket.drafts.general) {
            delete bucket.drafts.general;
        }
        if (bucket.lastScopeKey === scopeKey || !bucket.drafts[bucket.lastScopeKey]) {
            bucket.lastScopeKey = Object.keys(bucket.drafts)[0] || null;
        }
        writeWriteupDraftBucket(bucket);
        setWriteupDraftStatus('idle', 'Auto-save ready');
    }

    function applyWriteupDraftToForm(draft, scopeKey) {
        if (!draft) return false;
        const editIdEl = document.getElementById('writeup-edit-id');
        const raidSelectEl = document.getElementById('writeup-raid-select');
        const titleEl = document.getElementById('writeup-title');
        const tagsEl = document.getElementById('writeup-tags');
        const contentEl = document.getElementById('writeup-content');
        const submitBtn = document.getElementById('submit-writeup-btn');
        const cancelEditBtn = document.getElementById('cancel-writeup-edit-btn');

        if (editIdEl) editIdEl.value = draft.editId || '';
        if (raidSelectEl && draft.raidNum) {
            const hasOpt = Array.from(raidSelectEl.options).some(o => o.value === String(draft.raidNum));
            if (hasOpt) raidSelectEl.value = String(draft.raidNum);
        }
        if (titleEl) titleEl.value = draft.title || '';
        if (tagsEl) tagsEl.value = draft.tags || '';
        if (contentEl) contentEl.value = draft.content || '';
        if (submitBtn) submitBtn.innerHTML = draft.editId ? '<span>Save Changes</span>' : '<span>Publish Writeup</span>';
        if (cancelEditBtn) cancelEditBtn.style.display = draft.editId ? 'inline-flex' : 'none';

        activeWriteupDraftScope = scopeKey;
        setWriteupDraftStatus('restored', '✓ Restored local draft');
        return true;
    }

    async function ensureListedRaidsLoaded() {
        await pages.loadPastRaids();
        await syncApprovedSubmissionsFromDatabase();
        return pages.getRaidsData() || [];
    }

    function populateWriteupRaidSelect(selectedRaidNum = null) {
        const selectEl = document.getElementById('writeup-raid-select');
        if (!selectEl) return;

        const raids = pages.getRaidsData() || [];
        const sorted = [...raids].sort((a, b) => (b.Raid_Num || 0) - (a.Raid_Num || 0));

        selectEl.innerHTML = '<option value="">Select a listed raid campaign...</option>';
        sorted.forEach(raid => {
            if (raid.Raid_Num === undefined || raid.Raid_Num === null) return;
            const opt = document.createElement('option');
            opt.value = String(raid.Raid_Num);
            opt.textContent = `Raid #${raid.Raid_Num} — ${raid.title} (${raid.Status || 'Future'})`;
            selectEl.appendChild(opt);
        });

        if (selectedRaidNum !== null && selectedRaidNum !== undefined) {
            const targetVal = String(selectedRaidNum);
            const hasOption = Array.from(selectEl.options).some(o => o.value === targetVal);
            if (hasOption) {
                selectEl.value = targetVal;
            }
        }
    }

    function resetWriteupCmsForm() {
        const editIdEl = document.getElementById('writeup-edit-id');
        const raidSelectEl = document.getElementById('writeup-raid-select');
        const titleEl = document.getElementById('writeup-title');
        const tagsEl = document.getElementById('writeup-tags');
        const contentEl = document.getElementById('writeup-content');
        const submitBtn = document.getElementById('submit-writeup-btn');
        const cancelEditBtn = document.getElementById('cancel-writeup-edit-btn');

        if (editIdEl) editIdEl.value = '';
        if (raidSelectEl) raidSelectEl.value = '';
        if (titleEl) titleEl.value = '';
        if (tagsEl) tagsEl.value = '';
        if (contentEl) contentEl.value = '';
        if (submitBtn) submitBtn.innerHTML = '<span>Publish Writeup</span>';
        if (cancelEditBtn) cancelEditBtn.style.display = 'none';
        activeWriteupDraftScope = 'general';
        setWriteupDraftStatus('idle', 'Auto-save ready');
    }

    function renderMyWriteupsList() {
        const listEl = document.getElementById('my-writeups-list');
        if (!listEl) return;

        if (!currentSessionUser) {
            listEl.innerHTML = '<p class="empty-list-text">Sign in to view and manage your writeups.</p>';
            return;
        }

        const allWriteups = pages.getWriteupsData() || [];
        const myWriteups = allWriteups.filter(w => w.user_id === currentSessionUser.id);

        if (myWriteups.length === 0) {
            listEl.innerHTML = '<p class="empty-list-text">You have not contributed any event writeups yet.</p>';
            return;
        }

        listEl.innerHTML = '';
        myWriteups.forEach(w => {
            const item = document.createElement('div');
            item.className = 'my-writeup-item';

            const dateStr = w.created_at ? new Date(w.created_at).toLocaleDateString() : '';
            item.innerHTML = `
                <div class="my-writeup-info">
                    <h5>${escapeHTML(w.title)}</h5>
                    <p class="my-writeup-meta">Raid #${escapeHTML(String(w.raid_num))} • ${escapeHTML(w.raid_title || 'Listed Event')}${dateStr ? ` • ${dateStr}` : ''}</p>
                </div>
                <div class="my-writeup-actions">
                    <button type="button" class="btn btn-secondary btn-xs" data-edit-writeup="${escapeHTML(w.id)}">Edit</button>
                    <button type="button" class="btn-danger-outline" data-delete-writeup="${escapeHTML(w.id)}">Delete</button>
                </div>
            `;

            const editBtn = item.querySelector('[data-edit-writeup]');
            if (editBtn) {
                editBtn.addEventListener('click', () => {
                    const editIdEl = document.getElementById('writeup-edit-id');
                    const raidSelectEl = document.getElementById('writeup-raid-select');
                    const titleEl = document.getElementById('writeup-title');
                    const tagsEl = document.getElementById('writeup-tags');
                    const contentEl = document.getElementById('writeup-content');
                    const submitBtn = document.getElementById('submit-writeup-btn');
                    const cancelEditBtn = document.getElementById('cancel-writeup-edit-btn');

                    const editScope = getWriteupDraftScope(w.id, w.raid_num);
                    const bucket = readWriteupDraftBucket();
                    const savedDraft = bucket.drafts[editScope];

                    if (savedDraft && hasDraftText(savedDraft)) {
                        applyWriteupDraftToForm(savedDraft, editScope);
                    } else {
                        if (editIdEl) editIdEl.value = w.id;
                        if (raidSelectEl) raidSelectEl.value = String(w.raid_num);
                        if (titleEl) titleEl.value = w.title || '';
                        if (tagsEl) tagsEl.value = Array.isArray(w.tags) ? w.tags.join(', ') : '';
                        if (contentEl) contentEl.value = w.content || '';
                        if (submitBtn) submitBtn.innerHTML = '<span>Save Changes</span>';
                        if (cancelEditBtn) cancelEditBtn.style.display = 'inline-flex';
                        activeWriteupDraftScope = editScope;
                        setWriteupDraftStatus('idle', 'Auto-save ready');
                    }
                    clearModalAlert('writeup-cms-alert');
                });
            }

            const delBtn = item.querySelector('[data-delete-writeup]');
            if (delBtn) {
                delBtn.addEventListener('click', () => deleteWriteupEntry(w));
            }

            listEl.appendChild(item);
        });
    }

    async function deleteWriteupEntry(writeup) {
        if (!confirm(`Delete writeup "${writeup.title}"?`)) return;
        clearModalAlert('writeup-cms-alert');

        try {
            if (!supabaseClient) throw new Error('Database not connected.');
            const { error } = await supabaseClient
                .from('event_writeups')
                .delete()
                .eq('id', writeup.id);

            if (error) throw error;

            showModalAlert('writeup-cms-alert', 'Writeup deleted.', 'info');
            await pages.loadEventWriteups({ forceFresh: true });
            renderMyWriteupsList();
        } catch (err) {
            console.error('Delete writeup error:', err);
            showModalAlert('writeup-cms-alert', err.message || 'Failed to delete writeup.');
        }
    }

    async function isRaidEligibleForWriteup(raidNum) {
        const listedRaids = pages.getRaidsData() || [];
        const localMatch = listedRaids.find(r => r.Raid_Num === raidNum);
        if (localMatch) return localMatch;

        // Fallback verification against Supabase approved submissions
        if (supabaseClient) {
            let { data, error } = await supabaseClient.rpc('get_public_approved_submissions');
            if (!error && Array.isArray(data)) {
                const match = data.find(row => Number(row.raid_num) === Number(raidNum));
                if (match) {
                    return match.data || { Raid_Num: raidNum, title: `Raid #${raidNum}` };
                }
            }

            if (error && isMissingRelationError(error)) {
                const viewFallback = await supabaseClient
                    .from('public_approved_submissions')
                    .select('raid_num, data')
                    .eq('raid_num', raidNum)
                    .limit(1);
                data = viewFallback.data;
                error = viewFallback.error;

                if (error && isMissingRelationError(error)) {
                    const fallback = await supabaseClient
                        .from('event_submissions')
                        .select('raid_num, data')
                        .eq('status', 'approved')
                        .eq('raid_num', raidNum)
                        .limit(1);
                    data = fallback.data;
                    error = fallback.error;
                }

                if (!error && data && data.length > 0) {
                    return (data[0].data) || { Raid_Num: raidNum, title: `Raid #${raidNum}` };
                }
            }
        }
        return null;
    }

    function initWriteupCmsForm() {
        const cmsForm = document.getElementById('writeup-cms-form');
        const cancelEditBtn = document.getElementById('cancel-writeup-edit-btn');
        const discardDraftBtn = document.getElementById('discard-writeup-draft-btn');
        const raidSelectEl = document.getElementById('writeup-raid-select');
        const titleEl = document.getElementById('writeup-title');
        const tagsEl = document.getElementById('writeup-tags');
        const contentEl = document.getElementById('writeup-content');

        if (cancelEditBtn) {
            cancelEditBtn.addEventListener('click', () => {
                clearWriteupDraft(activeWriteupDraftScope);
                resetWriteupCmsForm();
                clearModalAlert('writeup-cms-alert');
            });
        }

        if (discardDraftBtn) {
            discardDraftBtn.addEventListener('click', () => {
                const currentRaid = raidSelectEl ? raidSelectEl.value : '';
                const currentEditId = (document.getElementById('writeup-edit-id')?.value || '').trim();
                clearWriteupDraft(activeWriteupDraftScope);
                if (currentEditId) {
                    const original = (pages.getWriteupsData() || []).find(w => w.id === currentEditId);
                    if (original) {
                        if (raidSelectEl) raidSelectEl.value = String(original.raid_num);
                        if (titleEl) titleEl.value = original.title || '';
                        if (tagsEl) tagsEl.value = Array.isArray(original.tags) ? original.tags.join(', ') : '';
                        if (contentEl) contentEl.value = original.content || '';
                        setWriteupDraftStatus('idle', 'Auto-save ready');
                        return;
                    }
                }
                resetWriteupCmsForm();
                if (raidSelectEl && currentRaid) {
                    raidSelectEl.value = currentRaid;
                    activeWriteupDraftScope = getWriteupDraftScope('', currentRaid);
                }
            });
        }

        if (raidSelectEl) {
            raidSelectEl.addEventListener('change', () => {
                const fields = collectCurrentWriteupFields();
                const nextScope = getWriteupDraftScope(fields.editId, fields.raidNum);
                if (!hasDraftText(fields)) {
                    const bucket = readWriteupDraftBucket();
                    if (bucket.drafts[nextScope] && hasDraftText(bucket.drafts[nextScope])) {
                        applyWriteupDraftToForm(bucket.drafts[nextScope], nextScope);
                        return;
                    }
                    activeWriteupDraftScope = nextScope;
                    setWriteupDraftStatus('idle', 'Auto-save ready');
                    return;
                }
                persistWriteupDraftNow();
            });
        }

        [titleEl, tagsEl, contentEl].forEach(el => {
            if (el) {
                el.addEventListener('input', scheduleWriteupDraftSave);
            }
        });

        window.addEventListener('beforeunload', flushWriteupDraftSave);

        if (!cmsForm) return;

        cmsForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            clearModalAlert('writeup-cms-alert');

            if (!currentSessionUser) {
                showModalAlert('writeup-cms-alert', 'You must be logged in to publish event writeups.');
                return;
            }
            if (!supabaseClient) {
                showModalAlert('writeup-cms-alert', 'Database connection not available.');
                return;
            }

            const editId = (document.getElementById('writeup-edit-id')?.value || '').trim();
            const raidNum = parseInt(document.getElementById('writeup-raid-select')?.value || '', 10);
            const title = (document.getElementById('writeup-title')?.value || '').trim();
            const rawTags = (document.getElementById('writeup-tags')?.value || '').trim();
            const content = (document.getElementById('writeup-content')?.value || '').trim();
            const submitBtn = document.getElementById('submit-writeup-btn');

            if (isNaN(raidNum)) {
                showModalAlert('writeup-cms-alert', 'Please select a listed raid campaign.');
                return;
            }
            if (!title || !content) {
                showModalAlert('writeup-cms-alert', 'Please provide both a writeup title and content.');
                return;
            }

            const eligibleRaid = await isRaidEligibleForWriteup(raidNum);
            if (!eligibleRaid) {
                showModalAlert('writeup-cms-alert', 'Writeups can only be added for events listed in raids.json or approved in the database.');
                return;
            }

            const tags = rawTags
                ? rawTags.split(',').map(t => t.trim()).filter(Boolean)
                : [];

            const originalBtnHtml = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<span>${editId ? 'Saving...' : 'Publishing...'}</span>`;

            try {
                if (editId) {
                    const { error } = await supabaseClient
                        .from('event_writeups')
                        .update({
                            raid_num: raidNum,
                            raid_title: eligibleRaid.title || `Raid #${raidNum}`,
                            title,
                            content,
                            tags,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', editId);

                    if (error) throw error;
                    showModalAlert('writeup-cms-alert', 'Writeup updated successfully!', 'success');
                } else {
                    const { error } = await supabaseClient
                        .from('event_writeups')
                        .insert([{
                            raid_num: raidNum,
                            raid_title: eligibleRaid.title || `Raid #${raidNum}`,
                            user_id: currentSessionUser.id,
                            author_name: currentSessionUser.full_name || currentSessionUser.email,
                            author_email: currentSessionUser.email,
                            author_student_id: currentSessionUser.student_id || null,
                            author_department: currentSessionUser.department || null,
                            title,
                            content,
                            tags
                        }]);

                    if (error) {
                        if (error.code === '42P01' || (error.message && error.message.includes('does not exist'))) {
                            throw new Error("The 'event_writeups' table does not exist in Supabase yet. Please run doc/db/event_raids_schema.sql in your Supabase SQL Editor.");
                        }
                        throw error;
                    }
                    showModalAlert('writeup-cms-alert', 'Writeup published! View Writeups is now available on the Event Notes card.', 'success');
                }

                const publishedScope = getWriteupDraftScope(editId, raidNum);
                clearWriteupDraft(publishedScope);
                resetWriteupCmsForm();
                await pages.loadEventWriteups({ forceFresh: true });
                renderMyWriteupsList();
            } catch (err) {
                console.error('Publish writeup error:', err);
                showModalAlert('writeup-cms-alert', err.message || 'Failed to save writeup.');
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalBtnHtml;
            }
        });
    }

    async function openWriteupCmsModal(preselectedRaidNum = null) {
        if (!currentSessionUser) {
            openModal('auth-modal', { clearStack: true });
            showModalAlert('auth-alert', 'Please sign in to add an event writeup.', 'info');
            return;
        }

        clearModalAlert('writeup-cms-alert');
        resetWriteupCmsForm();
        openModal('writeup-cms-modal', { pushPrevious: true });

        await ensureListedRaidsLoaded();
        populateWriteupRaidSelect(preselectedRaidNum);

        const bucket = readWriteupDraftBucket();
        if (preselectedRaidNum !== null && preselectedRaidNum !== undefined) {
            const raidScope = getWriteupDraftScope('', preselectedRaidNum);
            activeWriteupDraftScope = raidScope;
            if (bucket.drafts[raidScope] && hasDraftText(bucket.drafts[raidScope])) {
                applyWriteupDraftToForm(bucket.drafts[raidScope], raidScope);
            }
        } else if (bucket.lastScopeKey && bucket.drafts[bucket.lastScopeKey] && hasDraftText(bucket.drafts[bucket.lastScopeKey])) {
            applyWriteupDraftToForm(bucket.drafts[bucket.lastScopeKey], bucket.lastScopeKey);
        }

        await pages.loadEventWriteups({ forceFresh: true });
        renderMyWriteupsList();
    }

    window.openWriteupCmsModal = openWriteupCmsModal;

    /* ==========================================================================
       8c. Official Event Note CMS (Admins & Mods Only -> doc/notes & notes.json)
       ========================================================================== */
    function slugifyNoteId(text) {
        return String(text || '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 64) || 'event-note';
    }

    function mapRaidTypeToNoteCategory(type) {
        const map = {
            'Hackathons': 'Hackathon Notes',
            'Conferences / Webinars': 'Conference Notes',
            'Olympiad / Carnival': 'Olympiad Notes',
            'Idea & Bizcomps': 'Competition Notes',
            'Contests': 'Competition Notes',
            'Bug Bounties / CTF': 'Security Notes',
            'MUN / Diplomacy': 'Delegation Notes'
        };
        return map[type] || 'Delegation Notes';
    }

    function populateNoteRaidSelect(selectedRaidNum = null) {
        const selectEl = document.getElementById('note-raid-select');
        if (!selectEl) return;

        const raids = pages.getRaidsData() || [];
        const sorted = [...raids].sort((a, b) => (b.Raid_Num || 0) - (a.Raid_Num || 0));

        selectEl.innerHTML = '<option value="">General / Unlinked Note</option>';
        sorted.forEach(raid => {
            if (raid.Raid_Num === undefined || raid.Raid_Num === null) return;
            const opt = document.createElement('option');
            opt.value = String(raid.Raid_Num);
            opt.textContent = `Raid #${raid.Raid_Num} — ${raid.title}`;
            selectEl.appendChild(opt);
        });

        if (selectedRaidNum !== null && selectedRaidNum !== undefined && selectedRaidNum !== '') {
            const targetVal = String(selectedRaidNum);
            if (Array.from(selectEl.options).some(o => o.value === targetVal)) {
                selectEl.value = targetVal;
            }
        }
    }

    function updateNotePrefillWriteupsButton(raidNum) {
        const appendBtn = document.getElementById('append-writeups-to-note-btn');
        if (!appendBtn) return;
        const parsed = parseInt(raidNum, 10);
        const byRaid = pages.getWriteupsByRaid ? pages.getWriteupsByRaid() : {};
        const raidWriteups = (!isNaN(parsed) && byRaid[parsed]) ? byRaid[parsed] : [];
        if (raidWriteups.length > 0) {
            appendBtn.style.display = 'inline-flex';
            appendBtn.innerHTML = `<span>Add Writeups at the Bottom (${raidWriteups.length})</span>`;
        } else {
            appendBtn.style.display = 'none';
        }
    }

    function applyRaidDefaultsToNoteForm(raidNum) {
        const parsed = parseInt(raidNum, 10);
        updateNotePrefillWriteupsButton(parsed);
        if (isNaN(parsed)) return;

        const raids = pages.getRaidsData() || [];
        const raid = raids.find(r => Number(r.Raid_Num) === parsed);
        if (!raid) return;

        const idEl = document.getElementById('note-id-input');
        const pathEl = document.getElementById('note-file-path');
        const titleEl = document.getElementById('note-title');
        const catEl = document.getElementById('note-category');
        const descEl = document.getElementById('note-description');
        const tagsEl = document.getElementById('note-tags');

        const slug = `${slugifyNoteId(pages.getShortTitle(raid.title))}-raid-${parsed}`;
        if (idEl && !idEl.value.trim()) idEl.value = slug;
        if (pathEl && !pathEl.value.trim()) pathEl.value = `doc/notes/${slug}.md`;
        if (titleEl && !titleEl.value.trim()) titleEl.value = `${pages.getShortTitle(raid.title)} Delegation Notes`;
        if (catEl && !catEl.value.trim()) catEl.value = mapRaidTypeToNoteCategory(raid.Type);
        if (descEl && !descEl.value.trim()) {
            descEl.value = `Delegation notes and key takeaways from Raid #${parsed}: ${raid.title}.`;
        }
        if (tagsEl && !tagsEl.value.trim()) {
            const defaults = [raid.Type, 'Delegation Notes'].filter(Boolean);
            tagsEl.value = defaults.join(', ');
        }
    }

    function initNoteCmsForm() {
        const form = document.getElementById('note-cms-form');
        if (!form) return;

        const raidSelectEl = document.getElementById('note-raid-select');
        const idInputEl = document.getElementById('note-id-input');
        const pathInputEl = document.getElementById('note-file-path');
        const appendWriteupsBtn = document.getElementById('append-writeups-to-note-btn');
        const deleteBtn = document.getElementById('delete-note-cms-btn');

        if (raidSelectEl) {
            raidSelectEl.addEventListener('change', () => {
                applyRaidDefaultsToNoteForm(raidSelectEl.value);
            });
        }

        if (idInputEl && pathInputEl) {
            idInputEl.addEventListener('input', () => {
                if (!pathInputEl.dataset.userEdited) {
                    const slug = slugifyNoteId(idInputEl.value);
                    pathInputEl.value = slug ? `doc/notes/${slug}.md` : '';
                }
            });
            pathInputEl.addEventListener('input', () => {
                pathInputEl.dataset.userEdited = pathInputEl.value.trim() ? '1' : '';
            });
        }

        if (appendWriteupsBtn) {
            appendWriteupsBtn.addEventListener('click', () => {
                const raidNum = parseInt(raidSelectEl ? raidSelectEl.value : '', 10);
                if (isNaN(raidNum)) return;
                const byRaid = pages.getWriteupsByRaid ? pages.getWriteupsByRaid() : {};
                const writeups = byRaid[raidNum] || [];
                if (writeups.length === 0) return;

                const authors = [...new Set(writeups.map(w => w.author_name || 'Contributor').filter(Boolean))];
                const lines = [
                    '---',
                    '',
                    '## Community Writeups',
                    '',
                    `*Added from ${writeups.length} contributor writeup(s) by ${authors.join(', ')}.*`,
                    ''
                ];
                writeups.forEach(w => {
                    const dept = w.author_department ? ` (${w.author_department})` : '';
                    lines.push(`### ${w.title || 'Writeup'}`);
                    lines.push(`*Author: **${w.author_name || 'Contributor'}**${dept}*`);
                    lines.push('');
                    lines.push((w.content || '').trim());
                    lines.push('');
                });

                const contentEl = document.getElementById('note-content');
                if (contentEl) {
                    const existing = contentEl.value.replace(/\s+$/, '');
                    const block = lines.join('\n').trim();
                    contentEl.value = existing ? `${existing}\n\n${block}\n` : `${block}\n`;
                    contentEl.scrollTop = contentEl.scrollHeight;
                }
            });
        }

        if (deleteBtn) {
            deleteBtn.addEventListener('click', async () => {
                const dbId = (document.getElementById('note-cms-db-id')?.value || '').trim();
                if (!dbId || !supabaseClient) return;
                if (currentUserRole !== 'admin' && currentUserRole !== 'mod') return;
                if (!confirm('Remove this Event Note entry from Supabase? (Existing Git files remain until removed in Git.)')) {
                    return;
                }
                deleteBtn.disabled = true;
                try {
                    const { error } = await supabaseClient
                        .from('event_notes')
                        .delete()
                        .eq('id', dbId);
                    if (error) throw error;
                    await pages.loadEventNotesFromDb({ forceFresh: true });
                    showModalAlert('note-cms-alert', 'Event Note entry removed from database.', 'info');
                    deleteBtn.style.display = 'none';
                    document.getElementById('note-cms-db-id').value = '';
                } catch (err) {
                    showModalAlert('note-cms-alert', err.message || 'Failed to delete event note.');
                } finally {
                    deleteBtn.disabled = false;
                }
            });
        }

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            clearModalAlert('note-cms-alert');

            if (!currentSessionUser || (currentUserRole !== 'admin' && currentUserRole !== 'mod')) {
                showModalAlert('note-cms-alert', 'Only Admins and Moderators can publish or edit official Event Notes.');
                return;
            }
            if (!supabaseClient) {
                showModalAlert('note-cms-alert', 'Supabase client is unavailable.');
                return;
            }

            const raidVal = (document.getElementById('note-raid-select')?.value || '').trim();
            const parsedRaidNum = raidVal ? parseInt(raidVal, 10) : null;
            const noteId = slugifyNoteId(document.getElementById('note-id-input')?.value || '');
            let filePath = (document.getElementById('note-file-path')?.value || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
            const title = (document.getElementById('note-title')?.value || '').trim();
            const category = (document.getElementById('note-category')?.value || '').trim() || 'Delegation Notes';
            const description = (document.getElementById('note-description')?.value || '').trim();
            const rawTags = (document.getElementById('note-tags')?.value || '').trim();
            const content = (document.getElementById('note-content')?.value || '').trim();

            if (!noteId || !title || !description || !content) {
                showModalAlert('note-cms-alert', 'Please fill in Note ID, Title, Card Summary, and Markdown Content.');
                return;
            }

            if (!filePath.startsWith('doc/notes/') || filePath.includes('..')) {
                showModalAlert('note-cms-alert', 'Markdown File Path must stay inside doc/notes/ (e.g. doc/notes/example.md).');
                return;
            }
            if (!filePath.toLowerCase().endsWith('.md')) {
                filePath += '.md';
            }

            const tags = rawTags ? rawTags.split(',').map(t => t.trim()).filter(Boolean) : [];
            const submitBtn = document.getElementById('submit-note-cms-btn');
            const origHtml = submitBtn ? submitBtn.innerHTML : '';
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<span>Saving Note...</span>';
            }

            try {
                const staffName = (currentSessionUser.full_name || currentSessionUser.email || 'Staff').trim();
                const staffRole = currentUserRole === 'admin' ? 'Admin' : 'Moderator';
                const todayIso = new Date().toISOString().split('T')[0];
                const isEditingExisting = Boolean(
                    (document.getElementById('note-cms-db-id')?.value || '').trim() ||
                    (activeNoteCmsMeta && activeNoteCmsMeta.isEdit)
                );

                const contentWithAuthorMeta = upsertNoteAuthorFrontMatter(content, {
                    isEdit: isEditingExisting,
                    currentName: staffName,
                    currentRole: staffRole,
                    fallbackAddedBy: activeNoteCmsMeta ? activeNoteCmsMeta.addedBy : '',
                    fallbackAddedByRole: activeNoteCmsMeta ? activeNoteCmsMeta.addedByRole : '',
                    title,
                    category,
                    raidNum: (parsedRaidNum !== null && !isNaN(parsedRaidNum)) ? parsedRaidNum : null,
                    date: todayIso,
                    description,
                    tags
                });

                const contentEl = document.getElementById('note-content');
                if (contentEl) contentEl.value = contentWithAuthorMeta;

                const payload = {
                    note_id: noteId,
                    raid_num: (parsedRaidNum !== null && !isNaN(parsedRaidNum)) ? parsedRaidNum : null,
                    title,
                    category,
                    description,
                    file_path: filePath,
                    tags,
                    content: contentWithAuthorMeta,
                    author_id: currentSessionUser.id,
                    author_name: staffName,
                    last_updated: todayIso,
                    updated_at: new Date().toISOString()
                };

                const { data, error } = await supabaseClient
                    .from('event_notes')
                    .upsert([payload], { onConflict: 'note_id' })
                    .select();

                if (error) {
                    if (pages.isMissingRelationError(error)) {
                        throw new Error("The 'event_notes' table does not exist in Supabase yet. Please run the updated doc/db/event_raids_schema.sql in Supabase SQL Editor.");
                    }
                    throw error;
                }

                if (data && data[0] && data[0].id) {
                    const dbIdEl = document.getElementById('note-cms-db-id');
                    if (dbIdEl) dbIdEl.value = data[0].id;
                    if (deleteBtn) deleteBtn.style.display = 'inline-flex';
                }

                await pages.loadEventNotesFromDb({ forceFresh: true });
                showModalAlert('note-cms-alert', 'Event Note saved! It is live on the Event Notes grid and will sync to doc/notes/ & notes.json via GitHub Actions.', 'success');
            } catch (err) {
                console.error('Save event note error:', err);
                showModalAlert('note-cms-alert', err.message || 'Failed to save event note.');
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = origHtml;
                }
            }
        });
    }

    let activeNoteCmsMeta = { isEdit: false, addedBy: '', addedByRole: '' };

    function escapeYamlValue(val) {
        return String(val || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    }

    function readYamlScalarValue(yamlContent, key) {
        if (!yamlContent || !key) return '';
        const match = yamlContent.match(new RegExp(`^${key}:\\s*(.+)$`, 'im'));
        if (!match) return '';
        return match[1].trim().replace(/^['"]|['"]$/g, '').replace(/\\"/g, '"').replace(/\\\\/g, '\\').trim();
    }

    function setYamlScalarLine(lines, key, value) {
        const formatted = `${key}: "${escapeYamlValue(value)}"`;
        const idx = lines.findIndex(line => new RegExp(`^${key}:\\s*`, 'i').test(line));
        if (idx !== -1) {
            lines[idx] = formatted;
        } else {
            lines.push(formatted);
        }
    }

    function upsertNoteAuthorFrontMatter(rawContent, opts = {}) {
        const normalized = String(rawContent || '').replace(/\r\n/g, '\n').trim();
        const currentName = String(opts.currentName || 'Staff').trim();
        const currentRole = String(opts.currentRole || 'Moderator').trim();
        const fmMatch = normalized.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);

        if (fmMatch) {
            const yamlBody = fmMatch[1];
            const restBody = fmMatch[2];
            const existingAddedBy = readYamlScalarValue(yamlBody, 'added_by');
            const existingAddedByRole = readYamlScalarValue(yamlBody, 'added_by_role');

            const finalAddedBy = existingAddedBy || (opts.isEdit && opts.fallbackAddedBy ? opts.fallbackAddedBy : currentName);
            const finalAddedByRole = existingAddedBy
                ? (existingAddedByRole || opts.fallbackAddedByRole || '')
                : (opts.isEdit && opts.fallbackAddedBy ? (opts.fallbackAddedByRole || 'Staff') : currentRole);

            const lines = yamlBody.split('\n');
            setYamlScalarLine(lines, 'added_by', finalAddedBy);
            if (finalAddedByRole) {
                setYamlScalarLine(lines, 'added_by_role', finalAddedByRole);
            }
            if (opts.isEdit) {
                setYamlScalarLine(lines, 'updated_by', currentName);
                setYamlScalarLine(lines, 'updated_by_role', currentRole);
            }

            const bodySuffix = restBody.trim() ? `\n\n${restBody.replace(/^\n+/, '')}` : '';
            return `---\n${lines.join('\n')}\n---${bodySuffix}`;
        }

        const finalAddedBy = (opts.isEdit && opts.fallbackAddedBy) ? opts.fallbackAddedBy : currentName;
        const finalAddedByRole = (opts.isEdit && opts.fallbackAddedBy) ? (opts.fallbackAddedByRole || 'Staff') : currentRole;
        const tags = Array.isArray(opts.tags) ? opts.tags.filter(Boolean) : [];

        const frontMatter = [
            '---',
            ...(opts.title ? [`title: "${escapeYamlValue(opts.title)}"`] : []),
            `category: "${escapeYamlValue(opts.category || 'Delegation Notes')}"`,
            ...(opts.raidNum ? [`raid: ${Number(opts.raidNum)}`] : []),
            `date: "${escapeYamlValue(opts.date || new Date().toISOString().split('T')[0])}"`,
            ...(tags.length > 0 ? [`tags: [${tags.map(t => `"${escapeYamlValue(t)}"`).join(', ')}]`] : []),
            ...(opts.description ? [`summary: "${escapeYamlValue(opts.description)}"`] : []),
            `added_by: "${escapeYamlValue(finalAddedBy)}"`,
            ...(finalAddedByRole ? [`added_by_role: "${escapeYamlValue(finalAddedByRole)}"`] : []),
            ...(opts.isEdit ? [
                `updated_by: "${escapeYamlValue(currentName)}"`,
                `updated_by_role: "${escapeYamlValue(currentRole)}"`
            ] : []),
            '---',
            ''
        ];

        return `${frontMatter.join('\n')}\n${normalized}`;
    }

    async function openNoteCmsModal({ note = null, raidNum = null } = {}) {
        if (!currentSessionUser || (currentUserRole !== 'admin' && currentUserRole !== 'mod')) {
            showModalAlert('auth-alert', 'Only Admins and Moderators can add or edit official Event Notes.');
            openModal('auth-modal', { clearStack: true });
            return;
        }

        clearModalAlert('note-cms-alert');

        const dbIdEl = document.getElementById('note-cms-db-id');
        const idEl = document.getElementById('note-id-input');
        const pathEl = document.getElementById('note-file-path');
        const titleEl = document.getElementById('note-title');
        const catEl = document.getElementById('note-category');
        const descEl = document.getElementById('note-description');
        const tagsEl = document.getElementById('note-tags');
        const contentEl = document.getElementById('note-content');
        const modalTitleEl = document.getElementById('note-cms-modal-title');
        const deleteBtn = document.getElementById('delete-note-cms-btn');

        // Reset fields and open modal immediately so clicks always provide instant UI feedback
        activeNoteCmsMeta = { isEdit: Boolean(note), addedBy: '', addedByRole: '' };
        if (dbIdEl) dbIdEl.value = '';
        if (idEl) idEl.value = '';
        if (pathEl) {
            pathEl.value = '';
            pathEl.dataset.userEdited = '';
        }
        if (titleEl) titleEl.value = '';
        if (catEl) catEl.value = '';
        if (descEl) descEl.value = '';
        if (tagsEl) tagsEl.value = '';
        if (contentEl) contentEl.value = '';
        if (deleteBtn) deleteBtn.style.display = 'none';
        if (modalTitleEl) modalTitleEl.textContent = note ? 'Edit Official Event Note' : 'Add Official Event Note';

        const targetRaidNum = (note && note.raidNum) ? note.raidNum : raidNum;
        populateNoteRaidSelect(targetRaidNum);
        openModal('note-cms-modal', { pushPrevious: true });

        try {
            await Promise.allSettled([
                ensureListedRaidsLoaded(),
                pages.loadEventWriteups(),
                pages.loadEventNotesFromDb()
            ]);
            populateNoteRaidSelect(targetRaidNum);
        } catch (loadErr) {
            console.warn('Note CMS preload warning:', loadErr);
        }

        if (note) {
            if (modalTitleEl) modalTitleEl.textContent = 'Edit Official Event Note';
            const dbNotes = pages.getDbNotesData ? pages.getDbNotesData() : [];
            const matchedDb = note.dbNote || dbNotes.find(d =>
                d.note_id === note.id ||
                (note.file && d.file_path && d.file_path.toLowerCase() === note.file.toLowerCase())
            );

            if (matchedDb) {
                if (dbIdEl) dbIdEl.value = matchedDb.id || '';
                if (idEl) idEl.value = matchedDb.note_id || '';
                if (pathEl) {
                    pathEl.value = matchedDb.file_path || '';
                    pathEl.dataset.userEdited = '1';
                }
                if (titleEl) titleEl.value = matchedDb.title || '';
                if (catEl) catEl.value = matchedDb.category || '';
                if (descEl) descEl.value = matchedDb.description || '';
                if (tagsEl) tagsEl.value = Array.isArray(matchedDb.tags) ? matchedDb.tags.join(', ') : '';
                if (contentEl) contentEl.value = matchedDb.content || '';
                const dbFmMatch = String(matchedDb.content || '').match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
                activeNoteCmsMeta = {
                    isEdit: true,
                    addedBy: (dbFmMatch && readYamlScalarValue(dbFmMatch[1], 'added_by')) || matchedDb.author_name || '',
                    addedByRole: (dbFmMatch && readYamlScalarValue(dbFmMatch[1], 'added_by_role')) || ''
                };
                if (deleteBtn && matchedDb.id) deleteBtn.style.display = 'inline-flex';
            } else {
                if (idEl) idEl.value = note.id || '';
                if (pathEl) {
                    pathEl.value = note.file || '';
                    pathEl.dataset.userEdited = note.file ? '1' : '';
                }
                if (titleEl) titleEl.value = note.title || '';
                if (catEl) catEl.value = note.category || 'Delegation Notes';
                if (descEl) descEl.value = note.description || '';
                if (tagsEl) tagsEl.value = Array.isArray(note.tags) ? note.tags.join(', ') : '';

                if (note.file && contentEl) {
                    contentEl.value = 'Loading existing markdown file...';
                    try {
                        const res = await fetch(note.file, { cache: 'no-cache' });
                        if (res.ok) {
                            const mdText = await res.text();
                            contentEl.value = mdText;
                            const fileFmMatch = mdText.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
                            activeNoteCmsMeta = {
                                isEdit: true,
                                addedBy: (fileFmMatch && readYamlScalarValue(fileFmMatch[1], 'added_by')) || '',
                                addedByRole: (fileFmMatch && readYamlScalarValue(fileFmMatch[1], 'added_by_role')) || ''
                            };
                        } else {
                            contentEl.value = `# ${note.title || 'Event Note'}\n\n`;
                        }
                    } catch (e) {
                        contentEl.value = `# ${note.title || 'Event Note'}\n\n`;
                    }
                }
            }
            updateNotePrefillWriteupsButton(targetRaidNum);
        } else {
            if (modalTitleEl) modalTitleEl.textContent = 'Add Official Event Note';
            if (targetRaidNum !== null && targetRaidNum !== undefined && targetRaidNum !== '') {
                applyRaidDefaultsToNoteForm(targetRaidNum);
            } else {
                updateNotePrefillWriteupsButton(null);
            }
        }
    }

    window.openNoteCmsModal = openNoteCmsModal;

    /* ==========================================================================
       8d. Section FAQ Modal Controller
       ========================================================================== */
    const SECTION_FAQ_CONTENT = {
        raids: {
            title: 'Past Raids & Future Campaigns — FAQ',
            subtitle: 'How event discovery, proposals, and approvals work',
            items: [
                {
                    q: 'What is the purpose of this page?',
                    a: 'This page is the community logbook and roadmap of past events we raided and upcoming campaigns (hackathons, contests, conferences, CTFs, MUNs, olympiads, and bizcomps) we plan to attend together.'
                },
                {
                    q: 'Who can add or edit raid/event details?',
                    a: '<strong>Any logged-in user</strong> can propose a new event or suggest edits to an existing raid card (via the Dashboard or the <strong>Edit</strong> button on a card). All submissions enter a moderation queue and <strong>appear publicly only after Admin or Moderator approval</strong>.'
                },
                {
                    q: 'How do filters, Calendar, and Past Raids work?',
                    a: 'Use the <strong>All Types</strong> dropdown to filter by category, click <strong>Calendar</strong> to view upcoming event dates and registration deadlines on a monthly grid, click <strong>Unhide Past Raids</strong> to browse completed events, or export the dataset with <strong>Download raids.json</strong>.'
                }
            ]
        },
        notes: {
            title: 'Event Notes & Writeups — FAQ',
            subtitle: 'Difference between Official Event Notes and Community Writeups',
            items: [
                {
                    q: 'What is the purpose of this page?',
                    a: 'This section brings together official delegation notes (stored in <code>doc/notes/</code>) and temporary community field writeups (hosted on <code>writeups.html</code>) so raiders can share insights, pitfalls, and resources from attended events.'
                },
                {
                    q: 'Who can add Event Notes vs. Event Writeups?',
                    a: '<strong>Any logged-in user</strong> can add temporary <strong>Event Writeups</strong> for any listed raid via <strong>Add Event Writeup</strong> (or from a Raid Card). Only <strong>Admins and Moderators</strong> can add or edit official <strong>Event Notes</strong> (<code>doc/notes/</code> &amp; <code>notes.json</code>) and decide if/when to append writeups at the bottom of an official note.'
                },
                {
                    q: 'How are Event Notes cards ordered and viewed?',
                    a: 'Cards are sorted so the most recently added writeups and notes appear at the top. Click <strong>View Notes</strong> to read official Markdown notes in the document viewer, or <strong>View Writeups (N)</strong> to read all contributor writeups for that event.'
                }
            ]
        },
        teams: {
            title: 'Teams by Event Type — FAQ',
            subtitle: 'Finding interested raiders & coordinating updates',
            items: [
                {
                    q: 'What is the purpose of this page?',
                    a: 'Teams groups interested raiders by event type and interest area so everyone can quickly find teammates, share targeted updates, and coordinate participation.'
                },
                {
                    q: 'Why pick specific categories ("Choose one first, finalize later")?',
                    a: 'Beyond logistics, there is a deeper purpose to picking your categories: since everyone has to choose a career path sooner or later, this small act of filtering helps you practice <strong>"Choose one first, finalize later."</strong> You aren\'t locking yourself into a permanent job title right now&mdash;you\'re learning that committed consistency in one chosen track builds far more real value than endless, unfocused exploration. Try out different events, pay attention to what actually clicks, and narrow down the path that suits you best.'
                },
                {
                    q: 'Where is the team directory stored?',
                    a: 'All categories and member entries live in <code>teams.json</code> at the repository root. You can export the current dataset using <strong>Download teams.json</strong>.'
                },
                {
                    q: 'How do I get listed under a category?',
                    a: 'Verify and join our community via <strong>Join Us</strong> (or message a maintainer on the official Facebook Page / GitHub) with the event categories you want to focus on&mdash;picking a primary track to start with&mdash;along with your preferred role or contact link.'
                }
            ]
        },
        join: {
            title: 'Join the Guild — FAQ',
            subtitle: 'Verification steps, privacy, and community access',
            items: [
                {
                    q: 'What is the purpose of this page?',
                    a: 'This page explains how active students verify their identity to join the official UITS Event Raiders WhatsApp raiding community.'
                },
                {
                    q: 'Why do I need a Student ID photo and a member reference?',
                    a: 'One-time verification keeps our active WhatsApp raiding group safe, spam-free, and focused on genuine student collaboration. Your Student ID photo is deleted immediately from all chats and devices right after verification.'
                },
                {
                    q: 'Do I need WhatsApp verification to use the website?',
                    a: 'No — you can browse all raids, notes, and writeups publicly, and you can sign in to the website anytime with Email or Google to propose events or contribute writeups.'
                }
            ]
        },
        'learn-more': {
            title: 'Knowledge & Links — FAQ',
            subtitle: 'Guides, directories, and community background',
            items: [
                {
                    q: 'What is the purpose of this page?',
                    a: 'This page curates external event-discovery tools (Facebook &amp; Google search shortcuts), Bangladeshi and global competition directories, the Event Glossary, and the story behind the oU1TS Community initiative.'
                },
                {
                    q: 'What is the Event Glossary?',
                    a: 'The <strong>Event Glossary</strong> (<code>doc/event_glossary.md</code>) defines all 9 event categories tracked on the portal and summarizes every cataloged raid, enriched with delegation takeaways from <code>doc/notes/</code> and <code>doc/writeups/</code>.'
                }
            ]
        }
    };

    function openSectionFaqModal(sectionKey) {
        const config = SECTION_FAQ_CONTENT[sectionKey];
        if (!config) return;

        const titleEl = document.getElementById('section-faq-modal-title');
        const subtitleEl = document.getElementById('section-faq-modal-subtitle');
        const bodyEl = document.getElementById('section-faq-body');

        if (titleEl) titleEl.textContent = config.title;
        if (subtitleEl) subtitleEl.textContent = config.subtitle;
        if (bodyEl) {
            bodyEl.innerHTML = config.items.map(item => `
                <div class="faq-item">
                    <h4 class="faq-question">${escapeHTML(item.q)}</h4>
                    <p class="faq-answer">${item.a}</p>
                </div>
            `).join('');
        }

        openModal('section-faq-modal', { clearStack: true });
    }

    function initSectionFaqModal() {
        document.querySelectorAll('.section-faq-btn[data-faq-section]').forEach(btn => {
            btn.addEventListener('click', () => {
                const sectionKey = btn.getAttribute('data-faq-section');
                openSectionFaqModal(sectionKey);
            });
        });
    }

    /* ==========================================================================
       8.5. Auto-Packing Bento Grid Layout Engine
       ========================================================================== */
    function layoutAutoBentoGrid(grid) {
        if (!grid) return;
        const isMobile = window.matchMedia('(max-width: 768px)').matches;
        const items = Array.from(grid.children).filter(el => el.nodeType === 1);

        // On mobile (1-column), reset inline spans so CSS stacks naturally
        if (isMobile) {
            items.forEach(item => {
                item.style.gridRowEnd = '';
            });
            return;
        }

        // Skip hidden grids (e.g. inactive SPA sections with display: none)
        if (grid.offsetParent === null) return;

        const computed = window.getComputedStyle(grid);
        const rowHeight = parseFloat(computed.gridAutoRows) || 4;
        const colGap = parseFloat(computed.columnGap) || 24;
        const verticalGap = colGap;

        items.forEach(item => {
            item.style.gridRowEnd = '';
        });

        const spans = items.map(item => {
            const rect = item.getBoundingClientRect();
            if (rect.height <= 0) return '';
            return `span ${Math.ceil((rect.height + verticalGap) / rowHeight)}`;
        });

        items.forEach((item, index) => {
            item.style.gridRowEnd = spans[index];
        });
    }

    function layoutAutoBentoGrids() {
        document.querySelectorAll('.bento-auto-pack').forEach(layoutAutoBentoGrid);
    }

    function initAutoBentoGrids() {
        const grids = document.querySelectorAll('.bento-auto-pack');
        if (!grids.length) return;

        let resizeTimer = null;
        const scheduleLayout = () => {
            if (resizeTimer) clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                requestAnimationFrame(layoutAutoBentoGrids);
            }, 60);
        };

        window.addEventListener('resize', scheduleLayout);
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => requestAnimationFrame(layoutAutoBentoGrids));
        }

        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(() => scheduleLayout());
            grids.forEach(grid => {
                ro.observe(grid);
            });
        }

        requestAnimationFrame(layoutAutoBentoGrids);
    }

    window.layoutAutoBentoGrids = layoutAutoBentoGrids;

    /* ==========================================================================
       9. Initialize Application
       ========================================================================== */
    pages.init({
        getCurrentUser: () => currentSessionUser,
        getSupabaseClient: () => supabaseClient,
        applyCachedApprovedSubmissions,
        syncApprovedSubmissionsFromDatabase,
        openEventFormModal: (mode, raid, initialInputMode) => window.openEventFormModal && window.openEventFormModal(mode, raid, initialInputMode),
        openWriteupCmsModal: (raidNum) => openWriteupCmsModal(raidNum),
        openNoteCmsModal: (opts) => openNoteCmsModal(opts),
        openModal: (modalId, options) => openModal(modalId, options),
        getUserRole: () => currentUserRole,
        generateUpdatedRaidsJson
    });

    initializeTheme();
    initSupabaseAuth();
    initCacheAndNotifications();
    initAutoBentoGrids();
    routePage();
});
