/*
 * Dashboard: wallet, contracts and milestones, the arbitrator queue and the dev fast-forward list.
 * Built only from EscrowUi primitives (Stepper, NextCue, ContractProgress, dialogs) and docs/screens/dashboard.md.
 * Nothing here shows an id, a raw status code or a UTC time: names come from the contracts the API returns.
 */
document.addEventListener('DOMContentLoaded', () => {
    const api = window.EscrowApi;
    const ui = window.EscrowUi;
    const role = api.userRole;
    const book = api.nameBook;

    const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
    const GRACE_MS = 48 * 60 * 60 * 1000;
    const MAX_REVISIONS = 2;
    const COLLAPSE_AFTER = 6;
    const DONE = new Set(['RELEASED', 'REFUNDED', 'CANCELLED']);

    const esc = api.escapeHtml;
    const money = paise => esc(api.formatInr(paise));
    const first = api.firstName;

    let contracts = null;
    let disputes = null;
    let walletEntries = null;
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
        container.replaceChildren(ui.emptyState({ title, body: err.message, actionLabel: 'Try again', onAction: retry }));
    }

    function skeletonCards(container, count) {
        const nodes = [];
        for (let i = 0; i < count; i += 1) nodes.push(ui.skeletonCard());
        container.replaceChildren(...nodes);
    }

    /* ---- KPI strip (v2.1): three figures per role, from data this page already loads ---- */

    const IN_ESCROW = new Set(['FUNDED', 'SUBMITTED', 'DISPUTED']);
    const sumPaise = list => list.reduce((total, item) => total + (Number(item.amountPaise) || 0), 0);
    const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

    /** Writes a KPI in place; never re-mounts the card, never animates the figure. */
    function setKpi(name, value, note) {
        const card = document.querySelector(`[data-kpi="${name}"]`);
        if (!card) return;
        const valueEl = card.querySelector('[data-kpi-value]');
        const noteEl = card.querySelector('[data-kpi-note]');
        if (valueEl.textContent !== value) valueEl.textContent = value;
        // One step smaller above 14 characters; the figure never wraps.
        valueEl.dataset.long = String(value.length > 14);
        if (note !== undefined && noteEl && noteEl.textContent !== note) noteEl.textContent = note;
    }

    function kpisFailed(names) {
        names.forEach(name => setKpi(name, '—', 'Could not load. Use Refresh to try again.'));
    }

    function renderKpis() {
        if (!contracts) return;
        const all = contracts.flatMap(c => c.milestones);
        const locked = all.filter(m => IN_ESCROW.has(m.status));
        const released = all.filter(m => m.status === 'RELEASED');
        const refunded = all.filter(m => m.status === 'REFUNDED');
        const lockedText = api.formatInr(sumPaise(locked));
        const across = locked.length ? `Across ${count(locked.length, 'milestone', 'milestones')}.` : '';

        if (role === 'CLIENT') {
            setKpi('locked', lockedText, locked.length ? `${across} Released when you approve the work.` : 'Nothing is locked right now.');
            setKpi('settled', api.formatInr(sumPaise(released)),
                refunded.length ? `${api.formatInr(sumPaise(refunded))} was refunded to you.` : 'No refunds so far.');
        } else if (role === 'FREELANCER') {
            setKpi('locked', lockedText, locked.length ? `${across} Paid to you when the work is approved.` : 'Nothing is locked for you right now.');
            setKpi('settled', api.formatInr(sumPaise(released)),
                refunded.length ? `${api.formatInr(sumPaise(refunded))} went back to clients as refunds.` : 'No refunds so far.');
        } else if (role === 'ADMIN') {
            const disputed = all.filter(m => m.status === 'DISPUTED');
            setKpi('locked', lockedText, locked.length ? `${across} Every contract counted.` : 'Nothing is locked right now.');
            setKpi('disputed', api.formatInr(sumPaise(disputed)),
                disputed.length ? `${count(disputed.length, 'milestone', 'milestones')} waiting for an arbitrator.` : 'No open disputes.');
            setKpi('settled', api.formatInr(sumPaise(released) + sumPaise(refunded)),
                `${api.formatInr(sumPaise(released))} released, ${api.formatInr(sumPaise(refunded))} refunded.`);
        }
    }

    function age(iso) {
        const ms = Date.now() - Date.parse(iso);
        if (!(ms >= 0)) return '—';
        const hours = Math.floor(ms / 3600000);
        if (hours < 1) return 'Under an hour';
        if (hours < 24) return count(hours, 'hour', 'hours');
        return count(Math.floor(hours / 24), 'day', 'days');
    }

    function renderDisputeKpis() {
        if (!disputes || role !== 'ARBITRATOR') return;
        setKpi('open', String(disputes.length),
            disputes.length ? 'Each decision sends the full amount to one side.' : 'Nothing to decide right now.');
        setKpi('waiting', api.formatInr(sumPaise(disputes)),
            disputes.length ? 'Held in escrow until you decide.' : 'No money is waiting on you.');
        const oldest = disputes.slice().sort((a, b) => Date.parse(a.openedAt) - Date.parse(b.openedAt))[0];
        if (oldest) {
            const when = api.formatWhen(oldest.openedAt);
            setKpi('oldest', age(oldest.openedAt), `On “${oldest.milestoneTitle}”, opened ${when.charAt(0).toLowerCase()}${when.slice(1)}.`);
        } else {
            setKpi('oldest', 'None open', 'The queue is empty.');
        }
    }

    /* ---- wallet ---- */

    function walletRow(entry) {
        const title = entry.milestoneTitle || 'a milestone';
        const record = book.milestoneRecord(entry.milestoneId);
        const contract = record ? book.contractRecord(record.contractId) : null;
        const received = entry.transactionType === 'RELEASE';
        const type = received ? 'Payment received' : 'Refund received';
        let subject;
        if (received) {
            const payer = contract ? book.person(contract.clientId, '') : '';
            subject = payer ? `Paid by ${payer} for ${title}` : `Payment for ${title}`;
        } else {
            subject = `Refund for ${title}`;
        }
        const sign = entry.amountPaise >= 0 ? '+ ' : '− ';
        const absolute = Math.abs(entry.amountPaise);
        return `
            <tr>
                <td class="nowrap muted">${api.whenHtml(entry.createdAt)}</td>
                <td class="strong">${esc(type)}</td>
                <td>${esc(subject)}</td>
                <td class="num"><span class="money ${entry.amountPaise >= 0 ? 'money--in' : 'money--out'}">${sign}${money(absolute)}</span></td>
            </tr>`;
    }

    function walletTable(entries) {
        return `
            <table class="data-table data-table--stack">
                <thead><tr><th>When</th><th>What</th><th>Details</th><th class="num">Amount</th></tr></thead>
                <tbody>${entries.map(walletRow).join('')}</tbody>
            </table>`;
    }

    function renderWallet() {
        const entriesEl = document.getElementById('wallet-entries-container');
        const viewAll = document.getElementById('wallet-view-all');
        if (!entriesEl || !walletEntries) return;
        if (!walletEntries.length) {
            entriesEl.replaceChildren(ui.emptyState({
                title: 'No wallet activity yet',
                body: role === 'CLIENT' ? 'Refunds appear here.' : 'Payments appear here when a milestone is released.'
            }));
            if (viewAll) viewAll.hidden = true;
            return;
        }
        entriesEl.innerHTML = walletTable(walletEntries.slice(0, 8));
        if (viewAll) {
            viewAll.hidden = walletEntries.length <= 8;
            viewAll.textContent = `View all ${walletEntries.length}`;
        }
    }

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
            const text = api.formatInr(wallet.balancePaise);
            if (balanceEl.textContent !== text) balanceEl.textContent = text;
            // One step smaller above 14 characters; the figure never wraps.
            balanceEl.dataset.long = String(text.length > 14);
            ui.setWalletBadge(wallet.balancePaise);
            walletEntries = entries;
            renderWallet();
        } catch (err) {
            if (mine !== sequence.wallet) return;
            balanceEl.textContent = '—';
            ui.setWalletBadge(null);
            loadFailed(entriesEl, 'Could not load the wallet', err, loadWallet);
        }
    }

    /* ---- milestones ---- */

    function actionButton(action, id, label, variant, disabled, describedBy) {
        return `<button type="button" id="act-${action}-${id}" class="btn ${variant}" data-action="${action}" data-id="${id}" data-write`
            + `${disabled ? ' disabled' : ''}${describedBy ? ` aria-describedby="${describedBy}"` : ''}>${esc(label)}</button>`;
    }

    function note(text, waiting, id) {
        return `<p${id ? ` id="${id}"` : ''} class="action-note${waiting ? ' action-note--wait' : ''}">${esc(text)}</p>`;
    }

    function uploadForm(m) {
        return `
            <form class="upload upload-deliverable-form" data-id="${m.id}" data-write>
                <label class="field__label" for="file-${m.id}">Deliverable file (up to 10 MB)</label>
                <div class="upload__row">
                    <input id="file-${m.id}" class="file-input" type="file" name="file" required aria-describedby="file-error-${m.id}">
                    <button type="submit" id="upload-${m.id}" class="btn btn--primary btn--lg">Deliver work</button>
                </div>
                <p id="file-error-${m.id}" class="field__error" role="alert" hidden></p>
            </form>`;
    }

    function isWindowClosed(m) {
        return m.status === 'SUBMITTED' && Date.now() > Date.parse(m.reviewDeadline);
    }

    /** What the viewer can do now. Only legal actions show; anything blocked says why. */
    function milestoneActions(contract, m) {
        const buttons = [];
        const notes = [];
        let form = '';
        const closed = isWindowClosed(m);

        if (role === 'CLIENT') {
            if (m.status === 'PENDING_FUNDING') {
                const active = contract.status === 'ACTIVE';
                const why = `why-fund-${m.id}`;
                buttons.push(actionButton('fund', m.id, 'Lock funds', 'btn--settle btn--lg', !active, active ? '' : why));
                buttons.push(actionButton('cancel', m.id, 'Cancel milestone', 'btn--quiet'));
                if (!active) notes.push(note(`You can lock funds once ${first(contract.freelancerName)} accepts the contract.`, true, why));
            } else if (m.status === 'FUNDED') {
                const unlocksAt = Date.parse(m.dueAt) + GRACE_MS;
                const unlocked = Date.now() > unlocksAt;
                const why = `why-reclaim-${m.id}`;
                buttons.push(actionButton('reclaim', m.id, 'Take the money back',
                    unlocked ? 'btn--danger btn--lg' : 'btn--neutral', !unlocked, unlocked ? '' : why));
                buttons.push(actionButton('dispute', m.id, 'Raise a dispute', 'btn--quiet'));
                if (!unlocked) {
                    notes.push(note('Unlocks 48 hours after the due date.', false, why));
                }
            } else if (m.status === 'SUBMITTED') {
                const left = Math.max(MAX_REVISIONS - m.revisionCount, 0);
                const whyApprove = `why-approve-${m.id}`;
                const whyChanges = `why-changes-${m.id}`;
                buttons.push(actionButton('approve', m.id, 'Approve and release', 'btn--settle btn--lg', closed, closed ? whyApprove : ''));
                buttons.push(actionButton('request-changes', m.id, `Request changes (${left} left)`,
                    'btn--quiet', closed || left === 0, closed ? whyApprove : (left === 0 ? whyChanges : '')));
                buttons.push(actionButton('dispute', m.id, 'Raise a dispute', 'btn--quiet', closed, closed ? whyApprove : ''));
                if (closed) notes.push(note('Review window closed, payment is automatic.', true, whyApprove));
                else if (left === 0) notes.push(note('You have used both change requests.', false, whyChanges));
            }
        } else if (role === 'FREELANCER') {
            if (m.status === 'FUNDED') {
                form = uploadForm(m);
                buttons.push(actionButton('dispute', m.id, 'Raise a dispute', 'btn--quiet'));
            } else if (m.status === 'SUBMITTED' && !closed) {
                buttons.push(actionButton('dispute', m.id, 'Raise a dispute', 'btn--quiet'));
            }
        }

        if (m.latestDeliverableId) buttons.push(actionButton('deliverable', m.id, 'Deliverable details', 'btn--quiet'));
        if (m.latestDisputeStatus) buttons.push(actionButton('dispute-details', m.id, 'Dispute details', 'btn--quiet'));

        const bar = buttons.length ? `<div class="action-bar">${buttons.join('')}</div>` : '';
        return form + bar + notes.join('');
    }

    /** The "What happens next?" sentence for this viewer, in local time. */
    function cueFor(contract, m) {
        const amount = api.formatInr(m.amountPaise);
        const freelancer = first(contract.freelancerName);
        const client = first(contract.clientName);
        const due = api.formatWhen(m.dueAt);
        const review = api.formatWhen(m.reviewDeadline);
        const unlock = api.formatWhen(new Date(Date.parse(m.dueAt) + GRACE_MS));
        const overdue = Date.now() > Date.parse(m.dueAt);
        const unlocked = Date.now() > Date.parse(m.dueAt) + GRACE_MS;
        const revising = m.revisionCount > 0;
        const closed = isWindowClosed(m);
        const isClient = role === 'CLIENT';
        const isFreelancer = role === 'FREELANCER';

        switch (m.status) {
            case 'PENDING_FUNDING':
                if (contract.status === 'DRAFT') {
                    if (isFreelancer) return `${client} invited you. Accept the contract to start. Nothing is locked yet.`;
                    if (isClient) return `Waiting for ${freelancer} to accept the contract. You can add milestones while you wait.`;
                    return `Waiting for ${freelancer} to accept the contract.`;
                }
                if (isClient) return `Lock ${amount} to start. ${freelancer} begins once the money is locked, and is due to deliver by ${due}. You can cancel until then.`;
                if (isFreelancer) return `Waiting for ${client} to lock ${amount}. The work is due ${due}. You do not need to start yet.`;
                return `${client} has not locked ${amount} yet.`;
            case 'FUNDED':
                if (isClient) {
                    if (revising) return `${freelancer} is revising. Changes requested ${m.revisionCount} of ${MAX_REVISIONS}. New due date ${due}.`;
                    if (unlocked) return `The grace period is over. You can take ${amount} back now, or keep waiting for ${freelancer}.`;
                    if (overdue) return `The due date has passed. You can take the money back from ${unlock}.`;
                    return `${amount} is locked. ${freelancer} is due to deliver by ${due}. If nothing arrives, you can take the money back from ${unlock}.`;
                }
                if (isFreelancer) {
                    if (revising) return `${client} asked for changes. Revise and deliver again by ${due}.`;
                    if (unlocked) return `The due date has passed. Deliver now: ${client} can already take the money back.`;
                    if (overdue) return `The due date has passed. Deliver now: ${client} can take the money back from ${unlock}.`;
                    return `${amount} is locked for you. Deliver by ${due}.`;
                }
                return `${amount} is locked. ${freelancer} is due to deliver by ${due}.`;
            case 'SUBMITTED':
                if (isClient) {
                    if (closed) return `The review window is closed. ${amount} will be paid to ${freelancer} automatically within a minute.`;
                    return `Review ${freelancer}’s work by ${review}. Approve to pay ${freelancer}, ask for changes, or raise a dispute. If you do nothing, ${amount} is paid to ${freelancer} automatically at that time.`;
                }
                if (isFreelancer) {
                    if (closed) return 'The review window is closed. Your payment is on its way automatically.';
                    return `${client} is reviewing. If nothing changes, you are paid automatically on ${review}.`;
                }
                return `${freelancer} delivered. ${client} reviews by ${review}; after that ${amount} is paid to ${freelancer} automatically.`;
            case 'DISPUTED':
                return `A dispute is open. A neutral arbitrator will decide who receives ${amount}. Nothing moves until then.`;
            case 'RELEASED':
                if (isFreelancer) return `Done. ${amount} is now in your wallet.`;
                return `Done. ${amount} was paid to ${freelancer}.`;
            case 'REFUNDED':
                if (isClient) return `${amount} was returned to your wallet.`;
                return `The milestone was refunded to ${client}.`;
            case 'CANCELLED':
                return 'This milestone was cancelled before any money was locked.';
            default:
                return 'We will show the next step here as soon as it is known.';
        }
    }

    function stepperContext(m) {
        const chips = [];
        if (m.status === 'FUNDED' && m.revisionCount > 0) {
            chips.push({ text: `Changes requested (${m.revisionCount} of ${MAX_REVISIONS})`, tone: 'info' });
        }
        return { hasDeliverable: Boolean(m.latestDeliverableId), chips };
    }

    function descriptionHtml(m) {
        if (!m.description) return '';
        const long = m.description.length > 280 || m.description.split('\n').length > 6;
        return `<div class="note">
            <p id="desc-${m.id}" class="description${long ? ' clamp' : ''}">${esc(m.description)}</p>
            ${long ? `<button type="button" class="link-action" data-clamp-toggle="desc-${m.id}" aria-controls="desc-${m.id}" aria-expanded="false">Show more</button>` : ''}
        </div>`;
    }

    /** A finished milestone needs no stepper: what happened, the amount, and its records. */
    function finishedMilestoneHtml(contract, m, count) {
        return `
            <article class="milestone milestone--done" data-milestone="${m.id}" tabindex="-1" aria-labelledby="ms-head-${m.id}">
                <div class="milestone__top">
                    <div class="milestone__title-block">
                        <p class="milestone__eyebrow">Milestone ${esc(m.seq)} of ${esc(count)}</p>
                        <h4 id="ms-head-${m.id}" class="record-title"><span>${esc(m.title)}</span></h4>
                    </div>
                    <span class="money milestone__amount">${money(m.amountPaise)}</span>
                </div>
                <p class="next-cue"><span class="next-cue__text">${esc(cueFor(contract, m))}</span></p>
                ${milestoneActions(contract, m)}
            </article>`;
    }

    function milestoneHtml(contract, m, count) {
        if (DONE.has(m.status)) return finishedMilestoneHtml(contract, m, count);
        return `
            <article class="milestone" data-milestone="${m.id}" tabindex="-1" aria-labelledby="ms-head-${m.id}">
                <div class="milestone__top">
                    <div class="milestone__title-block">
                        <p class="milestone__eyebrow">Milestone ${esc(m.seq)} of ${esc(count)}</p>
                        <h4 id="ms-head-${m.id}" class="record-title"><span>${esc(m.title)}</span></h4>
                    </div>
                    <span class="money milestone__amount">${money(m.amountPaise)}</span>
                </div>
                ${descriptionHtml(m)}
                ${ui.stepperHtml(m.status, stepperContext(m))}
                ${ui.nextCueHtml(cueFor(contract, m))}
                ${milestoneActions(contract, m)}
            </article>`;
    }

    /* ---- contracts ---- */

    function addMilestoneForm(c) {
        const id = c.id;
        const body = `
            <form class="form-grid form-grid--milestone add-milestone-form" data-contract-id="${id}" data-write novalidate>
                <div class="field">
                    <label class="field__label" for="ms-title-${id}">Milestone title</label>
                    <input id="ms-title-${id}" class="input" name="title" type="text" required maxlength="160" placeholder="Homepage design">
                </div>
                <div class="field">
                    <label class="field__label" for="ms-desc-${id}">Description (optional)</label>
                    <input id="ms-desc-${id}" class="input" name="description" type="text" placeholder="What will be delivered">
                </div>
                <div class="field">
                    <label class="field__label" for="ms-amount-${id}">Amount (₹)</label>
                    <input id="ms-amount-${id}" class="input" name="amountInr" type="number" inputmode="decimal" step="0.01" min="1" required placeholder="45000">
                </div>
                <div class="field">
                    <label class="field__label" for="ms-due-${id}">Due date and time</label>
                    <input id="ms-due-${id}" class="input" name="dueAt" type="datetime-local" required
                           data-counterparty="${esc(first(c.freelancerName))}" aria-describedby="ms-due-hint-${id}">
                    <span id="ms-due-hint-${id}" class="field__hint">${esc(first(c.freelancerName))} will see this in their own local time.</span>
                </div>
                <p class="alert form-grid__full" role="alert" hidden></p>
                <div class="form-grid__actions">
                    <button type="submit" id="ms-submit-${id}" class="btn btn--primary btn--lg">Add milestone</button>
                </div>
            </form>`;
        return ui.disclosureHtml({ id: `add-${id}`, summary: 'Add milestone', body, open: !c.milestones.length });
    }

    function contractProgress(c) {
        const counted = c.milestones.filter(m => m.status !== 'CANCELLED');
        const released = counted.filter(m => m.status === 'RELEASED');
        const sum = list => list.reduce((total, m) => total + Number(m.amountPaise || 0), 0);
        return ui.contractProgressHtml({
            released: released.length,
            total: counted.length,
            releasedPaise: sum(released),
            totalPaise: sum(counted)
        });
    }

    function counterparty(c) {
        if (role === 'CLIENT') return `with ${c.freelancerName}`;
        if (role === 'FREELANCER') return `from ${c.clientName}`;
        return `${c.clientName} pays ${c.freelancerName}`;
    }

    function contractHtml(c) {
        const accept = role === 'FREELANCER' && c.status === 'DRAFT'
            ? `<button type="button" id="accept-${c.id}" class="btn btn--primary btn--lg" data-accept-contract="${c.id}" data-write>Accept contract</button>`
            : '';
        const canAdd = role === 'CLIENT' && (c.status === 'DRAFT' || c.status === 'ACTIVE');
        const count = c.milestones.length;
        const open = c.milestones.filter(m => !DONE.has(m.status));
        const done = c.milestones.filter(m => DONE.has(m.status));
        // Past a handful of milestones the finished ones fold away; open work stays in view.
        const fold = count > COLLAPSE_AFTER && done.length > 0;
        const shown = fold ? open : c.milestones;

        let milestones = shown.map(m => milestoneHtml(c, m, count)).join('');
        if (fold) {
            milestones += ui.disclosureHtml({
                id: `done-${c.id}`,
                summary: `Show ${done.length} completed`,
                body: `<div class="list">${done.map(m => milestoneHtml(c, m, count)).join('')}</div>`
            });
        }
        if (!count) {
            milestones = `<div class="empty-state"><h3 class="empty-state__title">No milestones yet</h3>
                <p class="empty-state__body">${role === 'CLIENT' ? 'Add the first one below.' : 'The client adds milestones. They appear here.'}</p></div>`;
        }

        return `
            <article class="panel panel--stack contract" data-contract="${c.id}">
                <div class="record-head">
                    <div class="record-head__main">
                        <h3 class="record-title"><span>${esc(c.title)}</span> ${api.statusBadge(c.status)}</h3>
                        <p class="contract-head__sub">${esc(counterparty(c))}, ${esc(c.reviewWindowHours)} ${c.reviewWindowHours === 1 ? 'hour' : 'hours'} to review</p>
                    </div>
                    ${accept}
                </div>
                ${count ? contractProgress(c) : ''}
                ${milestones}
                ${canAdd ? addMilestoneForm(c) : ''}
            </article>`;
    }

    function copyEmailButton() {
        const copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'btn btn--quiet';
        copy.textContent = 'Copy my email';
        copy.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(api.userEmail);
                api.toast('Email copied.', 'success');
            } catch (_) {
                api.toast('Could not copy. Select the email above and copy it.', 'error');
            }
        });
        return copy;
    }

    function contractsEmptyState() {
        if (role === 'CLIENT') {
            return {
                title: 'You have no contracts yet',
                body: 'Create one above to lock your first milestone.'
            };
        }
        if (role === 'FREELANCER') {
            return {
                title: 'No contracts yet',
                body: `When a client adds you by email, it appears here. Your email: ${api.userEmail}.`,
                extra: copyEmailButton()
            };
        }
        return { title: 'No contracts yet', body: 'Contracts appear here once clients create them.' };
    }

    const nowForInput = () => {
        const d = new Date();
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        return d.toISOString().slice(0, 16);
    };

    function renderContracts() {
        const container = document.getElementById('contracts-container');
        if (!container || !contracts) return;
        milestoneIndex.clear();
        contracts.forEach(c => {
            book.addContract(c);
            c.milestones.forEach(m => {
                book.addMilestone(m.id, m.title, c.id);
                milestoneIndex.set(String(m.id), Object.assign({
                    freelancerName: c.freelancerName,
                    clientName: c.clientName,
                    contractStatus: c.status
                }, m));
            });
        });
        syncList(container, contracts, c => c.id, contractHtml, contractsEmptyState());
        const newContract = document.getElementById('new-contract');
        if (newContract && !contracts.length) newContract.open = true;
        // Set outside the markup so the moving clock never forces a re-render.
        container.querySelectorAll('input[type="datetime-local"]').forEach(input => { input.min = nowForInput(); });
        renderAdminFastForward();
        renderWallet();
        renderKpis();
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

    /* ---- dev only: fast-forward a deadline ---- */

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
            const next = submitted
                ? `Review closes ${api.whenHtml(m.reviewDeadline)}`
                : `Due ${api.whenHtml(m.dueAt)}`;
            return `
                <div class="milestone">
                    <div class="record-head">
                        <div class="record-head__main">
                            <h3 class="record-title"><span>${esc(m.title)} (${esc(contractTitle)})</span> ${api.statusBadge(m.status)}</h3>
                            <p class="meta">
                                <span class="money">${money(m.amountPaise)}</span>
                                <span>${next}</span>
                            </p>
                            ${alreadyPast ? `<p id="ff-note-${m.id}" class="meta">The grace period is over. The client can take the money back now.</p>` : ''}
                        </div>
                        <button type="button" id="ff-${m.id}" class="btn btn--neutral" data-fastforward-id="${m.id}"
                                data-fastforward-deadline="${submitted ? 'REVIEW' : 'DUE'}" data-write
                                ${alreadyPast ? `disabled aria-describedby="ff-note-${m.id}"` : ''}>
                            ${submitted ? 'End the review window now' : 'Make the due date and grace period pass'}
                        </button>
                    </div>
                </div>`;
        }, { title: 'Nothing to fast-forward', body: 'Funded or submitted milestones appear here.' });
    }

    async function loadContracts() {
        const container = document.getElementById('contracts-container');
        if (!container) return;
        const mine = ++sequence.contracts;
        if (!contracts) skeletonCards(container, 2);
        try {
            const summaries = await api.request('/api/contracts');
            const details = await Promise.all(summaries.map(s => api.request(`/api/contracts/${s.id}`)));
            if (mine !== sequence.contracts) return;
            contracts = details;
            renderContracts();
        } catch (err) {
            if (mine !== sequence.contracts) return;
            // Keep what is on screen; only a first load has nothing to fall back to.
            if (!contracts) {
                loadFailed(container, 'Could not load contracts', err, loadContracts);
                kpisFailed(['locked', 'settled', 'disputed']);
            }
            // A lost connection already has its own bar.
            else if (err.code !== 'NETWORK_ERROR') api.toast(`${err.message} Showing what we last loaded.`, 'error');
        }
    }

    /* ---- arbitrator queue ---- */

    function disputeHtml(d) {
        const long = d.reason.length > 280 || d.reason.split('\n').length > 6;
        return `
            <article class="panel panel--stack" data-dispute="${d.id}" tabindex="-1" aria-labelledby="dp-title-${d.id}">
                <div class="record-head">
                    <div class="record-head__main">
                        <h3 id="dp-title-${d.id}" class="record-title"><span>Dispute on “${esc(d.milestoneTitle)}”</span></h3>
                        <p class="contract-head__sub">${esc(d.contractTitle)}: ${esc(d.clientName)} (client) and ${esc(d.freelancerName)} (freelancer)</p>
                        <p class="meta"><span>Opened by <strong>${esc(d.openedByName)}</strong></span><span>${api.whenHtml(d.openedAt)}</span></p>
                    </div>
                    <span class="money milestone__amount">${money(d.amountPaise)}</span>
                </div>
                ${ui.stepperHtml('DISPUTED', { hasDeliverable: Boolean(d.latestDeliverableId) })}
                ${ui.nextCueHtml(`Decide who receives ${api.formatInr(d.amountPaise)}. The full amount goes to one side and this cannot be undone.`)}
                <div class="note">
                    <span class="note__label">Reason</span>
                    <p id="reason-${d.id}" class="note__text${long ? ' clamp' : ''}">${esc(d.reason)}</p>
                    ${long ? `<button type="button" class="link-action" data-clamp-toggle="reason-${d.id}" aria-controls="reason-${d.id}" aria-expanded="false">Show more</button>` : ''}
                </div>
                <div class="action-bar">
                    <button type="button" id="resolve-${d.id}" class="btn btn--primary btn--lg" data-resolve-dispute="${d.id}" data-write>Record decision</button>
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
        if (!disputes) skeletonCards(container, 2);
        try {
            const rows = await api.request('/api/disputes');
            if (mine !== sequence.disputes) return;
            disputes = rows;
            renderDisputeKpis();
            syncList(container, rows, d => d.id, disputeHtml, {
                title: 'No open disputes',
                body: 'A dispute appears here when a client or freelancer raises one.'
            });
        } catch (err) {
            if (mine !== sequence.disputes) return;
            if (!disputes) {
                loadFailed(container, 'Could not load disputes', err, loadDisputes);
                kpisFailed(['open', 'waiting', 'oldest']);
            }
            // A lost connection already has its own bar.
            else if (err.code !== 'NETWORK_ERROR') api.toast(`${err.message} Showing what we last loaded.`, 'error');
        }
    }

    async function refreshAll() {
        // Contracts first: the wallet rows name the payer from them.
        await Promise.all([loadContracts(), loadDisputes()]);
        await loadWallet();
    }

    /* ---- forms ---- */

    function formError(form, message) {
        const alert = form.querySelector('.alert');
        alert.textContent = message || '';
        alert.hidden = !message;
    }

    const FIELD_ERRORS = {
        SELF_CONTRACT: 'contract-freelancer-email',
        FREELANCER_NOT_FOUND: 'contract-freelancer-email',
        INVALID_FREELANCER: 'contract-freelancer-email'
    };

    /** A server complaint about one field goes under that field; anything else goes above the button. */
    function showFormFailure(form, err) {
        const fieldId = FIELD_ERRORS[err.code];
        const target = fieldId ? document.getElementById(`${fieldId}-error`) : null;
        if (target) {
            target.textContent = err.message;
            target.hidden = false;
            document.getElementById(fieldId).setAttribute('aria-invalid', 'true');
            document.getElementById(fieldId).focus();
            return;
        }
        formError(form, err.message || 'That was not saved. Your input is still here. Try again.');
    }

    /** Busy submit button; on failure the form keeps what was typed and says why. */
    function submitForm(form, task, onFail) {
        formError(form, '');
        form.querySelectorAll('[aria-invalid="true"]').forEach(c => {
            c.setAttribute('aria-invalid', 'false');
            const message = document.getElementById(`${c.id}-error`);
            if (message) message.hidden = true;
        });
        return ui.withBusy(form.querySelector('[type="submit"]'), async () => {
            try {
                await task();
                await refreshAll();
            } catch (err) {
                if (onFail) onFail();
                showFormFailure(form, err);
                if (err.code !== 'WRITES_LOCKED') api.toast(err.message, 'error');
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

    /** Optimistic row for a write that moves no money: dashed border and "Saving…" until the server answers. */
    function pendingCard(title, detail) {
        const card = document.createElement('article');
        card.className = 'panel panel--stack is-pending';
        card.setAttribute('aria-busy', 'true');
        card.innerHTML = `<h3 class="record-title"><span>${esc(title)}</span></h3>`
            + (detail ? `<p class="contract-head__sub">${esc(detail)}</p>` : '')
            + '<p class="pending-note" role="status">Saving…</p>';
        return card;
    }

    const createContractForm = document.getElementById('create-contract-form');
    if (createContractForm) {
        createContractForm.addEventListener('submit', e => {
            e.preventDefault();
            const freelancerEmail = document.getElementById('contract-freelancer-email').value.trim();
            const title = document.getElementById('contract-title').value.trim();
            const reviewWindowHours = Number(document.getElementById('contract-review-hours').value || 72);
            const container = document.getElementById('contracts-container');
            const pending = pendingCard(title || 'New contract', `with ${freelancerEmail}`);
            container.querySelectorAll('.empty-state').forEach(node => node.remove());
            container.prepend(pending);
            submitForm(createContractForm, async () => {
                await api.request('/api/contracts', {
                    method: 'POST',
                    idempotent: false,
                    body: { freelancerEmail, title, reviewWindowHours }
                });
                api.toast('Contract created. It starts once the freelancer accepts.', 'success');
                createContractForm.reset();
                document.getElementById('contract-review-hours').value = '72';
            }, () => {
                // Rolled back: the row goes, the typed values stay.
                pending.remove();
                if (contracts) renderContracts();
            });
        });
    }

    document.addEventListener('submit', e => {
        const addForm = e.target.closest('.add-milestone-form');
        if (addForm) {
            e.preventDefault();
            const field = name => addForm.querySelector(`[name="${name}"]`).value.trim();
            const due = new Date(field('dueAt'));
            if (!field('title') || !field('amountInr') || Number.isNaN(due.getTime())) {
                formError(addForm, 'Add a title, an amount and a due date.');
                return;
            }
            const amountPaise = Math.round(Number(field('amountInr')) * 100);
            if (!(amountPaise > 0)) {
                formError(addForm, FRIENDLY_AMOUNT);
                return;
            }
            if (!(due.getTime() > Date.now())) {
                formError(addForm, 'Pick a due date and time in the future.');
                return;
            }
            const body = {
                title: field('title'),
                description: field('description'),
                amountPaise,
                dueAt: due.toISOString()
            };
            const card = addForm.closest('.contract');
            const pending = pendingCard(body.title, `${api.formatInr(amountPaise)}, due ${api.formatWhen(due)}`);
            pending.classList.remove('panel', 'panel--stack');
            pending.classList.add('milestone');
            const anchor = card.querySelector('.disclosure');
            if (anchor) card.insertBefore(pending, anchor);
            else card.appendChild(pending);
            submitForm(addForm, async () => {
                await api.request(`/api/contracts/${addForm.dataset.contractId}/milestones`, {
                    method: 'POST',
                    idempotent: false,
                    body
                });
                api.toast('Milestone added.', 'success');
                addForm.reset();
            }, () => pending.remove());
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
                    api.toast('Work delivered. The client now has a review window.', 'success');
                    upload.reset();
                    await refreshAll();
                } catch (err) {
                    fileError(upload, err.message || 'Upload failed. Try again.');
                }
            });
        }
    });

    const FRIENDLY_AMOUNT = 'Enter an amount greater than ₹0.00.';

    document.addEventListener('change', e => {
        const upload = e.target.closest('.upload-deliverable-form');
        if (upload) checkFile(upload);
    });

    // The due date is typed in the viewer's own time; show how the other person will read it.
    document.addEventListener('input', e => {
        if (e.target.name !== 'dueAt') return;
        const hint = document.getElementById(e.target.getAttribute('aria-describedby'));
        const due = new Date(e.target.value);
        const who = e.target.dataset.counterparty || 'They';
        hint.textContent = Number.isNaN(due.getTime())
            ? `${who} will see this in their own local time.`
            : `${who} will see this as ${api.formatWhen(due)}.`;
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
                api.toast(err.message || 'That did not go through. Try again.', 'error');
            }
            await refreshAll();
        });
    }

    function milestoneTitleFor(id) {
        const m = milestoneIndex.get(String(id));
        return m ? m.title : 'the milestone';
    }

    document.addEventListener('click', async e => {
        const clamp = e.target.closest('[data-clamp-toggle]');
        if (clamp) {
            const target = document.getElementById(clamp.dataset.clampToggle);
            const expanded = target.dataset.expanded !== 'true';
            target.dataset.expanded = String(expanded);
            clamp.setAttribute('aria-expanded', String(expanded));
            clamp.textContent = expanded ? 'Show less' : 'Show more';
            return;
        }
        if (e.target.closest('#wallet-view-all')) {
            const content = document.createElement('div');
            content.className = 'table-wrap';
            content.innerHTML = walletTable((walletEntries || []).slice(0, 200));
            ui.drawer({ title: 'Wallet activity', content });
            return;
        }

        const button = e.target.closest('button');
        if (!button || button.disabled) return;
        const data = button.dataset;

        if (data.acceptContract) {
            await postFrom(button, `/api/contracts/${data.acceptContract}/accept`,
                { idempotent: false }, 'Contract accepted. The client can now lock funds.');
        } else if (data.action) {
            const milestone = milestoneIndex.get(data.id);
            if (!milestone) return;
            milestone.onPending = label => ui.stepperPending(document.querySelector(`[data-milestone="${data.id}"] .stepper-block`), label);
            if (data.action === 'deliverable') {
                ui.deliverableDetails(milestone);
            } else if (data.action === 'dispute-details') {
                ui.disputeDetails(milestone);
            } else if (data.action === 'request-changes') {
                await postFrom(button, `/api/milestones/${data.id}/request-changes`,
                    { body: {} }, `Changes requested. The due date moved out by 72 hours.`);
            } else if (DIALOGS[data.action]) {
                await DIALOGS[data.action](milestone);
                await afterDialog(`[data-milestone="${data.id}"]`);
            }
        } else if (data.resolveDispute) {
            const dispute = disputes.find(d => String(d.id) === data.resolveDispute);
            if (!dispute) return;
            dispute.onPending = label => ui.stepperPending(document.querySelector(`[data-dispute="${dispute.id}"] .stepper-block`), label);
            await ui.resolveDispute(dispute);
            await afterDialog('#refresh-dashboard-btn');
        } else if (data.evidence) {
            const dispute = disputes.find(d => String(d.id) === data.evidence);
            if (dispute) ui.deliverableDetails(dispute);
        } else if (data.fastforwardId) {
            await postFrom(button, `/api/dev/milestones/${data.fastforwardId}/expire`,
                { idempotent: false, body: { deadline: data.fastforwardDeadline } },
                `Deadline passed for “${milestoneTitleFor(data.fastforwardId)}”.`);
        }
    });

    const refreshButton = document.getElementById('refresh-dashboard-btn');
    if (refreshButton) {
        refreshButton.addEventListener('click', () => ui.withBusy(refreshButton, refreshAll));
    }
    window.addEventListener('escrow:retry', refreshAll);

    refreshAll();
});
