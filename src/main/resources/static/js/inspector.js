document.addEventListener('DOMContentLoaded', () => {
    const api = window.EscrowApi;
    const ui = window.EscrowUi;
    const isAdmin = api.userRole === 'ADMIN';
    const esc = api.escapeHtml;
    const money = paise => `<span class="money">${esc(api.formatInr(paise))}</span>`;
    const stamp = () => `${new Date().toISOString().slice(11, 19)} UTC`;

    let inFlight = false;
    let lastGood = null;

    /* Text is only written when it differs: rewriting a node would drop the user's selection. */
    function setText(node, text) {
        if (node && node.textContent !== text) node.textContent = text;
    }

    /**
     * Updates a table in place. Rows are keyed by id, unchanged cells are not touched and a row
     * only moves when it is out of order, so selected text and scroll position survive polling.
     * columns: [{ label, num?, className? }]
     */
    function syncTable(containerId, columns, items, keyOf, cellsOf, emptyTitle) {
        const container = document.getElementById(containerId);
        if (!container) return;

        if (!items.length) {
            if (container.dataset.state !== 'empty') {
                container.replaceChildren(ui.emptyState({ title: emptyTitle }));
                container.dataset.state = 'empty';
            }
            return;
        }
        if (container.dataset.state !== 'table') {
            const table = document.createElement('table');
            table.className = 'data-table';
            table.innerHTML = `<thead><tr>${columns
                .map(c => `<th${c.num ? ' class="num"' : ''}>${esc(c.label)}</th>`)
                .join('')}</tr></thead><tbody></tbody>`;
            container.replaceChildren(table);
            container.dataset.state = 'table';
        }

        const body = container.querySelector('tbody');
        const existing = new Map(Array.from(body.children, row => [row.dataset.key, row]));
        const wanted = new Set(items.map(item => String(keyOf(item))));
        existing.forEach((row, key) => {
            if (!wanted.has(key)) row.remove();
        });

        let cursor = body.firstElementChild;
        items.forEach(item => {
            const key = String(keyOf(item));
            let row = existing.get(key);
            if (!row) {
                row = document.createElement('tr');
                row.dataset.key = key;
                columns.forEach(c => {
                    row.insertCell().className = c.num ? 'num' : (c.className || '');
                });
            }
            cellsOf(item).forEach((html, i) => {
                const cell = row.cells[i];
                if (cell.renderedHtml !== html) {
                    cell.innerHTML = html;
                    cell.renderedHtml = html;
                }
            });
            if (row === cursor) cursor = row.nextElementSibling;
            else body.insertBefore(row, cursor);
        });
    }

    function actor(actorId) {
        return actorId === null || actorId === undefined
            ? '<span class="demo-tag">SYSTEM / SCHEDULER</span>'
            : `User #${esc(actorId)}`;
    }

    const status = value => (value ? api.statusBadge(value) : '<span class="muted">none</span>');

    function renderAccounts(accounts) {
        syncTable('inspector-accounts-container',
            [{ label: 'Account' }, { label: 'Type', className: 'strong' }, { label: 'Belongs to' }, { label: 'Balance', num: true }],
            accounts,
            a => a.id,
            a => {
                const owner = a.type === 'WALLET'
                    ? `User #${esc(a.userId)}`
                    : (a.type === 'ESCROW' ? `Milestone #${esc(a.milestoneId)}` : 'Payment gateway');
                return [`#${esc(a.id)}`, esc(a.type), owner, money(a.balancePaise)];
            },
            'No accounts visible');
    }

    function renderLedger(ledger) {
        syncTable('inspector-ledger-container',
            [{ label: 'Time', className: 'nowrap muted' }, { label: 'Type', className: 'strong' }, { label: 'Milestone' },
                { label: 'Debit (−)', className: 'nowrap' }, { label: 'Credit (+)', className: 'nowrap' },
                { label: 'Amount', num: true }, { label: 'Actor' }],
            ledger,
            r => r.transactionId,
            r => [
                esc(api.formatDate(r.createdAt)),
                esc(r.type),
                `<span class="clip" title="#${esc(r.milestoneId)} ${esc(r.milestoneTitle)}">#${esc(r.milestoneId)} ${esc(r.milestoneTitle)}</span>`,
                `#${esc(r.debitAccountId)} ${esc(r.debitAccountType)}`,
                `#${esc(r.creditAccountId)} ${esc(r.creditAccountType)}`,
                money(r.amountPaise),
                actor(r.actorId)
            ],
            'No ledger transactions yet');
    }

    function renderAudit(audit) {
        syncTable('inspector-audit-container',
            [{ label: 'Time', className: 'nowrap muted' }, { label: 'Actor' }, { label: 'Action' },
                { label: 'From' }, { label: 'To' }],
            audit,
            a => a.id,
            a => [
                esc(api.formatDate(a.createdAt)),
                actor(a.actorId),
                `<span class="strong">${esc(a.action)}</span> <span class="muted">${esc(a.entityType)} #${esc(a.entityId)}</span>`,
                status(a.fromStatus),
                status(a.toStatus)
            ],
            'No audit events yet');
    }

    function renderHealth(name, value) {
        const card = document.getElementById(`health-${name}-card`);
        if (!card) return;
        const state = value === 0 ? 'ok' : 'bad';
        if (card.dataset.state !== state) card.dataset.state = state;
        setText(document.getElementById(`health-${name}-count`), String(value));
        setText(document.getElementById(`health-${name}-verdict`), value === 0 ? 'Books balance' : 'Needs investigation');
    }

    async function refresh() {
        if (inFlight) return;
        inFlight = true;
        const updated = document.getElementById('inspector-last-updated');
        try {
            const [accounts, ledger, audit, health] = await Promise.all([
                api.request('/api/inspector/accounts'),
                api.request('/api/inspector/ledger'),
                api.request('/api/inspector/audit'),
                isAdmin ? api.request('/api/inspector/health') : null
            ]);
            renderAccounts(accounts);
            renderLedger(ledger);
            renderAudit(audit);
            if (health) {
                renderHealth('unbalanced', health.unbalancedTransactions);
                renderHealth('drift', health.mismatchedAccounts);
            }
            lastGood = stamp();
            setText(updated, `Updated ${lastGood}`);
        } catch (err) {
            // One status line instead of a new toast every 3 seconds; old rows stay on screen.
            setText(updated, lastGood ? `${err.message} Showing data from ${lastGood}.` : err.message);
        } finally {
            inFlight = false;
        }
    }

    ['inspector-accounts-container', 'inspector-ledger-container', 'inspector-audit-container']
        .forEach(id => document.getElementById(id)?.replaceChildren(ui.skeleton(3)));

    const refreshButton = document.getElementById('inspector-refresh-btn');
    if (refreshButton) {
        refreshButton.addEventListener('click', () => ui.withBusy(refreshButton, refresh));
    }

    refresh();
    setInterval(refresh, 3000);
});
