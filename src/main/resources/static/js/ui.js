/*
 * Shell UI primitives: dialogs, drawer, busy buttons, empty states, skeletons.
 * Loaded after api.js. User data only ever goes in through textContent.
 */
(function () {
    'use strict';

    const api = window.EscrowApi;
    let openDialog = null;
    let idCounter = 0;

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function nextId() {
        idCounter += 1;
        return `ui-${idCounter}`;
    }

    function button(label, className) {
        const node = el('button', className, label);
        node.type = 'button';
        return node;
    }

    /** rows: [{ label, value, money?: boolean, mono?: boolean, block?: boolean }] */
    function summaryList(rows) {
        const list = el('dl', 'summary');
        rows.filter(r => r && r.value !== undefined && r.value !== null && r.value !== '').forEach(r => {
            const row = el('div', r.block ? 'summary__row summary__row--block' : 'summary__row');
            const dd = el('dd', r.money ? 'money' : (r.mono ? 'mono' : ''), r.value);
            row.append(el('dt', '', r.label), dd);
            list.appendChild(row);
        });
        return list;
    }

    /**
     * field: { name, type: 'text' | 'textarea' | 'choice', label, required, maxLength,
     *          placeholder, hint, options: [{ value, title, detail }] }
     */
    function buildField(field) {
        const isChoice = field.type === 'choice';
        const wrap = el(isChoice ? 'fieldset' : 'div', 'field');
        const id = nextId();
        const error = el('p', 'field__error');
        error.id = `${id}-error`;
        error.hidden = true;
        let controls;

        if (isChoice) {
            wrap.appendChild(el('legend', 'field__label', field.label));
            controls = field.options.map(option => {
                const label = el('label', 'choice');
                const radio = document.createElement('input');
                radio.type = 'radio';
                radio.name = `${id}-${field.name}`;
                radio.value = option.value;
                const text = el('span');
                text.append(el('span', 'choice__title', option.title), el('span', 'choice__detail', option.detail));
                label.append(radio, text);
                wrap.appendChild(label);
                return radio;
            });
        } else {
            const label = el('label', 'field__label', field.label);
            label.htmlFor = id;
            const input = document.createElement(field.type === 'textarea' ? 'textarea' : 'input');
            input.id = id;
            input.name = field.name;
            input.className = 'input';
            if (field.maxLength) input.maxLength = field.maxLength;
            if (field.placeholder) input.placeholder = field.placeholder;
            wrap.append(label, input);
            controls = [input];
        }

        if (field.hint) {
            const hint = el('span', 'field__hint', field.hint);
            hint.id = `${id}-hint`;
            wrap.appendChild(hint);
        }
        wrap.appendChild(error);

        const describedBy = [field.hint ? `${id}-hint` : '', error.id].filter(Boolean).join(' ');
        controls.forEach(c => c.setAttribute('aria-describedby', describedBy));

        const read = () => {
            if (isChoice) {
                const picked = controls.find(c => c.checked);
                return picked ? picked.value : '';
            }
            return controls[0].value.trim();
        };

        const showError = message => {
            error.textContent = message || '';
            error.hidden = !message;
            controls.forEach(c => c.setAttribute('aria-invalid', message ? 'true' : 'false'));
        };

        controls.forEach(c => c.addEventListener('input', () => showError('')));

        return { field, node: wrap, controls, read, showError };
    }

    function baseDialog(className, title) {
        const dialog = el('dialog', className);
        const form = el('form', 'dialog__form');
        form.noValidate = true;
        const header = el('div', 'dialog__header');
        const heading = el('h2', 'dialog__title', title);
        heading.id = nextId();
        dialog.setAttribute('aria-labelledby', heading.id);
        const close = button('', 'icon-btn');
        close.setAttribute('aria-label', 'Close');
        close.innerHTML = api.icon('x');
        header.append(heading, close);
        const body = el('div', 'dialog__body');
        form.append(header, body);
        dialog.appendChild(form);
        return { dialog, form, body, close };
    }

    /** Animates out, removes the node and gives focus back to whatever opened it. */
    function teardown(dialog, opener) {
        dialog.dataset.leaving = 'true';
        setTimeout(() => {
            if (dialog.open) dialog.close();
            dialog.remove();
            if (openDialog === dialog) openDialog = null;
            if (opener && opener.isConnected) opener.focus();
        }, 150);
    }

    function show(dialog) {
        document.body.appendChild(dialog);
        openDialog = dialog;
        dialog.showModal();
    }

    /**
     * Confirmation or input dialog.
     *
     * options: { title, description, summary, fields, confirmLabel: string | (values) => string,
     *            cancelLabel, tone: 'settle' | 'danger' | 'neutral', focusCancel,
     *            onConfirm(values, { idempotencyKey }) }
     *
     * Resolves { confirmed, values, result }. A failed onConfirm keeps the dialog open with
     * the typed input intact; retrying unchanged values reuses the same Idempotency-Key.
     */
    function dialog(options) {
        if (openDialog) return Promise.resolve({ confirmed: false });

        const opener = document.activeElement;
        const tone = options.tone || 'neutral';
        const ui = baseDialog('dialog', options.title);

        if (options.description) {
            const description = el('p', 'dialog__description', options.description);
            description.id = nextId();
            ui.dialog.setAttribute('aria-describedby', description.id);
            ui.body.appendChild(description);
        }
        if (options.summary) ui.body.appendChild(summaryList(options.summary));

        const fields = (options.fields || []).map(buildField);
        fields.forEach(f => ui.body.appendChild(f.node));

        const alert = el('p', 'alert');
        alert.setAttribute('role', 'alert');
        alert.hidden = true;
        ui.body.appendChild(alert);

        const footer = el('div', 'dialog__footer');
        const cancel = button(options.cancelLabel || 'Go back', 'btn btn--quiet');
        const confirm = el('button', `btn btn--${tone} btn--lg`);
        confirm.type = 'submit';
        footer.append(cancel, confirm);
        ui.form.appendChild(footer);

        const values = () => fields.reduce((acc, f) => {
            acc[f.field.name] = f.read();
            return acc;
        }, {});

        const updateLabel = () => {
            confirm.textContent = typeof options.confirmLabel === 'function'
                ? options.confirmLabel(values())
                : (options.confirmLabel || 'Confirm');
        };
        updateLabel();
        ui.form.addEventListener('change', updateLabel);

        return new Promise(resolve => {
            let busy = false;
            let settled = false;
            let lastSignature = null;
            let idempotencyKey = null;

            const finish = outcome => {
                if (settled) return;
                settled = true;
                teardown(ui.dialog, opener);
                resolve(outcome);
            };
            const dismiss = () => {
                if (!busy) finish({ confirmed: false });
            };

            const setBusy = state => {
                busy = state;
                confirm.setAttribute('aria-busy', String(state));
                [cancel, ui.close, confirm].forEach(b => { b.disabled = state; });
                fields.forEach(f => f.controls.forEach(c => { c.disabled = state; }));
            };

            cancel.addEventListener('click', dismiss);
            ui.close.addEventListener('click', dismiss);

            // Escape is blocked while a request is pending.
            ui.dialog.addEventListener('keydown', e => {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    dismiss();
                }
            });
            ui.dialog.addEventListener('cancel', e => {
                e.preventDefault();
                dismiss();
            });

            // A backdrop click closes only if nothing has been entered.
            let pressedBackdrop = false;
            ui.dialog.addEventListener('pointerdown', e => { pressedBackdrop = e.target === ui.dialog; });
            ui.dialog.addEventListener('click', e => {
                const dirty = fields.some(f => f.read() !== '');
                if (e.target === ui.dialog && pressedBackdrop && !dirty) dismiss();
            });

            ui.form.addEventListener('submit', async e => {
                e.preventDefault();
                if (busy) return;

                const current = values();
                let firstInvalid = null;
                fields.forEach(f => {
                    const missing = f.field.required && !current[f.field.name];
                    f.showError(missing ? (f.field.requiredMessage || `${f.field.label} is required.`) : '');
                    if (missing && !firstInvalid) firstInvalid = f;
                });
                if (firstInvalid) {
                    firstInvalid.controls[0].focus();
                    return;
                }

                const signature = JSON.stringify(current);
                if (signature !== lastSignature) {
                    lastSignature = signature;
                    idempotencyKey = api.uuid();
                }

                alert.hidden = true;
                setBusy(true);
                try {
                    const result = options.onConfirm
                        ? await options.onConfirm(current, { idempotencyKey })
                        : undefined;
                    finish({ confirmed: true, values: current, result });
                } catch (err) {
                    setBusy(false);
                    const stale = err && err.status === 409 ? ' Close this and refresh to see the current state.' : '';
                    const message = (err && err.message) || 'Something went wrong';
                    alert.textContent = `${message.replace(/[.!?]?$/, '.')}${stale}`;
                    alert.hidden = false;
                    confirm.focus();
                }
            });

            show(ui.dialog);

            // Inputs first; otherwise the safe choice, never the destructive button.
            if (fields.length) {
                fields[0].controls[0].focus();
            } else {
                (tone === 'danger' || options.focusCancel ? cancel : confirm).focus();
            }
        });
    }

    /** Read-only side panel (bottom sheet on phones). content: a Node, or summary rows. */
    function drawer(options) {
        if (openDialog) return;
        const opener = document.activeElement;
        const ui = baseDialog('dialog dialog--drawer', options.title);
        if (options.content instanceof Node) {
            ui.body.appendChild(options.content);
        } else if (Array.isArray(options.content)) {
            ui.body.appendChild(summaryList(options.content));
        }

        const dismiss = () => teardown(ui.dialog, opener);
        ui.close.addEventListener('click', dismiss);
        ui.dialog.addEventListener('cancel', e => {
            e.preventDefault();
            dismiss();
        });
        ui.dialog.addEventListener('click', e => { if (e.target === ui.dialog) dismiss(); });
        ui.form.addEventListener('submit', e => e.preventDefault());

        show(ui.dialog);
        ui.close.focus();
    }

    /* ---- presets for the settlement actions ---- */

    function post(path, body, idempotencyKey) {
        return api.request(path, { method: 'POST', body, idempotencyKey });
    }

    function milestoneRows(m, extra) {
        return [
            { label: 'Milestone', value: m.title || `#${m.id}` },
            { label: 'Amount', value: api.formatInr(m.amountPaise), money: true }
        ].concat(extra || []);
    }

    /*
     * Fund and release cannot be undone, so focus starts on "Go back": pressing Enter twice
     * on the opening button must not move money.
     */

    /** m: { id, title, amountPaise, freelancerName } */
    async function confirmFund(m) {
        const amount = api.formatInr(m.amountPaise);
        const outcome = await dialog({
            title: 'Fund this milestone?',
            description: 'The amount moves from the payment gateway (simulated) into escrow. A funded milestone cannot be cancelled.',
            summary: milestoneRows(m, [{ label: 'Held in escrow for', value: m.freelancerName }]),
            confirmLabel: `Fund ${amount}`,
            tone: 'settle',
            focusCancel: true,
            onConfirm: (_, { idempotencyKey }) => post(`/api/milestones/${m.id}/fund`, {}, idempotencyKey)
        });
        if (outcome.confirmed) api.toast(`${amount} is now held in escrow.`, 'success');
        return outcome;
    }

    /** m: { id, title, amountPaise, freelancerName } */
    async function confirmApprove(m) {
        const amount = api.formatInr(m.amountPaise);
        const outcome = await dialog({
            title: 'Approve and release?',
            description: 'The escrowed amount is paid to the freelancer. This cannot be undone.',
            summary: milestoneRows(m, [{ label: 'Paid to', value: `${m.freelancerName} (wallet)` }]),
            confirmLabel: `Release ${amount}`,
            tone: 'settle',
            focusCancel: true,
            onConfirm: (_, { idempotencyKey }) => post(`/api/milestones/${m.id}/approve`, {}, idempotencyKey)
        });
        if (outcome.confirmed) api.toast(`${amount} released to ${m.freelancerName}.`, 'success');
        return outcome;
    }

    /** m: { id, title, amountPaise } */
    async function disputeReason(m) {
        const outcome = await dialog({
            title: 'Open a dispute',
            description: 'The money stays in escrow until an arbitrator releases or refunds all of it. A dispute cannot be withdrawn.',
            summary: milestoneRows(m),
            fields: [{
                name: 'reason',
                type: 'textarea',
                label: 'Reason',
                required: true,
                requiredMessage: 'Describe what went wrong.',
                maxLength: 1000,
                placeholder: 'For example: two of five screens are missing',
                hint: 'The arbitrator reads this. Up to 1000 characters.'
            }],
            confirmLabel: 'Open dispute',
            tone: 'danger',
            onConfirm: (v, { idempotencyKey }) =>
                post(`/api/milestones/${m.id}/disputes`, { reason: v.reason }, idempotencyKey)
        });
        if (outcome.confirmed) api.toast('Dispute opened. Funds are held until it is resolved.', 'success');
        return outcome;
    }

    /** d: a row from GET /api/disputes */
    async function resolveDispute(d) {
        const amount = api.formatInr(d.amountPaise);
        const outcome = await dialog({
            title: `Resolve dispute #${d.id}`,
            description: 'All of the escrowed amount goes to one side. This cannot be undone.',
            summary: [
                { label: 'Milestone', value: d.milestoneTitle },
                { label: 'Amount in escrow', value: amount, money: true },
                { label: 'Opened by', value: d.openedByName },
                { label: 'Reason', value: d.reason, block: true }
            ],
            fields: [
                {
                    name: 'resolution',
                    type: 'choice',
                    label: 'Outcome',
                    required: true,
                    requiredMessage: 'Choose who receives the money.',
                    options: [
                        { value: 'RELEASE', title: 'Release to freelancer', detail: `${d.freelancerName} receives ${amount}` },
                        { value: 'REFUND', title: 'Refund to client', detail: `${d.clientName} receives ${amount}` }
                    ]
                },
                {
                    name: 'notes',
                    type: 'textarea',
                    label: 'Decision notes',
                    required: true,
                    requiredMessage: 'Record why you decided this.',
                    maxLength: 1000,
                    hint: 'Stored with the dispute record.'
                }
            ],
            confirmLabel: v => {
                if (v.resolution === 'RELEASE') return `Release ${amount}`;
                if (v.resolution === 'REFUND') return `Refund ${amount}`;
                return 'Record decision';
            },
            // No outcome is preselected; the label states the chosen one.
            tone: 'settle',
            onConfirm: (v, { idempotencyKey }) =>
                post(`/api/disputes/${d.id}/resolve`, { resolution: v.resolution, notes: v.notes }, idempotencyKey)
        });
        if (outcome.confirmed) {
            const verb = outcome.values.resolution === 'RELEASE' ? 'released to the freelancer' : 'refunded to the client';
            api.toast(`Dispute #${d.id} resolved: ${amount} ${verb}.`, 'success');
        }
        return outcome;
    }

    /** m: { id, title, amountPaise } */
    async function confirmCancel(m) {
        const outcome = await dialog({
            title: 'Cancel this milestone?',
            description: 'It has not been funded, so no money moves. A cancelled milestone cannot be reopened.',
            summary: milestoneRows(m),
            cancelLabel: 'Keep milestone',
            confirmLabel: 'Cancel milestone',
            tone: 'danger',
            onConfirm: (_, { idempotencyKey }) => post(`/api/milestones/${m.id}/cancel`, {}, idempotencyKey)
        });
        if (outcome.confirmed) api.toast('Milestone cancelled.', 'success');
        return outcome;
    }

    /** m: { id, title, amountPaise, dueAt } */
    async function confirmReclaim(m) {
        const amount = api.formatInr(m.amountPaise);
        const outcome = await dialog({
            title: 'Reclaim escrowed funds?',
            description: 'For a milestone more than 48 hours past its due date. The full amount returns to your wallet and the milestone closes.',
            summary: milestoneRows(m, [
                { label: 'Due', value: m.dueAt ? api.formatDate(m.dueAt) : '' },
                { label: 'Returns to', value: 'Your wallet' }
            ]),
            confirmLabel: `Reclaim ${amount}`,
            tone: 'danger',
            onConfirm: (_, { idempotencyKey }) => post(`/api/milestones/${m.id}/reclaim`, {}, idempotencyKey)
        });
        if (outcome.confirmed) api.toast(`${amount} returned to your wallet.`, 'success');
        return outcome;
    }

    /* ---- read-only drawers ---- */

    function formatBytes(bytes) {
        const n = Number(bytes || 0);
        if (n < 1024) return `${n} ${n === 1 ? 'byte' : 'bytes'}`;
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
        return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    }

    /** Summary rows and a download link for the latest deliverable on a milestone or dispute row. */
    function deliverableBlock(row) {
        const node = el('div', 'list');
        node.appendChild(summaryList([
            { label: 'File', value: row.latestDeliverableName },
            { label: 'Size', value: formatBytes(row.latestDeliverableSizeBytes) },
            { label: 'Type', value: row.latestDeliverableContentType },
            { label: 'Uploaded', value: api.formatDate(row.latestDeliverableUploadedAt) },
            { label: 'SHA-256', value: row.latestDeliverableSha256, mono: true, block: true }
        ]));
        const link = el('a', 'btn btn--neutral btn--lg', 'Download file');
        link.href = `${api.contextPath}/api/deliverables/${Number(row.latestDeliverableId)}/download`;
        node.appendChild(link);
        return node;
    }

    function deliverableDetails(row) {
        drawer({ title: 'Deliverable', content: deliverableBlock(row) });
    }

    function disputeEntry(d) {
        const node = el('section', 'list');
        const head = el('div', 'section-head');
        head.appendChild(el('h3', 'section-title', `Dispute #${d.id}`));
        const badge = el('span');
        badge.innerHTML = api.statusBadge(d.status);
        head.appendChild(badge);
        const outcomes = { RELEASE: 'Released to the freelancer', REFUND: 'Refunded to the client' };
        node.append(head, summaryList([
            { label: 'Opened by', value: d.openedByName },
            { label: 'Opened', value: api.formatDate(d.openedAt) },
            { label: 'Reason', value: d.reason, block: true },
            { label: 'Outcome', value: d.resolution ? outcomes[d.resolution] : 'Waiting for an arbitrator. Funds are held.' },
            { label: 'Decided by', value: d.resolvedByName },
            { label: 'Decided', value: d.resolvedAt ? api.formatDate(d.resolvedAt) : '' },
            { label: 'Arbitrator notes', value: d.notes, block: true }
        ]));
        return node;
    }

    /** m: { id }. Loads GET /api/milestones/{id}/disputes into a drawer. */
    function disputeDetails(m) {
        const content = el('div', 'list');
        const load = async () => {
            content.replaceChildren(skeleton(4));
            try {
                const disputes = await api.request(`/api/milestones/${m.id}/disputes`);
                if (!disputes.length) {
                    content.replaceChildren(emptyState({
                        title: 'No disputes',
                        body: 'Nobody has disputed this milestone.'
                    }));
                    return;
                }
                content.replaceChildren(...disputes.map(disputeEntry));
                if (disputes[0].latestDeliverableId) {
                    content.append(el('h3', 'section-title', 'Latest deliverable'), deliverableBlock(disputes[0]));
                }
            } catch (err) {
                content.replaceChildren(emptyState({
                    title: 'Could not load the dispute',
                    body: err.message,
                    actionLabel: 'Retry',
                    onAction: load
                }));
            }
        };
        drawer({ title: 'Dispute details', content });
        load();
    }

    /* ---- small helpers ---- */

    /** Pending state for a button that is not inside a dialog. */
    async function withBusy(target, task) {
        if (target.getAttribute('aria-busy') === 'true') return undefined;
        target.setAttribute('aria-busy', 'true');
        target.disabled = true;
        try {
            return await task();
        } finally {
            target.removeAttribute('aria-busy');
            target.disabled = false;
        }
    }

    /** options: { title, body, actionLabel, onAction } */
    function emptyState(options) {
        const node = el('div', 'empty-state');
        node.appendChild(el('h3', 'empty-state__title', options.title));
        if (options.body) node.appendChild(el('p', 'empty-state__body', options.body));
        if (options.actionLabel && options.onAction) {
            const action = button(options.actionLabel, 'btn btn--neutral');
            action.addEventListener('click', options.onAction);
            node.appendChild(action);
        }
        return node;
    }

    function skeleton(rows) {
        const node = el('div', 'skeleton-stack');
        node.setAttribute('role', 'status');
        node.setAttribute('aria-label', 'Loading');
        for (let i = 0; i < (rows || 3); i += 1) node.appendChild(el('span', 'skeleton'));
        return node;
    }

    window.EscrowUi = {
        dialog,
        drawer,
        confirmFund,
        confirmApprove,
        disputeReason,
        resolveDispute,
        confirmCancel,
        confirmReclaim,
        deliverableDetails,
        disputeDetails,
        formatBytes,
        withBusy,
        emptyState,
        skeleton,
        summaryList
    };
})();
