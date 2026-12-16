/*
 * EscrowApi: requests, formatting, status badges, toasts and the name book.
 * No business logic. User data only ever goes into the page through textContent or escapeHtml.
 */
(function () {
    'use strict';

    function meta(name) {
        const el = document.querySelector(`meta[name="${name}"]`);
        return el ? el.getAttribute('content') : '';
    }

    const contextPath = meta('context-path') || '';
    const userId = meta('user-id') ? Number(meta('user-id')) : null;
    const userRole = meta('user-role') || '';
    const userName = meta('user-name') || '';
    const userEmail = meta('user-email') || '';
    const isDevProfile = meta('dev-profile') === 'true';

    const ROLE_LABELS = { CLIENT: 'Client', FREELANCER: 'Freelancer', ARBITRATOR: 'Arbitrator', ADMIN: 'Admin' };

    function roleLabel(role) {
        return ROLE_LABELS[role] || 'Member';
    }

    function getCsrfToken() {
        return meta('csrf-token') || '';
    }

    /** After a sign-in in this tab the old token is dead; the page keeps working with the new one. */
    function setCsrfToken(token) {
        let tag = document.querySelector('meta[name="csrf-token"]');
        if (!tag) {
            tag = document.createElement('meta');
            tag.setAttribute('name', 'csrf-token');
            document.head.appendChild(tag);
        }
        tag.setAttribute('content', token || '');
    }

    function uuid() {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
        }
        const bytes = new Uint8Array(16);
        window.crypto.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /* ---- money ---- */

    const inrFormatter = new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

    function formatInr(paise) {
        const num = Number(paise || 0);
        return inrFormatter.format(num / 100);
    }

    /* ---- time: always the viewer's own zone, never raw UTC ---- */

    const clockFormat = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
    const clockSecondsFormat = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
    const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
    const dayYearFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    const fullFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });

    /** "2:02 pm": newer ICU builds put a narrow no-break space before am/pm and upper-case it. */
    function tidyClock(text) {
        return text.replace(/[  ]/g, ' ').replace(/\s([AP])M$/i, (_, letter) => ` ${letter.toLowerCase()}m`);
    }

    function toDate(iso) {
        if (!iso) return null;
        const d = iso instanceof Date ? iso : new Date(iso);
        return Number.isNaN(d.getTime()) ? null : d;
    }

    function startOfDay(d) {
        return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }

    /** Today, 2:02 pm / Yesterday, 4:10 pm / Tomorrow, 9:00 am / 14 Dec, 3:20 pm (year added when it is not this year). */
    function formatWhen(iso, now) {
        const d = toDate(iso);
        if (!d) return '—';
        const ref = now || new Date();
        const days = Math.round((startOfDay(d) - startOfDay(ref)) / 86400000);
        const clock = tidyClock(clockFormat.format(d));
        if (days === 0) return `Today, ${clock}`;
        if (days === -1) return `Yesterday, ${clock}`;
        if (days === 1) return `Tomorrow, ${clock}`;
        const day = d.getFullYear() === ref.getFullYear() ? dayFormat.format(d) : dayYearFormat.format(d);
        return `${day}, ${clock}`;
    }

    /** The full local date and time, for a title attribute. */
    function formatWhenFull(iso) {
        const d = toDate(iso);
        return d ? tidyClock(fullFormat.format(d)) : '';
    }

    /** "2:02:11 pm" in the viewer's zone. */
    function formatClock(date) {
        return tidyClock(clockSecondsFormat.format(toDate(date) || new Date()));
    }

    /** A <time> element as an HTML string: human text, full value in the tooltip. */
    function whenHtml(iso) {
        const d = toDate(iso);
        if (!d) return '—';
        return `<time datetime="${escapeHtml(d.toISOString())}" title="${escapeHtml(formatWhenFull(d))}">${escapeHtml(formatWhen(d))}</time>`;
    }

    /** Kept for older callers; now the same human, local text. */
    function formatDate(iso) {
        return formatWhen(iso);
    }

    /* ---- icons and status badges ---- */

    // 16x16 stroke icons, one shape per state so colour is never the only cue.
    const ICON_PATHS = {
        clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/>',
        lock: '<rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>',
        inbox: '<path d="M2 9.5l2-6h8l2 6V13H2z"/><path d="M2 9.5h3.5L6.5 11h3l1-1.5H14"/>',
        alert: '<path d="M8 2.5L14.5 13.5h-13z"/><path d="M8 7v2.5M8 11.75v.01"/>',
        check: '<path d="M3 8.5l3.5 3.5L13 4.5"/>',
        back: '<path d="M6 4L2.5 7.5 6 11"/><path d="M2.5 7.5H10a3.5 3.5 0 0 1 0 7H8"/>',
        x: '<path d="M4 4l8 8M12 4l-8 8"/>',
        draft: '<path d="M4 2h5.5L12.5 5v9H4z"/><path d="M9 2v3.5h3.5"/>',
        play: '<circle cx="8" cy="8" r="6"/><path d="M6.75 5.75L10.5 8l-3.75 2.25z"/>',
        info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.25V11M8 5v.01"/>',
        eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
        'eye-off': '<path d="M2 2l12 12"/><path d="M6.3 3.9A6.4 6.4 0 0 1 8 3.5c4 0 6.5 4.5 6.5 4.5a11 11 0 0 1-2 2.5M9.7 12.1A6.4 6.4 0 0 1 8 12.5C4 12.5 1.5 8 1.5 8a11 11 0 0 1 2.4-2.9"/><path d="M6.6 6.6a2 2 0 0 0 2.8 2.8"/>',
        pause: '<circle cx="8" cy="8" r="6"/><path d="M6.5 5.75v4.5M9.5 5.75v4.5"/>',
        wifi: '<path d="M2 6.5a9 9 0 0 1 12 0M4 9a6 6 0 0 1 8 0M6.2 11.4a3 3 0 0 1 3.6 0"/><path d="M8 13.5v.01"/>',
        refresh: '<path d="M13 4v3.5H9.5"/><path d="M13 7.5A5 5 0 1 0 12 11"/>',
        // App shell (v2.1). The sidebar JSP inlines the same paths with the same stroke.
        menu: '<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/>',
        grid: '<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="9" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="9" width="4.5" height="4.5" rx="1"/><rect x="9" y="9" width="4.5" height="4.5" rx="1"/>',
        ledger: '<path d="M3.5 2.5h7l2 2v9h-9z"/><path d="M6 6.5h4M6 9h4M6 11.5h2.5"/>',
        wallet: '<path d="M2.5 4.5h10a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-10z"/><path d="M2.5 4.5v-1a1 1 0 0 1 1-1h7"/><path d="M10.5 9h3"/>',
        logout: '<path d="M6.5 2.5h-3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3"/><path d="M10 5l3 3-3 3M13 8H6"/>',
        arrow: '<path d="M3 8h10M9.5 4.5L13 8l-3.5 3.5"/>',
        scale: '<path d="M8 2.5v11M5 13.5h6"/><path d="M3 5h10"/><path d="M3 5l-1.5 4h3zM13 5l-1.5 4h3z"/>'
    };

    function icon(name, className) {
        const cls = className ? ` class="${className}"` : '';
        return `<svg${cls} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ''}</svg>`;
    }

    // ContractStatus, MilestoneStatus and dispute status.
    const STATUS_META = {
        DRAFT: ['Draft', 'draft'],
        ACTIVE: ['Active', 'play'],
        COMPLETED: ['Completed', 'check'],
        PENDING_FUNDING: ['Pending', 'clock'],
        FUNDED: ['Funded', 'lock'],
        SUBMITTED: ['Submitted', 'inbox'],
        RELEASED: ['Released', 'check'],
        REFUNDED: ['Refunded', 'back'],
        DISPUTED: ['Disputed', 'alert'],
        CANCELLED: ['Cancelled', 'x'],
        OPEN: ['Open', 'alert'],
        RESOLVED: ['Resolved', 'check']
    };

    function statusLabel(status) {
        const found = STATUS_META[status];
        if (found) return found[0];
        // An unknown code never reaches the screen as a raw constant.
        return String(status || '').toLowerCase().replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
    }

    function statusBadge(status) {
        const found = STATUS_META[status];
        const modifier = found ? ` pill--${String(status).toLowerCase().replace(/_/g, '-')}` : '';
        return `<span class="pill${modifier}" data-status="${escapeHtml(status)}">${found ? icon(found[1]) : ''}${escapeHtml(statusLabel(status))}</span>`;
    }

    /* ---- toasts ---- */

    const MAX_TOASTS = 4;

    function toast(message, type) {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const kind = type === 'success' || type === 'error' ? type : 'info';
        const text = String(message);

        // A repeated message (for example from 3 s polling) restarts its timer instead of stacking.
        const existing = Array.from(container.children)
            .find(node => node.dataset.message === text && node.dataset.kind === kind);
        if (existing) {
            existing.restartTimer();
            return;
        }

        const el = document.createElement('div');
        el.className = `toast toast--${kind}`;
        el.dataset.message = text;
        el.dataset.kind = kind;
        if (kind === 'error') el.setAttribute('role', 'alert');
        el.innerHTML = `${icon(kind === 'success' ? 'check' : kind === 'error' ? 'alert' : 'info', 'toast__icon')}
            <span class="toast__message">${escapeHtml(text)}</span>
            <button type="button" class="icon-btn" aria-label="Dismiss notification">${icon('x')}</button>`;

        const dismiss = () => {
            el.dataset.leaving = 'true';
            setTimeout(() => el.remove(), 150);
        };
        let timer = null;
        const pause = () => clearTimeout(timer);
        el.restartTimer = () => {
            pause();
            timer = setTimeout(dismiss, kind === 'error' ? 8000 : 4500);
        };

        el.querySelector('button').addEventListener('click', dismiss);
        el.addEventListener('mouseenter', pause);
        el.addEventListener('mouseleave', el.restartTimer);
        el.addEventListener('focusin', pause);
        el.addEventListener('focusout', el.restartTimer);

        container.appendChild(el);
        while (container.children.length > MAX_TOASTS) {
            container.firstElementChild.remove();
        }
        el.restartTimer();
    }

    /* ---- requests ---- */

    /** Plain-language replacements for the stable server codes. Validation messages pass through. */
    const FRIENDLY = {
        CSRF_INVALID: 'Your session changed in another tab. Reload this page to continue.',
        INVALID_TRANSITION: 'This milestone changed while you were looking. We refreshed it. Check its new status and try again.',
        REVIEW_WINDOW_EXPIRED: 'The review window has closed. The payment will be released automatically.',
        MAX_REVISIONS_REACHED: 'You have used both change requests. You can approve or raise a dispute.',
        FORBIDDEN: 'Your account cannot do this.',
        SELF_CONTRACT: 'You cannot create a contract with yourself. Use the freelancer’s own email.',
        FREELANCER_NOT_FOUND: 'We could not find a freelancer with that email. Check the address, or ask them to create an account first.',
        INVALID_FREELANCER: 'That email belongs to an account that is not a freelancer.',
        INVALID_AMOUNT: 'Enter an amount greater than ₹0.00.',
        FILE_TOO_LARGE: 'That file is over 10 MB. Choose a smaller one or compress it.',
        INVALID_FILE: 'We could not read that file. Choose a different one.',
        DISPUTE_ALREADY_OPEN: 'A dispute is already open for this milestone.',
        DISPUTE_ALREADY_RESOLVED: 'This dispute has already been decided.',
        INVALID_CREDENTIALS: 'The email or password is not right. Check both and try again.',
        EMAIL_EXISTS: 'An account with this email already exists. Sign in instead.',
        UNAUTHORIZED: 'Your session has ended. Sign in again to continue.',
        IDEMPOTENCY_IN_PROGRESS: 'That is already being processed. Give it a moment.',
        NETWORK_ERROR: 'We could not reach the server. Nothing was changed. Try again.'
    };

    function friendlyMessage(status, code, serverMessage) {
        if (FRIENDLY[code]) return FRIENDLY[code];
        if (code === 'GRACE_PERIOD_ACTIVE') return serverMessage || 'The grace period is still running.';
        if (code === 'VALIDATION_ERROR' || code === 'INVALID_INPUT') return serverMessage || 'Check the highlighted details and try again.';
        if (/_NOT_FOUND$/.test(code) || code === 'NOT_FOUND') return 'We could not find that. It may have been removed. Refresh the page.';
        if (status >= 500) return 'The server could not finish that. Nothing was changed. Try again in a moment.';
        return serverMessage || 'The server refused that request. Refresh the page and try again.';
    }

    const inFlight = new Map();
    let pendingWrites = 0;
    let sessionExpired = false;
    let writeLock = '';

    /** While a write is locked (session changed, offline) requests are refused with the reason. */
    function lockWrites(reason) {
        writeLock = reason || '';
    }

    function setPending(delta) {
        pendingWrites += delta;
        const bar = document.getElementById('progress-bar');
        if (bar) bar.dataset.active = String(pendingWrites > 0);
    }

    function bodySignature(body) {
        if (body === undefined) return '';
        if (body instanceof FormData) {
            return Array.from(body.entries())
                .map(([k, v]) => (v instanceof File ? `${k}=${v.name}:${v.size}:${v.lastModified}` : `${k}=${v}`))
                .join('&');
        }
        return typeof body === 'string' ? body : JSON.stringify(body);
    }

    /**
     * A second identical write while the first is still in flight (double click)
     * joins the first one instead of sending another request.
     */
    function request(path, options) {
        const opts = Object.assign({ method: 'GET' }, options || {});
        const method = (opts.method || 'GET').toUpperCase();
        if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
            return send(path, method, opts);
        }
        if (writeLock && !path.startsWith('/api/auth/')) {
            return Promise.reject({ status: 0, code: 'WRITES_LOCKED', message: writeLock });
        }

        const signature = `${method} ${path} ${bodySignature(opts.body)}`;
        if (inFlight.has(signature)) return inFlight.get(signature);

        setPending(1);
        const promise = send(path, method, opts).finally(() => {
            inFlight.delete(signature);
            setPending(-1);
        });
        inFlight.set(signature, promise);
        return promise;
    }

    function announce(name, detail) {
        window.dispatchEvent(new CustomEvent(name, { detail }));
    }

    async function send(path, method, opts) {
        const headers = Object.assign({}, opts.headers || {});
        const isFormData = opts.body instanceof FormData;

        if (!isFormData && opts.body !== undefined && !headers['Content-Type']) {
            headers['Content-Type'] = 'application/json';
        }

        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
            const csrf = getCsrfToken();
            if (csrf && !headers['X-CSRF-Token']) {
                headers['X-CSRF-Token'] = csrf;
            }
            if (opts.idempotent !== false && !headers['Idempotency-Key']) {
                headers['Idempotency-Key'] = opts.idempotencyKey || uuid();
            }
        }

        const fetchOpts = {
            method,
            headers,
            credentials: 'same-origin'
        };

        if (opts.body !== undefined) {
            fetchOpts.body = isFormData || typeof opts.body === 'string'
                ? opts.body
                : JSON.stringify(opts.body);
        }

        let res;
        let text;
        try {
            res = await fetch(`${contextPath}${path}`, fetchOpts);
            text = await res.text();
        } catch (_) {
            announce('escrow:network', { ok: false });
            throw {
                status: 0,
                code: 'NETWORK_ERROR',
                message: FRIENDLY.NETWORK_ERROR
            };
        }
        announce('escrow:network', { ok: true });

        let data = null;
        if (text) {
            try {
                data = JSON.parse(text);
            } catch (_) {
                data = text;
            }
        }

        if (!res.ok) {
            const code = (data && data.code) ? data.code : `HTTP_${res.status}`;
            const serverMessage = (data && data.message) ? data.message : '';
            const err = {
                status: res.status,
                code,
                serverMessage,
                message: friendlyMessage(res.status, code, serverMessage)
            };
            if (code === 'CSRF_INVALID') {
                announce('escrow:session-changed', { reason: 'csrf' });
            }
            if (res.status === 401 && userId && !path.startsWith('/api/auth/') && !sessionExpired) {
                sessionExpired = true;
                toast('Your session has ended. Taking you to sign in.', 'error');
                setTimeout(() => { window.location.href = `${contextPath}/login`; }, 1500);
            }
            throw err;
        }

        return data;
    }

    /* ---- name book: ids in, names out. A number never reaches the screen. ---- */

    const nameBook = (function () {
        const users = new Map();
        const contracts = new Map();
        const milestones = new Map();
        const detailed = new Set();
        let loading = null;
        let lastLoad = 0;

        if (userId && userName) users.set(userId, userName);

        async function mapLimit(items, limit, task) {
            let index = 0;
            const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
                while (index < items.length) {
                    const item = items[index];
                    index += 1;
                    await task(item);
                }
            });
            await Promise.all(workers);
        }

        /** Reads GET /api/contracts; with details, also each contract's milestones (cached once per contract). */
        function load(options) {
            const wantDetails = Boolean(options && options.details);
            if (loading) return wantDetails ? loading.then(() => load(options)) : loading;
            loading = (async () => {
                try {
                    const summaries = await request('/api/contracts');
                    summaries.forEach(c => {
                        users.set(c.clientId, c.clientName);
                        users.set(c.freelancerId, c.freelancerName);
                        contracts.set(c.id, { id: c.id, title: c.title, clientId: c.clientId, freelancerId: c.freelancerId });
                    });
                    if (wantDetails) {
                        const todo = summaries.filter(c => !detailed.has(c.id) || (options && options.force));
                        await mapLimit(todo, 6, async c => {
                            const detail = await request(`/api/contracts/${c.id}`);
                            detail.milestones.forEach(m => milestones.set(m.id, { title: m.title, contractId: c.id }));
                            detailed.add(c.id);
                        });
                    }
                    lastLoad = Date.now();
                } finally {
                    loading = null;
                }
            })();
            return loading;
        }

        return {
            load,
            lastLoad: () => lastLoad,
            /** Name for a user id: "You", a real name, or a role word. Never a number. */
            user(id, fallback) {
                if (id === null || id === undefined) return fallback || 'Platform';
                if (userId && Number(id) === userId) return 'You';
                return users.get(Number(id)) || fallback || 'Another member';
            },
            /** Same as user() but never "You"; for sentences that name a person. */
            person(id, fallback) {
                const name = users.get(Number(id));
                return name || fallback || 'Another member';
            },
            hasUser: id => users.has(Number(id)),
            contract(id) {
                const c = contracts.get(Number(id));
                return c ? c.title : '';
            },
            contractRecord: id => contracts.get(Number(id)) || null,
            milestone(id) {
                const m = milestones.get(Number(id));
                return m ? m.title : '';
            },
            milestoneRecord: id => milestones.get(Number(id)) || null,
            addMilestone(id, title, contractId) {
                if (id !== undefined && id !== null && title) {
                    milestones.set(Number(id), { title, contractId: contractId === undefined ? null : Number(contractId) });
                }
            },
            addUser(id, name) {
                if (id !== undefined && id !== null && name) users.set(Number(id), name);
            },
            addContract(c) {
                if (!c) return;
                contracts.set(Number(c.id), { id: Number(c.id), title: c.title, clientId: c.clientId, freelancerId: c.freelancerId });
                if (c.clientId) users.set(Number(c.clientId), c.clientName);
                if (c.freelancerId) users.set(Number(c.freelancerId), c.freelancerName);
            }
        };
    })();

    function firstName(fullName) {
        const first = String(fullName || '').trim().split(/\s+/)[0];
        return first || 'them';
    }

    document.addEventListener('DOMContentLoaded', () => {
        const main = document.querySelector('main');
        if (main && !main.id) {
            main.id = 'main-content';
            main.tabIndex = -1;
        }

        const logoutBtn = document.getElementById('nav-logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', async () => {
                try {
                    await request('/api/auth/logout', { method: 'POST', idempotent: false });
                    announce('escrow:signed-out', {});
                    window.location.href = `${contextPath}/login`;
                } catch (err) {
                    toast(err.message || 'Sign out failed. Try again.', 'error');
                }
            });
        }
    });

    window.EscrowApi = {
        contextPath,
        userId,
        userRole,
        userName,
        userEmail,
        isDevProfile,
        roleLabel,
        uuid,
        escapeHtml,
        formatInr,
        formatDate,
        formatWhen,
        formatWhenFull,
        formatClock,
        whenHtml,
        icon,
        statusLabel,
        statusBadge,
        toast,
        request,
        lockWrites,
        getCsrfToken,
        setCsrfToken,
        nameBook,
        firstName
    };
})();
