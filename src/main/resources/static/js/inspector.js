/*
 * Ledger inspector: accounts, money trail and audit trail, polled every 3 seconds.
 * Read-only. Rows update in place (no flashes, no skeleton after the first load) and polling waits
 * while the reader has text selected inside a table. Every id is turned into a name before it is shown.
 */
document.addEventListener('DOMContentLoaded', () => {
    const api = window.EscrowApi;
    const ui = window.EscrowUi;
    const book = api.nameBook;
    const isAdmin = api.userRole === 'ADMIN';
    const esc = api.escapeHtml;
    const money = paise => `<span class="money">${esc(api.formatInr(paise))}</span>`;

    const POLL_MS = 3000;
    const PAGE_ROWS = 100;
    const NAME_REFRESH_MS = 15000;
    const IDS = {
        accounts: 'inspector-accounts-container',
        ledger: 'inspector-ledger-container',
        audit: 'inspector-audit-container'
    };

    const state = {
        accounts: [],
        ledger: [],
        audit: [],
        health: null,
        loaded: false,
        lastGood: 0,
        inFlight: false,
        pending: null,
        filter: sessionStorage.getItem('inspector.filter') || 'ALL',
        accounting: sessionStorage.getItem('inspector.accounting') === 'on',
        limit: { ledger: PAGE_ROWS, audit: PAGE_ROWS }
    };

    /* Text is only written when it differs: rewriting a node would drop the reader's selection. */
    function setText(node, text) {
        if (node && node.textContent !== text) node.textContent = text;
    }

    /* ---- names ---- */

    function walletOwnerName(account) {
        return account && account.userId !== null && account.userId !== undefined ? book.person(account.userId) : '';
    }

    function possessive(name) {
        return `${name}’s`;
    }

    function walletLabel(userId) {
        if (userId === null || userId === undefined) return 'A wallet';
        if (Number(userId) === api.userId) return 'Your wallet';
        // The name book is built from contracts, so an owner it cannot name is on none of them.
        return book.hasUser(userId) ? `${possessive(book.person(userId))} wallet` : 'Wallet with no contracts';
    }

    function milestoneTitleOf(milestoneId, fallback) {
        return fallback || book.milestone(milestoneId) || 'a milestone';
    }

    function escrowLabel(milestoneId, title) {
        return `Escrow for ${milestoneTitleOf(milestoneId, title)}`;
    }

    function accountLabel(account) {
        if (account.type === 'EXTERNAL') return 'Payment gateway';
        if (account.type === 'ESCROW') return escrowLabel(account.milestoneId);
        return walletLabel(account.userId);
    }

    function accountOwner(account) {
        if (account.type === 'EXTERNAL') return 'Platform';
        if (account.type === 'WALLET') return book.user(account.userId, 'Not on a contract');
        const milestone = book.milestoneRecord(account.milestoneId);
        const contract = milestone ? book.contractRecord(milestone.contractId) : null;
        return contract ? book.user(contract.clientId) : 'Client';
    }

    /** Wallet side of a ledger row: the account list names it when visible, otherwise the contract does. */
    function rowAccountLabel(row, side) {
        const type = side === 'debit' ? row.debitAccountType : row.creditAccountType;
        const id = side === 'debit' ? row.debitAccountId : row.creditAccountId;
        if (type === 'EXTERNAL') return 'Payment gateway';
        if (type === 'ESCROW') return escrowLabel(row.milestoneId, row.milestoneTitle);
        const known = state.accounts.find(a => a.id === id);
        if (known) return walletLabel(known.userId);
        const contract = book.contractRecord(row.contractId);
        if (!contract) return 'A wallet';
        // A release pays the freelancer and a refund pays the client; those are the only wallet credits.
        return walletLabel(row.type === 'REFUND' ? contract.clientId : contract.freelancerId);
    }

    /** fallback: the role word for an actor who is on no contract (only an arbitrator moves money that way). */
    function actor(actorId, fallback) {
        if (actorId === null || actorId === undefined) return 'Automatic release';
        return esc(book.user(actorId, fallback));
    }

    const WHAT = {
        FUND: 'Locked in escrow',
        RELEASE: 'Paid to freelancer',
        REFUND: 'Returned to client'
    };

    const AUDIT_VERBS = {
        CREATE_CONTRACT: 'Created contract',
        ACCEPT_CONTRACT: 'Accepted contract',
        ADD_MILESTONE: 'Added milestone',
        FUND: 'Locked funds on',
        CANCEL: 'Cancelled',
        SUBMIT: 'Delivered work on',
        APPROVE: 'Approved and released',
        REQUEST_CHANGES: 'Asked for changes on',
        OPEN_DISPUTE: 'Raised a dispute on',
        RESOLVE_DISPUTE: 'Decided the dispute on',
        RECLAIM: 'Took back the money from',
        AUTO_RELEASE: 'Automatic release paid',
        DEMO_EXPIRE: 'Fast-forwarded the deadline for'
    };

    function fallbackVerb(action) {
        const words = String(action || '').toLowerCase().replace(/_/g, ' ').trim();
        return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Changed';
    }

    function auditSentence(row) {
        const verb = AUDIT_VERBS[row.action] || fallbackVerb(row.action);
        if (row.entityType === 'DISPUTE') {
            // The entity is a dispute id, which carries no title of its own.
            return row.action === 'RESOLVE_DISPUTE' ? 'Decided a dispute' : (row.action === 'OPEN_DISPUTE' ? 'Raised a dispute' : `${verb} a dispute`);
        }
        const title = row.entityType === 'CONTRACT' ? book.contract(row.entityId) : book.milestone(row.entityId);
        const noun = row.entityType === 'CONTRACT' ? 'a contract' : 'a milestone';
        const label = title ? `“${title}”` : noun;
        return `${verb} ${label}`;
    }

    /* ---- table sync ---- */

    function ensureTable(container, columns, tableClass) {
        if (container.dataset.state === 'table') return container.querySelector('tbody');
        const table = document.createElement('table');
        table.className = `data-table ${tableClass}`;
        table.innerHTML = `<caption class="sr-only">${esc(container.dataset.caption || '')}</caption><thead><tr>${columns
            .map(c => `<th scope="col" class="${[c.num ? 'num' : '', c.acct ? 'col-acct' : '', c.sticky ? 'sticky-end' : ''].join(' ').trim()}">${esc(c.label)}</th>`)
            .join('')}</tr></thead><tbody></tbody>`;
        container.replaceChildren(table);
        container.dataset.state = 'table';
        return table.querySelector('tbody');
    }

    /**
     * Updates a table in place. Rows are keyed; unchanged cells are not touched and a row only moves
     * when it is out of order, so selected text and scroll position survive polling.
     * columns: [{ label, cell: 'c-what', num?, acct?, sticky?, muted?, nowrap?, strong?, labelText? }]
     */
    function syncTable(containerId, columns, items, keyOf, cellsOf, empty, tableClass) {
        const container = document.getElementById(containerId);
        if (!container) return;

        if (!items.length) {
            const signature = empty.title;
            if (container.dataset.state !== 'empty' || container.dataset.emptyKey !== signature) {
                container.replaceChildren(ui.emptyState(empty));
                container.dataset.state = 'empty';
                container.dataset.emptyKey = signature;
            }
            return;
        }

        const body = ensureTable(container, columns, tableClass);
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
                    const cell = row.insertCell();
                    cell.className = [c.cell, c.num ? 'num' : '', c.acct ? 'col-acct' : '', c.sticky ? 'sticky-end' : '',
                        c.muted ? 'muted' : '', c.nowrap ? 'nowrap' : '', c.strong ? 'strong' : ''].join(' ').replace(/\s+/g, ' ').trim();
                    if (c.labelText !== undefined) cell.dataset.label = c.labelText;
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

    function moreBar(id, shown, total, onMore) {
        const bar = document.getElementById(id);
        if (!bar) return;
        if (total <= shown) {
            bar.hidden = true;
            return;
        }
        const label = `Showing ${shown} of ${total}`;
        if (!bar.firstElementChild) {
            const text = document.createElement('span');
            text.className = 'tabular';
            const more = document.createElement('button');
            more.type = 'button';
            more.className = 'btn btn--neutral';
            more.textContent = `Show ${PAGE_ROWS} more`;
            more.addEventListener('click', onMore);
            bar.append(text, more);
        }
        setText(bar.firstElementChild, label);
        bar.hidden = false;
    }

    /* ---- sections ---- */

    const KIND = { WALLET: 'Wallet', ESCROW: 'Escrow', EXTERNAL: 'Gateway' };

    function visibleAccounts() {
        if (state.filter === 'WALLET') return state.accounts.filter(a => a.type === 'WALLET');
        if (state.filter === 'ESCROW') return state.accounts.filter(a => a.type === 'ESCROW');
        return state.accounts;
    }

    const ACCOUNT_COLUMNS = [
        { label: 'Account', cell: 'c-what', strong: true },
        { label: 'Kind', cell: 'c-actor', labelText: 'Kind:' },
        { label: 'Belongs to', cell: 'c-when', labelText: 'Belongs to' },
        { label: 'Balance', cell: 'c-amount', num: true, nowrap: true }
    ];

    function accountsEmpty() {
        if (state.accounts.length && state.filter !== 'ALL') {
            return { title: `No ${state.filter === 'WALLET' ? 'wallet' : 'escrow'} accounts to show` };
        }
        return {
            title: 'No accounts yet',
            body: 'You have a wallet but no escrow accounts yet. An escrow account is created for each milestone.'
        };
    }

    function renderAccounts() {
        const balance = a => {
            const text = api.formatInr(Math.abs(a.balancePaise));
            return `<span class="money">${a.balancePaise < 0 ? '−' : ''}${esc(text)}</span>`;
        };
        syncTable(IDS.accounts, ACCOUNT_COLUMNS, visibleAccounts(), a => a.id,
            a => [esc(accountLabel(a)), esc(KIND[a.type] || 'Account'), esc(accountOwner(a)), balance(a)],
            accountsEmpty(), 'data-table--cards');
        if (accountChips) {
            accountChips.setCounts({
                ALL: state.accounts.length,
                WALLET: state.accounts.filter(a => a.type === 'WALLET').length,
                ESCROW: state.accounts.filter(a => a.type === 'ESCROW').length
            });
        }
    }

    const LEDGER_COLUMNS = [
        { label: 'When', cell: 'c-when', nowrap: true, muted: true, labelText: '' },
        { label: 'What happened', cell: 'c-what', strong: true },
        { label: 'Milestone', cell: 'c-milestone' },
        { label: 'From → To', cell: 'c-route' },
        { label: 'Debit (−)', cell: 'c-debit', acct: true, nowrap: true },
        { label: 'Credit (+)', cell: 'c-credit', acct: true, nowrap: true },
        { label: 'Amount', cell: 'c-amount', num: true, sticky: true },
        { label: 'Done by', cell: 'c-actor', labelText: 'Done by' }
    ];

    function renderLedger() {
        const rows = state.ledger.slice(0, state.limit.ledger);
        syncTable(IDS.ledger, LEDGER_COLUMNS, rows, r => r.transactionId, r => {
            const from = rowAccountLabel(r, 'debit');
            const to = rowAccountLabel(r, 'credit');
            const title = r.milestoneTitle || book.milestone(r.milestoneId) || 'a milestone';
            return [
                api.whenHtml(r.createdAt),
                esc(WHAT[r.type] || fallbackVerb(r.type)),
                `<span class="clip" title="${esc(title)}">${esc(title)}</span>`,
                `<span class="route">${esc(from)} <span class="route__arrow" aria-hidden="true">→</span><span class="sr-only">to</span> ${esc(to)}</span>`,
                `${esc(from)} ${money(r.amountPaise)}`,
                `${esc(to)} ${money(r.amountPaise)}`,
                money(r.amountPaise),
                actor(r.actorId, 'Arbitrator')
            ];
        }, {
            title: 'No money has moved yet',
            body: 'Lock a milestone to see the first entry.',
            actionLabel: 'Go to dashboard',
            onAction: () => { window.location.href = `${api.contextPath}/dashboard`; }
        }, 'data-table--cards');
        moreBar('inspector-ledger-more', rows.length, state.ledger.length, () => {
            state.limit.ledger += PAGE_ROWS;
            renderLedger();
        });
    }

    const AUDIT_COLUMNS = [
        { label: 'When', cell: 'c-when', nowrap: true, muted: true, labelText: '' },
        { label: 'Who', cell: 'c-actor', labelText: 'By' },
        { label: 'What changed', cell: 'c-what' },
        { label: 'Status change', cell: 'c-route' }
    ];

    function statusTrail(row) {
        // An action that changes no status (a fast-forwarded deadline) has no trail to show.
        if (!row.toStatus || row.toStatus === row.fromStatus) return '';
        const to = api.statusBadge(row.toStatus);
        if (!row.fromStatus) return to;
        return `<span class="trail">${api.statusBadge(row.fromStatus)}<span class="trail__arrow" aria-hidden="true">→</span><span class="sr-only">to</span>${to}</span>`;
    }

    function renderAudit() {
        const rows = state.audit.slice(0, state.limit.audit);
        syncTable(IDS.audit, AUDIT_COLUMNS, rows, r => r.id, r => [
            api.whenHtml(r.createdAt),
            actor(r.actorId, r.action === 'RESOLVE_DISPUTE' ? 'Arbitrator' : undefined),
            esc(auditSentence(r)),
            statusTrail(r)
        ], {
            title: 'No activity yet',
            body: 'Every change you make is recorded here.'
        }, 'data-table--cards');
        moreBar('inspector-audit-more', rows.length, state.audit.length, () => {
            state.limit.audit += PAGE_ROWS;
            renderAudit();
        });
    }

    /* ---- health strip (admin) ---- */

    let healthView = null;
    /** health: the polled object, null while checking, false when the first check failed. */
    function renderHealth(health) {
        const host = document.getElementById('health-strip-host');
        if (!host) return;
        const value = health === undefined ? state.health : health;
        if (!healthView) {
            healthView = ui.healthStrip(value, { onRefresh: () => refresh() });
            host.appendChild(healthView.node);
        } else {
            healthView.update(value);
        }
    }

    /* ---- sidebar wallet badge: the signed-in wallet is already in the polled accounts ---- */

    function renderWalletBadge() {
        const mine = (state.accounts || []).find(a => a.type === 'WALLET' && Number(a.userId) === api.userId);
        if (mine) ui.setWalletBadge(mine.balancePaise);
    }

    /* ---- apply and poll ---- */

    function renderAll() {
        renderHealth();
        renderWalletBadge();
        renderAccounts();
        renderLedger();
        renderAudit();
    }

    /** True while the reader has text selected inside a table: replacing nodes would drop it. */
    function selectionHeld() {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || !selection.rangeCount) return false;
        const node = selection.anchorNode;
        const element = node && (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement);
        return Boolean(element && Object.values(IDS).some(id => document.getElementById(id)?.contains(element)));
    }

    function unresolvedNames(data) {
        const needsUser = id => id !== null && id !== undefined && !book.hasUser(id) && Number(id) !== api.userId;
        const missingMilestone = data.audit.some(a => a.entityType === 'MILESTONE' && !book.milestone(a.entityId))
            || data.audit.some(a => a.entityType === 'CONTRACT' && !book.contract(a.entityId));
        const missingUser = data.ledger.some(r => needsUser(r.actorId)) || data.audit.some(a => needsUser(a.actorId));
        return { missingMilestone, missingUser };
    }

    async function ensureNames(data) {
        data.ledger.forEach(r => book.addMilestone(r.milestoneId, r.milestoneTitle, r.contractId));
        const { missingMilestone, missingUser } = unresolvedNames(data);
        const stale = Date.now() - book.lastLoad() > NAME_REFRESH_MS;
        if (!book.lastLoad() || ((missingMilestone || missingUser) && stale)) {
            try {
                await book.load({ details: true, force: missingMilestone });
            } catch (_) {
                // Names fall back to plain words; the tables still render.
            }
        }
    }

    function stamp() {
        const el = document.getElementById('inspector-last-updated');
        if (!el || !state.lastGood) return;
        const age = Date.now() - state.lastGood;
        setText(el, age < 60000 ? 'Updated just now' : `Updated ${api.formatClock(new Date(state.lastGood))}`);
    }

    function setStale(on) {
        const strip = document.getElementById('inspector-stale');
        if (!strip) return;
        document.body.dataset.staleStrip = on ? 'true' : 'false';
        if (!on) {
            strip.hidden = true;
            return;
        }
        setText(strip, `Could not refresh at ${api.formatClock(new Date())}. Showing earlier data. Trying again.`);
        strip.hidden = false;
    }

    function firstLoadFailed(err) {
        renderHealth(false);
        Object.values(IDS).forEach(id => {
            const container = document.getElementById(id);
            container.dataset.state = 'error';
            container.replaceChildren(ui.emptyState({
                title: 'Could not load this section',
                body: err.message,
                actionLabel: 'Try again',
                onAction: () => refresh()
            }));
        });
    }

    async function refresh() {
        if (state.inFlight) return;
        state.inFlight = true;
        try {
            const [accounts, ledger, audit, health] = await Promise.all([
                api.request('/api/inspector/accounts'),
                api.request('/api/inspector/ledger'),
                api.request('/api/inspector/audit'),
                isAdmin ? api.request('/api/inspector/health') : null
            ]);
            const data = { accounts, ledger, audit, health };
            await ensureNames(data);
            state.lastGood = Date.now();
            setStale(false);
            if (selectionHeld()) {
                state.pending = data;
            } else {
                Object.assign(state, data, { loaded: true, pending: null });
                renderAll();
            }
            stamp();
        } catch (err) {
            if (state.loaded || state.pending) setStale(true);
            else {
                firstLoadFailed(err);
                setText(document.getElementById('inspector-last-updated'), 'Not updated');
            }
        } finally {
            state.inFlight = false;
        }
    }

    // Deferred data lands as soon as the reader lets go of the selection.
    document.addEventListener('selectionchange', () => {
        if (state.pending && !selectionHeld()) {
            Object.assign(state, state.pending, { loaded: true, pending: null });
            renderAll();
        }
    });

    /* ---- controls ---- */

    const accountChips = ui.filterChips({
        label: 'Show accounts',
        items: [
            { value: 'ALL', label: 'All' },
            { value: 'WALLET', label: 'Wallets' },
            { value: 'ESCROW', label: 'Escrow' }
        ],
        value: ['ALL', 'WALLET', 'ESCROW'].includes(state.filter) ? state.filter : 'ALL',
        onChange: value => {
            state.filter = value;
            sessionStorage.setItem('inspector.filter', value);
            renderAccounts();
        }
    });
    document.getElementById('accounts-filter-host')?.appendChild(accountChips.node);

    const container = document.querySelector('main');
    const applyAccounting = on => {
        container.dataset.accounting = on ? 'on' : 'off';
        sessionStorage.setItem('inspector.accounting', on ? 'on' : 'off');
    };
    const accountingSwitch = ui.switchControl({
        label: 'Show accounting columns',
        checked: state.accounting,
        onChange: on => { state.accounting = on; applyAccounting(on); }
    });
    document.getElementById('accounting-switch-host')?.appendChild(accountingSwitch.node);
    applyAccounting(state.accounting);

    [['inspector-accounts-container', 'Accounts and balances'], ['inspector-ledger-container', 'Money trail'],
        ['inspector-audit-container', 'Audit trail']].forEach(([id, caption]) => {
        const node = document.getElementById(id);
        node.dataset.caption = caption;
        node.replaceChildren(ui.skeletonTable(6, 4));
        node.dataset.state = 'loading';
    });

    window.addEventListener('escrow:retry', refresh);

    renderHealth(null); // the strip holds its place while the first check runs
    refresh();
    setInterval(refresh, POLL_MS);
    setInterval(stamp, 1000);
});
