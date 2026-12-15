(function () {
    'use strict';

    function meta(name) {
        const el = document.querySelector(`meta[name="${name}"]`);
        return el ? el.getAttribute('content') : '';
    }

    const contextPath = meta('context-path') || '';
    const userId = meta('user-id') ? Number(meta('user-id')) : null;
    const userRole = meta('user-role') || '';
    const isDevProfile = meta('dev-profile') === 'true';

    function getCsrfToken() {
        return meta('csrf-token') || '';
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

    function formatDate(iso) {
        if (!iso) return '—';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return String(iso);
        return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
    }

    // 12x12 stroke icons, one shape per state so colour is never the only cue.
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
        info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.25V11M8 5v.01"/>'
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
        PENDING_FUNDING: ['Pending funding', 'clock'],
        FUNDED: ['Funded', 'lock'],
        SUBMITTED: ['Submitted', 'inbox'],
        RELEASED: ['Released', 'check'],
        REFUNDED: ['Refunded', 'back'],
        DISPUTED: ['Disputed', 'alert'],
        CANCELLED: ['Cancelled', 'x'],
        OPEN: ['Open', 'alert'],
        RESOLVED: ['Resolved', 'check']
    };

    function statusBadge(status) {
        const meta = STATUS_META[status];
        const label = meta ? meta[0] : status;
        const modifier = meta ? ` pill--${status.toLowerCase().replace(/_/g, '-')}` : '';
        return `<span class="pill${modifier}" data-status="${escapeHtml(status)}">${meta ? icon(meta[1]) : ''}${escapeHtml(label)}</span>`;
    }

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

    const inFlight = new Map();
    let pendingWrites = 0;
    let sessionExpired = false;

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
            throw {
                status: 0,
                code: 'NETWORK_ERROR',
                message: 'Could not reach the server. Check the connection and try again.'
            };
        }

        let data = null;
        if (text) {
            try {
                data = JSON.parse(text);
            } catch (_) {
                data = text;
            }
        }

        if (!res.ok) {
            const err = {
                status: res.status,
                code: (data && data.code) ? data.code : `HTTP_${res.status}`,
                message: (data && data.message) ? data.message : (res.statusText || 'Request failed')
            };
            if (res.status === 401 && userId && !path.startsWith('/api/auth/') && !sessionExpired) {
                sessionExpired = true;
                toast('Your session has expired. Redirecting to sign in.', 'error');
                setTimeout(() => { window.location.href = `${contextPath}/login`; }, 1500);
            }
            throw err;
        }

        return data;
    }

    async function refreshNavWallet() {
        const el = document.getElementById('nav-wallet-balance');
        if (!el) return;
        try {
            const wallet = await request('/api/wallet');
            el.textContent = formatInr(wallet.balancePaise);
        } catch (_) {
            // Ignore if unauthenticated or role has no wallet
        }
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
                    window.location.href = `${contextPath}/login`;
                } catch (err) {
                    toast(err.message || 'Logout failed', 'error');
                }
            });
        }
        if (userId && (userRole === 'CLIENT' || userRole === 'FREELANCER')) {
            refreshNavWallet();
        }
    });

    window.EscrowApi = {
        contextPath,
        userId,
        userRole,
        isDevProfile,
        uuid,
        escapeHtml,
        formatInr,
        formatDate,
        icon,
        statusBadge,
        toast,
        request,
        refreshNavWallet
    };
})();
