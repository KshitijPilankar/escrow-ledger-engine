document.addEventListener('DOMContentLoaded', () => {
    const api = window.EscrowApi;
    const isAdmin = api.userRole === 'ADMIN';

    function formatActor(actorId) {
        if (actorId === null || actorId === undefined) {
            return '<span class="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">SYSTEM / SCHEDULER</span>';
        }
        return `<span class="font-mono text-slate-300">User #${api.escapeHtml(actorId)}</span>`;
    }

    function updateHealthCard(cardId, countId, value) {
        const card = document.getElementById(cardId);
        const countEl = document.getElementById(countId);
        if (!card || !countEl) return;

        countEl.textContent = String(value);
        card.classList.remove('border-slate-800', 'border-emerald-500/50', 'border-rose-500/70', 'bg-emerald-950/20', 'bg-rose-950/20');
        countEl.classList.remove('text-slate-300', 'text-emerald-400', 'text-rose-400');

        if (value === 0) {
            card.classList.add('border-emerald-500/50', 'bg-emerald-950/20');
            countEl.classList.add('text-emerald-400');
        } else {
            card.classList.add('border-rose-500/70', 'bg-rose-950/20');
            countEl.classList.add('text-rose-400');
        }
    }

    function renderAccounts(accounts) {
        const container = document.getElementById('inspector-accounts-container');
        if (!container) return;
        if (!accounts || accounts.length === 0) {
            container.innerHTML = '<p class="text-slate-500">No accounts visible.</p>';
            return;
        }
        const rows = accounts.map(a => {
            const owner = a.type === 'WALLET'
                ? `User #${api.escapeHtml(a.userId)}`
                : (a.type === 'ESCROW' ? `Milestone #${api.escapeHtml(a.milestoneId)}` : 'Platform Gateway');
            return `
                <tr class="border-t border-slate-800/80">
                    <td class="py-2 pr-4 font-mono text-slate-400">#${api.escapeHtml(a.id)}</td>
                    <td class="py-2 pr-4 font-semibold text-slate-200">${api.escapeHtml(a.type)}</td>
                    <td class="py-2 pr-4 text-slate-300">${owner}</td>
                    <td class="py-2 text-right font-mono font-semibold ${a.balancePaise < 0 ? 'text-amber-300' : 'text-emerald-400'}">
                        ${api.escapeHtml(api.formatInr(a.balancePaise))}
                    </td>
                </tr>
            `;
        }).join('');

        container.innerHTML = `
            <table class="w-full text-left">
                <thead class="text-[11px] uppercase text-slate-400">
                    <tr>
                        <th class="pb-2 pr-4">Account ID</th>
                        <th class="pb-2 pr-4">Type</th>
                        <th class="pb-2 pr-4">Scope</th>
                        <th class="pb-2 text-right">Balance</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;
    }

    function renderLedger(ledger) {
        const container = document.getElementById('inspector-ledger-container');
        if (!container) return;
        if (!ledger || ledger.length === 0) {
            container.innerHTML = '<p class="text-slate-500">No ledger transactions recorded yet.</p>';
            return;
        }
        const rows = ledger.map(r => `
            <tr class="border-t border-slate-800/80">
                <td class="py-2 pr-3 text-slate-400 whitespace-nowrap">${api.escapeHtml(api.formatDate(r.createdAt))}</td>
                <td class="py-2 pr-3 font-semibold text-sky-300">${api.escapeHtml(r.type)}</td>
                <td class="py-2 pr-3 text-slate-200">
                    M#${api.escapeHtml(r.milestoneId)} <span class="text-slate-400">(${api.escapeHtml(r.milestoneTitle)})</span>
                </td>
                <td class="py-2 pr-3 text-rose-300 font-mono">
                    #${api.escapeHtml(r.debitAccountId)} (${api.escapeHtml(r.debitAccountType)})
                </td>
                <td class="py-2 pr-3 text-emerald-300 font-mono">
                    #${api.escapeHtml(r.creditAccountId)} (${api.escapeHtml(r.creditAccountType)})
                </td>
                <td class="py-2 pr-3 text-right font-mono font-semibold text-slate-100">
                    ${api.escapeHtml(api.formatInr(r.amountPaise))}
                </td>
                <td class="py-2">${formatActor(r.actorId)}</td>
            </tr>
        `).join('');

        container.innerHTML = `
            <table class="w-full text-left">
                <thead class="text-[11px] uppercase text-slate-400">
                    <tr>
                        <th class="pb-2 pr-3">Time</th>
                        <th class="pb-2 pr-3">Type</th>
                        <th class="pb-2 pr-3">Milestone</th>
                        <th class="pb-2 pr-3">Debit Account</th>
                        <th class="pb-2 pr-3">Credit Account</th>
                        <th class="pb-2 pr-3 text-right">Amount</th>
                        <th class="pb-2">Actor</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;
    }

    function renderAudit(audit) {
        const container = document.getElementById('inspector-audit-container');
        if (!container) return;
        if (!audit || audit.length === 0) {
            container.innerHTML = '<p class="text-slate-500">No audit events recorded yet.</p>';
            return;
        }
        const rows = audit.map(a => `
            <tr class="border-t border-slate-800/80">
                <td class="py-2 pr-3 text-slate-400 whitespace-nowrap">${api.escapeHtml(api.formatDate(a.createdAt))}</td>
                <td class="py-2 pr-3">${formatActor(a.actorId)}</td>
                <td class="py-2 pr-3 font-semibold text-slate-200">
                    ${api.escapeHtml(a.action)}
                    <span class="text-slate-500 font-normal">(${api.escapeHtml(a.entityType)} #${api.escapeHtml(a.entityId)})</span>
                </td>
                <td class="py-2 pr-3">${a.fromStatus ? api.statusBadge(a.fromStatus) : '<span class="text-slate-500">—</span>'}</td>
                <td class="py-2">${a.toStatus ? api.statusBadge(a.toStatus) : '<span class="text-slate-500">—</span>'}</td>
            </tr>
        `).join('');

        container.innerHTML = `
            <table class="w-full text-left">
                <thead class="text-[11px] uppercase text-slate-400">
                    <tr>
                        <th class="pb-2 pr-3">Time</th>
                        <th class="pb-2 pr-3">Actor</th>
                        <th class="pb-2 pr-3">Action</th>
                        <th class="pb-2 pr-3">From Status</th>
                        <th class="pb-2">To Status</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;
    }

    async function refreshInspector() {
        try {
            const requests = [
                api.request('/api/inspector/accounts'),
                api.request('/api/inspector/ledger'),
                api.request('/api/inspector/audit')
            ];
            if (isAdmin) {
                requests.push(api.request('/api/inspector/health'));
            }
            const [accounts, ledger, audit, health] = await Promise.all(requests);
            renderAccounts(accounts);
            renderLedger(ledger);
            renderAudit(audit);
            if (isAdmin && health) {
                updateHealthCard('health-unbalanced-card', 'health-unbalanced-count', health.unbalancedTransactions);
                updateHealthCard('health-drift-card', 'health-drift-count', health.mismatchedAccounts);
            }
            const tsEl = document.getElementById('inspector-last-updated');
            if (tsEl) {
                tsEl.textContent = `Updated ${new Date().toISOString().slice(11, 19)} UTC`;
            }
        } catch (err) {
            api.toast(err.message || 'Inspector refresh failed', 'error');
        }
    }

    const refreshBtn = document.getElementById('inspector-refresh-btn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', refreshInspector);
    }

    refreshInspector();
    setInterval(refreshInspector, 3000);
});
