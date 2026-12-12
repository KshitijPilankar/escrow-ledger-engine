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

    const STATUS_CLASSES = {
        // ContractStatus
        DRAFT: 'bg-slate-700/60 text-slate-200 border-slate-600',
        ACTIVE: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
        COMPLETED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        // MilestoneStatus
        PENDING_FUNDING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        FUNDED: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
        SUBMITTED: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
        RELEASED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        REFUNDED: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
        DISPUTED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
        CANCELLED: 'bg-zinc-700/60 text-zinc-300 border-zinc-600',
        // Dispute / Ledger
        OPEN: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
        RESOLVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    };

    function statusBadge(status) {
        const cls = STATUS_CLASSES[status] || 'bg-slate-800 text-slate-300 border-slate-700';
        return `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold border ${cls}">${escapeHtml(status)}</span>`;
    }

    function toast(message, type) {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const kind = type || 'info';
        const palette = {
            success: 'bg-emerald-950/95 border-emerald-600/60 text-emerald-200',
            error: 'bg-rose-950/95 border-rose-600/60 text-rose-200',
            info: 'bg-slate-900/95 border-slate-700 text-slate-100'
        }[kind] || 'bg-slate-900/95 border-slate-700 text-slate-100';

        const el = document.createElement('div');
        el.className = `pointer-events-auto rounded-xl border px-4 py-3 text-sm shadow-xl transition-all duration-200 ${palette}`;
        el.innerHTML = `<div class="flex items-start justify-between gap-3">
            <span>${escapeHtml(message)}</span>
            <button type="button" class="text-xs opacity-70 hover:opacity-100 cursor-pointer">✕</button>
        </div>`;

        el.querySelector('button').addEventListener('click', () => el.remove());
        container.appendChild(el);
        setTimeout(() => {
            if (el.parentNode) el.remove();
        }, 4500);
    }

    async function request(path, options) {
        const opts = Object.assign({ method: 'GET' }, options || {});
        const method = (opts.method || 'GET').toUpperCase();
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
                headers['Idempotency-Key'] = uuid();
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

        const res = await fetch(`${contextPath}${path}`, fetchOpts);
        const text = await res.text();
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
        statusBadge,
        toast,
        request,
        refreshNavWallet
    };
})();
