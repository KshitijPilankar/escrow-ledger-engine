document.addEventListener('DOMContentLoaded', () => {
    const api = window.EscrowApi;
    const ui = window.EscrowUi;
    const role = api.userRole;

    const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
    const GRACE_MS = 48 * 60 * 60 * 1000;
    const MAX_REVISIONS = 2;

    const esc = api.escapeHtml;
    const money = paise => esc(api.formatInr(paise));
    const when = iso => esc(api.formatDate(iso));

    let contracts = null;
    let disputes = null;
    let boundaryTimer = null;
    const milestoneIndex = new Map();
    const sequence = { wallet: 0, contracts: 0, disputes: 0 };

    /* ---- rendering helpers ---- */

    function fromHtml(html, key) {
        const template = document.createElement('template');
        template.innerHTML = html.trim();
        const node = template.content.firstElementChild;
        node.dataset.key = key;
        node.renderedHtml = html;
        return node;
    }

    /** Keeps what the user has typed or picked when a card has to be replaced. */
    function carryOver(previous, next) {
        previous.querySelectorAll('input[id]').forEach(old => {
            const fresh = next.querySelector(`#${old.id}`);
            if (!fresh) return;
            if (old.type === 'file') fresh.replaceWith(old);
            else fresh.value = old.value;
        });
        previous.querySelectorAll('details[id]').forEach(old => {
            const fresh = next.querySelector(`#${old.id}`);
            if (fresh) fresh.open = old.open;
        });
    }

    /** Re-renders only the cards whose markup changed, so typing and selection survive a refresh. */
    function syncList(container, items, keyOf, htmlOf, empty) {
        if (!items.length) {
            container.replaceChildren(ui.emptyState(empty));
            return;
        }
        const existing = new Map();
        Array.from(container.children).forEach(node => {
            if (node.dataset.key) existing.set(node.dataset.key, node);
            else node.remove();
        });
        let cursor = container.firstElementChild;
        items.forEach(item => {
            const key = String(keyOf(item));
            const html = htmlOf(item);
            let node = existing.get(key);
            existing.delete(key);
            if (!node) {
                node = fromHtml(html, key);
            } else if (node.renderedHtml !== html) {
                const next = fromHtml(html, key);
                const focusedId = node.contains(document.activeElement) ? document.activeElement.id : '';
                carryOver(node, next);
                if (cursor === node) cursor = next;
                node.replaceWith(next);
                node = next;
                if (focusedId) document.getElementById(focusedId)?.focus();
            }
            if (node === cursor) cursor = node.nextElementSibling;
            else container.insertBefore(node, cursor);
        });
        existing.forEach(node => node.remove());
    }

    function loadFailed(container, title, err, retry) {
        container.replaceChildren(ui.emptyState({ title, body: err.message, actionLabel: 'Retry', onAction: retry }));
    }

    /* ---- wallet ---- */

    async function loadWallet() {
        const balanceEl = document.getElementById('wallet-balance-card');
        const entriesEl = document.getElementById('wallet-entries-container');
        if (!balanceEl || !entriesEl) return;
        const mine = ++sequence.wallet;
        if (!entriesEl.hasChildNodes()) entriesEl.replaceChildren(ui.skeleton(3));
        try {
            const [wallet, entries] = await Promise.all([
                api.request('/api/wallet'),
                api.request('/api/wallet/entries')
            ]);
            if (mine !== sequence.wallet) return;
            balanceEl.textContent = api.formatInr(wallet.balancePaise);
            api.refreshNavWallet();

            if (!entries.length) {
                entriesEl.replaceChildren(ui.emptyState({
                    title: 'No wallet entries yet',
                    body: role === 'CLIENT'
                        ? 'Refunds and reclaimed amounts appear here.'
                        : 'Payments appear here when a milestone is released to you.'
                }));
                return;
            }
            const rows = entries.slice(0, 8).map(e => `
                <tr>
                    <td class="nowrap muted">${when(e.createdAt)}</td>
                    <td class="strong">${esc(e.transactionType)}</td>
                    <td>#${esc(e.milestoneId)} ${esc(e.milestoneTitle)}</td>
                    <td class="num"><span class="money ${e.amountPaise >= 0 ? 'money--in' : 'money--out'}">${e.amountPaise >= 0 ? '+' : ''}${money(e.amountPaise)}</span></td>
                </tr>`).join('');
            entriesEl.innerHTML = `
                <table class="data-table data-table--stack">
                    <thead><tr><th>Time</th><th>Type</th><th>Milestone</th><th class="num">Amount</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>`;
        } catch (err) {
            if (mine !== sequence.wallet) return;
            balanceEl.textContent = '—';
            loadFailed(entriesEl, 'Could not load the wallet', err, loadWallet);
        }
    }

    /* ---- milestones ---- */

    function actionButton(action, id, label, variant, disabled) {
        return `<button type="button" id="act-${action}-${id}" class="btn ${variant}" data-action="${action}" data-id="${id}"${disabled ? ' disabled' : ''}>${label}</button>`;
    }

    function note(text, waiting) {
        return `<p class="action-note${waiting ? ' action-note--wait' : ''}">${text}</p>`;
    }

    function uploadForm(m) {
        return `
            <form class="upload upload-deliverable-form" data-id="${m.id}">
                <label class="field__label" for="file-${m.id}">Deliverable file (up to 10 MB)</label>
                <div class="upload__row">
                    <input id="file-${m.id}" class="file-input" type="file" name="file" required aria-describedby="file-error-${m.id}">
                    <button type="submit" id="upload-${m.id}" class="btn btn--neutral btn--lg">Submit work</button>
                </div>
                <p id="file-error-${m.id}" class="field__error" role="alert" hidden></p>
            </form>`;
    }

    /** Only actions legal for this role, state and time; anything blocked says why. */
    function milestoneActions(contract, m) {
        const buttons = [];
        const notes = [];
        let form = '';
        const windowClosed = m.status === 'SUBMITTED' && Date.now() > Date.parse(m.reviewDeadline);
        const closedNote = 'Review window closed, awaiting auto-release.';

        if (role === 'CLIENT') {
            if (m.status === 'PENDING_FUNDING') {
                const active = contract.status === 'ACTIVE';
                buttons.push(actionButton('fund', m.id, 'Fund escrow', 'btn--settle btn--lg', !active));
                buttons.push(actionButton('cancel', m.id, 'Cancel', 'btn--quiet'));
                if (!active) notes.push(note(`You can fund once ${esc(contract.freelancerName)} accepts the contract.`, true));
            } else if (m.status === 'FUNDED') {
                const unlocksAt = Date.parse(m.dueAt) + GRACE_MS;
                const unlocked = Date.now() > unlocksAt;
                buttons.push(actionButton('reclaim', m.id, 'Reclaim overdue funds',
                    unlocked ? 'btn--danger btn--lg' : 'btn--neutral', !unlocked));
                buttons.push(actionButton('dispute', m.id, 'Open dispute', 'btn--quiet'));
                if (!unlocked) {
                    notes.push(note(`Reclaim unlocks ${when(new Date(unlocksAt).toISOString())}, 48 hours after the due date.`));
                }
            } else if (m.status === 'SUBMITTED') {
                if (windowClosed) {
                    notes.push(note(closedNote, true));
                } else {
                    const left = Math.max(MAX_REVISIONS - m.revisionCount, 0);
                    buttons.push(actionButton('approve', m.id, 'Approve &amp; Release', 'btn--settle btn--lg'));
                    buttons.push(actionButton('request-changes', m.id, `Request changes (${left} left)`,
                        'btn--quiet', left === 0));
                    buttons.push(actionButton('dispute', m.id, 'Open dispute', 'btn--quiet'));
                    if (left === 0) notes.push(note('Both change requests are used. Approve or open a dispute.'));
                }
            }
        } else if (role === 'FREELANCER') {
            if (m.status === 'PENDING_FUNDING') {
                notes.push(note(contract.status === 'DRAFT'
                    ? 'Accept the contract so the client can fund it.'
                    : `Waiting for ${esc(contract.clientName)} to fund this milestone. Do not start yet.`, true));
            } else if (m.status === 'FUNDED') {
                form = uploadForm(m);
                buttons.push(actionButton('dispute', m.id, 'Open dispute', 'btn--quiet'));
            } else if (m.status === 'SUBMITTED') {
                if (windowClosed) {
                    notes.push(note(closedNote, true));
                } else {
                    notes.push(note(`Waiting for ${esc(contract.clientName)} to review.`, true));
                    buttons.push(actionButton('dispute', m.id, 'Open dispute', 'btn--quiet'));
                }
            }
        }

        if (m.status === 'DISPUTED') notes.push(note('Funds are held until an arbitrator decides.', true));
        if (m.latestDeliverableId) buttons.push(actionButton('deliverable', m.id, 'Deliverable details', 'btn--quiet'));
        if (m.latestDisputeStatus) buttons.push(actionButton('dispute-details', m.id, 'Dispute details', 'btn--quiet'));

        const bar = buttons.length ? `<div class="action-bar">${buttons.join('')}</div>` : '';
        return form + bar + notes.join('');
    }

    function milestoneHtml(contract, m) {
        const deliverable = m.latestDeliverableId
            ? `<span>Latest file: <strong>${esc(m.latestDeliverableName)}</strong> (${esc(ui.formatBytes(m.latestDeliverableSizeBytes))})</span>`
            : '';
        return `
            <article class="milestone" data-milestone="${m.id}" tabindex="-1">
                <div class="record-head">
                    <div class="record-head__main">
                        <h4 class="record-title"><span>${esc(m.title)}</span> ${api.statusBadge(m.status)}</h4>
                        ${m.description ? `<p class="description">${esc(m.description)}</p>` : ''}
                        <p class="meta">
                            <span>Milestone ${esc(m.seq)} (ID ${esc(m.id)})</span>
                            <span>Due <strong>${when(m.dueAt)}</strong></span>
                            ${m.status === 'SUBMITTED' ? `<span>Review by <strong>${when(m.reviewDeadline)}</strong></span>` : ''}
                            <span>Revisions <strong>${esc(m.revisionCount)} of ${MAX_REVISIONS}</strong></span>
                            ${deliverable}
                        </p>
                    </div>
                    <span class="money milestone__amount">${money(m.amountPaise)}</span>
                </div>
                ${milestoneActions(contract, m)}
            </article>`;
    }

    /* ---- contracts ---- */

    function addMilestoneForm(c) {
        const id = c.id;
        return `
            <details class="disclosure" id="add-${id}" ${c.milestones.length ? '' : 'open'}>
                <summary>Add milestone</summary>
                <form class="form-grid form-grid--milestone add-milestone-form" data-contract-id="${id}">
                    <div class="field">
                        <label class="field__label" for="ms-title-${id}">Title</label>
                        <input id="ms-title-${id}" class="input" name="title" type="text" required maxlength="160" placeholder="Wireframes">
                    </div>
                    <div class="field">
                        <label class="field__label" for="ms-desc-${id}">Description (optional)</label>
                        <input id="ms-desc-${id}" class="input" name="description" type="text" placeholder="Deliverable scope">
                    </div>
                    <div class="field">
                        <label class="field__label" for="ms-amount-${id}">Amount (₹)</label>
                        <input id="ms-amount-${id}" class="input" name="amountInr" type="number" step="0.01" min="1" required placeholder="5000">
                    </div>
                    <div class="field">
                        <label class="field__label" for="ms-due-${id}">Due date and time (UTC)</label>
                        <input id="ms-due-${id}" class="input" name="dueAt" type="datetime-local" required aria-describedby="ms-due-hint-${id}">
                        <span id="ms-due-hint-${id}" class="field__hint">Enter the time in UTC.</span>
                    </div>
                    <p class="alert form-grid__full" role="alert" hidden></p>
                    <div class="form-grid__actions">
                        <button type="submit" id="ms-submit-${id}" class="btn btn--neutral btn--lg">Add milestone</button>
                    </div>
                </form>
            </details>`;
    }

    function contractHtml(c) {
        const accept = role === 'FREELANCER' && c.status === 'DRAFT'
            ? `<button type="button" id="accept-${c.id}" class="btn btn--neutral btn--lg" data-accept-contract="${c.id}">Accept contract</button>`
            : '';
        const canAdd = role === 'CLIENT' && (c.status === 'DRAFT' || c.status === 'ACTIVE');
        const milestones = c.milestones.length
            ? c.milestones.map(m => milestoneHtml(c, m)).join('')
            : note('No milestones yet.');
        return `
            <div class="panel panel--stack">
                <div class="record-head">
                    <div class="record-head__main">
                        <h3 class="record-title"><span>${esc(c.title)}</span> ${api.statusBadge(c.status)}</h3>
                        <p class="meta">
                            <span>Contract #${esc(c.id)}</span>
                            <span>Client <strong>${esc(c.clientName)}</strong></span>
                            <span>Freelancer <strong>${esc(c.freelancerName)}</strong></span>
                            <span>Review window <strong>${esc(c.reviewWindowHours)} h</strong></span>
                        </p>
                    </div>
                    ${accept}
                </div>
                ${milestones}
                ${canAdd ? addMilestoneForm(c) : ''}
            </div>`;
    }

    function contractsEmptyState() {
        if (role === 'CLIENT') {
            return {
                title: 'No contracts yet',
                body: 'Create a contract with a freelancer, then add milestones and fund them.',
                actionLabel: 'Start a contract',
                onAction: () => document.getElementById('contract-freelancer-email').focus()
            };
        }
        return {
            title: 'No contracts yet',
            body: role === 'FREELANCER'
                ? 'Ask your client to create a contract using the email you signed in with.'
                : 'Contracts appear here once clients create them.'
        };
    }

    const nowForInput = () => new Date().toISOString().slice(0, 16);

    function renderContracts() {
        const container = document.getElementById('contracts-container');
        if (!container || !contracts) return;
        milestoneIndex.clear();
        contracts.forEach(c => c.milestones.forEach(m => {
            milestoneIndex.set(String(m.id), Object.assign({ freelancerName: c.freelancerName }, m));
        }));
        syncList(container, contracts, c => c.id, contractHtml, contractsEmptyState());
        // Set outside the markup so the moving clock never forces a re-render.
        container.querySelectorAll('input[type="datetime-local"]').forEach(input => { input.min = nowForInput(); });
        renderAdminFastForward();
        scheduleBoundaryRender();
    }

    /** Re-renders when the next review window closes or the next reclaim unlocks. */
    function scheduleBoundaryRender() {
        clearTimeout(boundaryTimer);
        const now = Date.now();
        const upcoming = contracts
            .flatMap(c => c.milestones)
            .map(m => {
                if (m.status === 'SUBMITTED') return Date.parse(m.reviewDeadline);
                if (m.status === 'FUNDED') return Date.parse(m.dueAt) + GRACE_MS;
                return NaN;
            })
            .filter(t => t > now);
        if (upcoming.length) {
            boundaryTimer = setTimeout(renderContracts, Math.min(Math.min(...upcoming) - now + 500, 2147483647));
        }
    }

    function renderAdminFastForward() {
        const container = document.getElementById('admin-fastforward-container');
        if (!container) return;
        const candidates = contracts.flatMap(c => c.milestones
            .filter(m => m.status === 'SUBMITTED' || m.status === 'FUNDED')
            .map(m => ({ contractTitle: c.title, m })));

        syncList(container, candidates, x => x.m.id, ({ contractTitle, m }) => {
            const submitted = m.status === 'SUBMITTED';
            // DUE only moves due_at back; once the grace period is already over, pressing it again does nothing.
            const alreadyPast = !submitted && Date.parse(m.dueAt) + GRACE_MS < Date.now();
            return `
                <div class="milestone">
                    <div class="record-head">
                        <div class="record-head__main">
                            <h3 class="record-title"><span>${esc(m.title)}</span> ${api.statusBadge(m.status)}</h3>
                            <p class="meta">
                                <span>Milestone ID ${esc(m.id)}</span>
                                <span>${esc(contractTitle)}</span>
                                <span class="money">${money(m.amountPaise)}</span>
                            </p>
                            ${alreadyPast ? `<p id="ff-note-${m.id}" class="meta">Grace period is over. The client can reclaim this milestone now.</p>` : ''}
                        </div>
                        <button type="button" id="ff-${m.id}" class="btn btn--neutral" data-fastforward-id="${m.id}"
                                data-fastforward-deadline="${submitted ? 'REVIEW' : 'DUE'}"
                                ${alreadyPast ? `disabled aria-describedby="ff-note-${m.id}"` : ''}>
                            ${submitted ? 'Expire review (auto-release)' : 'Expire due date and grace period'}
                        </button>
                    </div>
                </div>`;
        }, { title: 'Nothing to fast-forward', body: 'Funded or submitted milestones appear here.' });
    }

    async function loadContracts() {
        const container = document.getElementById('contracts-container');
        if (!container) return;
        const mine = ++sequence.contracts;
        if (!contracts) container.replaceChildren(ui.skeleton(5));
        try {
            const summaries = await api.request('/api/contracts');
            const details = await Promise.all(summaries.map(s => api.request(`/api/contracts/${s.id}`)));
            if (mine !== sequence.contracts) return;
            contracts = details;
            renderContracts();
        } catch (err) {
            if (mine !== sequence.contracts) return;
            // Keep what is on screen; only a first load has nothing to fall back to.
            if (contracts) api.toast(`${err.message} Showing the last loaded data.`, 'error');
            else loadFailed(container, 'Could not load contracts', err, loadContracts);
        }
    }

    /* ---- arbitrator queue ---- */

    function disputeHtml(d) {
        return `
            <article class="panel panel--stack" data-dispute="${d.id}">
                <div class="record-head">
                    <div class="record-head__main">
                        <h3 class="record-title"><span>${esc(d.contractTitle)}: ${esc(d.milestoneTitle)}</span> ${api.statusBadge(d.milestoneStatus)}</h3>
                        <p class="meta">
                            <span>Dispute #${esc(d.id)}</span>
                            <span>Client <strong>${esc(d.clientName)}</strong></span>
                            <span>Freelancer <strong>${esc(d.freelancerName)}</strong></span>
                            <span>Opened by <strong>${esc(d.openedByName)}</strong></span>
                            <span>${when(d.openedAt)}</span>
                        </p>
                    </div>
                    <span class="money milestone__amount">${money(d.amountPaise)}</span>
                </div>
                <div class="note">
                    <span class="note__label">Reason</span>
                    <p class="note__text">${esc(d.reason)}</p>
                </div>
                <div class="action-bar">
                    <button type="button" id="resolve-${d.id}" class="btn btn--neutral btn--lg" data-resolve-dispute="${d.id}">Record decision</button>
                    ${d.latestDeliverableId
                        ? `<button type="button" id="evidence-${d.id}" class="btn btn--quiet" data-evidence="${d.id}">Deliverable details</button>`
                        : '<p class="action-note">No deliverable was uploaded.</p>'}
                </div>
            </article>`;
    }

    async function loadDisputes() {
        const container = document.getElementById('arbitrator-disputes-container');
        if (!container) return;
        const mine = ++sequence.disputes;
        if (!disputes) container.replaceChildren(ui.skeleton(4));
        try {
            const rows = await api.request('/api/disputes');
            if (mine !== sequence.disputes) return;
            disputes = rows;
            syncList(container, rows, d => d.id, disputeHtml, {
                title: 'No open disputes',
                body: 'New disputes appear here. Press Refresh to check again.'
            });
        } catch (err) {
            if (mine !== sequence.disputes) return;
            if (disputes) api.toast(`${err.message} Showing the last loaded data.`, 'error');
            else loadFailed(container, 'Could not load disputes', err, loadDisputes);
        }
    }

    function refreshAll() {
        return Promise.all([loadWallet(), loadContracts(), loadDisputes()]);
    }

    /* ---- forms ---- */

    function formError(form, message) {
        const alert = form.querySelector('.alert');
        alert.textContent = message || '';
        alert.hidden = !message;
    }

    /** Busy submit button; on failure the form keeps what was typed and says why. */
    function submitForm(form, task) {
        formError(form, '');
        return ui.withBusy(form.querySelector('[type="submit"]'), async () => {
            try {
                await task();
                await refreshAll();
            } catch (err) {
                formError(form, err.message || 'Something went wrong.');
            }
        });
    }

    function fileProblem(file) {
        if (!file) return 'Choose a file to upload.';
        if (file.size === 0) return 'This file is empty.';
        if (file.size > MAX_UPLOAD_BYTES) return `${file.name} is ${ui.formatBytes(file.size)}. The limit is 10 MB.`;
        return '';
    }

    function fileError(form, message) {
        const error = form.querySelector('.field__error');
        error.textContent = message;
        error.hidden = !message;
        form.querySelector('input[type="file"]').setAttribute('aria-invalid', String(Boolean(message)));
    }

    function checkFile(form) {
        const problem = fileProblem(form.querySelector('input[type="file"]').files[0]);
        fileError(form, problem);
        return !problem;
    }

    const createContractForm = document.getElementById('create-contract-form');
    if (createContractForm) {
        createContractForm.addEventListener('submit', e => {
            e.preventDefault();
            const freelancerEmail = document.getElementById('contract-freelancer-email').value.trim();
            const title = document.getElementById('contract-title').value.trim();
            const reviewWindowHours = Number(document.getElementById('contract-review-hours').value || 72);
            submitForm(createContractForm, async () => {
                await api.request('/api/contracts', {
                    method: 'POST',
                    idempotent: false,
                    body: { freelancerEmail, title, reviewWindowHours }
                });
                api.toast('Contract created. It starts once the freelancer accepts.', 'success');
                createContractForm.reset();
            });
        });
    }

    document.addEventListener('submit', e => {
        const addForm = e.target.closest('.add-milestone-form');
        if (addForm) {
            e.preventDefault();
            const field = name => addForm.querySelector(`[name="${name}"]`).value.trim();
            // The field is labelled UTC. Without the Z the browser would read it as local time.
            const due = new Date(`${field('dueAt')}Z`);
            if (!(due.getTime() > Date.now())) {
                formError(addForm, 'Due date must be in the future (UTC).');
                return;
            }
            const body = {
                title: field('title'),
                description: field('description'),
                amountPaise: Math.round(Number(field('amountInr')) * 100),
                dueAt: due.toISOString()
            };
            submitForm(addForm, async () => {
                await api.request(`/api/contracts/${addForm.dataset.contractId}/milestones`, {
                    method: 'POST',
                    idempotent: false,
                    body
                });
                api.toast('Milestone added.', 'success');
                addForm.reset();
            });
            return;
        }

        const upload = e.target.closest('.upload-deliverable-form');
        if (upload) {
            e.preventDefault();
            if (!checkFile(upload)) return;
            const data = new FormData();
            data.append('file', upload.querySelector('input[type="file"]').files[0]);
            ui.withBusy(upload.querySelector('[type="submit"]'), async () => {
                try {
                    await api.request(`/api/milestones/${upload.dataset.id}/deliverables`, { method: 'POST', body: data });
                    api.toast('Deliverable submitted for review.', 'success');
                    upload.reset();
                    await refreshAll();
                } catch (err) {
                    fileError(upload, err.message || 'Upload failed.');
                }
            });
        }
    });

    document.addEventListener('change', e => {
        const upload = e.target.closest('.upload-deliverable-form');
        if (upload) checkFile(upload);
    });

    // Shows the typed UTC time in the user's own zone.
    document.addEventListener('input', e => {
        if (e.target.name !== 'dueAt') return;
        const hint = document.getElementById(e.target.getAttribute('aria-describedby'));
        const due = new Date(`${e.target.value}Z`);
        hint.textContent = Number.isNaN(due.getTime())
            ? 'Enter the time in UTC.'
            : `Your local time: ${due.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`;
    });

    document.addEventListener('focusin', e => {
        if (e.target.name === 'dueAt') e.target.min = nowForInput();
    });

    /* ---- actions ---- */

    const DIALOGS = {
        fund: ui.confirmFund,
        approve: ui.confirmApprove,
        cancel: ui.confirmCancel,
        reclaim: ui.confirmReclaim,
        dispute: ui.disputeReason
    };

    /** Refreshes after a dialog closes and puts focus back if its button was re-rendered. */
    async function afterDialog(selector) {
        await refreshAll();
        setTimeout(() => {
            if (document.activeElement === document.body) document.querySelector(selector)?.focus();
        }, 200);
    }

    /** A write that moves no money, so it needs no confirmation dialog. */
    function postFrom(button, path, options, success) {
        return ui.withBusy(button, async () => {
            try {
                await api.request(path, Object.assign({ method: 'POST' }, options));
                api.toast(success, 'success');
            } catch (err) {
                api.toast(err.message || 'Action failed', 'error');
            }
            await refreshAll();
        });
    }

    document.addEventListener('click', async e => {
        const button = e.target.closest('button');
        if (!button || button.disabled) return;
        const data = button.dataset;

        if (data.acceptContract) {
            await postFrom(button, `/api/contracts/${data.acceptContract}/accept`,
                { idempotent: false }, 'Contract accepted.');
        } else if (data.action) {
            const milestone = milestoneIndex.get(data.id);
            if (!milestone) return;
            if (data.action === 'deliverable') {
                ui.deliverableDetails(milestone);
            } else if (data.action === 'dispute-details') {
                ui.disputeDetails(milestone);
            } else if (data.action === 'request-changes') {
                await postFrom(button, `/api/milestones/${data.id}/request-changes`,
                    { body: {} }, 'Changes requested. The due date moved by 72 hours.');
            } else if (DIALOGS[data.action]) {
                await DIALOGS[data.action](milestone);
                await afterDialog(`[data-milestone="${data.id}"]`);
            }
        } else if (data.resolveDispute) {
            const dispute = disputes.find(d => String(d.id) === data.resolveDispute);
            if (!dispute) return;
            await ui.resolveDispute(dispute);
            await afterDialog('#refresh-dashboard-btn');
        } else if (data.evidence) {
            const dispute = disputes.find(d => String(d.id) === data.evidence);
            if (dispute) ui.deliverableDetails(dispute);
        } else if (data.fastforwardId) {
            await postFrom(button, `/api/dev/milestones/${data.fastforwardId}/expire`,
                { idempotent: false, body: { deadline: data.fastforwardDeadline } },
                `Deadline expired for milestone ${data.fastforwardId}.`);
        }
    });

    const refreshButton = document.getElementById('refresh-dashboard-btn');
    if (refreshButton) {
        refreshButton.addEventListener('click', () => ui.withBusy(refreshButton, refreshAll));
    }

    refreshAll();
});
