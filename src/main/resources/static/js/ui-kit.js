/*
 * Showroom for /dev/ui-kit (dev profile only). Renders each primitive in every state from the same
 * EscrowUi functions the screens use, so what is shown here is what ships. Reads and writes nothing.
 */
document.addEventListener('DOMContentLoaded', () => {
    const api = window.EscrowApi;
    const ui = window.EscrowUi;
    const esc = api.escapeHtml;

    const host = id => document.getElementById(id);

    /** A labelled cell in a showroom grid. */
    function state(label, html) {
        return `<div class="kit-state"><p class="kit-state__label">${esc(label)}</p>${html}</div>`;
    }

    /* ---- RadioCard ---- */
    const radioHost = host('kit-radio-host');
    const client = ui.radioCard({ name: 'kit-role', value: 'CLIENT', title: 'Client', detail: 'I am hiring and paying for work' });
    const freelancer = ui.radioCard({ name: 'kit-role', value: 'FREELANCER', title: 'Freelancer', detail: 'I deliver work and get paid', checked: true });
    radioHost.append(client.node, freelancer.node);
    const errorHost = host('kit-radio-error-host');
    errorHost.append(
        ui.radioCard({ name: 'kit-role-error', value: 'CLIENT', title: 'Client', detail: 'I am hiring and paying for work' }).node,
        ui.radioCard({ name: 'kit-role-error', value: 'FREELANCER', title: 'Freelancer', detail: 'I deliver work and get paid' }).node
    );

    /* ---- PasswordField error ---- */
    const pwError = host('kit-pw-2-error');
    pwError.textContent = 'Enter your password.';
    pwError.hidden = false;
    host('kit-pw-2').setAttribute('aria-invalid', 'true');

    /* ---- Stepper: every status, plus pending label, captions and chips ---- */
    const stepperCases = [
        ['Pending funding', 'PENDING_FUNDING', {}],
        ['Funded, due date caption', 'FUNDED', { captions: { 1: 'Due 24 Dec, 6:00 pm' } }],
        ['Funded, changes requested', 'FUNDED', {
            captions: { 1: 'Due 27 Dec, 6:00 pm' },
            chips: [{ text: 'Changes requested (1 of 2)', tone: 'info' }]
        }],
        ['Submitted, review chip', 'SUBMITTED', { chips: [{ text: 'Review by Today, 6:00 pm', tone: 'wait' }] }],
        ['Released', 'RELEASED', {}],
        ['Disputed after delivery', 'DISPUTED', { hasDeliverable: true }],
        ['Disputed before delivery', 'DISPUTED', { hasDeliverable: false }],
        ['Refunded', 'REFUNDED', {}],
        ['Cancelled', 'CANCELLED', {}],
        ['Optimistic: locking', 'PENDING_FUNDING', { pendingLabel: 'Locking…' }],
        ['Optimistic: releasing', 'SUBMITTED', { pendingLabel: 'Releasing…' }]
    ];
    host('kit-stepper-host').innerHTML = stepperCases
        .map(([label, status, ctx]) => state(label, ui.stepperHtml(status, ctx)))
        .join('');

    /* ---- NextCue ---- */
    const cues = [
        ['Client, pending', 'Lock ₹45,000.00 to start. Priya begins once the money is locked. You can cancel until then.'],
        ['Freelancer, submitted', 'Aarav is reviewing. If nothing changes, you are paid automatically on Today, 6:00 pm.'],
        ['Long name and amount', 'Lock ₹99,99,99,999.00 to start. Alexandria-Bartholomew begins once the money is locked. You can cancel until then.']
    ];
    host('kit-cue-host').innerHTML = cues.map(([label, text]) => state(label, ui.nextCueHtml(text))).join('');

    /* ---- ContractProgress ---- */
    const progress = [
        ['No milestones', { released: 0, total: 0, releasedPaise: 0, totalPaise: 0 }],
        ['None released', { released: 0, total: 3, releasedPaise: 0, totalPaise: 13500000 }],
        ['One of three', { released: 1, total: 3, releasedPaise: 4500000, totalPaise: 13500000 }],
        ['All released', { released: 3, total: 3, releasedPaise: 13500000, totalPaise: 13500000 }],
        ['Large amounts', { released: 38, total: 40, releasedPaise: 999999999900, totalPaise: 1049999999900 }]
    ];
    host('kit-progress-host').innerHTML = progress.map(([label, value]) => state(label, ui.contractProgressHtml(value))).join('');

    /* ---- HealthBanner ---- */
    const healthHost = host('kit-health-host');
    [['Checking', null],
        ['Healthy', { healthy: true, unbalancedTransactions: 0, mismatchedAccounts: 0 }],
        ['Needs attention', { healthy: false, unbalancedTransactions: 1, mismatchedAccounts: 2 }]].forEach(([label, value]) => {
        const cell = document.createElement('div');
        cell.className = 'kit-state';
        cell.innerHTML = `<p class="kit-state__label">${esc(label)}</p>`;
        cell.appendChild(ui.healthBanner(value).node);
        healthHost.appendChild(cell);
    });

    /* ---- HealthStrip (v2.1) ---- */
    const stripHost = host('kit-healthstrip-host');
    [['Checking', null],
        ['Books balanced', { healthy: true, unbalancedTransactions: 0, mismatchedAccounts: 0 }],
        ['Needs attention', { healthy: false, unbalancedTransactions: 1, mismatchedAccounts: 2 }],
        ['Could not check', false]].forEach(([label, value]) => {
        const cell = document.createElement('div');
        cell.className = 'kit-state';
        cell.innerHTML = `<p class="kit-state__label">${esc(label)}</p>`;
        cell.appendChild(ui.healthStrip(value, { onRefresh: () => new Promise(done => setTimeout(done, 800)) }).node);
        stripHost.appendChild(cell);
    });

    /* ---- KpiCard (v2.1): same markup as dashboard.jsp ---- */
    const kpi = (tone, icon, label, value, note) => `
        <div class="kpi-card" data-tone="${tone}">
            <dt class="kpi-card__label">${esc(label)}</dt>
            <dd class="kpi-card__value money"${value && value.length > 14 ? ' data-long="true"' : ''}>${value === null ? '<span class="skeleton"></span><span class="sr-only">Loading</span>' : esc(value)}</dd>
            <dd class="kpi-card__note">${esc(note)}</dd>
        </div>`;
    host('kit-kpi-host').innerHTML = [
        kpi('neutral', 'wallet', 'Wallet balance (loading)', null, 'Refunds land here.'),
        kpi('locked', 'lock', 'Locked in escrow', '₹1,35,000.00', 'Across 3 milestones. Released when you approve the work.'),
        kpi('settled', 'check', 'Released to you (empty)', '₹0.00', 'No refunds so far.'),
        kpi('disputed', 'alert', 'In dispute (huge)', '₹99,99,99,999.00', '412 milestones waiting for an arbitrator.'),
        kpi('neutral', 'clock', 'Oldest open dispute (error)', '—', 'Could not load. Use Refresh to try again.')
    ].join('');

    /* ---- StatTile ---- */
    host('kit-tiles-host').innerHTML = [
        ui.statTileHtml({ label: 'Transactions out of balance', figure: '0', verdict: 'All good', state: 'ok' }),
        ui.statTileHtml({ label: 'Accounts that disagree with their entries', figure: '2', verdict: 'Needs attention', state: 'bad' }),
        ui.statTileHtml({ label: 'Waiting for data', figure: '—', verdict: 'Checking…', state: 'idle' })
    ].join('');

    /* ---- FilterChips ---- */
    const chips = ui.filterChips({
        label: 'Show accounts',
        items: [{ value: 'ALL', label: 'All' }, { value: 'WALLET', label: 'Wallets' }, { value: 'ESCROW', label: 'Escrow' }],
        onChange: () => {}
    });
    chips.setCounts({ ALL: 7, WALLET: 3, ESCROW: 3 });
    host('kit-chips-host').appendChild(chips.node);

    /* ---- Switch ---- */
    const switchHost = host('kit-switch-host');
    switchHost.append(
        ui.switchControl({ label: 'Show accounting columns', checked: false }).node,
        ui.switchControl({ label: 'On', checked: true }).node
    );
    const disabledSwitch = ui.switchControl({ label: 'Disabled', checked: false });
    disabledSwitch.input.disabled = true;
    switchHost.appendChild(disabledSwitch.node);

    /* ---- Disclosure ---- */
    host('kit-disclosure-host').innerHTML = [
        state('Closed', ui.disclosureHtml({ summary: 'How to read this page', body: '<p class="explainer">Every movement is recorded as one amount going from one account to another.</p>' })),
        state('Open', ui.disclosureHtml({ summary: 'Show 32 completed', open: true, body: '<p class="explainer">Completed milestones fold away once a contract has more than six.</p>' }))
    ].join('');

    /* ---- Status bars: static previews with the same markup the real bars use ---- */
    const bar = (kind, role, icon, text, action) => `<div class="status-bar status-bar--${kind}" role="${role}">`
        + `<span class="status-bar__icon">${api.icon(icon)}</span><p class="status-bar__text">${esc(text)}</p>`
        + `${action ? `<button type="button" class="btn btn--neutral">${esc(action)}</button>` : ''}</div>`;
    host('kit-bars-host').innerHTML = [
        state('Session changed', bar('session', 'alert', 'alert', 'Your session changed to Priya Nair (Freelancer) in another tab. Reload to continue.', 'Reload')),
        state('Offline', bar('offline', 'status', 'wifi', 'You are offline. Showing what we last loaded at 2:02:11 pm. Changes are off until you reconnect.', 'Try again')),
        state('Could not refresh (inspector)', bar('stale', 'status', 'refresh', 'Could not refresh at 2:02:11 pm. Showing earlier data. Trying again.'))
    ].join('');
    host('kit-show-session').addEventListener('click', () => ui.showSessionChanged({ name: 'Priya Nair', role: 'FREELANCER' }));
    host('kit-show-offline').addEventListener('click', () => window.dispatchEvent(new CustomEvent('escrow:network', { detail: { ok: false } })));
    host('kit-hide-offline').addEventListener('click', () => window.dispatchEvent(new CustomEvent('escrow:network', { detail: { ok: true } })));

    /* ---- Empty, loading, toast ---- */
    const feedback = host('kit-feedback-host');
    const cell = (label, node) => {
        const wrap = document.createElement('div');
        wrap.className = 'kit-state';
        wrap.innerHTML = `<p class="kit-state__label">${esc(label)}</p>`;
        wrap.appendChild(node);
        feedback.appendChild(wrap);
    };
    cell('Empty state with action', ui.emptyState({
        title: 'You have no contracts yet', body: 'Create one to lock your first milestone.', actionLabel: 'Create contract', onAction: () => {}
    }));
    cell('Empty state, nothing to do', ui.emptyState({ title: 'No open disputes', body: 'A dispute appears here when a client or freelancer raises one.' }));
    cell('Skeleton lines', ui.skeleton(3));
    cell('Skeleton card', ui.skeletonCard());
    cell('Skeleton table', ui.skeletonTable(4, 4));
    document.querySelectorAll('[data-kit-toast]').forEach(button => {
        button.addEventListener('click', () => {
            const kind = button.dataset.kitToast;
            api.toast(kind === 'error' ? 'Could not save that. Try again.' : (kind === 'info' ? 'Times are shown in your local time.' : 'Milestone added.'), kind);
        });
    });
    host('kit-busy-demo').addEventListener('click', event => ui.withBusy(event.currentTarget, () => new Promise(resolve => setTimeout(resolve, 2000))));

    /* ---- Dialogs (no server calls) ---- */
    const summary = [{ label: 'Amount', value: '₹45,000.00', money: true }, { label: 'Paid to', value: 'Priya Nair' }];
    const dialogs = {
        settle: () => ui.dialog({
            title: 'Approve and release ₹45,000.00?',
            description: 'Priya Nair is paid immediately. This cannot be undone.',
            summary,
            confirmLabel: 'Approve and release ₹45,000.00',
            tone: 'settle',
            focusCancel: true,
            onConfirm: async () => ({})
        }),
        fail: () => ui.dialog({
            title: 'Take back ₹45,000.00?',
            description: 'The money returns to your wallet. This cannot be undone.',
            summary,
            confirmLabel: 'Take back ₹45,000.00',
            tone: 'danger',
            onConfirm: async () => {
                throw new Error('We could not reach the server. Nothing was changed. Try again.');
            }
        }),
        choice: () => ui.dialog({
            title: 'Record your decision',
            description: 'The full amount goes to one side.',
            fields: [{
                name: 'outcome',
                type: 'choice',
                label: 'Who receives the money?',
                required: true,
                requiredMessage: 'Choose who receives the money.',
                options: [
                    { value: 'FREELANCER', title: 'Pay the freelancer', detail: 'Priya Nair receives ₹45,000.00' },
                    { value: 'CLIENT', title: 'Return to the client', detail: 'Aarav Mehta receives ₹45,000.00' }
                ]
            }],
            confirmLabel: 'Record decision',
            tone: 'primary',
            onConfirm: async () => ({})
        }),
        drawer: () => ui.drawer({
            title: 'Deliverable details',
            content: [{ label: 'File', value: 'homepage-final-v3.zip' }, { label: 'Size', value: '2.4 MB' }, { label: 'Uploaded', value: api.formatWhen(new Date()) }]
        })
    };
    document.querySelectorAll('[data-kit-dialog]').forEach(button => {
        button.addEventListener('click', () => dialogs[button.dataset.kitDialog]());
    });

    /* ---- formatWhen and NameBook ---- */
    const now = new Date();
    const at = (days, hour, minute) => {
        const d = new Date(now);
        d.setDate(d.getDate() + days);
        d.setHours(hour, minute, 0, 0);
        return d;
    };
    const rows = [
        ['Today', api.formatWhen(at(0, 14, 2))],
        ['Yesterday', api.formatWhen(at(-1, 16, 10))],
        ['Tomorrow', api.formatWhen(at(1, 9, 0))],
        ['This year', api.formatWhen(new Date(now.getFullYear(), 0, 14, 15, 20))],
        ['Another year', api.formatWhen(new Date(now.getFullYear() - 1, 11, 14, 15, 20))],
        ['Missing value', api.formatWhen(null)]
    ];
    const table = rows.map(([label, value]) => `<tr><th scope="row">${esc(label)}</th><td>${esc(value)}</td></tr>`).join('');
    api.nameBook.addUser(101, 'Priya Nair');
    api.nameBook.addUser(102, 'Aarav Mehta');
    const names = [
        ['Known user', api.nameBook.user(101)],
        ['Unknown user', api.nameBook.user(999)],
        ['No actor (system)', api.nameBook.user(null, 'Automatic release')],
        ['Unknown milestone', api.nameBook.milestone(999) || 'a milestone']
    ];
    const nameTable = names.map(([label, value]) => `<tr><th scope="row">${esc(label)}</th><td>${esc(value)}</td></tr>`).join('');
    host('kit-format-host').innerHTML = [
        state('formatWhen (local time)', `<table class="data-table"><tbody>${table}</tbody></table>`),
        state('NameBook (never a raw id)', `<table class="data-table"><tbody>${nameTable}</tbody></table>`)
    ].join('');
});
